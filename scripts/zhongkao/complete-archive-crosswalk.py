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

from urllib.parse import urlsplit
from unicodedata import normalize
# Revisit the 9/3 manual ledger. Never infer a successful original download
# from a topic string, video listing or matching subject.
inventory=table(1)
files={r['来源']+'/'+r['路径']:r for r in inventory}
ledger=read(old/'新链接核对清单_2026-09-03.txt').splitlines()
oldTexts={p:normalize('NFKC',re.sub(r'\s+','',read(path_of(r)))) for p,r in files.items()
          if p.startswith(('旧/02_','旧/08_','补/群聊热点/','补/其他数据/','补/签约信息/')) and p.endswith(('.txt','.md'))}
topics=[
  (60,'清湾、七中、十六中','清湾.{1,23}七中.{1,18}(?:16|十六)中'),
  (61,'录取分数金字塔','金字塔'),
  (62,'梯度保护','梯度保护'),
  (63,'723分第二志愿广外','723.{1,18}广外'),
  (64,'中考分数对标高考','对标.{0,6}高考'),
  (65,'真光次重点班','真光.{0,6}次重点班'),
  (66,'培正中大班','培正.{0,9}中大班'),
  (67,'拿票看一模','拿票.{0,7}一模'),
  (68,'27届的重要时间节点','27届.{0,12}时间节点'),
  (69,'民办高中','民办高中'),
  (50,'执信2+4选拔','执信.{0,3}2[+＋]4'),
  (53,'华附省招活动','华附.{0,12}省招.{0,6}活动'),
]
topicRows=[]
topicMatches=[]
for line,title,pattern in topics:
    hits=[(p,rx)for p,t in oldTexts.items() if(rx:=re.search(pattern,t))]
    hits.sort(key=lambda x: (x[0].startswith('补'),x[1].start(),len(x[0])))
    for p,rx in hits:
        topicMatches.append([line,title,p,files[p]['SHA256'],rx.start()+1,len(oldTexts[p])])
    topicRows.append([line,title,len(hits),len({files[p]['SHA256']for p,_ in hits}),
                      hits[0][0]if hits else '', '仅同题文本证据，需核上下文及版本'if hits else '未定位相符正文，需回访'])
assert all('·' in ledger[x-1] for x,_,_ in topics[:10])
write_table('56-旧热点及选拔清单按正文回查.csv',['旧清单行','主题','文本候选','不同字节','首选本地对照','证据'],topicRows)
write_table('57-旧热点与选拔正文候选.csv',['旧清单行','主题','位置','SHA256','去空白后线索起点','去空白后总长'],topicMatches)
groups=[]
shows=[]
seen={}
for p,r in files.items():
    if not p.startswith('旧/03_'):continue
    title=Path(p).parts[2]
    body=read(path_of(r))
    link=re.search(r'https://khs1y\.xetslk\.com/(?:sl|s)/[a-zA-Z0-9]+',body)
    assert link
    listed=re.search(r'列表/回放 \((\d+)\)',body)
    if listed:
        total=int(listed[1])
        items=re.findall(r'(?m)^\d+\.\s*(.*?)\n(?:直播|视频) (\d{4}\.\d\d\.\d\d)',body)
        assert items and len(items)<=total
    else:
        m=re.search(r'^- (.*?)\s+\|\s+直播时间:(\d{4}-\d\d-\d\d)',body)
        total=1
        items=[(m[1],m[2])]
    groups.append([title,total,len(items),total-len(items),p,link[0],'仅索引，不是视频；不同索引可能重复'])
    for item,date in items:
        date=date.replace('.','-')
        item=item.strip()
        # Two short labels omit the expanded subtitle. Mark candidate only.
        short=re.sub('（省实二中六中铁一广外广雅执信广附）','',item)
        key=(date,short[:11])
        ref=seen.setdefault(key,len(shows)+1)
        shows.append([len(shows)+1,title,date,item,ref if ref!=len(shows)+1 else '',p,link[0]])
write_table('58-旧回放索引实际覆盖.csv',['栏目','原索引标示期数','可见标题','未列标题','旧索引','观看入口（需登录）','说明'],groups)
write_table('59-回放标题按日期核重.csv',['序号','栏目','日期','标题','同日同题候选序号','旧索引','观看入口（需登录）'],shows)

captures=root.parent/'member-schools-20261014'/'captured'
views={r['页面标识']:r for r in table(24)}
matching=defaultdict(list)
for r in table(40):matching[r['页面标识']].append(['下载件或图表',r['本地路径']])
for r in table(35):
    if r['旧档同题候选']:matching[r['图文编号']].append(['同题非同版',r['旧档同题候选']])
for r in table(36):
    for p in re.split(r'；| \| ',r['补图路径']):
        if p:matching[r['旧档']].append(['补图',p])
for key,r in views.items():
    for k in ['命中正文','正文候选','历史原件','摘记','附件或图注']:
        for item in r[k].split(' | '):
            if item:matching[key].append([k,item])
tasks=[]
evidence=[]
for i,r in enumerate(table(41),1):
    p=r['本地依据']
    url=r['会员页或栏目（需登录）']
    key=urlsplit(url).path.split('/')[-1]
    if key in views:
        links=matching[key]
    else:
        links=[['旧档核对对象',p],*matching[p]]
    unique={}
    for kind,file in links:
        if file in unique:continue
        if file in files:
            path=path_of(files[file]);fingerprint=files[file]['SHA256']
        elif file.endswith('.json')and'/'not in file:
            path=captures/file;fingerprint=sha(path)
        else:
            raise ValueError('unmapped evidence: '+file[:100])
        assert path.is_file() and path.stat().st_size>0 and sha(path)==fingerprint
        unique[file]=fingerprint
        evidence.append([i,kind,file,fingerprint])
    assert unique
    main=next((x for x in unique if x==p),next(iter(unique)))
    tasks.append([i,r['优先级'],r['类别'],r['核对对象'],key if key in views else '',len(unique),len(set(unique.values())),main,r['检查内容'],r['状态']])
write_table('60-回访任务逐项定位.csv',['编号','优先级','类别','对象','图文编号','本地证据数','不同字节数','第一对照','需核实','状态'],tasks)
write_table('61-回访任务全部实物关系.csv',['任务编号','证据类型','文件','SHA256'],evidence)
claims={int(r['表34序号']):r for r in table(46)}
aliases=defaultdict(list)
for r in table(47):aliases[int(r['表34序号'])].append(r['实物路径'])
titles=[]
for i,r in enumerate(table(34),1):
    if r['旧档路径']:
        loc=re.split(r'；(?=旧/)| \| ',r['旧档路径']);status='旧档同题，未核版本'
    else:
        claim=claims[i]
        assert claim['标题']==r['标题']
        loc=aliases[i]
        status=claim['证据']
    for path in loc:
        assert path in files and path_of(files[path]).is_file(),path
    titles.append([i,r['分类'],r['子栏'],r['标题'],r['页面日期'],status,len(loc),len({files[path]['SHA256']for path in loc}),' | '.join(loc)])
write_table('62-历史旧栏目可见标题全量回查.csv',['旧序','分类','栏目','标题','页面日期','核对','对应路径数','不同字节','对照文件'],titles)
check=[]
for r in table(42):
    a=[t for t in titles if t[2]==r['栏目']and t[1]==r['分类']]
    n=len(a);empty=sum(not t[6]for t in a);total=int(r['旧期数'])
    assert n==int(r['可读标题']) and n+int(r['未读标题'])==total
    check.append([r['分类'],r['栏目'],total,n,n-empty,empty,total-n,r['旧栏目（需登录）']])
write_table('63-旧栏目未定位及未展开分列.csv',['分类','栏目','旧期数','可见条目','本地有候选','无相符单件','未展开标题','原栏目'],check)
assert len(set(r[4]for r in tasks if r[4]))==len(views)
print('热点正文 %d/%d；直播标题 %d，待展开 %d，同题待核 %d；回访 %d 个，实物关联 %d 条；历史标题 %d，实物未定位 %d'%(
  sum(bool(t[2])for t in topicRows),len(topics),len(shows),sum(g[3]for g in groups),len(shows)-len(seen),len(tasks),len(evidence),len(titles),sum(r[5]for r in check)))
