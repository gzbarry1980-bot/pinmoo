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
spec=importlib.util.spec_from_file_location('privacy',Path(__file__).with_name('screen-private-images.py'))
screen=importlib.util.module_from_spec(spec)
spec.loader.exec_module(screen)
seen=set()
frames=[]
images=json.loads(read(audit/'图像复核信号.json'))
for r in table(1):
    if r['可读校验']!='像素可读':continue
    h=r['SHA256']
    if h in seen:continue
    seen.add(h)
    if '动态图片仅查首帧' not in images.get(h,{}).get('flags',[]):continue
    p=r['来源']+'/'+r['路径']
    with screen.Image.open(path_of(r)) as src:
        count=src.n_frames
    assert count>1
    for i in range(count):
        h2,data=screen.inspect_img((h,p),frame=i)
        assert h==h2 and data['tiles']>0
        if i==0:assert images[h]['pixel']==data['pixel']
        flags=[k for k in data['flags'] if k!='动态图片仅查首帧']
        frames.append([p,h,i+1,count,data['pixel'],data['tiles'],data['fail'],'、'.join(flags)])
write_table('70-动图逐帧提示.csv',['源路径','SHA256','帧序','帧数','帧像素SHA256','图块','空块','信号'],frames)
print('动图',len(set(t[1]for t in frames)),'帧',len(frames),'种',len(set(t[4]for t in frames)),Counter(t[7]for t in frames))
