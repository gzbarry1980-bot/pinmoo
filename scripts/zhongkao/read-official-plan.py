"""Read only the public 2026 plan pages. Do not use similarly named membership PDFs."""
from pathlib import Path
import hashlib, json, re
import fitz

base = Path(__file__).resolve().parents[2]
folder = base / "tmp/zhongkao-official"
pdf = folder / "2026-official-guide.pdf"
source = next(x for x in json.loads((base/"guangzhou-zhongkao/data/sources.json").read_text(encoding="utf-8")) if x["id"]=="official-2026-school-directory-pdf")
with pdf.open("rb") as f:
    digest=hashlib.file_digest(f,"sha256").hexdigest()
if digest!=source["sha256"] or digest!="eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5":
    raise ValueError("招生计划表版本变化，重新核表后才能合并")
with fitz.open(pdf) as doc:
    rows=[]
    for number in range(82,96):
        batch=3 if number<91 else 4
        table=doc[number-1].find_tables().tables[0]
        assert table.col_count==(13 if batch==3 else 11)
        for row in table.extract():
            cells=[re.sub(r"\s+","",cell or "") for cell in row]
            if cells[0].isdigit():
                rows.append(dict(batch=batch,page=number,cells=cells))
            elif "计划合计" in cells[1]:
                print(batch,cells)
    for batch in [3,4]:
        group=[r for r in rows if r["batch"]==batch]
        assert [int(r["cells"][0]) for r in group]==list(range(1,len(group)+1))
        print(batch,len(group))
    (folder/"verified-guide-tables.json").write_text(json.dumps(dict(sha256=digest,rows=rows),ensure_ascii=False),encoding="utf-8")
