from pathlib import Path
from collections import defaultdict,Counter
import csv,hashlib,json,re
root=Path(__file__).resolve().parents[2]/'guangzhou-zhongkao/research/member-update-20261206'
old=Path('E:/中考资料')
audit=root/'本地核验'
def path_of(row):
    return (old if row['来源']=='旧' else root)/row['路径']
def table(num):
    with next(audit.glob(f'{num:02}-*.csv')).open(encoding='utf-8-sig',newline='') as stream:
        return list(csv.DictReader(stream))
def write_table(name,head,rows):
    with (audit/name).open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(head)
        for row in rows:
            writer.writerow(["'"+v if isinstance(v,str) and v[:1] in {'=','-','+','@'} else v for v in row])
def read(f):
    return f.read_text(encoding='utf-8-sig')
def sha(f):
    with f.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

import importlib.util,unicodedata,sys
spec=importlib.util.spec_from_file_location('matrix',Path(__file__).with_name('archive-chart-cells.py'))
tabs=importlib.util.module_from_spec(spec)
spec.loader.exec_module(tabs)
np,cv=tabs.np,tabs.cv2
ocr=tabs.exam.RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
def norm(txt):
    s=unicodedata.normalize('NFKC',txt)
    s=re.sub(r'\s','',s)
    return '' if re.search(r'\d{8,}|[a-zA-Z\d]{12,}|[：:]//|电话|微信|QQ|家长|姓名|班群|电子邮箱',s) else s

from statistics import median
def sublines(picture):
    gray=cv.cvtColor(picture,cv.COLOR_BGR2GRAY)
    ht,wd=gray.shape
    mask=gray<131
    # Trim cell borders only. Dense coloured cells need the opposite contrast.
    if np.median(gray)<135:mask=gray>191
    active=np.where((mask.sum(axis=1)>0)&(mask.sum(axis=1)<.94*wd))[0]
    rows=[]
    for seg in np.split(active,np.where(np.diff(active)>=max(5,min(ht*.09,11)))[0]+1):
        if len(seg)<6:continue
        x=np.where(mask[seg[0]:seg[-1]+1,:].any(axis=0))[0]
        if len(x)<2:continue
        v=picture[max(0,seg[0]-2):seg[-1]+3,max(0,x[0]-3):x[-1]+4]
        rows.append(cv.copyMakeBorder(v,3,3,5,5,cv.BORDER_CONSTANT,value=tuple(int(c)for c in picture[0,0])))
    return rows

J=json.loads(read(audit/'历史图表对照临时单元格.json'))
def getcell(i,j,k):
    coords=J[str(i)]
    x,y=coords['xs'],coords['ys']
    img=rasters[i]
    end=y[j+1]
    if j+2==len(y):end=y[j]+y[j]-y[j-1]
    patch=img[y[j]+3:end-4,x[k]+3:x[k+1]-3]
    return patch
def inspect_num(cell):
    gray=cv.cvtColor(cell,cv.COLOR_BGR2GRAY)
    from collections import Counter
    vals=Counter()
    for cutoff in (125,165,200):
        mask=(gray<cutoff).astype('uint8')
        n,ids,stats,cent=cv.connectedComponentsWithStats(mask)
        boxes=[(x,y,w,h) for x,y,w,h,area in stats[1:] if h>=gray.shape[0]*.24 and w<.9*gray.shape[1]and h<.95*gray.shape[0] and area>12]
        if not boxes:continue
        x=min(a for a,b,w,h in boxes);y=min(b for a,b,w,h in boxes);
        x2=max(a+w for a,b,w,h in boxes);y2=max(b+h for a,b,w,h in boxes)
        b=cell[max(y-2,0):y2+2,max(x-3,0):x2+3]
        for pad in (5,14):
            block=cv.copyMakeBorder(b,5,5,pad,pad,cv.BORDER_CONSTANT,value=(255,255,255))
            t,prob=ocr.text_recognizer([block])[0][0]
            t=norm(t).strip('.,:;')
            if t.isdecimal()and prob>.7:vals[t]+=1
    return (vals.most_common(1)[0] if vals else ('',0))

rasters={i:tabs.raster(i)for i in (1,4)}
def centered_digit(cell):
    gray=cv.cvtColor(cell,cv.COLOR_BGR2GRAY)
    h,w=gray.shape
    gray=gray[int(.12*h):int(.88*h),int(.27*w):int(.73*w)]
    ink=(gray<145).astype('uint8')
    # The cell grid is fixed; compare just the main centered glyph with other labeled cells.
    count,labels,stats,centers=cv.connectedComponentsWithStats(ink)
    boxes=[(area,idx)for idx,(x,y,ww,hh,area)in enumerate(stats) if idx and .18*h<hh<h*.78 and abs(centers[idx,0]-gray.shape[1]/2)<w*.14 and area>=15]
    if len(boxes)!=1:return None
    area,idx=boxes[0]
    x,y,ww,hh,_=stats[idx]
    glyph=(labels[y:y+hh,x:x+ww]==idx).astype('float32')
    size=min(31,round(32*ww/hh))
    mat=np.zeros((36,36),dtype='float32')
    mat[2:34,18-size//2:18-size//2+size]=cv.resize(glyph,(size,32),interpolation=cv.INTER_LINEAR)
    return mat/(np.linalg.norm(mat)+1e-8)

def learn(i):
    examples=defaultdict(list)
    for j,row in enumerate(J[str(i)]['lines'][4:],4):
        for k in ([5,8,11] if i==1 else [3,6,9]):
            if not re.fullmatch('[1-6]',row[k]):continue
            v=centered_digit(getcell(i,j,k))
            if v is not None:examples[row[k]].append(v)
    return {label:np.array(vals)for label,vals in examples.items()}

def compare_digit(i,cell):
    v=centered_digit(cell)
    if v is None:return '',0,0
    similarities=sorted([(np.max((train*v).sum(axis=(1,2))),c)for c,train in templates[i].items()],reverse=True)
    best,c=similarities[0]
    delta=best-similarities[1][0]
    return c if best>=.91 and delta>=.075 else '',round(float(best),4),round(float(delta),4)

templates={i:learn(i)for i in (1,4)}
out=[]
for i in (1,4):
    obj=J[str(i)]
    assert tabs.images[i][0]['SHA256']==obj['hash']
    for j,row in enumerate(obj['lines'][4:],4):
        for k in ([4,7,10]if i==1 else [2,5,8]):
            try_scores=bool(re.search('[4-7]\\d{2}',row[k]+row[k+2]))
            if not try_scores:continue
            for l in [k,k+1,k+2]:
                if re.fullmatch('[1-6]' if l==k+1 else '[4-7][0-9]{2}',row[l]):continue
                v,n=inspect_num(getcell(i,j,l))
                digit,s,gap=compare_digit(i,getcell(i,j,l)) if l==k+1 else ('','','')
                out.append([i,j,l,v,n,obj['hash'],digit,s,gap])
write_table('80-图表缺字与合并尾行局部识别.csv',['图ID','行','列','局部识别','一致次数','SHA256','同表字形候选','相似度','与次位差'],out)
print(Counter((t[0],t[6] or ('局部读数'if t[4]>=3 else '待复核'))for t in out),[t[:3]+t[6:] for t in out if t[4]<3 and not t[6]],flush=True)
