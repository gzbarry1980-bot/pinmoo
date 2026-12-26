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

# Prepare a local, non-published topic index. No article paragraphs, identities,
# source links or unverified indicators enter the preview payload or scoring.
aliases=json.loads(read(audit/'学校名称对照.json'))
schools={s['name']:s for s in json.loads(read(root.parents[1]/'data/schools.json'))}
known={r['来源']+'/'+r['路径']:r for r in table(1)}
queue=table(41)
topics={
    '寄宿申请':r'宿位|住宿申请|寄宿|宿舍|内宿生',
    '晚修作息':r'晚修|晚自习|早读|走读生|作息',
    '选科分班':r'选科|分班|走班|选课|分层教学',
    '通讯管理':r'手机|电子设备|电话卡|电子产品',
    '膳食安排':r'食堂|饭堂|膳食|用餐|餐厅',
    '到校交通':r'地铁|校车|公交车|接驳|交通路线',
    '兴趣方向':r'小语种|社团|第二外语|校本课程',
    '费用口径':r'学费|住宿费|校服费|收费项目'
}
def refs(key):
    lookup=[x for x in queue if x['核对对象'].split('图文')[0].strip()==key]
    cand={p:x['类别'] for x in lookup for p in x['本地依据'].split(' | ') if p in known and p.endswith('.txt')}
    for r in table(34):
        if r['编号']=='7' and r['标题']==key:
            for p in r['旧档路径'].split('；'):
                if p in known:cand[p]='旧存，需核新版'
    return cand
review_rows=[]
source_rows=[]
preview={}
fcount=Counter()
for idx,(key,name) in enumerate(aliases.items(),1):
    sch=schools.get(name)
    if name:assert sch and sch.get('planGuide'),name
    entries=refs(key)
    assert entries,key
    union=set()
    for p,status in entries.items():
        path=path_of(known[p])
        assert sha(path)==known[p]['SHA256']
        body=read(path)
        # Navigation, titles and quoted source URLs are not evidence. The
        # keyword index is only a prompt for questions; no assertion of facts.
        lines=[line.strip() for line in body.splitlines() if not re.search('上一[篇节]|下一[篇节]|https?://|^来源|^隐私|^更新日期|^评论|^声明|^说明',line)]
        usable=' '.join(line for line in lines if len(line)>6)
        flags={label:len(re.findall(expr,usable)) for label,expr in topics.items()}
        found=[k for k,v in flags.items() if v>0]
        union.update(found)
        source_rows.append([idx,key,name,p,known[p]['SHA256'],status,len(usable),*flags.values()])
    reason=''
    if not name:reason='多校区共用，未归入单校区'
    elif key in ['广州央美现代','113中','真光汾水','肇庆华赋_补存图片']:reason='更名、分校区、混用或外市，须单独复查'
    elif '未完标记' in entries.values():reason='原稿未完，不展示'
    elif not union:reason='无可定位的生活主题'
    keys=[key for key in topics if key in union]
    if not reason:
        assert sch['id'] not in preview
        preview[sch['id']]=[list(topics).index(k) for k in keys]
        fcount.update(keys)
    review_rows.append([idx,key,name,sch['id'] if sch else '',len(entries),'、'.join(keys),
                        reason or '仅本机显示咨询问题，不是结论','、'.join(sorted(set(entries.values())))])
write_table('48-学校资料与校区逐项核对.csv',['序号','原称','对应学校或暂定候选','学校编号','来源件','候选主题','处理','仍需回访'],review_rows)
write_table('49-校区主题证据计数.csv',['序号','原称','对应学校或暂定候选','本地原件','SHA256','状态','去导航候选长度',*topics.keys()],source_rows)
(audit/'topics-preview.json').write_text(json.dumps({'schema':1,'topics':preview},ensure_ascii=False),encoding='utf-8')
print('条目、文件、本机仅提示：',len(review_rows),len(source_rows),len(preview),fcount)
print(Counter(r[-2] for r in review_rows))
