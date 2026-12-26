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

# Private, deterministic recheck list. Never package it in the web app.
from urllib.parse import urlsplit,parse_qs
def safe_url(url):
    if url=='https://khs1y.xetslk.com/s/4mpZSJ':return url
    u=urlsplit(url)
    assert u.scheme=='https' and u.netloc=='app0vjwwvpz3722.h5.xet.pomoho.com' and re.fullmatch(r'/p/course/(?:column/p|text/i)_\w{24}',u.path),u.path
    pid=parse_qs(u.query).get('product_id',[''])[0]
    return 'https://'+u.netloc+u.path+('?product_id='+pid if re.fullmatch(r'p_\w{24}',pid) else '')
def label(path):
    first=Path(path.split(' | ')[0])
    s=first.stem
    return first.parent.name if s.startswith(('正文','页面','文章')) else re.sub('_正文备份.*|_待复核.*|_备份.*','',s)
columns={r['sub'].strip():safe_url(r['jump'])for r in json.loads(read(old/'_resources.json'))}
queue=[]
def task(rank,typ,title,fix,url,proof,ref):
    queue.append((rank,typ,title,fix,safe_url(url),proof,ref,'需回原页'))
def link(path):
    title=path.split('/')[2]
    if title=='关于签约的科普':return 'https://khs1y.xetslk.com/s/4mpZSJ'
    return columns[title]
for r in table(37):
    if not r['处理依据'].startswith('需回'):continue
    path=r['路径']
    task(1,'科目冲突',Path(path).name,'实物首部：'+r['首部科目']+'。核对栏目题名、当期全部附件与卷首/片头；平台错挂也要记录。',link(path),path,'37')
if list(audit.glob('55-*.csv')):
    for r in table(55):
        path=r['使用位置']
        if r['定位'].startswith('区名不符'):
            task(1,'地区冲突',Path(path).name,'与番禺卷字节相同。查近三年九上各区统考物理试卷，核年级、学年及区名。',link(path),path,'55')
        if '需与原页核年' in r['定位']:
            task(2,'版本年份',Path(path).name,r['定位'],link(path),path,'55')
for r in table(36):
    path=r['旧档']
    task(2 if r['状态'].startswith('未')else 5,'旧短文',label(path),'核正文、原图、图序：'+r['状态'],link(path),path,'36')
attach={r['页面标识']:r for r in table(39)}
for r in table(24):
    key=r['页面标识']
    path=next((r[k]for k in ['正文候选','历史原件','命中正文','摘记','附件或图注']if r[k]),'')
    title=label(path)or key
    kind=r['正文依据']
    if '麓湖' in r['另核']:
        rank,typ,title,fix=1,'原图差异','七中麓湖','核17图位与15份本地原图；核实是否重复、漏图或版次变化。'
    elif '未完' in r['另核']:
        rank,typ,fix=1,'未完标记','核首尾及各小节、段落间图片；比较历史正文，不能用旧版自动补新版。'
    elif '未匹配' in r['另核']:
        rank,typ,fix=2,'正文差异','逐段回查当前正文和图注，记录新版差异。历史指纹不同，不等于内容一定残缺。'
    elif key in attach:
        d=attach[key]
        title=d['资料组']
        rank,typ,fix=(2 if '图位' in d['件数']else 4),'附件及图表','核对当前页面件数、文件名及是否更版：'+d['件数']+'。'+d['核对限制']
        path='表40 '+key
    elif '摘要' in kind:
        rank,typ,fix=2,'仅有摘记','核原文及图片是否有授权可下载件；留摘要和旧档候选作为线索，不代替原文。'
    elif '历史正文' in kind:
        rank,typ,fix=3,'历史版本','比较原页更新时间、首尾、图片及版本。'
    elif '指纹' in kind:
        rank,typ,fix=5,'核新版','旧正文曾吻合。查更新时间、完整图序与校区。'
    else:
        rank,typ,fix=4,'正文候选','核对原页结构、文字、图片顺序及是否有新版。'
    task(rank,typ,title,fix,r['会员页（需登录）'],path,'24 第'+r['记录行']+'行')

assert len({r[4].split('?')[0]for r in queue if '/text/' in r[4]})==len(table(24))
queue.sort(key=lambda row:(row[0],row[1],row[2]))
write_table('41-会员原页回访顺序.csv',['优先级','类别','核对对象','检查内容','会员页或栏目（需登录）','本地依据','表号或进度记录','状态'],queue)
history=[]
for r in table(33):
    url=columns[r['子栏']]
    current=[item for item in table(24) if item['栏目']==url.split('/')[-1]]
    history.append([r['分类'],r['子栏'],r['历史页面标示期数'],r['可识别标题'],r['快照未展开或未识别'],len(current),url,'旧快照仅作线索，重新检查当前目录总数、末页与更新日期'])
write_table('42-历史子栏目复核入口.csv',['分类','栏目','旧期数','可读标题','未读标题','表24带该栏目参数的页面数','旧栏目（需登录）','注意'],history)
print(len(queue), Counter(r[1]for r in queue), len(history))
