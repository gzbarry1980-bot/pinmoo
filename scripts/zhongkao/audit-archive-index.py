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


# Only the 9 established content directories. Never index a browser profile.
def absolute_index():
    tree=json.loads(read(old/'_tree_now.json'))
    manifest=json.loads(read(old/'_download_manifest.json'))
    assert set(tree)==set(manifest) and len(tree)==9
    seen=defaultdict(set)
    def put(path,source):
        path=Path(path).as_posix()
        if path.split('/')[0] in tree and '..' not in Path(path).parts:
            seen[path].add(source)
    for category,buckets in tree.items():
        for bucket,names in buckets.items():
            for basename in names:
                put(Path(category)/bucket/basename,'tree')
        for path in manifest[category]['files']:
            put(path,'manifest')
    actual={r['路径']:r for r in table(1) if r['来源']=='旧'}
    for path in actual:
        put(path,'现存')
    files=[]
    def title(path):
        p=Path(path)
        return (p.parent.as_posix(),re.sub(r'\s+','',p.stem.split('图文')[0]))
    names=defaultdict(list)
    for p in actual:names[title(p)].append(p)
    text_rows={x['文件'][2:]:x for x in table(16) if x['文件'].startswith('旧/')}
    refs=[]
    for path,tags in sorted(seen.items()):
        s='两份旧目录均有，当前仍在'
        if '现存' not in tags:s='旧目录曾列出，当前路径缺失'
        elif len(tags)==1:s='两份旧目录外的文件'
        elif len(tags)==2:s='仅一份旧目录列出'
        if '现存' not in tags:
            candidates=names[title(path)]
            for item in candidates or ['']:
                text=text_rows.get(item,{})
                refs.append([path,item,text.get('判定','无同名项'),text.get('去空白长度',''),text.get('去空白正文SHA256','')])
            if candidates:s='旧文件名已变；有同目录同标题项'
        r=actual.get(path,{})
        files.append([path,*[int(x in tags) for x in ('tree','manifest','现存')],s,r.get('SHA256',''),
                      '回放索引，不等于视频' if path.endswith('_视频索引.txt') else ''])
    write_table('23-旧库快照逐项对照.csv',['分类和文件名','目录快照','下载清单','实物','比对','SHA256','备注'],files)
    write_table('26-旧文件名及同名正文.csv',['旧目录名','同目录同标题文件（非同字节确认）','正文状态','去空白长度','正文SHA256'],refs)
    print('旧库',*[sum(x[k] for x in files)for k in range(1,4)],Counter(x[4]for x in files))

def content_index():
    all_ids=defaultdict(lambda:defaultdict(set))
    logs=read(root/'核对进度.md').splitlines()
    route=re.compile(r'https://app0vjwwvpz3722\.h5\.xet\.pomoho\.com/p/course/text/(i_[0-9a-f]{24})(?:\?[^\s\]\)（）。，；、]+)?')
    product=re.compile(r'(?:pro_id|product_id)=(p_[a-f0-9]{24})')
    def include(raw,line):
        for m in route.finditer(raw):
            this=all_ids[m.group(1)]
            if line:this['行'].add(line)
            for p in product.findall(m.group(0)):this['栏目'].add(p)
    for i,line in enumerate(logs,1):
        include(line,i)
    print('日志唯一图文',len(all_ids))
    for row in table(16):
        k=row['网页标识']
        if not k:continue
        r=all_ids[k]
        path=row['文件']
        if path.startswith('补/'):
            content=read(root/path[2:])
            for m in route.finditer(content):
                if m.group(1)==k:
                    r['栏目'].update(product.findall(m.group(0)))
        if row['判定'].startswith('摘要'):r['摘要'].add(path)
        elif '非独立' in row['判定']:r['其他'].add(path)
        else:r['正文'].add(path)
        if '未完' in path:r['备注'].add('文件名标有未完')
    for row in table(9):
        if row['页面ID']:
            all_ids[row['页面ID']]['历史'].add(row['原件'])
    noid=[]
    for row in table(15):
        k=row['网页标识']
        if not k:
            noid.append(row)
            continue
        r=all_ids[k]
        if row['正文路径']:
            r['命中'].update(row['正文路径'].split(' | '))
        else:
            r['失配'].add(row['台账行'])

    rows=[]
    for k,r in all_ids.items():
        if not k:continue
        assert re.fullmatch(r'i_[a-f0-9]{24}',k)
        if r['命中']:s='正文指纹可对应；仍需核实版本'
        elif r['历史']:s='历史正文存档；需核新版'
        elif r['正文']:s='有正文候选；需与网页逐段核对'
        elif r['摘要']:s='仅找到摘要，未确认原文'
        else:s='尚未按网页编号定位正文'
        if r['失配']:r['备注'].add('有未匹配指纹，见表15')
        if any('麓湖' in x for x in r['正文']|r['命中']|r['摘要']):r['备注'].add('麓湖：另核图片数量')
        href='https://app0vjwwvpz3722.h5.xet.pomoho.com/p/course/text/'+k
        if len(r['栏目'])==1:href+='?product_id='+next(iter(r['栏目']))
        j=lambda key:' | '.join(map(str,sorted(r[key])))
        priority=1 if r['备注'] or not(r['命中'] or r['历史'] or r['正文']) else (3 if r['命中'] else 2)
        rows.append([priority,k,s,j('备注'),j('命中'),j('正文'),j('历史'),j('摘要'),j('其他'),j('行'),j('栏目'),href])
    rows.sort()
    write_table('24-按图文编号对照.csv',['优先级','页面标识','正文依据','另核','命中正文','正文候选','历史原件','摘记','附件或图注','记录行','栏目','会员页（需登录）'],rows)
    write_table('25-无页面编号的正文核对.csv',list(noid[0]),[list(r.values())for r in noid])
    print('页面',len(rows),Counter(x[2]for x in rows),'未标编号',len(noid))
absolute_index()
content_index()
