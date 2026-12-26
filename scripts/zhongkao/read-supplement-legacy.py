"""Read only the two pinned historic public Word tables. No Office automation or macro execution."""
from pathlib import Path
from hashlib import sha256
import json, re, sys, struct
from docx import Document

root=Path(__file__).resolve().parents[2]/'tmp/zhongkao-official'
sys.path.insert(0,str(root.parent/'zhongkao-audit-libs'))
import olefile

def clean(s):
    return re.sub(r'\s+', '', s)
def store(year,digest,entries,parts):
    rows=[]
    for pos,t in enumerate(entries,1):
        assert len(t)==6
        rows.append([int(t[0]),t[1],t[2],int(t[3]),int(t[4]),t[5]])
    assert len(rows)==115
    pos=0
    for n,expected in parts:
        section=rows[pos:pos+n]
        assert sum(r[3] for r in section)==expected
        pos+=n
    assert pos==115
    (root/f'supplement-seats-{year}.json').write_text(json.dumps(dict(digest=digest,rows=rows),ensure_ascii=False),encoding='utf-8')
    print(year,len(rows),sum(r[3]for r in rows))

path=root/'supplement-plan-2021.docx'
digest=sha256(path.read_bytes()).hexdigest()
assert digest=='e75924229c4ab83ea52653b9778dd00105c011858ff9ce1a36aa5df5419ca1fa'
doc=Document(path)
assert '4477' in doc.paragraphs[3].text and len(doc.tables)==1
data=[[clean(c.text)for c in row.cells]for row in doc.tables[0].rows]
assert data[2][3:5]==['补录计划','补录最低控制线']
for row,n in [(1,3788),(2,43),(10,2441),(70,1304),(97,220),(116,31),(120,21),(124,417)]:
    assert str(n)+'个' in data[row-1][0]
store(2021,digest,[r for r in data if r[0].isdigit()],[(6,43),(57,2441),(24,1304),(17,220),(2,31),(2,21),(7,417)])

path=root/'supplement-plan-2022.doc'
digest=sha256(path.read_bytes()).hexdigest()
assert digest=='b0b3357c62adfa5ad98cc534a012f6a8b81cefdb32bfb02d5a80d31d5d472c4f'
with olefile.OleFileIO(str(path)) as file:
    doc=file.openstream('WordDocument').read()
# Known single contiguous UTF-16 table, not a generic .doc parser.
s,e=struct.unpack_from('<II',doc,0x18)
assert (s,e)==(2048,64566)
data=[[clean(c)for c in r.split('\x07')]for r in doc[s:e].decode('utf-16le','replace').split('\x07\x07')]
assert data[0][3:5]==['补录计划','补录最低控制线'] and [data[n][1] for n in (83,117,118)]==['2259','1604','3863']
store(2022,digest,[r for r in data if r[0].isdigit()],[(82,2259),(33,1604)])
