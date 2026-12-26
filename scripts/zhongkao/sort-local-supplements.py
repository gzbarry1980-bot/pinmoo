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

from shutil import copyfileobj
destdir=audit/'分类补件（仅本机复核）'
records=table(1)
bypos={r['来源']+'/'+r['路径']:r for r in records}
assert len(bypos)==len(records)
annotations={'补/'+r['原位置']:r for r in table(19)}
oldhash={r['SHA256'] for r in records if r['来源']=='旧'}
previous={r['原SHA256']for r in table(28)}
candidates={r['补件SHA256']:r for r in table(37) if r['补件SHA256']}
exam={r['路径']:r for r in table(32)}
doc={r['SHA256']:r for r in table(53)}
secondary={r['SHA256']:r for r in table(50)}
manual={r['路径']:r['处理依据'] for r in table(37) if r['路径'].startswith('补/')}
assert len(candidates)==18 and not(oldhash&set(candidates) or previous&set(candidates))
def locate(s):
    if s.startswith('核/'):return audit/s[2:]
    return path_of(bypos[s])
def copy_checked(src,dest,h):
    if not dest.resolve().is_relative_to(destdir.resolve()) or not dest.resolve().is_relative_to(audit.resolve()):raise ValueError('超出范围')
    if sha(src)!=h:raise ValueError(f'来源变化，请重新核实：{src.name}')
    if not dest.exists():
        dest.parent.mkdir(parents=True,exist_ok=True)
        with src.open('rb') as f,dest.open('xb') as out:copyfileobj(f,out)
    if sha(dest)!=h:raise ValueError(f'目标已存在，内容不同，未覆盖：{dest.name}')
def safe(s):
    return re.sub(r'[\x00-\x1f<>:"?/\\*|]','_',s).strip(' .')
def exam_type(s):
    if '会考' in s:return '会考资料'
    if '七上' in s:return '七年级'
    if '八上' in s:return '八年级'
    if '九上' in s:return '九年级'
    if '一模' in s:return '各区一模'
    if '二模' in s:return '各校二模'
    if '全科模拟' in s:return '全科模拟'
    if '真题' in s or '单科' in s:return '中考真题与解析'
    return '其他资料'
same_subject={r['补件SHA256']:r for r in table(29)if r['补件SHA256'] and r['旧文件'].endswith('.pdf') and r['旧文件'].startswith('05') and r['补件SHA256'] not in candidates}
assert len(same_subject)==6
destinations={}
items=[]
def save_item(pos,group,subject,note,reference='',sourcetype='补档'):
    f=locate(pos)
    h=bypos[pos]['SHA256'] if pos in bypos else sha(f)
    assert h not in destinations and h not in oldhash and h not in previous
    match=doc[h]
    mention=match['复查信号']
    low=int(match['不足50字的PDF页数'])
    if low:mention+=('；'if mention else '')+f'{low}页文字稀少，需看图'
    caution='复核授权、隐私及来源；'+(mention or '未检出关键字，仍需目检')
    if '分享限制' in mention:group='09_分享限制字样_不外传'
    # These are independent local copies, not hard links to originals or an upload set.
    title=f.stem
    if '平台名写物流' in note:title=title.replace('物流','物理')
    if '页眉疑误' in note:title+='（页眉需核）'
    relative=Path(safe(group))/safe(subject)/(safe(title)[:90]+'_'+h[:8]+f.suffix)
    out=destdir/relative
    copy_checked(f,out,h)
    destinations[h]=str(out.relative_to(audit).as_posix())
    items.append([group,subject,f.name,pos,reference,note,match['页或部件数'],h,destinations[h],caution,sourcetype])
for pos,r in sorted(annotations.items()):
    h=r['SHA256']
    if r['类别']!='试卷学习资料' or not pos.endswith('.pdf') or r['处置建议（不删除）']=='本次同内容副本':continue
    if h in oldhash or h in previous:continue
    info=exam.get(pos,{})
    subj=info.get('文件名科目') or info.get('首部科目候选') or '综合'
    if '物流' in pos:subj='物理'
    reason=manual.get(pos) or secondary.get(h,{}).get('回查') or info.get('判定','待查')
    ref=''
    if h in candidates:
        group='01_错科补正'
        ref=candidates[h]['路径']
        assert sha(locate(ref))==candidates[h]['原SHA256']
        reason='原文件名为'+candidates[h]['名义科目']+'，卷首为'+candidates[h]['首部科目']+'；本件卷首科目相符'
    elif h in same_subject:
        group='02_同科别件复核'
        ref='旧/'+same_subject[h]['旧文件']
        assert sha(locate(ref))==same_subject[h]['原SHA256']
        reason='旧库内同内容多题名，另有同名不同内容的补件；'+reason
    elif '待确认其他来源' in pos or '网传' in pos:
        group='08_来源待核'
        reason+='；不认定为正式考试卷'
    elif pos in manual and '页眉疑误' in reason:group='07_页眉需核'
    elif '答题卡' in reason or '答题卡' in pos:group='06_答题卡单列'
    elif r['处置建议（不删除）']!='新卷候选':
        group='05_近似或别版留查'
        reason+='；'+r['处置建议（不删除）']
    else:group='04_'+exam_type(pos)
    save_item(pos,group,subj,reason,ref)
assert len(items)==510 and set(candidates)<=set(destinations)

for row in table(27):
    if row['官网原件SHA256'] in oldhash:continue
    p=next((audit/'官方原件对照'/'2027-2029改革文件').glob(row['原件文件']))
    assert sha(p)==row['官网原件SHA256']
    save_item('核/'+str(p.relative_to(audit).as_posix()),'03_官方修订与校正','政策附件',row['结论'],next(k for k in bypos if k.endswith(row['原件文件'])),'教育局原件')
for row in table(20):
    if row['年']=='2026' and '报考指南' in row['校验目录下的公开原件']:
        pos='核/'+row['校验目录下的公开原件']
        assert sha(locate(pos))==row['SHA256']
        save_item(pos,'03_官方修订与校正','报考指南','与旧版有6页变化，详见表22',row['最相似的原有版本'],'招考办原件')
items.sort(key=lambda x:(x[0],x[1],x[2]))
write_table('54-分类本地补件校验.csv',['目录','学科或范畴','原标题','来源位置','对应旧件','依据','页或部件数','SHA256','独立副本位置','核对提示','原件属性'],items)
seen=set()
for path in destdir.rglob('*'):
    if path.is_file():
        h=sha(path)
        assert h in destinations and destinations[h]==path.relative_to(audit).as_posix() and h not in seen
        seen.add(h)
assert len(seen)==len(items) and seen.isdisjoint(oldhash|previous)
print('校验副本',len(items),'同旧库/上次包',len(seen&(oldhash|previous)),'分类',Counter(r[0] for r in items))
