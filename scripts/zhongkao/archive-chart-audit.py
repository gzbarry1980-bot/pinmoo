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
def grid(i):
    t,f=tabs.images[i]
    x,y=tabs.lines(i)
    img=tabs.raster(i)
    if i==6 and x[-1]<img.shape[1]-60:x.append(img.shape[1]-14)
    cells=[]
    stamps=[]
    for index,(j,k) in enumerate(zip(y,y[1:])):
        for pos,(a,b) in enumerate(zip(x,x[1:])):
            if min(k-j,b-a)<12:continue
            for part in sublines(img[j+3:k-3,a+3:b-3]):
                stamps.append((index,pos))
                cells.append(part)

    values=defaultdict(list)
    for off in range(0,len(cells),32):
        res=ocr.text_recognizer(cells[off:off+32])[0]
        for key,(txt,prob)in zip(stamps[off:off+32],res):
            v=norm(txt)
            if v:values[key].append((v,round(float(prob),3)))
    lines=[[''.join(u for u,p in values[(j,a)] if p>=.31)for a in range(len(x)-1)]for j in range(len(y)-1)]
    probs=[[min((p for u,p in values[(j,a)]),default=0)for a in range(len(x)-1)]for j in range(len(y)-1)]
    return dict(id=i,group=t['资料组'],hash=t['SHA256'],xs=x,ys=y,lines=lines,probs=probs)
if __name__=='__main__':
    save=audit/'历史图表对照临时单元格.json'
    cache=json.loads(read(save)) if save.exists() else {}
    for i in ([int(t)for t in sys.argv[1:]]or[6,7,1,4,8,9,12,13,14]):
        data=grid(i)
        cache[str(i)]=data
        part=save.with_suffix('.part')
        part.write_text(json.dumps(cache,ensure_ascii=False),encoding='utf-8')
        part.replace(save)
        print(i,len(data['lines']),data['xs'],flush=True)
