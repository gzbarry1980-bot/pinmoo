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

manifest=table(1)
pools=defaultdict(list)
def path(row):return row['来源']+'/'+row['路径']
imgs={path(r):r for r in manifest if r['可读校验']=='像素可读'}
for r in manifest:pools[r['SHA256'].lower()].append(r)
log=read(root/'核对进度.md').splitlines()
journal=[]
for n,line in enumerate(log,1):
    for digest in re.findall(r'[0-9a-fA-F]{64}',line):
        h=digest.lower()
        entries=pools[h]
        assert entries and all(sha(path_of(t))==h for t in entries)
        journal.append([n,len(entries),'字节一致',h,' | '.join(path(r)for r in entries)])
write_table('71-进度原文校验值逐项复验.csv',['原日志行','相同文件数','复验','SHA256','位置'],journal)
print('有完整值的记录数/种',len(journal),len(set(r[3]for r in journal)))
old_assets=defaultdict(set)
for r in table(8):
    if '宿舍'in r['清单目录']:old_assets[r['实际SHA256']].add(r['资源ID'])
rows=[]
for k,match,at in [('99校宿舍','宿舍',651),('七中麓湖','七中麓湖',749)]:
    expected=int(re.search(r'(\d+)个(?:不同图片资源|图像资源)',log[at-1])[1])
    found={p:r for p,r in imgs.items()if match in p}
    same=defaultdict(set)
    names=defaultdict(set)
    for p,r in found.items():
        h=r['SHA256']
        names[Path(p).name].add(h)
        same[h].add(Path(p).name)
    print(k,len(found),'文件名/哈希种数',len(names),len(same),'日志',expected)

    for name,versions in sorted(names.items()):
        for digest in sorted(versions):
            locs=[p for p,r in found.items() if Path(p).name==name and r['SHA256']==digest]
            assert all(sha(path_of(found[p]))==digest for p in locs)
            external=[path(r)for r in pools[digest]if path(r)not in found]
            rows.append([k,at,expected,len(names),len(same),name,digest,len(locs),' | '.join(locs),' | '.join(sorted(same[digest]-{name})),' | '.join(external),'、'.join(sorted(old_assets.get(digest,[]))),('异名同图；'if len(same[digest])>1 else '')+('文件名数与记录相同，仍待确认页内顺序和校名' if len(names)==expected else '文件名与历史数量有差，需核对页内原图位置')])
write_table('72-宿舍与七中麓湖按资源核对.csv',['资料','日志行','记录资源数','当前文件名数','独立内容数','文件名','SHA256','同名同内容位置数','位置','异名同内容','跨目录同内容','宿舍旧清单匹配ID','复核结论'],rows)
by_frame=defaultdict(list)
for f in table(70):by_frame[f['SHA256']].append(f)
stats=table(51)
assert len(imgs)==len(stats) and set(imgs)==set(t['路径'] for t in stats)
files=defaultdict(list)
for t in stats:
    assert imgs[t['路径']]['SHA256']==t['SHA256']
    files[t['SHA256']].append(t)
assert set(files)=={t['SHA256'] for t in table(52)}
review=[]
for r in table(52):
    h=r['SHA256']
    item=files[h]
    same=[t['路径']for t in item]
    primary=r['路径']
    assert primary in same

    flags=set(filter(None,r['提示'].split('、')))
    if '动态图片仅查首帧'in flags:
        frameRows=by_frame[h]
        assert frameRows and [int(x['帧序'])for x in frameRows]==list(range(1,int(frameRows[0]['帧数'])+1))
        flags.discard('动态图片仅查首帧')
        flags.add('动图已扫 '+str(len(frameRows))+' 帧')
        for x in frameRows:
            flags.update(filter(None,x['信号'].split('、')))
    if any('群聊' in p for p in same):flags.add('群聊目录')
    tag='先核授权' if '分享限制提示'in flags else '涉及群聊或个人信息线索' if '群聊目录'in flags or any(k.endswith('线索')for k in flags) else '码或链接待辨' if any('二维码'in k for k in flags)else '动图或无字区域待看' if flags else '仍须核图序与原页'
    review.append([tag,primary,len(same),len(by_frame[h]),'、'.join(sorted(flags)),item[0]['原尺寸'],item[0]['像素相同字节版本数'],h,' | '.join(p for p in same if p!=primary)])
write_table('73-图片去重复核优先级.csv',['复核顺序','查看位置','原档位置数','动图已查帧数','复查信号','尺寸','同像素版本数','SHA256','其他位置'],review)
print('每种图一行，共',len(review),Counter(r[0]for r in review))
docs=defaultdict(list)
for r in table(53):docs[r['SHA256']].append(r)
review_docs=[]

for r in table(54):
    f=audit/r['独立副本位置']
    h=r['SHA256']
    assert f.resolve().is_relative_to(audit.resolve()) and sha(f)==h
    assert docs[h]
    sig=set(u['复查信号']for u in docs[h]if u['复查信号'])
    hints=set(u['所在页或部件序号']for u in docs[h]if u['所在页或部件序号'])
    pages=max(int(u['不足50字的PDF页数']or 0)for u in docs[h])
    group='文字线索及低字数页' if sig and pages else '文字线索待看' if sig else '低字数页待看' if pages else '仍须核来源和内容'
    review_docs.append([group,r['目录'],r['原标题'],r['独立副本位置'],r['页或部件数'],pages,'；'.join(sorted(sig)),'；'.join(sorted(hints)),h])
assert len(review_docs)==len({x[-1]for x in review_docs})
write_table('74-分类补件复核定位.csv',['类型','分类','标题','独立副本位置','页或部件数','低字数页数','文字线索','页码或部件','SHA256'],review_docs)
print('补件均能定位',len(review_docs),'低字数页',sum(t[5]for t in review_docs),Counter(t[0]for t in review_docs))
