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
data=root.parents[1]/'data'
load=lambda n:json.loads(read(data/(n+'.json')))
J=json.loads(read(audit/'历史图表对照临时单元格.json'))
schools={r['name']:r['id'] for r in load('schools')}
urls={r['id']:r['url'] for r in load('sources')}
cap=load('campus-capacity')
rows=load('first-other-history')['records']
allslots={sid:{entry['year']:entry for entry in v['history']}for sid,v in cap['campuses'].items()}
for r in rows:
    if r.get('total') and r['year']<2025:
        allslots[r['schoolId']][r['year']]=r
labels=['华南师范大学附属中学（石牌校区）','华南师范大学附属中学（知识城校区）','广东实验中学（荔湾校区）','广东实验中学（白云校区）','广州市第二中学','广州大学附属中学','广东广雅中学（荔湾校区）','广东广雅中学（花都校区）','广州市执信中学（执信路校区）','广州市执信中学（天河校区）','广州外国语学校','广州市第六中学（海珠校区）','广州市第六中学（从化校区）','广州市铁一中学（越秀校区）','广州市铁一中学（番禺校区）','广州市铁一中学（白云校区）']
relabel={0:(2023,'华南师范大学附属中学'),2:(2023,'广东实验中学'),6:(2023,'广东广雅中学（本部校区）'),8:(2021,'广州市执信中学'),11:(2023,'广州市第六中学')}
assert J['9']['hash']=='7b069bebdd1aa707b7e69058962a885758c489b9f27bc5af05af470d3655e4d0'
out=[]
for i in range(1,5):
    y=2025-i
    num=0
    for n,name in enumerate(labels):
        former=n in relabel and y<=relabel[n][0]
        then=relabel[n][1]if former else name
        entry=allslots[schools[then]].get(y)
        word=J['9']['lines'][n+2][i]
        if not entry:
            assert not word,(then,y,word)
            out.append([y,n+1,name,'','','','未单列，不当作零人','','',J['9']['hash']])
            continue
        total=entry['total']
        note='数值对应'
        if n==3 and y==2024:
            assert word=='1475'and total==475
            note='首位多读，采用指南数并复核列合计'
        else:assert word==str(total),(y,n,word,total)
        num+=total
        desc='该年按原学校名称，不代替分校计划' if former else '全校计划，非统招人数'
        out.append([y,n+1,name,then,schools[then],total,note,desc,urls[cap['sourceIds'][str(y)]]+'#page='+str(entry['page']),J['9']['hash']])
    assert int(J['9']['lines'][-1][i])==num
    print(y,num)
write_table('81-历史九校总计划与校区变动.csv',['年份','图示行位','索引校区','指南当年校名','学校ID','总计划','比对','备注','指南PDF','参考图SHA256'],out)
assert J['8']['hash']=='25bce7bed5dcc9e0188a674755151eda4e535255c8891182b81fa584be5b2cea'
lines=load('control-lines')['2026']
band=[]
for i,level in enumerate(lines['gradients']):
    actual=J['8']['lines'][5+i][1]if i<2 else ''
    if actual:assert actual==str(level)
    band.append([2026,i+1,level,'分数对应' if actual else '参考图未列，补官方梯度','不采用机构自拟特色班门槛、单科目标或得分率作为真实控制线',urls[lines['sourceId']],J['8']['hash']])
write_table('82-参考分数与实际梯度线.csv',['年份','梯度','官方线','比对','备注','原表','参考图SHA256'],band)
print(Counter(r[6]for r in out))
