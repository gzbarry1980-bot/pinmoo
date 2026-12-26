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
cps=json.loads(read(audit/'图表分组线索.json'))
detail=json.loads(read(audit/'图表局部复查.json'))
urls={t['id']:t['url'] for t in load('sources')}
adm=load('admissions')
sub=lambda y,b,o:sorted([r for r in adm if r['batch']==b and r['year']==y and r['candidateType']=='户籍生'and o==r['ownership']and'综合高中'not in r['schoolName']],key=lambda z:-z['cutoffScore'])
q0=sub(2025,4,'公办')
q2=sub(2024,3,'公办')
private=sub(2025,3,'民办')+sub(2025,4,'民办')
q3=[r for r in private if '公费班' in r['schoolName']]
q5=[r for r in private if '公费班'not in r['schoolName']]
aliases={
0:'十三中 西关培英 开发区外国语 石化 仙村 花都一中 大岗 六十六中 麒麟 颜乐天纪中 知识城 鱼窝头 白云艺中 广二师实验 花都二中 派潭 中新 永和 石碁 南村 石北 石楼 从化二中 云英实验同和 从化三中 从化四中',
2:'二中 广附 执信天河 执信执信路 华附石牌 广雅花都 六中海珠 省实白云 铁一越秀 省实荔湾 五中本部 天外 玉岩 广雅荔湾 铁一白云 清湾 七中 仲元 华附知识城 十六中本部 广中 86中 培英云城 铁一番禺 秀全 培正 真光 五中金碧 六中从化 协和 三中 113中 天中 北师大广实 广附南沙实验 育才 广实 番中 海实 四中 开元 一中 西外 65中江高 二中天元 科学城 97中本部 增中 培英鹤洞 广附增实 维煜本部 89中 大同 南武本部 象贤 苏元 南沙华附 省实越秀 华侨 增城应元 真光汾水 奥林匹克 二师番附 南海 16中水荫 17中 南武岭南画派 41中 65中同德 广外实验 番禺实验 禺山 维煜雅正 南沙一中 白云中学 新塘中学 东涌中学 新华中学 75中 空港实验 流溪中学 郑中均 增城一中 从化中学 彭加木 洛溪新城 大龙中学 圆玄中学 增城高级 荔城中学 从化五中',
3:'黄广附属 天省 爱莎文华 源雅 华万 广理实验 天健 星执 华商 海华 庆丰实验 华文 从化龙外 明珠 南外实验 白六 南方学院番附 英豪 华美 香江 为明 培才 思源 明贤 华汇 北培 央美 衡美 海珠中学',
5:'黄广中学 天省 广实外校 庆丰 华美港澳台 华美普高 黄广附属 清远铁外 耀华 广理实验 南海华附 为明 海珠中学 培才 黄广牛剑 新亚 斐特思 明珠 华文 香江普高 爱莎文华 天健 祈福英校港澳台 海华 北培 衡美 明贤 华商外语 华汇 思源 亚加达 源雅 白六高中 新侨 祈福英校国内班 南方学院番附 星执 华万 南外实验 央美 从化龙外 英豪 肇庆华赋'}

groups={0:q0,2:q2,3:q3,5:q5}
locks=['45a3f4e76585ae999f86','2e3852198ebb39a18d1b','4717cece4f62fdaa42c1','ad69d9409835b91392a4']
sourceLocks=['ca4c69fd83cbcf9893b1af67731fe06f7656ee7afcd53035d7d4d84c8a43ebe0','735d97572f148e688cce64e637dba8dd64b68a404a67868ffea538a1f32ca841','1b57fb74705e14db8a14d8d09d06f95e143b5ce003257f8fdf5c1a945f53e199','8a303977e213624b3d858c92d98ea00401ccdbee6633885d31e98cb898ed89e9']
def words(g):
    return [t[2]for t in cps[str(g)]['words']if not re.search('老胡|升学|微信|扫码|招生|目录|录取|梯度|2025|2024|资讯',t[2])]

out=[]
for n,(g,rows) in enumerate(groups.items()):
    h=cps[str(g)]['hash']
    assert sourceLocks[n]==h
    assert hashlib.sha256('|'.join(t['schoolId']for t in rows).encode()).hexdigest().startswith(locks[n])
    full=''.join(words(g)).replace('公费班','')
    segments=[t['words']for t in detail.values()if t['hash']==h]
    def scoreof(text,alias):
        hit=re.search(re.escape(alias)+r'\(?([4-7]\d{2})',text)
        return hit[1] if hit else None
    # Keep a wrapped line in its own column; never join adjacent columns.
    right=[t for t in cps[str(g)]['words'] if t[0]>1500 and t[1]>238]
    right.sort(key=lambda t:(round((t[1]-4)/17),t[0]))
    column=''.join(t[2]for t in right if '胡'not in t[2]).replace('公费班','')
    for i,(record,key)in enumerate(zip(rows,aliases[g].split(),strict=True)):
        score=scoreof(full,key)
        case='简称与图中分数对应'
        if (g,i) in [(0,5),(0,13),(3,9),(5,4),(5,37)]:
            score=scoreof(column,key)
            case='按同栏换行复读'
        if (g,i)==(2,36):
            score=scoreof(full.replace('北师大广实',''),'广实')
            case='与北师大广实区分后复读'
        if (g,i)==(2,74):
            patch=detail['2-1430']['words']
            assert patch[2]=='白云中学' and patch[3].startswith('新塘中学(')
            assert re.fullmatch(r'\([0-9]{3}\)',patch[4])
            score=patch[4][1:-1]
            assert h=='735d97572f148e688cce64e637dba8dd64b68a404a67868ffea538a1f32ca841' and key=='白云中学' and score=='621'
            case='原图右下第四梯度第一项，目检白云中学621与官方对应'
        if not score:
            for section in segments:
                score=scoreof(''.join(section).replace('公费班',''),key)
                if score:
                    case='局部复读对应'
                    break
        if not score:case='未直接读出同一项，按官方记录另列'
        elif int(score)!=record['cutoffScore']:case='图中读数与系统不符，查原图'
        if (g,i)==(3,23):
            assert h=='1b57fb74705e14db8a14d8d09d06f95e143b5ce003257f8fdf5c1a945f53e199' and key=='明贤' and record['cutoffScore']==627
            case='已目检：原图未列明贤公费班，思源、华汇均列627，不用同分补认；此项取自官方表'
        if (g,i)in [(3,15),(5,32)]:
            assert h=={3:'1b57fb74705e14db8a14d8d09d06f95e143b5ce003257f8fdf5c1a945f53e199',5:'8a303977e213624b3d858c92d98ea00401ccdbee6633885d31e98cb898ed89e9'}[g]
            label='白六公费班648' if g==3 else '白六高中487'
            case='已目检：原图为'+label+'，简称与官方校名关系未证实，按官方名称另列'
        out.append([g,i+1,record['year'],record['batch'],record['schoolId'],record['schoolName'],record['cutoffScore'],record['lastVolunteerNo'],case,urls[record['sourceId']],h])
print(Counter(r[8]for r in out))
print([(r[0],r[1],r[5])for r in out if '未' in r[8]or'不符'in r[8]])
write_table('83-四张分数梯度图按招生项目与原表复核.csv',['图号','对照序号','年份','批次','学校ID','官方校名','当年户籍或统一最低分','末位志愿','核对','原表','参考图SHA256'],out)
actual=['5月6日前','5月9日','5月11日9时至5月15日18时','5月20日前','5月22日至28日','6月1日至5日','7月4日至5日']
tasks=['报简章','公布简章','考生报名','确定考核名单','公示考核名单','填报志愿','综合能力考核']
seen=[r[2]for r in cps['15']['words'] if re.search('[567]月',r[2])]
assert len(seen)==7 and '14' in seen[2]
body=[]
for j,(label,ref,found)in enumerate(zip(tasks,actual,seen)):
    digits=re.findall(r'\d+',found)
    if j!=2:assert digits==re.findall(r'\d+',ref)
    body.append([label,ref,'图中报名截止与最终通知不同，以5月15日18时为准'if j==2 else '历史日期相符，不作为今后日程',
    'https://gzzk.gz.gov.cn/zkzz/zkxx/wjtz/content/post_10206966.html',
    'https://gzzk.gz.gov.cn/gkmlpt/content/10/10257/mpost_10257660.html',cps['15']['hash']])
write_table('84-2025自主招生日程与后续通知.csv',['环节','官方安排','复核','招生通知','报名公告','参考图SHA256'],body)
