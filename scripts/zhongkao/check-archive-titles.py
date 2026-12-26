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

import unicodedata
previews=json.loads(read(audit/'试卷及实验卷首全量.json'))
subjects={r['路径']:r for r in table(37)}
copies={r['原SHA256']:r for r in table(29)}
names={r['旧文件']:r for r in table(29)}
rows=[]
def clean(t):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',t)).replace('—','-').replace('–','-').replace('至','-').replace('~','-')
def zones(t):
    found=re.findall(r'(越秀|荔湾|海珠|花都|从化|番禺|天河|白云|南沙|增城|黄埔)区',t)
    return set(found)
def grades(t):
    found=re.findall(r'([七八九789])(?:年级|上(?:学年|期中|期末|期初|第|[0-9]|月考)|下(?:期末|期中|期初|一模|二模|第|月考))',t)+re.findall(r'初([一二三123])',t)
    return {dict(zip('七八九一二三123','789789789')).get(c,c)for c in found}
def years(t):
    year=set()
    for m in re.finditer(r'(?:20)?(2[0-8])[-]+(?:20)?(2[0-9])(?:年|学年|七|八|九)',t):
        if int(m[2])==int(m[1])+1:year.update([m[1],m[2]])
    for m in re.finditer(r'20(2[0-9])(?:年|届|学年)',t):
        year.add(m[1])
        if '学年' in m[0] and '届' not in m[0]:year.add(str(int(m[1])+1))
    return year
def schools(t):
    codes={'执信':'执信','省实':'省实','广东实验中学':'省实','广雅':'广雅','广附':'广附','广州大学附属中学':'广附','华师附':'华附','华南师范大学附属':'华附','铁一':'铁一','真光':'真光','培正':'培正','广外':'广外','广东外语外贸大学附属':'广外','育才中学':'育才','广州中学':'广州中学','天河外国语':'天外','天省':'天省','仲元':'仲元','协和':'协和','南武':'南武'}
    found=set(v for k,v in codes.items()if k in t)
    for m in re.finditer(r'(?<![一二三四五六七八九十零百\d])第?([一二三四五六七八九十]+)中(?:学|[-—(]|[0-9]|本部|$)',t):
        found.add(m[1]+'中')
    return found
def label(d):
    return '/'.join(sorted(d))
def one(t):
    return [fn(t) for fn in [zones,grades,years,schools]]
keys=['区名','年级','年份','学校']
for r in table(32):
    path,h=r['路径'],r['SHA256']
    name=Path(path).stem
    title=previews[h]['首部']
    first=clean(title if isinstance(title,str) else ''.join(map(str,title)))[:110]
    if name.endswith('卷')and '考前' in name:first=first[:90]
    stored=one(clean(name))
    seen=one(first)
    reasons=[key+' '+label(u)+'→'+label(v) for key,u,v in zip(keys,stored,seen)if u and v and not (u&v)]
    rev=names.get(path[2:],{}) if path.startswith('旧/') else {}
    action=subjects.get(path,{}).get('处理依据','')
    if rev.get('补件SHA256') and not action:action='另有同名异内容补件，需核题名'
    if h.startswith('1d6260')and '番禺' not in name:action='区名不符，实际为番禺区卷，尚待原页补件'
    if h.startswith('e3ef072'):action='实为七下手写笔记，原同名补件另列'
    if h.startswith('850f') and '2024-2025' in name and not reasons:reasons.append('旧文件名2024—25，与卷首2023届不符')
    if path.startswith('补/') and name=='初三美术备考知识汇总':
        import fitz
        with fitz.open(root/path[2:]) as pdf:
            grades_found=set(re.findall('[七八九]年级[上下]册',''.join(p.get_text()for p in pdf)))
        assert len(grades_found)==6
        action='全卷汇总七至九年级上下六册，不将首章七上判断为错卷'
    if path.startswith('旧/')and '2024年越秀区美术知识复习题' in name:
        action='旧件为2022年复习卷；补件卷首未见2024年，需与原页核年'
    if r['判定']=='科目需核':reasons.append('见表37科目')
    rows.append([path,'；'.join(reasons),action, *[label(x) for pair in zip(stored,seen)for x in pair],len(first),h,rev.get('补件路径',''),rev.get('补件SHA256','')])
write_table('55-逐卷核对地区学校与学年线索.csv',['使用位置','需查看的差异','定位','标题区','卷首区','标题年级','卷首年级','标题年','卷首年','标题学校','卷首学校','首部有效字数上限110','SHA256','同名候选位置','同名候选SHA256'],rows)
print('全量',len(rows),'初筛差异',sum(bool(r[1]) for r in rows))
for r in rows:
    if r[1] and not '见表37' in r[1]:print(r[0][:1],Path(r[0]).stem[:28],r[1])
