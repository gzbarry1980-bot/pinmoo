"""Read programme cells only. No member content, staff or private numbers."""
from pathlib import Path
import fitz,hashlib,json,re,unicodedata
from collections import Counter
base=Path(__file__).resolve().parents[2]
data=base/'guangzhou-zhongkao/data'
tmp=base/'tmp/zhongkao-official'
def clean(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s or ''))
def collect(y,start,end):
    pdf=tmp/f'{y}-official-guide.pdf'
    guide=json.loads((data/f'plan-guide-{y}.json').read_text(encoding='utf-8-sig'))
    with pdf.open('rb')as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    assert guide['sha256']==sha
    out=[]
    with fitz.open(pdf)as doc:
        for n in range(start,end+1):
            p=doc[n-1]
            table=p.find_tables().tables[0].extract()
            rows=[[clean(v)for v in row]for row in table]
            assert len(rows[0])==13 and '控制' in rows[0][10] and '学校名称'in rows[0][1],(y,n,rows[0][:2],len(rows[0]))
            for row in rows[1:]:
                if row[8]=='招生计划':continue
                out.append([n,*row[:3],*row[7:12]])
    (tmp/f'autonomous-guide-cells-{y}.json').write_text(json.dumps(dict(sha256=sha,rows=out),ensure_ascii=False),encoding='utf-8')
    print(y,len(out),out[-1],sum(int(r[5])for r in out if r[1].isdigit()and r[5].isdigit()),flush=True)
if __name__=='__main__':
    for y,span in zip(range(2021,2027),[(76,77),(86,88),(78,79),(85,87),(81,83),(55,57)]):collect(y,*span)
