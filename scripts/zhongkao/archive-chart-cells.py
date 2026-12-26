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

import importlib.util
spec=importlib.util.spec_from_file_location('hqc',Path(__file__).with_name('check-exam-headings.py'))
exam=importlib.util.module_from_spec(spec)
spec.loader.exec_module(exam)
from PIL import Image
import math
cv2=exam.cv2
np=exam.np
targets=['第四批公办历史分数','民办历史分数','分数段统计','梯度与科目参考分值','公费班梯度','2026名额分配最低控制线','自招入围人数','前九所学位变化','自招计划']
images=[]
for t in table(40):
    if t['资料组']not in targets:continue
    p=t['本地路径']
    if Path(p).suffix.lower()not in ('.jpg','.png','.webp','.jpeg'):continue
    filename=root/p[2:] if p.startswith('补/') else old/p[2:]
    assert sha(filename)==t['SHA256']
    if t['SHA256']not in [v[0]['SHA256']for v in images]:images.append((t,filename))
def boundaries(pix,axis):
    mask=cv2.threshold(pix,178,255,cv2.THRESH_BINARY_INV)[1]
    length=round(mask.shape[axis]*.28)
    size=(1,length) if axis==0 else (length,1)
    edges=cv2.morphologyEx(mask,cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_RECT,size))
    values=np.where(edges.sum(axis=axis)>length*255*.96)[0]
    return [int(round(v.mean())) for v in np.split(values,np.where(np.diff(values)>3)[0]+1) if len(v)]

def raster(i):
    with Image.open(images[i][1])as im:
        return np.ascontiguousarray(np.asarray(im.convert('RGB'))[:,:,::-1])
def lines(i):
    grey=cv2.cvtColor(raster(i),cv2.COLOR_BGR2GRAY)
    return boundaries(grey,0),boundaries(grey,1)
if __name__=='__main__':
    for i,(r,f) in enumerate(images):
        x,y=lines(i)
        print(i,r['资料组'],r['SHA256'][:5],Image.open(f).size,'竖线',len(x),x[:6],'横线',len(y),y[:3],y[-1:])
