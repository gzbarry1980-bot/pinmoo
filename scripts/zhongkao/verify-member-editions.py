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

import fitz,runpy
dir=Path(__file__).resolve().parents[2]
assets=dir/'tmp/zhongkao-official'
extract=runpy.run_path(str(dir/'scripts/zhongkao/read-allocation-results.py'))['extract_cells']
def key(text):
    return re.sub(r'\s+','',text).replace('(','（').replace(')','）').replace('（校本部）','')
def verify_2025():
    file=next((root/'招生数据/原始PDF').glob('2025年第二批*pdf'))
    results=json.loads(read(dir/'guangzhou-zhongkao/data/allocation-outcomes-2025.json'))['records']
    expected={(r['sourceSchoolName'],r['schoolName']):r for r in results}
    fields=['cutoffScore','cutoffTieRank','lastCandidateScore','lastVolunteerNo','lastCandidateTieRank']
    check=[]
    scanned=set()
    with fitz.open(file) as doc:
        for i,page in enumerate(doc,1):
            tables=page.find_tables().tables
            if len(tables)!=1:
                print('table',i,len(tables))
            for t in tables:
                for values in extract(page,t):
                    row=[key(v) for v in values]
                    if '送生学校' in row[0] or not any(row) or '最低分数为空' in row[0]:
                        continue
                    if len(row)!=7:
                        print('shape',i,len(row))
                        continue
                    ref=expected.get(tuple(row[:2]))
                    status='未匹配' if not ref else '命中'
                    if ref:
                        if tuple(row[:2]) in scanned:
                            status='重复'
                        if row[2:]!=[str(ref[f] or '') for f in fields]:
                            status='数值有差异'
                        scanned.add(tuple(row[:2]))
                    check.append([i,*row[:2],ref['sourcePage'] if ref else '',status])
    for k in set(expected)-scanned:
        check.append(['',*k,expected[k]['sourcePage'],'官方有，副本未定位'])
    write_table('21-2025年两种排序的名额结果核对.csv',['旧版页','初中','高中或校区','招考办页','五项数据及空格核对'],check)
    print('独立排序校验',Counter(r[-1] for r in check))
def verify_2026():
    ref=next(r for r in table(20) if r['年']=='2026' and '报考指南' in r['校验目录下的公开原件'])
    oldf=old/ref['最相似的原有版本'][2:]
    updf=audit/ref['校验目录下的公开原件']
    detail={47:'特长生计划联系方式修订；以新原表为准，不复制号码',86:'为明学校光大校区（公费班）户籍和随迁招生范围：海珠 → 全市',87:'广州南方学院番禺附中（公费班）总宿位：450 → 540',91:'第四批计划联系方式修订；以新原表为准，不复制号码',92:'大岗中学明确注明因宿舍楼改造暂时无宿位',93:'为明学校光大校区范围：海珠 → 全市；广州南方学院番禺附中总宿位：450 → 540'}
    rows=[]
    with fitz.open(oldf) as oldpdf,fitz.open(updf) as updated:
        assert len(oldpdf)==len(updated)==209
        for i,(a,b) in enumerate(zip(oldpdf,updated),1):
            text1=key(a.get_text())
            text2=key(b.get_text())
            if text1==text2:continue
            assert i in detail
            rows.append([i,detail[i],oldf.relative_to(old),ref['招考办']+'#page='+str(i),sha(oldf),ref['SHA256']])
    assert len(rows)==6
    write_table('22-2026年报考指南修订页.csv',['PDF页','差异摘要','E盘旧档相对位置','招考办核对页','旧版SHA256','官方版SHA256'],rows)
if __name__=='__main__':
    verify_2026()
    verify_2025()
