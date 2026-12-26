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

# Compare old VISIBLE titles with actual assets. Never assume that a group
# containing a single subject represents a whole course or a current edition.
d=table(1)
index={r['来源']+'/'+r['路径']:r for r in d}
byfile=defaultdict(list)
for r in table(31):byfile[r['组别']].append(r['路径'])
bygroup=defaultdict(list)
for r in table(40):bygroup[r['资料组']].append(r['本地路径'])
review={r['核对对象']:r for r in table(41)}
conflicts={r['路径']:r['处理依据'] for r in table(37)}
def files(expr,extra=lambda x:True):
    return [name for name in index if re.search(expr,Path(name).name) and extra(name)]
def exam(name):
    return (name.startswith('补/试卷') or name.startswith('旧/05_')) and name.endswith(('.pdf','.mp4','.zip'))
def group(n):
    return bygroup[n]
def check(i,title,j):
    if i in (9,10):
        k={'南武岭南画派':'南武岭南画派','九十七中（本部）':'九十七中本部','九十七中（江南新苑校区）':'九十七中江南新苑','四十一中':'四十一中','真光（汾水校区）':'真光汾水'}[title]
        r=review[k]
        return [r['本地依据']],r['类别']+'，对照表 41；不当作已完整校对'
    if i==15:
        k=next((n for n in ['真光','铁一','执信','省实','二中','广雅','广附','各区'] if n in title),None)
        if k=='各区':return byfile['2026广州二模·区卷'],'区卷明细见表 31'
        return files('25-26.*'+k+'.*二模',exam),'按学校和学年查找；未合并其他学校或年份'
    if i==16:
        return [
          (group('2026中考真题'),'表 39、40 对照'),
          (group('2025中考真题'),'表 39、40 对照'),
          (group('四年中考真题与解析'),'合卷和分科卷分别保留'),
          ([n for n in index if '2025全科模拟卷_' in n and exam(n)],'合卷拆分，须对照来源发放的科目及答案'),
          (files('禁毒',exam),'题库'),
          (files('化学实验.*试题',exam),'三个旧视频实为同一段试题二；试题一已补，三和四仍须重新取原件'),
          (files('一模.*压轴题',exam),'只按文件名核对')
        ][j]
    if i==17:
        if j==0:return group('2026广州一模'),'表 39、40 对照'
        return group('2024一模·'+title[5:7]),'表 39、40 对照'
    if i==18:
        regex=['2025-2026.*九上期末','越秀.*24-25.*九上期末','海珠.*24-25.*九上期末','天河.*24-25.*九上期末','2023-2024.*九上期末','2022-2023.*九上期末','九年级（上）期末数学','九年级（上）期末物理'][j]
        return files(regex,exam),'可能只有单区或个别科目；年级和时间以卷首为准'
    if i in (19,20):
        grade='八' if i==19 else '七'
        if j in (0,1):return files('2025-2026.*'+grade+('下' if not j else '上')+'期末',exam),'区卷为候选；需逐科核对'
        return files('^'+title[:2]+'.*25-26.*'+grade+'上期中',exam),'不以 26–27 新学年的试卷替代 25–26 旧学年'

    if i==21:
        regex=['2025年.*广大附中大联盟.*一模','2025年.*广[大]?附.*二模','25-26.*广附.*九上.*(?<![0-9])1月','25-26.*广附.*八上.*(?<![0-9])1月','广附.*九上期中','广附.*八上期中','广附.*七上期中','广附.*九年级.*期[中末]'][j]
        return files(regex,exam),'不把 26–27 年 11 月大联盟、25–26 九下二模错配到该题'
    if i==22:
        regex=['2024-2025.*九下开学','七年级.*开学摸底.*2024-2025','^二中.*开学测','^铁一.*开学测','^执信.*开学测'][j]
        return files(regex,exam),'未标校名的其他开学试卷不能替代'
    if i==23:
        return group(['华附奥班',None,None,'鹭翔杯','自招题目2019–2024','热门高中自招题目','省实自招试题','物理自招复习'][j]),'参考表 39、40 关联；非正式考试题证明'
    if i==24:
        return [p for p in group(['生物会考','地理会考','生地会考知识点','信息学考','美术','音乐'][j]) if '软件安装' not in p],'排除软件；压缩包路径按文件记录'
    if i==25:
        if j==1:return group('体育考试实施意见'),'政策文件以表 27 官方原件为准'
        return files('2026.*名额分配结果.*pdf')+group('2026名额分配最低控制线'),'有附件候选，仍需核正文'
    if i==30:return files(['2025.*招生报考指南.*pdf','2026.*模拟表.*pdf','2026.*报考指南.*pdf'][j]),'已按年份区分指南和模拟表，版本差异另见表 20–22'
    if i==33:
        if j==3:return group('2022–2025名额分配与控制线')+files('2025.*名额分配结果.*pdf'),'包含跨期复用版本，按表 44 核对'
        if j==4:return files('202[45].*名额分配.*pdf'),'名额计划和实际录取不是同项，不可互代'
        if j==5:return files('202[45].*报考指南.*pdf'),'指南按年单独记录'
        if j==6:return group('2026名额分配最低控制线'),'图片仅作历史版本候选'
    if i==34:return files('2025.*模拟表.*pdf'),'按年份核对'
    raise ValueError(title)

count=Counter()
rows=[]
details=[]
for num,r in enumerate(table(34),1):
    i=int(r['编号'])
    j=count[i]
    count[i]+=1
    if r['旧档路径']:continue
    refs,memo=check(i,r['标题'],j)
    refs=list(dict.fromkeys(refs))
    flags=[]
    for ref in refs:
        f=index.get(ref)
        if not f:raise ValueError(ref)
        state=conflicts.get(ref,'')
        if state:flags.append(state)
        details.append([num,r['标题'],ref,state,f['SHA256'],f['归类']])
    if flags:memo+='；'+('有科目冲突待核' if any('需回' in x for x in flags) else '有异名/重复或另有补件，见表 37')
    state='未定位相符单件，需回访' if not refs else '候选有错卷待核' if any('需回' in x for x in flags) else '待补正文' if '未完标记' in memo else '有本地实物候选'
    rows.append([num,r['子栏'],r['标题'],r['页面日期'],state,sum(p.startswith('旧/') for p in refs),sum(p.startswith('补/') for p in refs),len({index[x]['SHA256'] for x in refs}),memo])
assert len(rows)==87
write_table('46-无同名文本的历史标题回查.csv',['表34序号','旧子栏','标题','页面日期','证据','旧件','补件','候选不同字节','注意'],rows)
write_table('47-历史标题关联文件明细.csv',['表34序号','标题','实物路径','科目复核','SHA256','归类'],details)
print(len(rows),len(details),Counter(x[4] for x in rows))
print([x[2][:18] for x in rows if not x[7]])
