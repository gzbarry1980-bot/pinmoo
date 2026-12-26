"""Read the printed project/plan/control/school cells, not addresses, from the six guides."""
from pathlib import Path
import json,fitz,hashlib,re,unicodedata,collections
base=Path(__file__).resolve().parents[2]
data=base/'guangzhou-zhongkao/data'
tmp=base/'tmp/zhongkao-official'
def clean(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s or ''))
def extract(y,start,end):
    pdf=tmp/f'{y}-official-guide.pdf'
    guide=json.loads((data/f'plan-guide-{y}.json').read_text(encoding='utf-8-sig'))
    with pdf.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
    assert guide['sha256']==sha
    tables=[]
    with fitz.open(pdf) as doc:
        for page in range(start,end+1):
            p=doc[page-1]
            table=p.find_tables().tables[0]
            rows=[[clean(c)for c in r]for r in table.extract()]
            off=rows[0].index('编号')
            rows=[r[off:]for r in rows]
            idx=rows[0].index('特长项目名称')
            assert idx==(9 if y==2023 else 8),(page,idx)
            assert '招生计划' in rows[0][idx+1] and '最低控制' in rows[0][idx+2]
            selected=[[r[0],r[1],r[2],*r[idx:idx+4]] for r in rows[2:]]
            tables.append(dict(page=page,rows=selected))
    (tmp/f'talent-guide-cells-{y}.json').write_text(json.dumps(dict(sha256=sha,tables=tables),ensure_ascii=False),encoding='utf8')
    print(y,len(tables),sum(len(t['rows'])for t in tables),flush=True)
if __name__=='__main__':
    for year,pages in zip(range(2021,2026),[(54,75),(62,85),(62,77),(68,84),(64,80)]):
        extract(year,*pages)
