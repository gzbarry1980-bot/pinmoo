"""Extract the official guide's junior × high-school seat matrix, preserving page and column order."""
import hashlib, json, re
from pathlib import Path
import fitz

root=Path(__file__).resolve().parents[2]
work=root/'tmp/zhongkao-official'
pdf=work/'2026-official-guide.pdf'
with pdf.open('rb') as f: digest=hashlib.file_digest(f,'sha256').hexdigest()
if digest!='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5': raise ValueError('指南版本已变动，须重新核对表头')
out=[]
with fitz.open(pdf) as doc:
    for page in range(60,82):
        tables=doc[page-1].find_tables().tables
        assert len(tables)==1
        rows=[[re.sub(r"\s+","",v or "") for v in r] for r in tables[0].extract()]
        assert rows[0][:6]==['序号','代码','初中学校','名额考生','省市名额','区属名额']
        if not rows[1][0]: print(page,rows[0][27:],rows[1][:6])
        out.append(dict(page=page,head=rows[0],rows=rows[1:]))
(work/'quota-matrix.json').write_text(json.dumps(dict(sha256=digest,tables=out),ensure_ascii=False),encoding='utf8')
