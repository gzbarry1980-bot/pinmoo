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

def merged(i=1):
    x,y=tabs.lines(i)
    img=tabs.raster(i)
    letters=[]
    for n in range(4,54,2):
        seq=sublines(img[y[n]+4:y[n+2]-4,x[2]+4:x[3]-4])
        text=''.join(norm(t)for t,prob in ocr.text_recognizer(seq)[0]if prob>.36) if seq else ''
        letters.append(text)
    print('|'.join(letters))
if __name__=='__main__':merged()
