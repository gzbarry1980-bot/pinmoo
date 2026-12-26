"""Historic public school/program plans; pure extraction before matching."""
from pathlib import Path
import fitz,hashlib,json,re,unicodedata,sys
from concurrent.futures import ProcessPoolExecutor
folder=Path(__file__).resolve().parents[2]/'tmp/zhongkao-official'
editions={2021: (104,110,112,None),2022:(114,120,123,28),2023:(105,111,114,33),2024:(114,122,125,36),2025:(108,118,122,34)}
def clean(raw):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',raw or '')).replace('(','（').replace(')','）')
def parse(y):
    a,b,z,first=editions[y]
    f=folder/f'{y}-official-guide.pdf'
    source=json.loads(f.with_suffix('.source.json').read_text(encoding='utf-8'))
    with f.open('rb') as stream:
        assert hashlib.file_digest(stream,'sha256').hexdigest()==source['sha256']
    rows=[]
    with fitz.open(f) as doc:
        for n in ([*range(first,first+4)] if first else [])+list(range(a,z+1)):
            p=doc[n-1]
            rows.append(dict(page=n,batch=2 if n<a else 3 if n<b else 4,tables=[[[clean(c) for c in r] for r in t.extract()] for t in p.find_tables().tables]))
    (folder/f'plans-{y}.json').write_text(json.dumps(dict(source=source,pages=rows),ensure_ascii=False),encoding='utf-8')
    return [y,[(p['page'],[len(t) for t in p['tables']]) for p in rows]]
if __name__=='__main__':
    with ProcessPoolExecutor(max_workers=3) as pool:
        for r in pool.map(parse,map(int,sys.argv[1:]) if len(sys.argv)>1 else editions):
            print(r,flush=True)
