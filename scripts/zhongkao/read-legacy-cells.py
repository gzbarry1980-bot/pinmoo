"""Cross-check the reviewed numeric cells of the six official public admission tables."""
from pathlib import Path
import cv2
import numpy as np
import json
from rapidocr_onnxruntime import RapidOCR

folder = Path(__file__).resolve().parents[2] / "tmp/zhongkao-official"
shapes = {"2021-3-0":(78,15),"2021-3-1":(9,5),"2021-4-0":(26,10),
          "2021-4-1":(19,5),"2022-3-0":(83,15),"2022-3-1":(11,5)}


def bars(im, axis, cutoff):
    points = np.where((im < 170).mean(axis=axis) > cutoff)[0]
    return [round(float(np.mean(p))) for p in np.split(points,np.where(np.diff(points)>4)[0]+1)]


def cell(a):
    y,x = np.where(a < 158)
    if x.size < 6:
        return None
    crop = a[y.min():y.max()+1,x.min():x.max()+1]
    value = cv2.resize(crop,(max(4,round(32*crop.shape[1]/crop.shape[0])),32),interpolation=cv2.INTER_CUBIC)
    value = cv2.copyMakeBorder(value,7,7,7,7,cv2.BORDER_CONSTANT,value=255)
    return cv2.cvtColor(value,cv2.COLOR_GRAY2BGR)


manual = {}
for line in Path(__file__).with_name("reviewed-legacy-admissions.txt").read_text(encoding="utf-8").splitlines():
    if not line or line.startswith("#"):
        continue
    key, idx, school, scope, *columns = line.split()
    manual.setdefault(key, []).append([n for col in columns if col != '--' for n in col.split(',')])
ocr = RapidOCR()
total = blanks = 0
review = []
for name,(n,m) in shapes.items():
    a = cv2.imread(str(folder / (name+'.png')),0)
    xs = bars(a,0,.51)[4:]
    ys = bars(a,1,.79)[1:n+2]
    print(name,len(ys),len(xs),xs,ys[-3:],flush=True)
    assert len(xs)==m+1 and len(ys)==n+1
    cells = [cell(a[y+3:Y-2,x+3:X-2]) for y,Y in zip(ys,ys[1:]) for x,X in zip(xs,xs[1:])]
    saved = folder / (name+'.json')
    if not saved.exists():
        found = iter(ocr.text_recognizer([crop for crop in cells if crop is not None])[0])
        results = [next(found) if crop is not None else ("",1) for crop in cells]
        readings = [r[0] for r in results]
        rows = [readings[i:i+m] for i in range(0,len(cells),m)]
        saved.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding='utf-8')
    rows = json.loads(saved.read_text(encoding='utf-8'))
    missing = []
    for i, row in enumerate(manual[name]):
        for j, expected in enumerate(row):
            total += 1
            if rows[i][j] != expected:
                missing.append((i,j,expected,cells[i*m+j]))
    # Narrow single digits can disappear in CTC. Repeat each glyph three times for a second pass.
    if missing:
        assert all(crop is not None for _,_,_,crop in missing)
        retry = ocr.text_recognizer([np.hstack([crop[:,3:-3]]*3) for _,_,_,crop in missing])[0]
        unresolved = [(i+1,j+1,t,r[0]) for (i,j,t,_),r in zip(missing,retry) if r[0] != t*3]
        for (i,j,t,crop), r in zip(missing,retry):
            if r[0] == t*3:
                continue
            assert t=='1'
            img = np.full((68,64,3),255,dtype=np.uint8)
            img[:46,:crop.shape[1]] = crop
            cv2.putText(img,str(i+1)+':'+str(j+1),(2,60),cv2.FONT_HERSHEY_SIMPLEX,.36,(100,40,0),1)
            review.append(img)
        print("核对",name,len(missing),"需另核",len(unresolved),unresolved[:15],flush=True)
        blanks += len(unresolved)
print("数字总格",total,"需另核",blanks)
if review:
    while len(review)%10:
        review.append(np.full((68,64,3),255,dtype=np.uint8))
    cv2.imwrite(str(folder/'review.png'), np.vstack([np.hstack(review[i:i+10]) for i in range(0,len(review),10)]))
