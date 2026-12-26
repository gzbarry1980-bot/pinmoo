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

from urllib.parse import urlsplit,unquote
from unicodedata import normalize
archive=root.parent/'member-schools-20261014'
catalog=json.loads(read(archive/'catalog.json'))
titles=[s.strip()for s in catalog['entries']]
inventory={r['来源']+'/'+r['路径']:r for r in table(1)}
prior=sorted(table(9),key=lambda r:r['原件'])
historical={r['原件']:r for r in table(10)}
first={r['历史原件']:r for r in table(24)if r['历史原件']}
assert len(titles)==catalog['declaredEpisodes']==len(prior)==len(first)==23
folders=['省市属群聊科普汇总','省实荔湾','省实白云','华附石牌','华附知识城','二中','广附','广雅荔湾','广雅花都','执信越秀','天河执信','广州外国语学校','六中海珠校区','六中花都校区','六中从化校区','铁一越秀校区','铁一番禺校区','铁一白云校区','清湾','协和','华侨中学','2025前九所分班情况','每日一校省市属汇总']
scope='补/学校介绍/省市属_详细资料图片复核/'
images={p:r for p,r in inventory.items()if p.startswith(scope)and r['可读校验']=='像素可读'}
lookup=defaultdict(list)
for p,r in inventory.items():
    if r['可读校验']=='像素可读':lookup[r['SHA256']].append(p)
def file_refs(i):
    return [p for p in images if Path(p).parent.name==folders[i]or(i==5 and Path(p).parent.name=='二中_20261207补缺')]
def filtered(t):
    return re.sub(r'[^\u4e00-\u9fa5a-z0-9]','',normalize('NFKC',t).lower())
def grams(t):return [t[i:i+12]for i in range(max(0,len(t)-11))]
def overlap(a,b):
    if not a or not b:return ''
    return round(100*sum(t in b for t in a)/len(a),1)
def read_short(i):
    r=first[prior[i]['原件']]
    f=(r['正文候选']or r['命中正文']).split(' | ')[0]
    if i==5 and not f:
        f=next(p for p in inventory if p.startswith('旧/04_高中学校介绍/省市属高中/二中图文'))
    if f:return f,filtered(read(path_of(inventory[f])))
    return '',''
def body(i):return json.loads(read(archive/'captured'/prior[i]['原件']))
def source_basename(src):
    return unquote(urlsplit(src).path.split('/')[-1])
def picture(i,seq,order,src,known):
    files=file_refs(i)
    name=source_basename(src)
    key=hashlib.sha256(src.encode()).hexdigest()[:16]
    if not known and name=='spacer.gif':
        return None
    if known:
        d=known
        match='历史图清单与补档字节相同'
        candidates=sorted(lookup[d],key=lambda s:(s not in files,not s.startswith(scope),len(s)))
    else:
        candidates=[p for p in files if Path(p).stem==key]
        match='原资源标识及目录匹配'
        if not candidates:
            candidates=[p for p in files if Path(p).stem.removesuffix('_补缺')==Path(name).stem]
            match='原图同名及目录匹配，非旧字节比对'
        if not candidates:
            return ['待回查','','','未定位']
        assert len({images[t]['SHA256']for t in candidates})==1
        d=images[candidates[0]]['SHA256']
    assert candidates
    p=candidates[0]
    loc='同目录'if p in files else'其他目录有相同字节'
    assert sha(path_of(inventory[p]))==d
    return [match,p,d,loc]
ordered={ (r['历史快照'],int(r['图片顺序（非正文段落位置）'])):r for r in table(12)}
rollup=[];mapping=[];extra=[];textdetail=[];problems=[]
for i,title in enumerate(titles):
    f=prior[i]['原件'];doc=body(i);old_id=prior[i]['页面ID']
    r=first[f]
    assert int(f[:2])==i and old_id==r['页面标识'] and urlsplit(doc['url']).path.endswith('/'+old_id)
    text=filtered(doc['text'])
    local,localtext=read_short(i)
    shared=12 if i in (13,14)else 15 if i in (16,17)else None
    groupfile,grouptext=read_short(shared)if shared is not None else ('','')
    gh,gl,gg=grams(text),grams(localtext),grams(grouptext)
    direct=overlap(gh,set(gl)); common=overlap(gh,set(gl)|set(gg))
    note='单独核对图表版次' if i>=21 else '与同校其他校区有共用内容，不能当作独立校区数据'if shared is not None else '未完标记，保留两份原件'if '未完' in local else '需核最新文章'
    if i==5:note='从旧目录精确到二中标题，分开保留历史原文与旧文，待查新版'
    textdetail.append([i+1,title,f,len(text),local,len(localtext),direct,groupfile,common,note])
    matched=[];files=file_refs(i);pos=0;spacer=0

    if i<=20:
        manifest=json.loads(read(archive/'image-manifests'/f'{i:02}.json'))
        if 'images' not in manifest:
            assert not manifest['bundle']['failures']
            sequence='资源包内序号，非网页顺序'
            items=[(j+1,v['url'])for j,v in enumerate(manifest['bundle']['assets'])]
        else:
            assert not manifest['placeholders']
            sequence='旧图清单，非正文段落顺序'
            items=[(j+1,v['src'])for j,v in enumerate(manifest['images'])]
        for j,src in items:
            if 'images' not in manifest:
                tag=hashlib.sha256(src.encode()).hexdigest()[:16]
                variants=[row for k,row in historical.items() if k.startswith(f'images/{i:02}/'+tag+'.')]
                assert len(variants)==1
                known=variants[0]['SHA256']
            else:
                known=ordered[f,j]['SHA256']
            data=picture(i,j,sequence,src,known)
            if not data:spacer+=1;continue
            pos+=1;matched.append([i+1,title,sequence,j,*data])
    else:
        sequence='分班表独立文件'if i==21 else '每日一校汇总独立图件，非展示顺序'
        hs=[sha(archive/'2025-class-table.png')] if i==21 else [v['SHA256']for k,v in historical.items()if k.startswith('images/daily-')]
        for j,h in enumerate(hs):
            matches=[p for p in files if images[p]['SHA256']==h]
            assert len(matches)==1
            matched.append([i+1,title,sequence,j+1,'历史独立图片与补档字节相同',matches[0],h,'同目录'])
            pos+=1
    mapping.extend(matched)
    seen={r[6]for r in matched if r[6]}
    for path in files:
        if images[path]['SHA256'] not in seen:
            extra.append([i+1,title,path,images[path]['SHA256'],'仅在该目录另见，未对应到旧清单；不直接认作更新或新增'])
    dirs=sum(m[7].startswith('其他') for m in matched)
    missing=sum(m[7]=='未定位'for m in matched)
    newly=sum(m[4].startswith('原') for m in matched)
    if missing:problems.append(title)
    rollup.append([i+1,title,doc['capturedAt'][:10],f,local,sequence,pos,len(seen),dirs,newly,spacer,missing,len(files),
                   sum(t[0]==i+1 for t in extra),note,r['会员页（需登录）']])
assert len(images)==sum(t[12] for t in rollup)
write_table('64-省市属高中历史目录逐期对照.csv',['期序','原栏目标题','快照日','历史原件','对照正文','依据','历史有效图位','定位不同图片','跨目录定位','按名称或标识补定位','占位跳过','未定位','本目录文件数','未对照额外图','回访提示','会员原页（需登录）'],rollup)
write_table('65-省市属高中按图位关联实物.csv',['期序','标题','次序来源','原序号','匹配依据','本次实物位置','SHA256','目录'],mapping)
write_table('66-省市属高中未对应旧图的本地文件.csv',['期序','标题','本次实物位置','SHA256','状态'],extra)
write_table('67-省市属高中历史文本和校区共用线索.csv',['期序','校区或标题','历史原件','旧快照有效字数','对照正文','本地有效字数','旧快照12字片段命中比例%','共用部分候选','合并同校片段后比例%','限制'],textdetail)
# Join the later visible counts to the historic references, preserving
# repetitions per article, but neither asserting identity nor new ordering.
log=read(root/'核对进度.md').splitlines()
lines=[691,672,673,674,669,666,668,675,676,677,678,679,680,682,683,685,687,688,684,689,690,462,462]
guide=[];detail=[]
for i,row in enumerate(rollup):
    line=lines[i]
    count=[int(x) for x in re.findall(r'(\d+)张',log[line-1])][2 if i==22 else 0]
    files=file_refs(i)
    links=[m for m in mapping if m[0]==i+1]
    paths={p:('同校目录另见','无旧图序')for p in files}
    for m in links:
        paths[m[5]]=(m[4],m[2]+' '+str(m[3]))
    ids={inventory[p]['SHA256']for p in paths}
    entry='件数不一致，优先核对'if len(paths)!=count else '数量对应，非线上复验'
    if i==3:
        assert len(paths)==count==32 and len(ids)==30 and sum(1 for x in Counter(inventory[p]['SHA256']for p in paths).values()if x==2)==2
        entry='32个文件位置，2组同图，另有两张取自知识城目录。需核页面是否重复展示'
        for p in list(paths):
            if paths[p][1]=='无旧图序'and inventory[p]['SHA256']in seen:paths[p]=('同校已有相同字节，是否重复展示需查原文','无旧图序')
    if i==7:
        failed=re.search(r'([A-Za-z0-9]+\.jpg)页面显示加载失败',log[line-1])[1]
        prev=next(x for x in table(12) if x['图片原名']==failed and x['历史快照']==row[3])
        backup=next(p for p in paths if inventory[p]['SHA256']==prev['SHA256'])
        assert inventory[backup]['可读校验']=='像素可读'
        paths[backup]=('原页失败，旧快照字节找回，需核新版',paths[backup][1])
        entry='原页上次加载失败1张，已匹配旧存图，不代表同版'
    for fn in paths:
        r=inventory[fn]
        assert r['可读校验']=='像素可读'and sha(path_of(r))==r['SHA256']
        detail.append([i+1,titles[i],fn,*paths[fn],r['页数或尺寸'],r['SHA256']])
    guide.append([i+1,titles[i],line,count,len(files),len(paths)-len(files),len(ids),count-len(paths),entry,row[-1],count-len(ids)])
write_table('68-省市属23期与后续图数逐条回查.csv',['期序','栏目标题','进度行','12月台账图数','本目录件','跨目录对照','已定位独立图','位置差额','边界','原页','图位与不同内容差额'],guide)
write_table('69-省市属高中后续图片实物索引.csv',['期序','栏目标题','路径','关联','旧序来源','尺寸','SHA256'],detail)
print('台账',sum(x[3]for x in guide),'关联',len(detail),'不同内容',len({d[6]for d in detail}),'差额',[(x[1],x[7])for x in guide if x[7]])
print(len(rollup),len(mapping),len({r[6]for r in mapping}),Counter(t[4]for t in mapping),len(extra),problems)
