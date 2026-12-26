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
import shutil
from concurrent.futures import ProcessPoolExecutor
work=Path(__file__).resolve().parents[2]
source=work/'tmp/zhongkao-official'
target=audit/'官方原件对照'
def inspect(entry):
    file,meta=entry
    assert sha(file)==meta['sha256']
    year=meta['year']
    sub=target/str(year)
    sub.mkdir(exist_ok=True,parents=True)
    out=sub/(str(year)+('年第二批名额分配录取分数' if 'allocations' in file.name else '年广州高中阶段招生报考指南')+'.pdf')
    if out.exists():
        assert sha(out)==meta['sha256'],out.name
    else:
        with file.open('rb') as f,out.open('xb') as g:
            shutil.copyfileobj(f,g)
    assert sha(out)==meta['sha256']
    with fitz.open(out) as pdf:
        fitz.TOOLS.mupdf_display_errors(False)
        fitz.TOOLS.mupdf_display_warnings(False)
        fingerprints=[]
        for p in pdf:
            gray=p.get_pixmap(matrix=fitz.Matrix(.55,.55),colorspace=fitz.csGRAY,alpha=False)
            txt=re.sub(r'\s+','',p.get_text())
            fingerprints.append([hashlib.sha256(gray.samples).hexdigest(),hashlib.sha256(txt.encode()).hexdigest() if len(txt)>70 else ''])
        return out.relative_to(audit).as_posix(),meta,fingerprints
def run():
    entries=[]
    srcs=json.loads(read(work/'guangzhou-zhongkao/data/sources.json'))
    for y in range(2021,2027):
        for name,id_ in [('allocations','batch-2-pdf'),('official-guide','school-directory-pdf')]:
            entries.append((source/f'{y}-{name}.pdf',next(s for s in srcs if s['id']==f'official-{y}-{id_}')))
    target.mkdir(exist_ok=True)
    inventory=table(1)
    cache=json.loads(read(audit/'逐页指纹.json'))
    known={r['SHA256']:r['同内容首选位置'] for r in inventory if r['路径'].lower().endswith('.pdf')}
    rows=[]
    with ProcessPoolExecutor(max_workers=3) as pool:
        for file,meta,pages in pool.map(inspect,entries):
            label='本地无逐页相同版本'
            highest=(0,0,0,'')
            visual=Counter(v for v,t in pages)
            text=Counter(t for v,t in pages if t)
            for h,k in known.items():
                old_pages=cache[h]['pages']
                vc=sum((visual&Counter(x[0] for x in old_pages)).values())
                tc=sum((text&Counter(x[1] for x in old_pages if x[1])).values())
                if meta['sha256']==h:
                    label='字节完全相同'
                    highest=(vc,vc,tc,k)
                    break
                if len(old_pages)==len(pages) and [x[0] for x in old_pages]==[x[0] for x in pages]:
                    highest=(vc,vc,tc,k)
                    label='逐页渲染一致，文件不同'
                    break
                if max(vc,tc)>highest[0]:
                    highest=(max(vc,tc),vc,tc,k)
            if '本地无' in label and highest[0]>=.9*len(pages):
                label='高度重合，版本待辨'
            rows.append([meta['year'],file,len(pages),label,highest[-1],highest[1],highest[2],meta['url'],meta['sha256'],meta['fetchedAt']])
            print(file,len(pages),label,highest[1:3],flush=True)
    write_table('20-官方原件和现存版本对应.csv',['年','校验目录下的公开原件','页数','查重','最相似的原有版本','同渲染页','同文字页','招考办','SHA256','官方源台账抓取时间'],rows)
if __name__=='__main__':
    run()
