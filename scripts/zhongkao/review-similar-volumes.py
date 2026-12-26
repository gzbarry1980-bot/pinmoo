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
from contextlib import ExitStack
fitz.TOOLS.mupdf_display_warnings(False)
fitz.TOOLS.mupdf_display_errors(False)

def pdf_path(name):
    assert name.startswith(('补/','旧/'))
    return (root if name.startswith('补/') else old)/name[2:]

def evidence(page):
    if page is None:
        return None,0,0
    render=page.get_pixmap(matrix=fitz.Matrix(1.25,1.25),colorspace=fitz.csRGB,alpha=False,annots=True)
    annots=[a.type[1] for a in page.annots()]
    return (render.width,render.height,hashlib.sha256(render.samples_mv).hexdigest()),len(annots),annots.count('Ink')

def intervals(values):
    result=[]
    for n in values:
        if result and result[-1][-1]+1==n:result[-1].append(n)
        else:result.append([n])
    return '、'.join(str(v[0]) if len(v)==1 else f'{v[0]}–{v[-1]}' for v in result) or '无'

pairs,details=[],[]
seen={r['文件']:r for r in table(17)}
cache=json.loads(read(audit/'逐页指纹.json'))
for r in seen.values():
    if r['判定'] in {'旧档原卷','新卷候选'}:continue
    a,b=r['文件'],r['参照']
    assert sha(pdf_path(a))==r['SHA256'] and sha(pdf_path(b))==seen[b]['SHA256']
    match,diff,not_in_other,ref_only=[],[],[],[]
    annotations=[0]*4
    other_pages=defaultdict(list)
    for i,(key,_) in enumerate(cache[seen[b]['SHA256']]['pages'],1):other_pages[key].append(i)
    with fitz.open(pdf_path(a)) as doc,fitz.open(pdf_path(b)) as ref:
        for i in range(max(len(doc),len(ref))):
            lhs,ann,ink=evidence(doc[i] if i<len(doc) else None)
            rhs,ann2,ink2=evidence(ref[i] if i<len(ref) else None)
            if lhs is None:ref_only.append(i+1)
            elif rhs is None:not_in_other.append(i+1)
            elif lhs==rhs:match.append(i+1)
            else:diff.append(i+1)
            annotations=[n+v for n,v in zip(annotations,[ann,ink,ann2,ink2])]
            shifted=other_pages[cache[r['SHA256']]['pages'][i][0]] if lhs else []
            state='仅参照有此序号' if lhs is None else '仅本卷有此序号' if rhs is None else '同序彩色渲染一致' if lhs==rhs else '同序图像有差异'
            details.append([len(pairs)+1,i+1,state,ann,ink,ann2,ink2,intervals(shifted),lhs and lhs[2],rhs and rhs[2]])
        result='仅列同版候选，保留两份原件和出处' if len(match)==len(doc)==len(ref) else '保留两个版本'
        if annotations[1]!=annotations[3]:result+='；含不同数量的手写批注'
        pairs.append([len(pairs)+1,a,b,r['判定'],len(doc),len(ref),intervals(match),intervals(diff),intervals(not_in_other),intervals(ref_only),*annotations,result])
write_table('44-相近试卷彩色渲染与批注检查.csv',['编号','本卷','参照','初筛','本卷页','参照页','同序彩色相同页','同序差异页','仅本卷页序','仅参照页序','本卷注释','本卷手写','参照注释','参照手写','建议'],pairs)
write_table('45-逐页渲染与批注证据.csv',['对照编号','页序','90dpi彩色对照','本卷注释','本卷手写','参照注释','参照手写','灰度初筛对应参照页（可跨页）','本卷像素SHA256','参照像素SHA256'],details)
print(len(pairs),len(details),Counter(row[-1] for row in pairs))
