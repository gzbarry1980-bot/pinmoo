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

import zipfile,os
def snapshot():
    fn=root.parent/'会员资料新增整理-20261206-Notebook.zip'
    old_group=defaultdict(list)
    new_group=defaultdict(list)
    d=table(1)
    for row in d:
        (old_group if row['来源']=='旧' else new_group)[row['SHA256']].append(row['路径'])
    current={row['路径']:row['SHA256'] for row in d if row['来源']=='补'}
    rows=[]
    with zipfile.ZipFile(fn,'r')as z:
        for member in z.infolist():
            if member.is_dir():continue
            key=member.filename.replace('\\','/').removeprefix(root.name+'/')
            with z.open(member) as fp:
                h=hashlib.file_digest(fp,'sha256').hexdigest()
            state=('相同位置同内容' if current.get(key)==h else '已另存同内容' if new_group.get(h)
                   else '在旧库' if old_group.get(h) else '同名文件已变化' if current.get(key) else '早期包独有')
            rows.append([key,member.file_size,h,state,' | '.join(new_group.get(h,[])),current.get(key,'')])
    write_table('28-上次Notebook压缩包按内容去重.csv',['原包文件','字节','原SHA256','结论','补库中对应路径','补库同名项SHA256'],rows)
    print('前次压缩包',len(rows),Counter(x[3] for x in rows))
    return {x[2] for x in rows}
def normalized_name(s):
    return re.sub(r'[\s＿_()（）【】\[\]：:]+','',Path(s).stem).lower().replace('道德与法治','道法').replace('2626年广州','2026年广州')

def check_headers():
    import fitz
    from rapidocr_onnxruntime import RapidOCR
    import numpy as np
    fitz.TOOLS.mupdf_display_errors(False)
    source=table(1)
    groups=defaultdict(list)
    new_by_name=defaultdict(list)
    for r in source:
        if r['来源']=='旧':
            groups[r['SHA256']].append(r)
        else:
            new_by_name[normalized_name(r['路径'])].append(r)
    cache=audit/'试卷卷首局部识别.json'
    seen=json.loads(read(cache)) if cache.is_file() else {}
    ocr=None
    def top(r):
        nonlocal ocr
        h=r['SHA256']
        if h in seen:return seen[h]
        if not r['路径'].lower().endswith('.pdf'):return ''
        with fitz.open(path_of(r)) as pdf:
            p=pdf[0]
            txt=re.sub(r'\s','',p.get_text())[:210]
            if len(re.findall('[一-龥]',txt))<26:
                if ocr is None:ocr=RapidOCR()
                b=p.rect
                pix=p.get_pixmap(matrix=fitz.Matrix(1.8,1.8),clip=fitz.Rect(0,0,b.width,b.height*.35),alpha=False)
                found=ocr(np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3))[0]
                txt=''.join(item[1] for item in (found or []))[:140]
            # Keep only the title fragment; no scanned name or exam-number fields.
            clean=re.split('姓名|准考证|考生号|座位号|班级|学号',txt)[0]
            seen[h]=clean[:104]
            cache.write_text(json.dumps(seen,ensure_ascii=False,indent=1),encoding='utf-8')
            return seen[h]

    rows=[]
    for h,list_ in groups.items():
        if len(list_)==1:continue
        for r in list_:
            other=[x for x in new_by_name[normalized_name(r['路径'])] if x['SHA256']!=h]
            title=top(r)
            label='同题名另有异字节补件' if other else '按卷首核对后判断'
            if h.startswith('cc5ac46'):label='已补官方三份原件，见表27'
            if r['路径'].endswith('.txt'):label='文字同内容；见正文分表'
            if r['路径'].endswith('.mp4'):label='不同试题名共用同一视频，请核源页面'
            rows.append([h,len(list_),r['路径'],title,label,' | '.join(x['路径']for x in other),
                         ' | '.join(top(x)for x in other),' | '.join(x['SHA256']for x in other)])
    write_table('29-旧库同内容异名及补件对照.csv',['原SHA256','同内容文件数','旧文件','原件卷首（OCR需复核）','现状','补件路径','补件卷首（OCR需复核）','补件SHA256'],rows)
    print('旧库同内容组',len(set(r[0]for r in rows)),len(rows),Counter(x[4]for x in rows))
if __name__=='__main__':
    snapshot()
    check_headers()
