"""Recover the published seat matrices and ordinary plans from official public PDFs."""
from pathlib import Path
import fitz,hashlib,json,re,unicodedata,sys
from concurrent.futures import ProcessPoolExecutor

folder=Path(__file__).resolve().parents[2]/'tmp/zhongkao-official'
ranges={2021:(80,103),2022:(91,113),2023:(82,104),2024:(90,113),2025:(86,107)}
def normalize(v):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',v or '')).replace('(','（').replace(')','）')
def parse(year):
    raw=folder/f'{year}-official-guide.pdf'
    source=json.loads(raw.with_suffix('.source.json').read_text(encoding='utf-8'))
    with raw.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest()==source['sha256']
    lo,hi=ranges[year]
    data=[]
    with fitz.open(raw) as doc:
        for n in range(lo,hi+1):
            p=doc[n-1]
            tables=p.find_tables().tables
            rows=[[[normalize(cell) for cell in r] for r in t.extract()] for t in tables]
            data.append(dict(page=n,tables=rows))
    (folder/f'quota-matrix-{year}.json').write_text(json.dumps(dict(source=source,pages=data),ensure_ascii=False),encoding='utf-8')
    return (year,len(data),sum(len(p['tables'])==1 for p in data),sum(len(t) for p in data for t in p['tables']))
if __name__=='__main__':
    with ProcessPoolExecutor(max_workers=3) as pool:
        for result in pool.map(parse,map(int,sys.argv[1:]) if len(sys.argv)>1 else ranges):
            print(result,flush=True)
