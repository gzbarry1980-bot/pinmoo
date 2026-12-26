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

log=read(root/'核对进度.md').splitlines()
rows=table(1)
exams=[r for r in rows if r['路径'].startswith(('05_', '试卷')) and path_of(r).suffix.lower() in {'.pdf','.mp4'}]
districts='荔湾 越秀 海珠 白云 天河 黄埔 增城 南沙 从化 花都 番禺'.split()
subjects='语文 数学 英语 道法 历史 物理 化学'.split()
def group(s,direct=False):
    return [r for r in exams if s in r['路径'] and (not direct or len(Path(r['路径']).parts)==3)]
def dist(name):return next((k for k in districts if k+'区' in name),'')
def subject(text):
    text=re.sub('道德与法[制治]|道德与|政治','道法',text)
    return next((k for k in subjects+['生物','地理','音乐','美术','信息技术','体育'] if k in text),'')
def unique(rs):return list({r['SHA256']:r for r in rs}.values())
def byfilename(r):return Path(r['路径']).stem
def key(r):return r['来源']+'/'+r['路径']
def select(parts,criteria):
    selected=[r for r in parts if criteria(r)]
    assert len(selected)==1, (len(selected),[r['路径'] for r in selected])
    return selected[0]
checks=[]
matches=[]
def record(name,expected,ls,fromwhere,notes=''):
    unique_files=unique(ls)
    assert len(unique_files)==expected,(name,len(unique_files),expected)
    assert all(int(r['页数或尺寸'])>0 for r in ls)
    counts=Counter(r['来源'] for r in ls)
    subs=Counter(subject(byfilename(r)) or ('物理（原名物流）' if '物流' in byfilename(r) else '其他') for r in ls)
    checks.append([name,fromwhere,expected,len(unique_files),counts['旧'],counts['补'],sum(int(r['页数或尺寸']) for r in ls),'、'.join(k+str(v) for k,v in sorted(subs.items())),notes])
    for r in ls:
        matches.append([name,subject(byfilename(r)),key(r),r['SHA256'],r['页数或尺寸'],fromwhere,notes])

# Combine the seven confirmed originals with distinct replacements; do not trust a colliding filename.
old24=group('广州中考一模试卷/2024')
old_by_dist={'增城':'历史','白云':'物理','南沙':'道法','番禺':'道法','海珠':'道法','黄埔':'历史','越秀':'化学'}
for n,line in enumerate(log[352:362],353):
    region=dist(line)
    count=int(re.search('一模(\\d+)份',line)[1])
    ls=[r for r in group('2024一模_') if dist(r['路径'])==region]
    if region in old_by_dist:
        ls.append(select(old24,lambda r:dist(r['路径'])==region and subject(r['路径'])==old_by_dist[region]))
    missing=set(subjects)-{subject(byfilename(r)) for r in ls}
    record('2024一模·'+region,count,ls,'核对进度第%d行'%n,('海珠数学原卷、解析分开。' if count==8 else '')+('此组未识别到：'+'、'.join(sorted(missing))+'；须核来源是否提供。' if missing else ''))

for year in range(2021,2025):
    ls=[r for r in group('2021-2024单科') if str(year) in byfilename(r)]
    record(str(year)+'真题解析',7,ls,'单科解析目录','不与跨年合卷简单计为不同试题')
    assert {subject(byfilename(r)) for r in ls}==set(subjects)
for prefix,n in [('2025中考真题',15),('2026中考真题',8),('2025白云一模',14),('2025各区一模_语',68),('2025各区一模_道',72)]:
    ls=group(prefix)
    record(Path(ls[0]['路径']).parts[1],n,ls,'补档现存路径；不等于已穷尽官方真题','同卷原卷、答案和解析是不同附件；2026物理原卷与旧档相同' if n==8 else '按附件计数')
ls=group('2026一模_')+[select(group('广州中考一模试卷/2026'),lambda r:'语文'in r['路径'])]
record('2026广州一模',12,ls,'核对进度第350行','旧档3个同字节文件只采语文；物理卷文件名2626照录')
ls=group('2026二模_',True)
old26=group('广州中考二模试卷/')
for kw in ('二中九下二模化学试卷（含答案）','省实九下二模物理','广雅九下二模历史','执信九下二模英语','铁一九下二模英语','真光九下二模数学'):
    ls.append(select(old26,lambda r:kw in r['路径']))
record('2026广州二模·学校卷候选',20,ls,'核对进度第352行；7期含区卷压缩包；非原附件逐个命名回执','旧档按组及卷首取6件，执信旧文件名与内容不符，须回源确认；广附另列待核。')
matches[-3][1]='化学（卷首；待核）'
ls=group('2026二模_旧档补漏/各区二模_解压核对/')+[select(old26,lambda r:'海珠区' in r['路径'])]
record('2026广州二模·区卷',25,ls,'核对进度第692行，表05','海珠语文与原压缩包相同；不再重复存一份')
assert {r['SHA256'] for r in ls}=={r['SHA256'] for r in table(5) if '2025-2026学年广州各区二模试卷/' in r['包内路径']}
write_table('30-按试卷组复核.csv',['组别','依据','对照份数','独立文件数','来自旧档','来自补档','页数','文件名科目分布','注意'],checks)
write_table('31-逐组对照路径.csv',['组别','科目','路径','SHA256','页数','依据','注意'],matches)
print('试卷组/文件/页',len(checks),len(matches),sum(int(r[4]) for r in matches))

heads=json.loads(read(audit/'试卷及实验卷首全量.json'))
manual={'134624a264':'广州市第二中学 2025学年第二学期第三阶段学情反馈 初三年级 物理科目 试卷（满分100分）',
        '0fd9e4092c':'2022年广东省广州市中考物理试卷 参考答案与试题解析'}
heading_rows=[]
for r in exams:
    h=r['SHA256']
    item=heads[h]
    stem=byfilename(r)
    if '秒数' in item:
        text=''.join(item['首部'])
        t=re.search('试题([一二三四])[:：]',text)
        assert t
        actual='试题'+t[1]
        expected=re.search('试题[一二三四]',stem)[0]
        kind='视频片头'
        title=actual+('：粗盐中难溶性杂质的去除' if actual=='试题一' else '：二氧化碳的实验室制取与性质')
    else:
        title=manual.get(h[:10],item['首部'])
        assert title,(stem,h[:10])
        kind='原页直接查看' if h[:10] in manual else item['方法']
        expected=subject(stem)
        actual=subject(title)
    comment='首部未确认科目' if not actual else '文件名未明确科目' if not expected else '科目可对应' if actual==expected else '科目需核'
    if '物流试卷' in stem:comment='文件名为物流，卷首为物理'
    heading_rows.append([comment,expected,actual,key(r),h,kind])
write_table('32-试卷及实验科目核对.csv',['判定','文件名科目','首部科目候选','路径','SHA256','核查方式'],heading_rows)
print('首部',Counter(r[0] for r in heading_rows))
def short(x):
    return re.sub('[^0-9A-Za-z一-龥]','',x).lower()
old_text=[r for r in rows if r['来源']=='旧' and r['路径'].endswith('.txt') and not r['路径'].startswith('03_')]
def title(r):return short(re.split('图文|视频|音频',byfilename(r))[0])
def matches(title_str,rs=old_text):
    k=short(title_str)
    return [r for r in rs if len(k)>1 and (title(r)==k or (len(k)>=7 and len(title(r))>=7 and (title(r).startswith(k) or k.startswith(title(r)))))]
def paths(rs):return '；'.join(key(r) for r in rs)
def parse_snapshot(t):
    m=re.search('已更新([0-9]+)期',t)
    shown=re.findall(r'(.+?)\s+(?:图文|视频|音频|直播)\s+(20\d\d\.\d\d\.\d\d)(?:\s*\|\s*已学[\d.]+%)?',t.partition('课程互动')[-1])
    return int(m[1]) if m else 0,[(k.strip(),dt) for k,dt in shown]
catalog=[]
titles=[]
for index,raw in enumerate(json.loads(read(old/'_resources.json')),1):
    # Only historical directory labels visible on the saved page, not session metadata.
    entry,sub=raw['entry'],raw['sub'].strip()
    count,shown=parse_snapshot(raw['pageText'])
    same=0
    for name,dt in shown:
        rs=matches(name)
        if rs:same+=1
        titles.append([index,entry,sub,dt,name,paths(rs),'旧档同题候选' if rs else '未直接命中同名文本；附件、补档或新版另核'])
    catalog.append([index,entry,sub,count,len(shown),max(0,count-len(shown)),same])
write_table('33-旧目录可见范围.csv',['编号','分类','子栏','历史页面标示期数','可识别标题','快照未展开或未识别','旧档同名文本候选数'],catalog)
write_table('34-旧目录逐个标题.csv',['编号','分类','子栏','页面日期','标题','旧档路径','状态'],titles)
print('目录快照',len(catalog),sum(r[3] for r in catalog),len(titles),sum(r[6] for r in catalog))

notes=[]
for r in table(24):
    if '仅找到摘要' not in r['正文依据']:continue
    name=Path(r['摘记']).stem
    if '每日一校' in r['摘记']:
        cand=[u for u in old_text if '每日一校汇总' in u['路径'] and short(name) in title(u)]
    else:cand=matches(name)
    notes.append([r['页面标识'],r['摘记'],paths(cand),'、'.join(str(len(read(path_of(x)))) for x in cand),'同题旧文本候选，未确认为同版原文' if cand else '只有摘记，需回原页确认',r['会员页（需登录）']])
write_table('35-摘要回查旧档.csv',['图文编号','本次摘记','旧档同题候选','字符数','结论','会员页'],notes)
print('摘要回查',len(notes),sum(bool(i[2]) for i in notes))
alias={'自主招生与QY的区别':'自主招生与QY区别_旧档补图','广州民办高中地址':'2025民办高中收费',
    '招报数据对比':'2017-2024招报图','体育艺术类特长生布局':'2025体艺特长','广州公办普高第四批':'第四批公办图表',
    '公费班录取分数':'公费班梯度图表','前九所近年招生学位':'前九所学位变化','广州民办普高':'民办录取分数',
    '分数段统计表':'历史分数段图表','广州公办普高第三批':'第三批公办户籍图表'}
short_text=[]
for r in old_text:
    if int(r['字节'])>=600:continue
    folder=next((folder for word,folder in alias.items() if word in byfilename(r)),None)
    its=[x for x in rows if x['来源']=='补' and Path(x['路径']).parent.name==folder and path_of(x).suffix.lower() in {'.png','.jpg','.jpeg'}]
    if folder:assert its,folder
    short_text.append([key(r),r['字节'],len(its),paths(its),'已定位相关补图，需核原文图序' if its else '未确认同页图，需回原页' if '广州中考科普-' in byfilename(r) else '短释义；不能仅凭长度判断是否有漏图'])
write_table('36-旧短文本与补图.csv',['旧档','字节','相关图数','补图路径','状态'],short_text)
print('旧短文',len(short_text),sum(bool(i[2]) for i in short_text))

def namekey(s):
    return short(Path(s).stem.replace('道德与法治','道法').replace('越秀执信','执信'))
byname=defaultdict(list)
for r in heading_rows:
    if r[3].startswith('补/'):byname[namekey(r[3])].append(r)
corrected=[]
for kind,expect,actual,orig,h,method in heading_rows:
    if kind not in {'科目需核','文件名为物流，卷首为物理'}:continue
    candidates=[r for r in byname[namekey(orig)] if r[4]!=h and r[2]==expect]
    conclusion='需回原页补核，未在补档找到对应单件'
    if candidates:conclusion='已有同名不同内容补件，卷首科目对应'
    if h.startswith('dea51c'):
        conclusion='合卷含物理：第7页起为2023学年物理题，第54页起为物理解答，不另算缺件'
    if h.startswith('c18238'):
        conclusion='页眉疑误，原物理包一致，正文含内能36次、机械能6次，按物理保留并提示'
    if h.startswith('134624a264'):
        conclusion='平台名写物流，原页为物理；按物理归类'
    corrected.append([conclusion,orig,expect,actual,'；'.join(c[3] for c in candidates),h,'；'.join(c[4] for c in candidates)])
write_table('37-科目冲突与补件定位.csv',['处理依据','路径','名义科目','首部科目','同题补件位置','原SHA256','补件SHA256'],corrected)
print('冲突核对',Counter(x[0].split('，')[0] for x in corrected))
