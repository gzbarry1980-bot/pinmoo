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

import unicodedata
J=json.loads(read(audit/'历史图表对照临时单元格.json'))
F=lambda n:J[str(n)]['lines']
dal=root.parent.parent/'data'
d=lambda s:json.loads(read(dal/(s+'.json')))
co=d('quota-controls-2026')['records']
adm=d('admissions')
sources={r['id']:r['url'] for r in d('sources')}
sds=d('score-bands')
def norm(s):return unicodedata.normalize('NFKC',s)
b={(s['year'],s['score']):s for s in sds}
def check_bands():
    ledger=[]
    for y,ix in ((2025,1),(2024,5),(2023,8),(2022,11)):
        for j,row in enumerate(F(6)[2:38]):
            ref=b[y,750-j*10]
            same=row[ix:ix+3]==[str(ref['score']),str(ref['cumulative']),'{:.2%}'.format(ref['cumulativeRatio'])]
            ledger.append([y,ref['score'],j+1,'三项一致'if same else '需回图核对',ref['cumulative'],'{:.2%}'.format(ref['cumulativeRatio']),sources[ref['sourceId']],J['6']['hash']])
    print('年份分段核验',Counter(t[3]for t in ledger))
    write_table('76-分段图与招考办公布值逐项对照.csv',['年份','分数','图表行序','分数点及人数及比例','官方累计人数','官方累计比例','原表','本地参考图SHA256'],ledger)
def check_quota():
    ledger=[]
    ct={norm(s['schoolName']):s for s in co}
    done=set()
    for idx,r in enumerate(F(7)[2:],1):
        assert str(idx)==r[0]
        label=r[3]
        key=label.replace('(校本部)','')

        key=key.replace('番周区','番禺区').replace('番闽区','番禺区').replace('番禹区','番禺区').replace('番区','番禺区').replace('围山','禺山').replace('番围','番禺').replace('郑中均','郑中钧')
        key=key.replace('广维煜','邝维煜').replace('广推煜','邝维煜').replace('(雅正校','(雅正校区)')if key.endswith('(雅正校')else key.replace('广维煜','邝维煜')
        if key=='广州市第七中学(桂花校区)':key='广州市第七中学(麓湖校区)'
        names=[key] if idx!=50 else [v for v in ct if '第一一三中学('in v]
        if idx==50:assert '第——三' in key and len(names)==2
        for name in names:
            assert name in ct and name not in done,(idx,name)
            rec=ct[name]
            done.add(name)
            ref=[s['score']for s in rec['previousHouseholdCutoffs']]+[rec['threeYearAverage'],rec['publishedMinimum']]
            got=[int(t)for t in r[4:9]]
            labelnote='校名一致' if label==name else '校本部' if label.replace('(校本部)','')==name else '旧称；见官方说明' if idx==29 else '原校→分校；见官方说明' if idx==50 else '名称识别复核'
            if got==ref:tag='一致'
            elif got[:3]==ref[:3] and got[3:]==[ref[3]+1,ref[4]+1] and sum(got[:3])%3==2:tag='相差1分：原图符合四舍五入，官方去尾'

            elif name=='广州外国语学校' and got[2]==700 and ref[2]==733:tag='批次不同：按第一批外语类'
            else:tag='另需回图查明'
            ledger.append([idx,rec['schoolName'],rec['schoolId'],labelnote,tag,' / '.join(map(str,ref[:3])),ref[3],ref[4],got[4]-ref[4],sources[rec['sourceId']],J['7']['hash']])
    for name,rec in ct.items():
        if name in done:continue
        ledger.append(['',rec['schoolName'],rec['schoolId'],'','官方另列校区',' / '.join(str(t['score']or'—')for t in rec['previousHouseholdCutoffs']),rec['threeYearAverage'],rec['publishedMinimum'],'',sources[rec['sourceId']],J['7']['hash']])
    print('控制线分类',Counter(t[4]for t in ledger))
    assert len(ledger)==len(co)
    write_table('77-2026预测参考图与官方名额控制表.csv',['参考图序号','官方对应校名','系统学校ID','名称处理','复查结论','控制表采用2023至2025分数','官方取整均分','官方控制值','图中预测减官方值','官方原表','参考图SHA256'],ledger)
def check_auto():
    plans=d('autonomous-plan-history')['records']
    v24={x['schoolName']:x for x in plans if x['year']==2024}
    year25=[x for x in plans if x['year']==2025]
    assert len(year25)==56
    aliases={25:'广州市第七中学',33:'广州市海珠外国语实验中学',36:'广州市天河外国语学校'}
    ledger=[]
    def grade(t):
        g=re.match('^(4C|4B|3B1C)',t)
        return g[0]if g else ''
    def threshold(t):return t.replace('普通高中','').replace('投档','').split(':标黄')[0]
    for i,p in enumerate(year25,1):
        rules=F(12)[i+2]
        guide=F(13)[i+1]
        both=F(14)[i+1]
        assert i==p['sequence']
        if i<56:assert rules[1]==both[2],(i,rules[1],both[2])
        assert int(guide[4])==p['plan']==int(both[4])
        assert grade(guide[6])==grade(rules[5])==p['referenceGrade']
        assert threshold(guide[5])==threshold(rules[4])==threshold(p['cutoff'])
        for year,row in [(2025,p),(2024,v24.get(aliases.get(i,p['schoolName'])))]:
            if not row:
                assert not both[3].isdigit()
                continue
            category='同名校区'if i not in aliases or year==2025 else '2024年原校；不是现校区独立计划'
            diff=[]
            if year==2024:
                if str(row['plan'])!=both[3]:diff.append('计划数')
                if threshold(row['cutoff'])!=threshold(rules[2]):diff.append('控制梯度')
                if row['referenceGrade']!=grade(rules[3]):diff.append('等级')

            ledger.append([year,i,row['schoolName'],category,'、'.join(diff)+'需以官方为准' if diff else '计划、梯度及等级对应',
             row['plan'],row['control'],row['cutoff'],row['referenceGrade'],row['guideUrl']+'#page='+str(row['pdfPage']),
             'https://gzzk.gz.gov.cn/gkmlpt/content/9/9640/post_9640240.html'if year==2024 else row['noticeUrl']])
    print('自招校年组合',len(ledger),Counter(r[4]for r in ledger))
    assert len({(r[0],r[2])for r in ledger})==106
    write_table('78-2024及2025自招汇总图对照.csv',['年度','参考图行号','官方校名','口径','复核','计划','按当年梯度折算','官方要求','等级','官方指南与页码','核对原表或梯度'],ledger)

of4=[t for t in adm if t['year']==2024 and t['ownership']=='公办' and t['batch']==4 and t['candidateType']=='户籍生'and '综合'not in t['schoolName']]
extra=lambda b:[t for t in adm if t['year']==2024 and t['ownership']!='公办' and t['batch']==b]
m1=[2,1,8,7,18,6,5,3,4,9,12,10,11,21,20,22,19,13,14,17,16,15,23,24,25]
m3=[13,14,8,1,11,4,2,12,15,5,9,3,7,16,10,6,0,23,17,21,22,18,19,20,*range(24,40)]
m4=[23,29,2,24,4,12,17,26,3,19,33,22,1,30,32,13,10,34,21,20,5,6,7,8,9,11,14,15,16,18,25,27,28,31,0]
def mapping():
    labels=[]
    for idx,n in enumerate(m1):
        for pixel,typeName in enumerate(('户籍生','随迁子女')):
            labels.append([1,4+idx*2+pixel,of4[n-1],typeName])
    for idx,n in enumerate(m3+m4):
        labels.append([4,idx+4,extra(3 if idx<40 else 4)[n-1]if n else next(t for t in adm if t['year']==2023 and ('英豪学校（公费班）'if idx==16 else'博罗县东江')in t['schoolName']),'户籍生'])
    return labels

def historic_record_match(i,k,record,kind,year):
    direct=[t for t in adm if t['year']==year and t['schoolId']==record['schoolId']and t['candidateType']==kind]
    if direct:
        assert len(direct)==1
        return direct[0],'同名同项目'
    if i!=4:return None,''
    name=record['schoolName']
    # Only link to official past labels; different campus / track is not a school-wide admission.
    if year==2022 and k in (5,21,22,23,24,44,47,70):
        test=lambda t:re.sub('（原[^（）]+）','',t)==name
        status='当年原表另注旧名'
    elif year in (2022,2023)and k==75:
        test=lambda t:t=='广州南洋英文学校'
        status='旧名，以2024原表注明关系'
    elif year==2023 and k in (28,29,30,31,32,34,41) or year==2022 and k==41:
        old=name.replace('（荔湾校区）','（本部校区）' if k==31 else '').replace('（白云校区）','').replace('（海珠校区）','').replace('（鹤洞校区）','')
        if k==32:old=old.replace('（AP课程）','')
        test=lambda t:t==old
        status='院校旧称或方向未单列，不能混入现校区模型'
    else:return None,''
    candidates=[r for r in adm if r['year']==year and r['candidateType']==kind and r['ownership']==record['ownership']and test(r['schoolName'])]
    assert len(candidates)<=1
    return candidates[0]if candidates else None,status

def check_admissions():
    out=[]
    marks={(int(a['图ID']),int(a['行']),int(a['列'])):a for a in table(80)}
    pairs=mapping()
    assert hashlib.sha256('|'.join(t['schoolId'] for _,_,t,_ in pairs).encode()).hexdigest()=='78d5d68a2aab18b4415b45527579f7db6e157ba1596fb697664470c1b87a5f7f','校序已变化，请重新核验对照表'
    for i,k,t,cat in pairs:
        for y in [2024,2023,2022]:
            ix=(4 if i==1 else 2)+3*(2024-y)
            guess=F(i)[k][ix:ix+3]
            method=[]
            for col in range(ix,ix+3):
                a=marks.get((i,k,col))
                if not a:continue
                assert a['SHA256']==J[str(i)]['hash']
                if col!=ix+1 and int(a['一致次数'])>=3 and re.fullmatch('[4-7][0-9]{2}',a['局部识别']):
                    guess[col-ix]=a['局部识别']
                    method.append('局部复读')
                if col==ix+1 and a['同表字形候选']:
                    guess[col-ix]=a['同表字形候选']
                    method.append('同表字形近似，仍可查原图')
            r,kind=historic_record_match(i,k,t,cat,y)
            score_words=any(re.search(r'[4-7]\d{2}',s)for s in guess)
            exp=[r[s]for s in ('cutoffScore','lastVolunteerNo','lastCandidateScore')]if r else ['','','']
            if r:
                if guess==list(map(str,exp)):tag='三项对应'
                elif str(exp[0])==guess[0]:tag='最低分相同，末位列需对照'
                elif not re.fullmatch('[4-7]\\d{2}',guess[0]):tag='疑似尾行水印；按官方原表'
                else:tag='差异需查原表'
            elif score_words:tag='另有分数，待核校名/项目'
            else:tag='无明确分数，不作零分'
            out.append(['第四批公办'if i==1 else '民办与合作项目',k//2-1 if i==1 else k-3,
             t['schoolName'],y,'统一'if r and r.get('unifiedThreshold')else cat if i==1 else '统一列待核',
             r['batch']if r else '',r['schoolName']if r else '',kind,tag,*exp,
             sources[r['sourceId']]if r else '',J[str(i)]['hash'],'；'.join(dict.fromkeys(method))or'原格文字'])

    print('普通与单列计划',Counter(r[8]for r in out))
    print([(r[1],r[3])for r in out if r[8].startswith(('另有','差异'))])
    assert len(out)==375
    write_table('79-公办与民办项目三年分数图逐行对照.csv',['参考组','行号','参考对象定位','年份','报考口径','官方批次','官方校名','映射','复核','官方最低分','官方末位志愿','官方末位分数','官方原表','原图SHA256','图中读数方式'],out)
if __name__=='__main__':
    check_bands()
    check_quota()
    check_auto()
    check_admissions()
