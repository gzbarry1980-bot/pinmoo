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

# Local only. A PDF in Downloads is not necessarily a new post. Only copy
# independently inspected, known hash + title pairs, never arbitrary files.
import fitz, numpy as np, pypdfium2 as pdfium, cv2, shutil
fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)
P=Path
D=table(1)


relevant=re.compile('七[上下]|八[上下]|九[上下]|[七八九]年级|期末|期中|[一二三]模(?:试卷|考试|数学|历史|英语|道法|道德|语文|物理|化学)|中考.*(?:试|解析|试卷|真题)|开学测|会考|生物.*笔记|金属及其化合物的化学性质|酸的化学性质|初中.*(?:试题|试卷|练习|考试)|学年.*(?:试题|试卷|练习|考试)|越秀区.*(?:美术|复习)|广州市.*学.*题|广州.*(?:模拟卷|模考|月考)|广州.*普通高中|广州.*高中阶段|道法.*试卷|中考.*(?:知识点|真题|考试题)|[七八九].*试卷|学年度.*试题|广东.*学期.*卷|老胡侃升学')
files=[p for p in P('F:/下载').rglob('*') if p.suffix.lower() in ('.pdf','.xlsx','.pptx','.mp4','.zip','.rar','.doc','.docx','.m4v','.mov','.7z','.xls') and relevant.search(p.name) and not re.search('简历|申请书|自述|AI|评估|表格|履历|作品集|个人信息|商业|合同|发票|助教|打印|花名册|学校名单|名单|报名表|报名信息|体检|发言|周报|家长会|证件|奖状|证书|博仔|原图直放|通版|申请资料|火华课件|测评报告|手册|品牌|工作清单',p.name) and p.is_file()]

details={
'a9f42048ae054b6bf9b71bc50a11db6aa8895967402d7a8937b29b778b9751ec':('广外-化学25-26九上期中试卷与解析.pdf','化学',9,'试卷8页、答案1页。答案标2025—2026，校名仅取自原文件名。PDF 结构警告，另用 PDFium 整卷复读。'),
'93d9c97bfa81720f74385b31bc7fdc5cd075e19f20a47c8f1946053518154ea4':('道法--执信（2024-2025学年九上期中）（含解析）.pdf','道德与法治',28,'执信中学 2024—2025 学年九上期中，含解析，校名、学年和学科与卷首相符。')}
db={r['SHA256']for r in D}
packs={r['SHA256']for r in table(5)}|{r['原SHA256']for r in table(28)}
fs=[(p,sha(p))for p in files]
print('education download candidates / distinct / archived / nonmatching',len(fs),len(set(h for p,h in fs)),sum(h in db for p,h in fs),sum(h not in db for p,h in fs))
todo={h:p for p,h in fs if h in details and details[h][0]==p.name and h not in (db|packs)}
assert len(todo)==2
def render(doc,i,scale):
    pg=doc[i]
    try:
        bitmap=pg.render(scale=scale,grayscale=True)
        a=bitmap.to_numpy().squeeze().copy()
        bitmap.close()
        return a
    finally:pg.close()
def digest(a):return hashlib.sha256(a.tobytes()).hexdigest()
def pattern(a):
    return cv2.resize(a,(32,44),interpolation=cv2.INTER_AREA).astype(float)
def stat_of(a):
    return round(float((a<225).mean()*100),4)
target={}
for h,p in todo.items():
    with fitz.open(p)as doc:
        assert '老胡侃升学' in ''.join(page.get_text() for page in doc)
    with pdfium.PdfDocument(p)as doc:
        assert len(doc)==details[h][2]
        target[h]=[render(doc,i,0.45) for i in range(len(doc))]
print('targets',len(target),flush=True)

similar=defaultdict(list)
seen=set()
exact=defaultdict(set)
probe={len(v) for v in target.values()}
for r in D:
    if r['SHA256'] in seen or not r['路径'].lower().endswith('.pdf'):continue
    seen.add(r['SHA256'])
    p=path_of(r)
    with pdfium.PdfDocument(p) as doc:
        first=render(doc,0,0.45)
        for h in target:
            distance=np.abs(pattern(first)-pattern(target[h][0])).mean()
            similar[h].append((float(distance),r['来源']+'/'+r['路径'],len(doc)))
        if len(doc) in probe:
            for i in range(len(doc)):
                a=render(doc,i,0.45) if i else first
                exact[digest(a)].add(r['SHA256'])
print('unique PDFs', len(seen),flush=True)
rows=[]
pages=[]
for h,f in sorted(todo.items()):
    name,subject,n,note=details[h]
    with pdfium.PdfDocument(f)as doc:
        for i,a in enumerate(target[h]):
            big=render(doc,i,1.2)
            assert stat_of(big)>0.2
            pages.append([name,i+1,stat_of(big),digest(big),len(exact[digest(a)])])
    match,path,length=min(similar[h])
    same=sum(bool(exact[digest(a)])for a in target[h])
    assert same<n
    dest=audit/'回查定位原件'/'九上期中'/subject/name
    dest.parent.mkdir(parents=True,exist_ok=True)
    if not dest.exists():shutil.copy2(f,dest)
    assert sha(dest)==h
    print(subject,'same page matches',same,'nearest opening page',round(match,3),path,length)
    rows.append([subject,name,n,h,str(dest.relative_to(audit).as_posix()),same,round(match,3),path,note,'原先已下载，新旧两库、旧包与已核压缩包成员无相同字节。非本轮新发布，暂不计入更新包。'])
write_table('85-从下载目录找回的会员原件.csv',['科目','原名','页数','SHA256','独立副本位置','同页数卷同像素页','卷首页像素差','首部近似参考非同卷','核对','状态'],rows)
write_table('86-找回会员卷逐页复读.csv',['原名','页','灰度低于225占比（%）','复读灰度SHA256','同页数库匹配个数'],pages)
