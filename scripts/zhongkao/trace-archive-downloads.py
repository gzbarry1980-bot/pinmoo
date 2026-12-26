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

from datetime import datetime, timezone, timedelta
import shutil, os
from collections import Counter
source=table(1)
byFile={r['来源']+'/'+r['路径']:r for r in source}
byHash=defaultdict(list)
sizes=set()
for path,r in byFile.items():
    sizes.add(int(r['字节']))
    byHash[r['SHA256']].append(path)
def choose(h,name=''):
    return min(byHash[h],key=lambda path:(Path(path).name!=name,path.startswith('补/'),len(path),path))
# Only process the known education material download batches. Require a
# byte-identical archive match before recording a download folder name.
tz=timezone(timedelta(hours=8))
receipts=[]
byReceipt=defaultdict(list)
downloads=Path('F:/下载')
def base_name(name):
    return re.sub(r' [(]\d+[)](?=\.)','',name)
for f in downloads.iterdir():
    if f.suffix.lower() not in {'.pdf','.mp4','.zip','.rar','.xlsx','.doc','.docx','.7z','.xls'}:continue
    info=f.stat()
    if info.st_size not in sizes:continue
    dt=datetime.fromtimestamp(info.st_mtime,tz)
    if dt.date().isoformat() not in {'2026-12-06','2026-12-07'}:continue
    h=sha(f)
    if h not in byHash:continue
    name=base_name(f.name)
    dest=choose(h,name)
    byReceipt[h].append((dt,f))
    receipts.append([dt.strftime('%Y-%m-%d %H:%M:%S'),f.name,h,dest,'另名同内容' if name!=Path(dest).name else '同名同内容',len(byHash[h])])
receipts.sort()
write_table('38-下载目录实际落盘与旧补档回查.csv',['修改时间（北京时间，非发布日期）','原名','SHA256','命中位置之一','名称','档内位置数'],receipts)
print('receipts',len(receipts),len(byReceipt),Counter(r[4] for r in receipts))
# Known false labels resolved by the verified hand-written-notes download.
recovered=audit/'回查定位原件'/'生物会考'
recovered.mkdir(parents=True,exist_ok=True)
for row in receipts:
    if row[1]=='【生物】七下生物知识点手写彩色笔记（人教）.pdf':
        src=downloads/row[1]
        dst=recovered/row[1]
        if not dst.exists():shutil.copy2(src,dst)
        assert sha(dst)==row[2]
        print('restored original name:',dst.name)
groups=[]
links=[]
article_sources=[r for r in table(24) if '尚未' in r['正文依据']]
assert len(article_sources)==55
logs=read(root/'核对进度.md').splitlines()
def add(line,title,n,assoc,kind='附件',extra='',sub=0):
    hits=[r for r in article_sources if str(line)==r['记录行'].split(' | ')[0]]
    ids=re.findall(r'/text/(i_[a-f0-9]+)',logs[line-1])
    article=next(r for r in hits if r['页面标识']==ids[sub])
    page=article['页面标识']
    assert page not in {r[0] for r in groups}
    hashes=set()
    for key in assoc:
        h=key if key in byHash else byFile[key]['SHA256']
        if h in hashes:continue
        hashes.add(h)
        loc=key if key in byFile else choose(h,base_name(byReceipt[h][0][1].name) if h in byReceipt else '')
        assert sha(path_of(byFile[loc]))==h,loc
        links.append([page,title,h,loc,' | '.join(f.name for dt,f in byReceipt.get(h,[])),byFile[loc]['归类']])
    ndown=len(hashes & byReceipt.keys())
    status='数量对应' if len(hashes)==n else '待核数量'
    if title=='生竞省赛':
        similar=[byFile[p] for p in assoc if byFile[p]['SHA256'].startswith('e6f95a121')]
        assert len(similar)==2 and len({r['SHA256'] for r in similar})==1 and len(assoc)==8
        status='8图位，7种内容'
        extra+='；1287fcdc7a7c6fc3.png 与 ce1389b57c4b02a4.png 为完全相同的 128×128 图像，保留两个位置，不据此推断缺图。'
    if status=='待核数量':print(line,title,'expected',n,'found',len(hashes))
    groups.append([page,line,title,kind,n,len(hashes),ndown,status,extra,article['会员页（需登录）']])
def match(pattern):
    return [p for p in byFile if re.search(pattern,p)]
def picks(test):
    return [r[2] for r in receipts if test(r[0],base_name(r[1]))]
def time_group(t):
    return picks(lambda tm,n:tm.startswith('2026-12-06 '+t))
for line,title,folder,n in [
 (260,'第四批公办历史分数','第四批公办图表',2),(261,'公费班梯度','公费班梯度图表',2),
 (262,'民办历史分数','民办历史图表|民办录取分数',2),(264,'分数段统计','历史分数段图表',1),
 (270,'2026名额分配最低控制线','2026名额控制线附件',1),(272,'梯度与科目参考分值','2026梯度科目参考图',1),
 (273,'历年招报数据','2017-2024招报图',1),(274,'前九所学位变化','前九所学位变化',1),
 (275,'2025体艺特长配图','2025体艺特长',1),(391,'签约方式','2026-11-05签约方式_补存图片',1),
 (400,'自招入围人数','2025自招入围统计_旧文补图',2),(401,'自招计划','2025自招计划_旧文补图',4),
 (553,'自招与签约的区别','自主招生与QY区别_旧档补图',1)]:
    add(line,title,n,match('补/[^/]+/(?:'+folder+')/.*[.](?:jpg|png|jpeg|webp)$'),'图表','仅对应图件，正文和顺序另核')
for sub,(title,n) in enumerate([('数竞省赛',6),('生竞省赛',8)]):
    add(345,title,n,match('/'+title+'/'),'图表','按日志顺序暂配，须核名单隐私和顺序',sub)
int_text=next(r for r in table(15) if r['台账行']=='813')
assert int_text['网页历史FNV']=='703203315' and int_text['正文路径'] in byFile
add(346,'55个国际课程项目',16,match('^补/国际方向/55个')+[int_text['正文路径']],'正文与图件','参见台账812–813：旧文指纹命中，另存15图；顺序与收费适用年度仍须核对')
add(696,'体育考试实施意见',1,match('体育考试实施意见_官网.html$'),'原始政策','会员页引用的官网原文，不等同于平台文章')
add(560,'学生简历',1,match('学生个人简历_会员模板.docx$'),'模板','不可上传未经隐私审查的个人信息')
add(266,'2026报考指南',1,match('^补/招生数据/原始PDF/2026年广州市高中阶段学校报考指南.pdf$'),extra='209页；与现官网版六页存在差异，见表21–22')
add(431,'2026志愿模拟表',1,match('^补/招生数据/原始PDF/2026 .*模拟表.pdf$'))
add(276,'2022–2025名额分配与控制线',8,picks(lambda t,n:'名额分配' in n and '2026-12-06 18:58'<=t<'2026-12-06 19:01'))
def grouped(*names):
    return [r['路径'] for r in table(31) if r['组别'] in names]
for line in range(353,363):
    group=next(r for r in table(30) if r['依据']==f'核对进度第{line}行')
    add(line,group['组别'],int(group['对照份数']),grouped(group['组别']),extra=group['注意'])
for line,group,n in [(309,'2026中考真题',8),(331,'2025中考真题',15),(350,'2026广州一模',12),(363,'2025白云一模_旧档补漏',14),(364,'2025各区一模_道史理化',72),(365,'2025各区一模_语数英',68)]:
    add(line,group,n,grouped(group))
add(341,'四年中考真题与解析',29,grouped(*[str(y)+'真题解析' for y in range(2021,2025)])+match('^旧/.*2021-2024广州市中考真卷[.]pdf$'),extra='含一份同名旧合卷；不按单科拆件重复计新')
for line,grade in enumerate(['九上期中','八上期中','七上期中','九上大联盟'],366):
    add(line,grade,1,match('补/试卷学习资料/2026'+grade+'.*[.]zip$'),'压缩包','源包单列，不重复计算解压内容')
for line,t,n,title in [(371,'23:04',4,'前八签约模拟'),(372,'23:05',8,'生物会考'),(373,'23:06',6,'地理会考'),(374,'23:07',7,'生地会考知识点'),(396,'23:36',1,'华附奥班'),(397,'23:37',5,'鹭翔杯')]:
    add(line,title,n,time_group(t),extra='按下载时间组、题名与历史数量交叉对应；不是网站原始附件ID')
add(375,'信息学考',4,picks(lambda t,n:t.startswith('2026-12-06 23:08') and n.endswith('.zip')),'压缩包','含一个仅隔离的软件包，不能收进学习资料')
for line,sub,title,pattern,n in [(376,0,'美术','美术',3),(376,1,'音乐','音乐',2),(398,0,'自招题目2019–2024','2019-2024',1),(398,1,'热门高中自招题目','热门高中',1),(399,0,'省实自招试题','SS自招',1),(399,1,'物理自招复习','^(?!SS自招)',23)]:
    start,end={376:('23:08','23:10'),398:('23:38','23:39'),399:('23:39','23:41')}[line]
    add(line,title,n,picks(lambda t,f:'2026-12-06 '+start<=t<'2026-12-06 '+end and f.endswith('.pdf') and re.search(pattern,f)),sub=sub,extra='双链接按记录先后顺序定位')
assert len(groups)==len(article_sources)
groups.sort(key=lambda x:x[1])
write_table('39-无编号正文页面按实际形式回查.csv',['页面标识','记录行','资料组','主要形式','历史对照数','实际独立件','仍有下载原件','件数','核对限制','会员页（需登录）'],groups)
write_table('40-页面关联实物及旧补对应.csv',['页面标识','资料组','SHA256','本地路径','下载目录原件','档案分类'],links)
print('groups',len(groups),Counter(r[3] for r in groups),Counter(r[7] for r in groups),len(links),len(set(r[2] for r in links)))
