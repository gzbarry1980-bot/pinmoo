from pathlib import Path
from collections import defaultdict,Counter
import csv,hashlib,json,re
root=Path(__file__).resolve().parents[2]/'guangzhou-zhongkao/research/member-update-20261206'
old=Path('E:/中考资料')
audit=root/'本地核验'
def path_of(row):
    return (old if row['来源']=='旧' else root)/row['路径']
def table(num):
    with next(audit.glob(f'{num:02}-*.csv')).open(encoding='utf-8-sig',newline='') as stream:
        return list(csv.DictReader(stream))
def write_table(name,head,rows):
    with (audit/name).open('w',encoding='utf-8-sig',newline='') as stream:
        writer=csv.writer(stream)
        writer.writerow(head)
        for row in rows:
            writer.writerow(["'"+v if isinstance(v,str) and v[:1] in {'=','-','+','@'} else v for v in row])
def read(f):
    return f.read_text(encoding='utf-8-sig')
def sha(f):
    with f.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()

import fitz
import numpy as np
import cv2
from concurrent.futures import ProcessPoolExecutor
from rapidocr_onnxruntime import RapidOCR
import rapidocr_onnxruntime.utils as rapidutils
import onnxruntime
def one_session():
    opts=onnxruntime.SessionOptions()
    opts.intra_op_num_threads=1
    opts.inter_op_num_threads=1
    return opts
# Confine older RapidOCR's unbounded per-worker thread pools to this process.
rapidutils.SessionOptions=one_session
cv2.setNumThreads(1)
ocr=None
def recognize(img):
    global ocr
    if ocr is None:ocr=RapidOCR(intra_op_num_threads=1,inter_op_num_threads=1)
    for scale in (1,.8,.65):
        try:
            buf=img if scale==1 else cv2.resize(img,None,fx=scale,fy=scale)
            return ''.join(t[1] for t in (ocr(buf)[0] or []))
        except Exception:
            ocr=RapidOCR()
    return ''
def clean(txt):
    t=re.split('姓名|准考证|考生号|座位号|班级|学号|制作|手机号|电话|微信号|群号|考号|校名|家长',txt)[0]
    t=re.sub(r'\d{7,}|[A-Za-z0-9]{11,}','[已略]',t)
    return re.sub(r'\s+','',t)[:105]
def header(r):
    item=path_of(r)
    fitz.TOOLS.mupdf_display_errors(False)
    fitz.TOOLS.mupdf_display_warnings(False)
    if item.suffix.lower()=='.mp4':
        cap=cv2.VideoCapture(str(item))
        fps=cap.get(cv2.CAP_PROP_FPS)
        length=cap.get(cv2.CAP_PROP_FRAME_COUNT)
        assert fps>0 and length>0
        titles=[]
        for s in (.15,1,2.5,5,9,15,22):
            cap.set(cv2.CAP_PROP_POS_FRAMES,int(min(s*fps,length-1)))
            ok,frm=cap.read()
            if ok:titles.append(clean(recognize(frm)))
        cap.release()
        return {'首部':list(dict.fromkeys(titles)), '秒数':round(length/fps,2)}
    with fitz.open(item) as doc:
        p=doc[0]
        txt=clean(p.get_text()[:350])
        mode='文本'
        if len(re.findall('[一-龥]',txt))<20 or not re.search('语文|数学|英语|道德|道法|历史|物理|化学|生物|地理|音乐|美术|试卷|试题|答案',txt):
            b=p.rect
            zoom=min(2.1,1180/b.width)
            pix=p.get_pixmap(matrix=fitz.Matrix(zoom,zoom),clip=fitz.Rect(0,0,b.width,b.height*.32),alpha=False,colorspace=fitz.csRGB)
            rec=clean(recognize(np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3)))
            if len(rec)>=12 or len(txt)<12:txt=rec;mode='卷首识别'
        return {'首部':txt,'方法':mode,'页数':len(doc)}

def safe(r):
    try:return header(r)
    except Exception as exc:return {'首部':'','方法':'需复查','错误':type(exc).__name__}
if __name__=='__main__':
    rows=[r for r in table(1) if r['路径'].startswith(('05_','试卷')) and path_of(r).suffix.lower() in ('.mp4','.pdf')]
    cache=audit/'试卷及实验卷首全量.json'
    done=json.loads(read(cache)) if cache.is_file() else {}
    done={k:v for k,v in done.items() if v['首部'] and not '秒数' in v}
    pending=list({r['SHA256']:r for r in rows if r['SHA256'] not in done}.values())
    pending.sort(key=lambda r:path_of(r).suffix)
    print(len(rows),len(done),len(pending),flush=True)
    if pending:
        with ProcessPoolExecutor(max_workers=3) as pool:
            for i,(r,result) in enumerate(zip(pending,pool.map(safe,pending))):
                done[r['SHA256']]=result
                if i%10==0 or i==len(pending)-1:
                    cache.write_text(json.dumps(done,ensure_ascii=False,indent=1),encoding='utf-8')
                if i%60==0: print('核对',len(done),flush=True)
    assert all(r['SHA256'] in done for r in rows)
    print('checked',len(rows),len(done))
