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

def squeeze(value):
    return re.sub(r'[\s\ufeff]+','',value)
def fnv(text):
    # Compare only complete normalized text fields. This checksum is not proof of authorship.
    data=text.encode('utf-16le')
    h=2166136261
    for v in memoryview(data).cast('H'):
        h=((h^v)*16777619)&0xffffffff
    return (len(data)//2,h)
def body_of(text,source,path):
    if source=='旧' and text.startswith('详情'):
        lines=text.splitlines()
        body='\n'.join(lines[5:]) if len(lines)>5 and re.fullmatch(r'\d{4}[-.]\d{2}[-.]\d{2}',lines[3]) else text
        return re.split(r'\n\s*(?:<\s*上一篇|回专栏|下一篇\s*>|初中&高中饭团\(VIP\)|进店看看\n评论)',body)[0]
    if path.suffix=='.md':
        blocks=re.split(r'\n\s*\n',text)
        while blocks and (blocks[0].lstrip().startswith(('#','**注意','**说明','原文日期','页面显示日期','来源：','- 来源：','更新日期','原文链接','整理日期','原文：','记录日期')) or '/p/course/' in blocks[0]):
            blocks.pop(0)
        return '\n\n'.join(blocks)
    blocks=re.split(r'\n\s*\n',text,maxsplit=1)
    return blocks[-1] if len(blocks)>1 and re.search(r'来源[：:]|私人备份|会员资料|^标题[：:]|/p/course/',blocks[0]) else text
def grams(text):
    return {text[i:i+12] for i in range(len(text)-11)}
def analyze_text(data):
    ledger=read(root/'核对进度.md').splitlines()
    observations=[]
    for i,line in enumerate(ledger,1):
        if 'FNV' not in line:
            continue
        match=re.search(r'FNV-1a(?: 32位)?(?:指纹)?(?:均为|均|为)?[：:\s]*(\d{5,10})',line)
        sizes=re.findall(r'(\d+)(?:个?UTF-16|字符)',line[:match.start()] if match else line)
        if not sizes:
            sizes=re.findall(r'长度[为：]?(\d+)[、，]',line)
        url=re.search(r'/text/(i_[a-zA-Z0-9]+)',line)
        observations.append((i,url[1] if url else '',(int(sizes[-1]),int(match[1])) if match and sizes else None))
    matches=defaultdict(list)
    assembled=[]
    for row in data:
        path=path_of(row)
        if path.suffix.lower() not in {'.txt','.md'} or path.name in ('核对进度.md','_视频索引.txt'):
            continue
        if row['归类'] in ('本次同内容副本','与旧档相同'):
            continue
        content=read(path)
        main=body_of(content,row['来源'],path)
        clean=squeeze(main)
        variants=[('整段去空白',clean)]
        # These are explicit notes from local transcription, not source text.
        for note in ['[图片另存]','【图片】']:
            if note in main:
                variants.append(('去本地标记'+note,squeeze(main.replace(note,''))))
        if row['来源']=='旧' and content.startswith('详情'):
            header=content.splitlines()[2:5]
            variants.append(('含网页题名日期栏目',squeeze(''.join(header)+main)))
            if header and clean.startswith(squeeze(header[0])):
                variants.append(('去正文前重复标题',clean[len(squeeze(header[0])):]))
            if '99所区属高中宿舍' in path.name and '初中&高中饭团(VIP)' in content:
                # This capture retained the heading and the previous/next bar, not the two opening navigation tabs.
                variants.append(('网页去首行详情评论，保留题头与上下篇导航',squeeze(content.split('初中&高中饭团(VIP)')[0]).removeprefix('详情评论')))
            if '55个国际课程' in path.name and '近来，' in main and '-End-' in main:
                variants.append(('按台账明示正文边界',squeeze(main[main.index('近来，'):main.rindex('-End-')+5])))
            parts=main.strip().splitlines()
            if len(parts)>1 and parts[0].endswith('校区') and squeeze(''.join(parts[1:])).startswith('基本情况'):
                variants.append(('从基本情况小标题起',squeeze(''.join(parts[1:]))))
        if '（图片另存）' in main:
            variants.append(('去转录图注',squeeze(main.replace('（图片另存）',''))))
            variants.append(('去转录图注及附加句号',squeeze(re.sub(r'（图片另存）。?','',main))))
        label=row['来源']+'/'+row['路径']
        url=re.search(r'/text/(i_[A-Za-z0-9]+)',content[:850])
        seen=set()
        for note,text in variants:
            if not text or text in seen:
                continue
            seen.add(text)
            matches[fnv(text)].append((label,note,url[1] if url else ''))
        normalized=variants[-1][1] if '（图片另存）' in main else clean
        assembled.append((row,label,normalized,grams(normalized),url[1] if url else ''))
    hits=defaultdict(list)
    obsrows=[]
    for i,url,ref in observations:
        found=matches.get(ref,[])
        valid=[(label,note) for label,note,record_id in found if not record_id or not url or record_id==url]
        for label,note in valid:
            hits[label].append(i)
        obsrows.append([i,url,*(ref or ['','']),'命中历史正文长度与指纹' if valid else '未命中；不可推断缺文' if ref else '待解析',
                        ' | '.join(label for label,_ in valid),' | '.join(note for _,note in valid)])
    write_table('15-历史网页与新旧正文交叉核对.csv',['台账行','网页标识','网页记录长度','网页历史FNV','本地证据','正文路径','规范化'],obsrows)
    print('台账记录',Counter(r[4] for r in obsrows),'有效指纹',len(set(o[2] for o in observations if o[2])))
    prior=[]
    result=[]
    labels={}
    for row,label,text,features,uid in sorted(assembled,key=lambda t:(t[0]['来源']!='旧',-len(t[2]),t[1])):
        # High similarity flags a review, never automatic merging.
        candidates=[(len(other & features),name,body,len(other),oid) for name,body,other,oid in prior if features and other and (not uid or not oid or uid==oid)]
        overlap,target,ref,reference_size,other_id=max(candidates,default=(0,'','',0,''),key=lambda t:t[0])
        left=overlap/max(len(features),1)
        right=overlap/max(reference_size,1)
        state=('旧档仅页面框架或短图注' if len(text)<30 else '旧档正文') if row['来源']=='旧' else '补档正文候选'
        if row['来源']=='补':
            if row['路径'].endswith('.md'):
                state='摘要或整理稿，不作为原文'
            elif len(text)<30:
                state='短图注或附件，非独立全文'
            elif text==ref and len(text)>70:
                state='正文与旧档一致' if target.startswith('旧/') else '本次正文重复'
            elif overlap>=40 and max(left,right)>=.7:
                state='局部重叠，需复核差异'
        labels[row['SHA256']]=state
        if overlap<20 or max(left,right)<.12:
            target=''
        result.append([label,uid,len(text),hashlib.sha256(text.encode('utf-8')).hexdigest(),state,target,
                       round(left,4) if target else '',round(right,4) if target else '',','.join(map(str,hits[label]))])
        prior.append((label,text,features,uid))
    write_table('16-正文逐篇新旧差异.csv',['文件','网页标识','去空白长度','去空白正文SHA256','判定','参考篇目','本篇片段重合比例','参考篇片段重合比例','历史网页指纹命中行'],result)
    print('正文归类',Counter(r[4] for r in result),'麓湖',[(r[2],r[-1]) for r in result if '麓湖' in r[0]])
    return labels

def compare_pdf(data):
    cache=json.loads(read(audit/'逐页指纹.json'))
    seen={}
    output=[]
    category={}
    for row in sorted(data,key=lambda r:(r['来源']!='旧',r['归类']=='本次同内容副本','解压文件/' in r['路径'],r['路径'])):
        key=row['SHA256']
        if not row['路径'].lower().endswith('.pdf') or key in seen:
            continue
        pages=cache[key]['pages']
        assert pages
        visual=Counter(p[0] for p in pages)
        text=Counter(p[1] for p in pages if p[1])
        target=row['来源']+'/'+row['路径']
        choices=[]
        for name,prior,v,t in seen.values():
            vCount=sum((visual&v).values())
            tCount=sum((text&t).values())
            if max(vCount,tCount)>0:
                same_order=[p[0] for p in pages]==[p[0] for p in prior]
                same_text=len(text)>0 and len(pages)==len(prior) and all(p[1] and p[1]==q[1] for p,q in zip(pages,prior))
                choices.append((same_order,same_text,max(vCount,tCount),name.startswith('旧/'),-abs(len(prior)-len(pages)),vCount,tCount,name,len(prior)))
        state='旧档原卷' if row['来源']=='旧' else '新卷候选'
        name='';vCount=tCount=other=0
        if choices:
            ordered,same,_,_,_,vCount,tCount,name,other=max(choices)
            if row['来源']=='补':
                if ordered:
                    state='与旧卷渲染逐页一致' if name.startswith('旧/') else '补档内渲染逐页一致'
                elif same:
                    state='正文每页一致，版面或插图待核'
                elif vCount==len(pages):
                    state='渲染页全部已有，顺序或页数不同'
                elif max(vCount,tCount)/len(pages)>=.7:
                    state='高重合，保留差异页待核'
                elif max(vCount,tCount)>=2:
                    state='部分同页，不能整卷去重'
        output.append([target,len(pages),state,name,other or '',vCount,tCount,key])
        category[key]=state
        seen[key]=(target,pages,visual,text)
    write_table('17-逐卷版本差异.csv',['文件','总页','判定','参照','参照页数','渲染相同页','长文本相同页','SHA256'],output)
    print('独立PDF',Counter(x[2] for x in output))
    return category
def compare_packs(data):
    archive=table(5)
    old_hash={r['SHA256'] for r in data if r['来源']=='旧'}|{r['SHA256'] for r in archive if r['来源'].startswith('旧/')}
    new_paths=defaultdict(list)
    for row in data:
        if row['来源']=='补':
            new_paths[row['SHA256']].append(row['路径'])
    grouped=defaultdict(list)
    for a in archive:
        grouped[a['来源']].append(a)
    output=[]
    category={}
    for f,members in sorted(grouped.items()):
        h=[m['SHA256'] for m in members]
        old_hits=sum(k in old_hash for k in h)
        new_hits=sum(k in new_paths for k in h)
        missing=[m['包内路径'] for m in members if m['SHA256'] not in new_paths and m['SHA256'] not in old_hash]
        state='历史压缩包' if f.startswith('旧/') else '仅包内，需复核' if missing else '包内容已分别定位'
        if missing and all(Path(n).suffix.lower() in {'.exe','.bat','.com','.cmd','.msi'} for n in missing):
            state='软件安装文件，不落地、不执行、不入包'
        if f.startswith('补/') and old_hits==len(h):
            state='全部成员已在旧档'
        output.append([f,len(h),len(set(h)),old_hits if f.startswith('补/') else '',new_hits,len(missing),' | '.join(missing),state])
        category[f]=state
    write_table('18-压缩包去重检查.csv',['压缩包','成员数','不同内容数','旧档同字节','补档散件数','仅包内新内容数','仅包内项','判定'],output)
    print('压缩包',len(output),'仅包内新文件',sum(x[5] for x in output))
    return category,old_hash

def run():
    data=table(1)
    textlabels=analyze_text(data)
    pages=compare_pdf(data)
    packs,known=compare_packs(data)
    decisions=[]
    privacy=defaultdict(int)
    for row in data:
        if row['来源']=='旧':
            continue
        h=row['SHA256']
        path=row['路径']
        ext=Path(path).suffix.lower()
        status=row['归类']
        risks=row['复查提示']
        if status=='本次不同字节':
            if h in known:
                status='与旧压缩包成员一致'
            elif ext in {'.json','.py','.html','.csv'} or path=='核对进度.md':
                status='本地辅助文件'
            elif h in textlabels:
                status=textlabels[h]
            elif h in pages:
                status=pages[h]
            elif ext=='.zip':
                status=packs.get('补/'+path,'压缩包待核')
            elif ext in ('.webp','.png','.jpeg','.jpg','.gif'):
                status='图片，按篇核对顺序及旧内容'
            else:
                status='独立附件待核实'
        if risks:
            privacy[path.split('/')[0]]+=1
        decisions.append([path.split('/')[0],path,status,h,risks,row['同内容首选位置'],row['可读校验']])
    write_table('19-全部补档去重分类.csv',['类别','原位置','处置建议（不删除）','SHA256','审查事项','首选字节位置','可读性'],decisions)
    print('分类',Counter(x[2] for x in decisions))
if __name__=='__main__':
    run()
