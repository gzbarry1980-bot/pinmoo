"""Extract the general high school tables; retain original row numbers, never add vocational programmes."""
import cv2,fitz,hashlib,json,numpy as np,re,unicodedata
from pathlib import Path
from rapidocr_onnxruntime import RapidOCR

root=Path(__file__).resolve().parents[2]/'tmp/zhongkao-official'
def input_bytes(year,ext):
    meta=json.loads((root/f'supplement-{year}.json').read_text(encoding='utf8'))
    blob=(root/f'supplement-{year}.{ext}').read_bytes()
    assert hashlib.sha256(blob).hexdigest()==meta['file']['sha256']
    return blob
def save(name,data):
    (root/('supplement-'+name+'.json')).write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
def trim(s):
    return re.sub(r'\s+', '', s or '')

for y in (2024,2025,2026):
    lines=[]
    with fitz.open(stream=input_bytes(y,'pdf'),filetype='pdf') as doc:
        for page in doc:
            grid=page.find_tables().tables[0].extract()
            for row in grid:
                if not trim(row[0]).isdigit():
                    assert trim(row[0]).startswith(('序号','说明')),row[0]
                    continue
                assert len(row)==9 and (y==2026 or int(row[0])==len(lines)+1),(y,page.number,row)
                lines.append(list(map(trim,row)))
    print(y,len(lines),lines[-1],sorted(set(x[2] for x in lines)),flush=True)
    if y==2026: print('id jumps',[(a[0],b[0]) for a,b in zip(lines,lines[1:]) if int(a[0])+1!=int(b[0])])
    save(f'cells-{y}',lines)

raw=input_bytes(2021,'png')
assert hashlib.sha256(raw).hexdigest()=='6e01a0dfa81d980f0ef9fda6fe53c33cec1a0927fffd9ae498bbf9e34325433f'
pic=cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_COLOR)
X=np.where((pic[:,:,0]<116).mean(axis=0)>.72)[0]
Y=np.where((pic[:,:,0]<116).mean(axis=1)>.58)[0][1:-1]
assert X.tolist()==[0,47,402,456,522,575,628,682,735,789] and len(Y)==116
ocr=RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
review=[]
for j in range(9):
    cells=[pic[t+2:b-1,X[j]+2:X[j+1]-1] for t,b in zip(Y,Y[1:])]
    def rec(cell):
        a=cv2.cvtColor(cell,cv2.COLOR_BGR2GRAY)
        ys,xs=np.where(a<155)
        if len(ys)==0:return ''
        if j>3 and np.ptp(ys)<4:return '--'
        return None
    def recog(imgs):
        return [(trim(unicodedata.normalize('NFKC',txt)),round(float(conf),3))for txt,conf in ocr.text_recognizer(imgs)[0]]
    first=recog(cells)
    second=recog([cv2.resize(c,None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC) for c in cells])
    review.append([(rec(c),x,y) for (x,y,c)in zip(first,second,cells)])
out=list(zip(*review))
save('image-review',out)
print('Image:',len(out))
