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

import importlib.util,os
from concurrent.futures import ProcessPoolExecutor
spec=importlib.util.spec_from_file_location('scan',Path(__file__).with_name('screen-private-images.py'))
scan=importlib.util.module_from_spec(spec)
spec.loader.exec_module(scan)
fitz,cv,np=scan.fitz,scan.cv2,scan.np
def render_one(t):
    digest,relative,expected=t
    path=audit/relative
    assert sha(path)==digest
    result=[]
    fitz.TOOLS.mupdf_display_warnings(False)
    fitz.TOOLS.mupdf_display_errors(False)
    with fitz.open(path)as doc:
        for i,page in enumerate(doc,1):
            size=len(re.sub(r'\s+','',page.get_text()))
            if size>=50:continue
            pix=page.get_pixmap(matrix=fitz.Matrix(1400/max(page.rect.width,page.rect.height),1400/max(page.rect.width,page.rect.height)),alpha=False)
            rgb=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3)
            bgr=cv.cvtColor(rgb,cv.COLOR_RGB2BGR)
            label=set()
            try:
                if cv.QRCodeDetector().detect(bgr)[0]:label.add('疑似二维码')
            except cv.error:label.add('二维码须目检')
            text=scan.clean(scan.exam.recognize(bgr))
            for name,rx in scan.signals.items():
                if re.search(rx,text,re.I):label.add(name)
            if len(text)<30:label.add('识别文字少于30字')
            result.append([i,size,len(text),'、'.join(sorted(label))])
    assert len(result)==expected
    return digest,result

def run():
    cache=audit/'分类补件低文字页信号.json'
    data=json.loads(read(cache)) if cache.exists() else {}
    jobs=[(r['SHA256'],r['独立副本位置'],int(r['低字数页数']))for r in table(74)if int(r['低字数页数'])]
    print('补件低文字页',len(jobs),'件',sum(j[2]for j in jobs),'页',flush=True)
    with ProcessPoolExecutor(max_workers=2)as pool:
        for h,result in pool.map(render_one,[j for j in sorted(jobs,key=lambda t:t[2])if j[0]not in data]):
            data[h]=result
            scan.save(cache,data)
            if len(data)%10==0:print('已检查',len(data),sum(len(t)for t in data.values()),flush=True)
    out=[]
    for h,p,num in jobs:
        assert len(data[h])==num
        for rec in data[h]:out.append([p,*rec,h])
    write_table('75-分类补件低文字页逐页复查.csv',['文件位置','页码','原文字数','图像识别字符数','复查信号','SHA256'],out)
    print('全部复查页',len(out),Counter(k for t in out for k in t[4].split('、') if k))
if __name__=='__main__':run()
