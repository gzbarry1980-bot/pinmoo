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

import importlib.util,unicodedata
spec=importlib.util.spec_from_file_location('cells',Path(__file__).with_name('archive-chart-cells.py'))
cells=importlib.util.module_from_spec(spec)
spec.loader.exec_module(cells)
detector=cells.exam.RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
cache=audit/'图表局部复查.json'
data=json.loads(read(cache))if cache.exists()else {}
for n,a,b,c,d in [(2,1430,1145,2560,1420),(3,1750,561,2470,940),(3,55,826,768,1366),(5,1660,1000,2500,1360),(15,0,0,1080,1280)]:
    digest=cells.images[n][0]['SHA256']
    key=f'{n}-{a}'
    if key in data:continue
    pic=cells.raster(n)[b:d,a:c]
    result=detector(pic)[0]or[]
    words=[]
    for box,text,prob in result:
        clean=re.sub(r'\s','',unicodedata.normalize('NFKC',text))
        if re.search(r'\d{6,}|[a-zA-Z\d]{12,}|[:：]//|电话|微信|QQ|家长|姓名|班群|电子邮箱',clean):continue
        words.append(clean)
    data[key]={'hash':digest,'words':words}
    cache.write_text(json.dumps(data,ensure_ascii=False),encoding='utf-8')
    print(key,len(words),flush=True)
