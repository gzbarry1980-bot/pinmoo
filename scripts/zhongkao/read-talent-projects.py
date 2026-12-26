from pathlib import Path
import json,fitz,hashlib,re,collections
base=Path(__file__).resolve().parents[2]
data=base/'guangzhou-zhongkao/data'
folder=base/'tmp/zhongkao-official'
guide=folder/'2026-official-guide.pdf'
sha=hashlib.sha256(guide.read_bytes()).hexdigest()
assert sha=='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5','指南已变，请复核'
autonomous=[]
def clean(cell):
    return re.sub(r'\s+','',cell or '')
records=[]
with fitz.open(guide) as doc:
    for no in range(37,55):
        tab=doc[no-1].find_tables().tables[0]
        rows=tab.extract()
        assert '特长项目名称' in clean(rows[0][8]),no
        records.append({'page':no,'rows':[[clean(c) for c in r] for r in rows[2:]]})
        assert clean(rows[1][6])=='户籍生' and clean(rows[1][7])=='随迁子女'
    for no in range(55,58):
        rows=doc[no-1].find_tables().tables[0].extract()
        assert clean(rows[0][8])=='招生计划'
        autonomous.extend([[no,*[clean(r[n]) for n in (0,1,2,4,7,8,9,10,11)]] for r in rows[1:]])
    assert len(autonomous)==57
    print(len(records),len(autonomous)-1)
(folder/'talent-cells.json').write_text(json.dumps({'sha256':sha,'tables':records,'autonomous':autonomous},ensure_ascii=False,indent=1),encoding='utf-8')
