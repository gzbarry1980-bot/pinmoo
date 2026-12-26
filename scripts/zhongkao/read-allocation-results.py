"""Independent physical-table check, including blank outcomes. No member files."""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import hashlib,json,re,fitz,sys
root=Path(__file__).resolve().parents[2]
folder=root/'tmp/zhongkao-official'
def extract_cells(page,table):
    # Exclude the diagonal agency logo; keep all horizontal characters in
    # their physical grid positions, including wrapped campus names.
    lines=[line for b in page.get_text('rawdict')['blocks'] for line in b.get('lines',[]) if line['dir'][0]>.999]
    # First-column long lines in 2023 extend a few points beyond the
    # border; use glyph origins and preserve natural character order.
    chars=[(c['origin'][0],c['origin'][1]-3,c['c']) for l in lines for s in l['spans'] for c in s['chars']]
    for row in table.rows:
        active=[c for c in chars if row.bbox[1]<=c[1]<row.bbox[3]]
        yield [''.join(c[2] for c in sorted(active,key=lambda c:(round(c[1]),c[0])) if box and box[0]<=c[0]<box[2]) for box in row.cells]
def extract(year):
    file=folder/f'{year}-allocations.pdf'
    with file.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
    source=json.loads(file.with_suffix('.source.json').read_text(encoding='utf8'))
    assert digest==source['sha256']
    out=[]; issues=[]
    with fitz.open(file) as doc:
        for page in doc:
            tables=page.find_tables().tables
            if len(tables)!=1: issues.append((page.number+1,'table',len(tables)))
            for table in tables:
                for seq,row in enumerate(extract_cells(page,table)):
                    a=[re.sub(r'\s+','',s or '').replace('(','（').replace(')','）').replace('（校本部）','') for s in row]
                    if '招生学校' in a[0] or not any(a) or ('最低分数为空' in a[0] and not any(a[1:])):continue
                    if len(a)!=7 or any(not n for n in a[:2]) or any(a[2:]) and not all(i.isdigit() for i in a[2:]):
                        issues.append((page.number+1,seq,a))
                        continue
                    out.append([page.number+1,seq,*a[:2],*[int(i) if i else None for i in a[2:]]])
    (folder/f'allocation-result-{year}.json').write_text(json.dumps(dict(source=source,rows=out,issues=issues),ensure_ascii=False),encoding='utf8')
    return year,len(out),sum(bool(r[4]) for r in out),len(issues)
if __name__=='__main__':
    with ProcessPoolExecutor(max_workers=4) as pool:
        for r in pool.map(extract,map(int,sys.argv[1:]) if len(sys.argv)>1 else range(2021,2027)): print(r,flush=True)
