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

from urllib.parse import urlsplit,parse_qsl,quote
from urllib.parse import unquote
from os.path import relpath
oldcaptured=root.parent/'member-schools-20261014'/'captured'
def local_link(p):
    p=p.resolve(strict=True)
    allow=[audit.resolve(),old.resolve(),root.resolve(),oldcaptured.resolve()]
    assert any(p.is_relative_to(base) for base in allow)
    if p.is_relative_to(old.resolve()):assert re.fullmatch('(?:0[2-9]|10)_.*',p.relative_to(old.resolve()).parts[0])
    assert p.suffix.lower() in ('.pdf','.doc','.docx','.csv','.txt','.md','.png','.jpg','.jpeg','.webp','.json','.xls','.xlsx','.mp4','.ppt','.pptx','.zip')
    return quote(relpath(p,audit).replace(chr(92),'/'),safe='/')
def outside(url):
    parts=urlsplit(url)
    assert parts.scheme=='https' and parts.netloc in {'khs1y.xetslk.com','app0vjwwvpz3722.h5.xet.pomoho.com','gzzk.gz.gov.cn','jyj.gz.gov.cn'}
    assert not parts.fragment and all(k=='product_id'and re.fullmatch('p_[a-z0-9]{24}',v)for k,v in parse_qsl(parts.query))
    return url
def source(path):
    path=path.split(' | ')[0]
    if path.startswith('旧/'):return old/path[2:]
    if path.startswith('补/'):return root/path[2:]
    if path.startswith('核/'):return audit/path[2:]
    if path.endswith('.json') and '/' not in path:return oldcaptured/path
    raise ValueError(path)
def link_for(path):
    return local_link(source(path))
def csv_file(key):
    return next(audit.glob(f'{key:02}-*.csv'))
sections={}
def row(tab,category,title,status,body,tags,links):
    assert title and category and all(u and v for u,v in links)
    sections.setdefault(tab,[]).append([category,title,status,body,tags,links])
screen={r['SHA256']:r for r in table(74)}
weak=defaultdict(lambda:defaultdict(list))
for a in table(75)if list(audit.glob('75-*.csv')) else []:
    for marker in a['复查信号'].split('、'):
        if marker:weak[a['SHA256']][marker].append(a['页码'])
for r in table(54):
    check=screen[r['SHA256']]
    notes=check['类型']+'。'
    if check['文字线索']:notes+=check['文字线索']+'。'
    if int(check['低字数页数']):notes+=check['低字数页数']+' 页文字较少。'
    for marker,pages in weak[r['SHA256']].items():
        notes+=marker+'：第 '+','.join(pages)+' 页。'
    links=[['看补件',local_link(audit/r['独立副本位置'])]]
    if r['对应旧件']:links.append(['对照旧件',link_for(r['对应旧件'])])
    row('分类补件',r['目录'].split('_',1)[1],r['原标题'],r['学科或范畴'],r['依据']+'。'+r['核对提示']+' · '+notes,r['来源位置']+' · SHA-256 '+r['SHA256'],links)
for r in table(85) if list(audit.glob('85-*.csv')) else []:
    row('另找回原件',r['科目'],r['原名'],'以前已下载 · '+r['页数']+' 页',
        r['核对']+r['状态'],'九上期中 · SHA-256 '+r['SHA256'],
        [['看原件',local_link(audit/r['独立副本位置'])],['查逐页复读',local_link(csv_file(86))]])
photos={r['SHA256']:path_of(r)for r in table(1)if Path(r['路径']).suffix.lower()in {'.jpg','.jpeg','.png','.webp'}}
def chart(cat,title,headline,body,tags,num,digest,urls):
    refs=[[name,outside(url.split('#')[0])]for name,url in urls if url]
    if digest:refs.append(['本机图表',local_link(photos[digest])])
    refs.append(['对照表 '+str(num),local_link(csv_file(num))])
    row('学校数据对照',cat,title,headline,body,tags,refs)
for t in table(83):
    desc='统招最低分（户籍或统一）'+(t['当年户籍或统一最低分'] or '未匹配')+' · 末位志愿 '+(t['末位志愿'] or '—')
    chart('统招图表复核',t['官方校名'] or '原图未定位',t['年份']+' 年 · 第 '+t['批次']+' 批 · '+t['核对'],desc,'图 '+t['图号']+' · 对照行 '+t['对照序号'],83,t['参考图SHA256'],[('录取原表',t['原表'])])
for t in table(84):
    chart('自主招生时间',t['环节'],'2025 年 · '+t['官方安排'],t['复核'],'往年安排',84,t['参考图SHA256'],[('招生通知',t['招生通知']),('报名公告',t['报名公告'])])
for t in sorted(table(77),key=lambda t:t['复查结论']=='一致'):
    diff=t['图中预测减官方值']
    more='。图中预测较官方 '+format(int(diff),'+d')+' 分' if diff and int(diff)!=0 else ''
    chart('名额分配',t['官方对应校名'],'2026 控制线 '+t['官方控制值']+' 分 · '+t['复查结论'],
        '官方采用 '+t['控制表采用2023至2025分数']+'。取整均分 '+t['官方取整均分']+more+'。控制线不是这所初中的实际录取分。',
        t['名称处理']+' '+t['系统学校ID'],77,t['参考图SHA256']if t['参考图序号']else '',[('控制表',t['官方原表'])])
for t in sorted(table(78),key=lambda t:t['复核'].startswith('计划、')):
    guide=t['官方指南与页码']
    chart('自主招生',t['官方校名'],t['年度']+' · '+t['复核'],
        '计划 '+t['计划']+' · '+t['官方要求']+'（'+t['按当年梯度折算']+' 分）· '+t['等级']+'。资格要求不等于实际录取成绩。',
        t['口径']+' · 原表行 '+t['参考图行号'],78,'',[('指南 '+guide.partition('#page=')[2]+' 页',guide),('核对政策',t['核对原表或梯度'])])
for t in table(79):
    desc='未读到可对应分数，无法判定当年是否招生。'
    if t['官方校名']:
        desc=t['官方校名']+' · 第'+t['官方批次']+'批 · 最低 '+t['官方最低分']+' 分 · 末位第 '+t['官方末位志愿']+' 志愿、'+t['官方末位分数']+' 分。'+t['映射']
    chart(t['参考组'],t['参考对象定位'],t['年份']+' · '+t['报考口径']+' · '+t['复核'],desc,
        '图中行号 '+t['行号']+' · '+t['图中读数方式'],79,t['原图SHA256'],[('当年原表',t['官方原表'])])
for t in table(81):
    cap=t['总计划']
    desc=(t['指南当年校名']+' · 总计划 '+cap+' 人。'+t['备注']) if cap else '该年无该校区的单列记录，不按其他校区补数。'
    chart('九校历史总计划',t['索引校区'],t['年份']+' · '+t['比对'],desc,'图中行号 '+t['图示行位'],81,t['参考图SHA256'],[('当年指南',t['指南PDF'])])
for t in table(82):
    chart('梯度线',t['年份']+' 年 · 第 '+t['梯度']+' 梯度',t['官方线']+' 分 · '+t['比对'],t['备注'],'控制线',82,t['参考图SHA256'],[('原表',t['原表'])])
for t in table(76):
    chart('一分段对照',t['年份']+' 年 · '+t['分数']+' 分及以上',t['分数点及人数及比例'],
        '累计 '+t['官方累计人数']+' 人，占 '+t['官方累计比例']+'。只核对图表中列出的分数点。','原表行 '+t['图表行序'],76,t['本地参考图SHA256'],[('原表',t['原表'])])
look=defaultdict(list)
for r in table(61):look[r['任务编号']].append((r['证据类型'],r['文件']))
def local_evidence(items,key):
    links=[]
    for label,path in items:
        if Path(path).suffix.lower() in {'.html','.zip','.rar'}:
            assert source(path).is_file()
            candidate=['查容器或网页记录（不执行）',local_link(csv_file(key))]
            if candidate not in links:links.append(candidate)
        else:
            links.append([label+(' · '+Path(path).name if len(items)>1 else ''),link_for(path)])
    return links
for n,r in enumerate(table(41),1):
    page=outside(r['会员页或栏目（需登录）'])
    ref=r['本地依据']
    paths=look[str(n)]
    assert paths
    links=[['会员原页' if '/text/' in page else '查看原栏目',page]]
    links+=local_evidence(paths,61)
    row('待回访',r['优先级']+' · '+r['类别'],r['核对对象'],r['状态'],r['检查内容'],r['表号或进度记录']+' · '+ref,links)
v=defaultdict(list)
for r in table(57):v[r['旧清单行']].append(('同题对照',r['位置']))
for r in table(56):
    row('热点与选拔','正文线索',r['主题'],r['文本候选']+' 个位置 · '+r['不同字节']+' 种内容',r['证据'],'旧清单第 '+r['旧清单行']+' 行',local_evidence(v[r['旧清单行']],57)or[['核对表',local_link(csv_file(56))]])
prov={t['期序']:t for t in table(64)}
pics=defaultdict(list)
for t in table(69):
    pics[t['期序']].append((t['旧序来源']+' · '+t['关联'],t['路径']))
for t in table(68):
    i=t['期序']
    raw=prov[i]
    anchors=[['查看原页',outside(t['原页'])],['10月快照',link_for(raw['历史原件'])]]
    if raw['对照正文']:anchors.append(['对照文本',link_for(raw['对照正文'])])
    anchors+=local_evidence(pics[i],69)
    group='优先复核'if i in ['4','8','13','16']or t['位置差额']!='0' else '对照版本'
    row('省市属逐期',group,t['栏目标题'],'第 '+i+' 期 · 台账 '+t['12月台账图数']+' 个图位',
        t['本目录件']+' 个本地文件，跨目录 '+t['跨目录对照']+' 个，共 '+t['已定位独立图']+' 种图。'+
        t['边界']+'。'+raw['回访提示']+'。','表 64—69 · 核对进度第 '+t['进度行']+' 行。图件按本地文件索引，不代表原页面顺序。',anchors)
for r in table(59):
    same=r['同日同题候选序号']
    row('直播索引',r['栏目'],r['标题'],r['日期'],'仅有回放索引，不是视频文件。'+('同日同题，另见序号 '+same+'。' if same else ''),'序号 '+r['序号'],[['对照旧索引',link_for(r['旧索引'])],['原站查看',outside(r['观看入口（需登录）'])]])
for r in table(42):
    row('栏目',r['分类'],r['栏目'],'历史 '+r['旧期数']+' 期','旧快照中可识别 '+r['可读标题']+' 条标题，未读 '+r['未读标题']+' 条。',r['注意'],[['查看栏目',outside(r['旧栏目（需登录）'])]])
columns={r['栏目']:outside(r['旧栏目（需登录）'])for r in table(42)}
for r in table(62):
    paths=[('资料',p) for p in r['对照文件'].split(' | ')if p]
    links=[['原栏目',columns[r['栏目']]]]+local_evidence(paths,62)
    row('旧标题',r['核对'],r['标题'],r['栏目'],r['页面日期']+' · '+r['对应路径数']+' 个候选路径。',r['分类']+' · 表 62 序号 '+r['旧序'],links)
lookup=defaultdict(list)
for r in table(49):
    lookup[r['序号']].append(r)
for r in table(48):
    links=[['本地材料 '+str(n),link_for(t['本地原件'])] for n,t in enumerate(lookup[r['序号']],1)]
    assert int(r['来源件'])==len(links)
    row('学校',r['仍需回访'],r['对应学校或暂定候选']or r['原称'],r['原称'],r['处理']+'。'+(r['候选主题']or'暂无可用主题'),r['学校编号'],links)
for r in table(20):
    loc=audit/r['校验目录下的公开原件']
    url=next(v for v in r.values()if v.startswith('https:'))
    row('官方原件',r['年']+'年',loc.stem,r['页数']+' 页',r['查重'] if '高度重合' not in r['查重']else '官网版有 6 页修订，详见表 22。',r['SHA256'],[['打开本地版',local_link(loc)],['招考办',outside(url)]])
for r in table(27):
    loc=audit/'官方原件对照'/'2027-2029改革文件'/r['原件文件']
    row('官方原件','改革政策',loc.stem,'2027—2029',r['结论'],r['官网原件SHA256'],[['打开本地版',local_link(loc)],['通知原文',outside(r['通知页'])]])
for r in table(73):
    p=r['查看位置']
    tab='图片复核'
    action='查看本机图'
    note=(r['复查信号'] or '未检出关键词')+'。同内容位置 '+r['原档位置数']+' 个。'
    row(tab,r['复核顺序'],p.split('/')[-2]+' · '+p.split('/')[-1],r['尺寸'],note,p+' '+r['SHA256']+' '+r['其他位置'],[[action,link_for(p)]])
for r in table(72):
    items=r['位置'].split(' | ')
    row('宿舍与麓湖',r['资料'],r['文件名'],'日志资源 '+r['记录资源数']+' · 存档文件名 '+r['当前文件名数'],
        (('另一文件名：'+r['异名同内容']+'。')if r['异名同内容'] else '')+r['复核结论'],r['SHA256']+' '+r['位置'],[['位置 '+str(i),link_for(u)]for i,u in enumerate(items,1)])
for f in sorted(audit.glob('??-*.csv')):
    count=len(table(int(f.name[:2])))
    row('核验表',str(int(f.name[:2])//10)+'0—'+str(int(f.name[:2])//10)+'9',f.stem,str(count)+' 行','含本地路径或复核线索，仅限本机查看。','CSV · UTF-8',[['打开清单',local_link(f)]])
template=read(Path(__file__).with_name('archive-review-template.html'))
data=json.dumps(sections,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c').replace('>',r'\u003e').replace('&',r'\u0026')
html=template.replace('__CATALOG__',data)
out=audit/'先看这里.html'
assert '__CATALOG__' not in html and json.loads(data)==sections
out.write_text(html,encoding='utf-8')
print('索引通过',[(k,len(v))for k,v in sections.items()])
