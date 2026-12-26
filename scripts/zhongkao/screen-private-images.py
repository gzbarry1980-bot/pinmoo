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

import importlib.util
import os,unicodedata
from concurrent.futures import ProcessPoolExecutor
spec=importlib.util.spec_from_file_location('exam_headers', Path(__file__).with_name('check-exam-headings.py'))
exam=importlib.util.module_from_spec(spec)
spec.loader.exec_module(exam)
np,cv2,fitz=exam.np,exam.cv2,exam.fitz
def local_path(val):
    source,rest=val.split('/',1)
    assert source in ('补','旧')
    return (root if source=='补' else old)/rest
def clean(t):
    return re.sub(r'\s','',unicodedata.normalize('NFKC',t))
def save(cache, data):
    work=cache.with_suffix('.inprogress')
    work.write_text(json.dumps(data,ensure_ascii=False,indent=1),encoding='utf-8')
    work.replace(cache)

# Local-only inspection. Record categories and counts, never OCR content, names or decoded QR values.
from PIL import Image, ImageOps
import math
signals={
'联系线索':r'(?:^|[^\d])(?:\+?86)?1[3-9]\d{9}(?:$|\D)|[a-z0-9_.+-]+@[a-z0-9_.-]+\.(?:cn|com|org|net)|微信号|手机号|家长电话|加微信|咨询电话|联系电话|联系方式|热线电话|QQ群|老师电话',
'证件及账号线索':r'\d{6}(?:19|20)\d\d[0-1]\d[0-3]\d\d{3}[\dx]|身份证|账号|考生号|准考证|学籍号|学生姓名|身份证件|验证码|密码',
'个人记录线索':r'同学.{0,7}(?:分|班)|总分.{0,5}[4-8]\d\d|录取通知书|成绩单|姓名|考生姓名|学号|座位号|分班名单|录取名单|家长[：:]|家长群|同学录|校讯通',
'分享限制提示':r'禁止外传|严禁(?:截屏|截图|转发|分享|外传)|不(?:得|可|要)外传|请勿(?:外传|转发|分享)|仅限内部|内部资料|会员专属|私密信息|禁止转载|禁止传播',
'二维码或链接字样':r'二维码|扫码|扫一扫|长按识别|http[s]?[:：]|www\.'}
def inspect_img(params,frame=0):
    h,path=params
    f=local_path(path)
    assert sha(f)==h
    with Image.open(f) as src:
        src.seek(frame)
        fmt=src.format
        w,h0=src.size
        animated=getattr(src,'n_frames',1)>1
        im=ImageOps.exif_transpose(src)
        rgba=im.convert('RGBA')
        pixel=hashlib.sha256(f'{rgba.width}x{rgba.height}:'.encode()+rgba.tobytes()).hexdigest()
        if rgba.getextrema()[3][0]!=255:
            layer=Image.new('RGB',rgba.size,'white')
            layer.paste(rgba,mask=rgba.getchannel('A'))
        else:layer=rgba.convert('RGB')
        del rgba
        w,h0=layer.size
        if min(w,h0)<12:return h,{'format':fmt,'pixel':pixel,'flags':['细长装饰候选'],'n':0,'tiles':0,'fail':0}
        # Break very large screenshots into overlapped tiles to keep small text readable.
        xs,ys=math.ceil(w/1480),math.ceil(h0/1620)
        tileCount=xs*ys
        found=set()
        if animated:found.add('动态图片仅查首帧')
        count=misses=0
        for x in range(xs):
            for y in range(ys):
                clip=(max(0,x*w//xs-50),max(0,y*h0//ys-36),min(w,(x+1)*w//xs+50),min(h0,(y+1)*h0//ys+36))
                tile=np.asarray(layer.crop(clip))
                if max(tile.shape[:2])>1340:tile=cv2.resize(tile,None,fx=1300/max(tile.shape[:2]),fy=1300/max(tile.shape[:2]),interpolation=cv2.INTER_AREA)
                if min(tile.shape[:2])<32:tile=cv2.copyMakeBorder(tile,20,20,20,20,cv2.BORDER_CONSTANT,value=(255,255,255))
                rgb=cv2.cvtColor(tile,cv2.COLOR_RGB2BGR)
                try:
                    qr=cv2.QRCodeDetector()
                    if qr.detect(rgb)[0]:found.add('疑似二维码')
                except cv2.error:found.add('二维码须目检')
                txt=clean(exam.recognize(rgb))
                count+=len(txt)
                if not txt:misses+=1
                for key,pat in signals.items():
                    if re.search(pat,txt,re.I):found.add(key)
        if not count:found.add('无可辨识文字')
        elif misses:found.add('部分图块无文字')
        return h,{'format':fmt,'pixel':pixel,'flags':sorted(found),'n':count,'tiles':tileCount,'fail':misses}

def prepare():
    rows=[r for r in table(1) if r['可读校验']=='像素可读']
    # Screening order only, not document order.
    files={}
    for r in sorted(rows,key=lambda r:(r['归类']=='本次同内容副本','群聊' not in r['路径'],'学校介绍' in r['路径'],int(r['字节']))):
        files.setdefault(r['SHA256'],r['来源']+'/'+r['路径'])
    cache=audit/'图像复核信号.json'
    result=json.loads(read(cache)) if cache.exists() else {}
    todo=[(h,p) for h,p in files.items() if h not in result]
    print('开始本地逐图筛查',len(todo),'总计',len(files),flush=True)
    if todo:
        with ProcessPoolExecutor(max_workers=2) as pool:
            for h,r in pool.map(inspect_img,todo):
                result[h]=r
                if len(result)%5==0:save(cache,result)
                if len(result)%60==0:print('图像复核',len(result),flush=True)
        save(cache,result)
    assert not (files.keys()-result.keys())
    matches=defaultdict(set)
    for h in files:matches[result[h]['pixel']].add(h)
    rows_out=[]
    chat_hashes={r['SHA256']for r in rows if '群聊' in r['路径']}
    for r in rows:
        h=r['SHA256']
        meta=result[h]
        flags=meta['flags']
        risk=any('线索' in x or '提示' in x or '二维码' in x or '动态' in x for x in flags)
        status='暂缓，先核隐私/授权' if risk or h in chat_hashes else '目检图像及原页' if flags else '未检出关键词，仍须目检'
        rows_out.append([status,r['来源']+'/'+r['路径'],h,r['页数或尺寸'],meta['format'],meta['n'],meta['tiles'],meta['fail'],'、'.join(flags),meta['pixel'],len(matches[meta['pixel']])])
    write_table('51-逐图隐私提示与同像素对照.csv',['复查','路径','SHA256','原尺寸','格式','识别字符含重叠','图块','无字块','仅列信号不存正文','像素SHA256','像素相同字节版本数'],rows_out)
    write_table('52-逐图内容待复核清单.csv',['复查','路径','SHA256','提示'],[[r[0],r[1],r[2],r[8]] for r in rows_out if r[1]==files[r[2]]])
    print('全量/唯一/像素唯一',len(rows),len(files),len(matches),Counter(t for h in files for t in result[h]['flags']),flush=True)
if __name__=='__main__':prepare()
