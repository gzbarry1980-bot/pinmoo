"""Offline second pass for the 2022 score image, including the dash cells."""
from pathlib import Path
from rapidocr_onnxruntime import RapidOCR
import cv2,hashlib,re,unicodedata
import numpy as np
base=Path(__file__).resolve().parent
img=base.parents[1]/'tmp/zhongkao-official/first-2022.png'
assert hashlib.sha256(img.read_bytes()).hexdigest()=='9d9b99313a9589250601b83d1940a96937c37bcef1c2f73dce3a95b6ba996f53'
image=cv2.imdecode(np.frombuffer(img.read_bytes(),np.uint8),cv2.IMREAD_COLOR)
rows=(base/'reviewed-first-2022.txt').read_text(encoding='utf-8').strip().splitlines()
assert len(rows)==36
cells=[]
for i,row in enumerate(rows):
    x=[706,850,994,1138,1244,1388,1494] if i!=35 else [922,1066,1316,1494]
    y=403+i*35 if i!=35 else 1864
    fields=row.split()[2:]
    assert len(fields)==len(x)-1
    for col,value in enumerate(fields):
        part=image[y+3:y+33,x[col]+4:x[col+1]-4]
        cells.append((i+1,col+1,value,part))
ocr=RapidOCR()
raw=ocr.text_recognizer([c[3]for c in cells])[0]
bad=[]
for (row,col,value,img),(text,conf) in zip(cells,raw):
    normal=re.sub(r'\s','',unicodedata.normalize('NFKC',text)).lstrip('¥')
    # A two-dash cell is a single short line of ink, not a 1 or 11.
    ys=np.nonzero((img<128).all(axis=2))[0]
    is_dash=len(ys)>0 and np.ptp(ys)<4
    if value=='--' and is_dash:continue
    assert not is_dash,(row,col,value)
    if value!=normal:bad.append((row,col,value,normal))
print(len(raw),'cells. Review:',bad)
assert len(raw)==213 and not bad
