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
def headline(i):
    img=tabs.raster(i)
    xs,ys=tabs.lines(i)
    h,w=img.shape[:2]
    cut=ys[min(5,len(ys)-1)]if len(ys)>=6 else h
    res=ocr(img[:cut])[0]or[]
    cells=sorted(((round(sum(p[1]for p in b)/4),round(sum(p[0]for p in b)/4),norm(t)) for b,t,c in res))
    print(i,' '.join(t for _,_,t in cells if t)[:125],flush=True)
if __name__=='__main__':
    for i in ([int(v)for v in sys.argv[1:]]or[1,4,6,7,8,9,12,13,14,15,0,5,2,3]):
        headline(i)
