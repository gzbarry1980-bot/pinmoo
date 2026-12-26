"""Official plans for display only. Link historical rooms separately by verified 2025 campus ID."""
from pathlib import Path
from collections import Counter,defaultdict
import csv, fitz, hashlib, json,re,unicodedata
dir=Path(__file__).resolve().parents[2]
tmp=dir/'tmp/zhongkao-official'
base=dir/'guangzhou-zhongkao'
data=base/'data'
private=base/'research/member-update-20261206/本地核验'
def load(f):return json.loads(f.read_text(encoding='utf-8-sig'))
def sha(path):
    with path.open('rb')as f:return hashlib.file_digest(f,'sha256').hexdigest()
def clean(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s))
def early(year):
    # The 2021 and 2022 PDFs split full-width digits off into a separate
    # text layer. Read spans in the printed cell instead of guessing the split.
    pdf=tmp/f'{year}-official-guide.pdf'
    guide=load(data/f'plan-guide-{year}.json')
    assert sha(pdf)==guide['sha256']
    docs=defaultdict(list)
    for row in guide['records']:docs[row['pdfPage']].append(row)
    with fitz.open(pdf) as f:
        for number,records in docs.items():
            p=f[number-1]
            t=p.find_tables().tables[0]
            used=0
            for row,raw in zip(t.rows,t.extract()):
                if not clean(raw[0]or'').isdigit():continue
                ref=records[used]
                assert int(clean(raw[0]))==ref['guideRow']
                label=''.join(sp['text']for b in p.get_text('dict',clip=row.cells[-1])['blocks']for li in b.get('lines',[])for sp in li['spans'])
                yield ref,clean(label)
                used+=1
            assert used==len(records)

def phones(text):
    # Public admissions landlines only; never include personal/mobile numbers.
    result=[]
    left=clean(text).replace('—','-')
    while left:
        left=left.lstrip('、,;/或')
        item=re.match(r'^(?:020-[2-9]\d{7}|0757-\d{8}|0758-\d{7}|1[3-9]\d{9}|[2-9]\d{7})',left)
        if not item:raise ValueError('unexpected phone field')
        phone=item.group()
        left=left[item.end():]
        if phone.startswith('1'):continue
        if '-' not in phone:phone='020-'+phone
        extra=re.match(r'^[-转](\d+?)(?=0(?:20|75[78])-|$)',left)
        if extra:
            phone+=' 转 '+extra[1]
            left=left[extra.end():]
        if phone not in result:result.append(phone)
    return result

def official():
    public={}
    for year in range(2021,2027):
        guide=load(data/f'plan-guide-{year}.json')
        assert sha(tmp/f'{year}-official-guide.pdf')==guide['sha256']
        expected=guide['records']
        if year<2023:items=list(early(year))
        elif year<2026:
            raw=load(tmp/f'plans-{year}.json')
            assert raw['source']['sha256']==guide['sha256']
            source=[(t['page'],t['batch'],r) for t in raw['pages']if t['batch']>2 for r in t['tables'][0] if r[0].isdigit()]
            assert len(source)==len(expected)
            items=[]
            for (page,b,cols),row in zip(source,expected,strict=True):
                assert int(cols[0])==row['guideRow'] and (b,page)==(row['batch'],row['pdfPage'])
                items.append((row,clean(cols[-1])))
        else:
            raw=load(tmp/'verified-guide-tables.json')
            assert raw['sha256']==guide['sha256']
            items=[]
            for entry,row in zip(raw['rows'],expected,strict=True):
                assert row['guideRow']==int(entry['cells'][0]) and entry['cells'][1]==row['programName']and entry['page']==row['pdfPage']
                row['phones']=phones(entry['cells'][6])
                items.append((row,clean(entry['cells'][-1])))
        for r,c in items:
            found=re.search(r'学校总计划(\d+),总宿位(\d+)个',c)
            if year==2026:
                total,beds=r['schoolPlan'],r['beds']
                if found:assert (total,beds)==tuple(int(v)for v in found.groups())
            else:
                assert found,(year,r['programName'])
                total,beds=[int(v)for v in found.groups()]
            ref={'year':year,'total':total,'beds':beds,'page':r['pdfPage'],'row':r['guideRow'],'batch':r['batch']}
            assert 0<=beds<=5000 and 0<total<=5000,(year,r['programName'],beds,total)
            school=public.setdefault(r['schoolId'],{'history':[]})
            assert not any(h['year']==year for h in school['history'])
            school['history'].append(ref)
            if year==2026:school['phones']=r['phones']
        print(year,len(items),sum(bool(r.get('phones'))for r,c in items),flush=True)
    return public

def private_rooms(public):
    files=list(old.glob('04_高中学校介绍/学校汇总信息/*99所*宿舍*.txt'))
    if len(files)!=1:raise ValueError('Private file not located')
    assert sha(files[0])=='e4db8c75fcb82aea75a9a410d31e7f08f63c665241e3241cd958efbb1fe0de21'
    # 2025 guide position (zero-based), locked to specific file editions.
    ix=[24,26,20,21,23,152,28,29,30,34,35,27,33,153,36,37,38,40,42,43,44,45,51,52,46,47,48,49,50,64,63,66,68,65,67,69,166,167,165,53,54,55,56,57,58,59,60,61,62,161,162,160,163,164,70,71,72,73,74,75,76,77,168,169,170,171,87,86,83,84,85,178,179,180,78,79,80,81,82,174,175,91,92,93,94,95,96,97,98,181,182,183,184,88,89,90,185,186,187]
    assert len(set(ix))==len(ix)==99
    guide=load(data/'plan-guide-2025.json')
    assert guide['sha256']=='f6c58b4d789a4cc83fbc893468272515f8ab01b5abfe5af272463273cf64412f'
    lines=[x.strip() for x in files[0].read_text(encoding='utf-8-sig').splitlines() if x.strip()]
    starts=[i for i,x in enumerate(lines) if x=='【学校地址】']
    roomref={}
    rows=[]
    for no,idx in enumerate(ix):
        start=starts[no]
        segment=lines[start:starts[no+1] if no+1<len(starts) else len(lines)]
        title=lines[start-1] if '图' not in lines[start-1] else lines[start-2]
        reference=guide['records'][idx]
        sid=reference['schoolId']
        hist=public[sid]['history']
        last=next(h for h in hist if h['year']==2025)
        current=next((h for h in hist if h['year']==2026),None)
        _,tot,beds,*_=map(int,re.findall(r'\d+',segment[segment.index('【宿位情况】')+1]))
        assert tot==last['total'] and (last['beds']==beds or (title=='圆玄' and beds==450 and last['beds']==500))
        raw=segment[segment.index('【人数安排】')+1]
        rooms={7:'4–6',16:'8（另有小间）',21:'6–7（另有小间）',22:'高一、二 8，高三 4',25:'旧楼 10，新楼 5–6',54:'6（另有小间）'}.get(no)
        if not rooms:
            assert re.fullmatch(r'[0-9-]+人/间',raw)
            rooms=raw.split('人/')[0].replace('-','–')
        roomref[sid]=rooms
        rows.append([sid,title,reference['programName'],rooms,tot,beds,last['beds'],last['page'],'一致' if last['beds']==beds else '冲突，采用官方宿位数',
          current['total'] if current else '',current['beds'] if current else '',current['page'] if current else '',
          '按同名校区核对' if current else '仅历史校名；未移接到更名或拆分校区'])
    assert len(roomref)==99
    with (private/'43-区属高中住宿逐校核对.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.writer(f)
        w.writerow(['项目编号','历史简称','指南名称','2025每间人数（历史参考）','2025总计划','汇总宿位','2025官方宿位','2025文件页','2025比对','2026总计划','2026官方宿位','2026文件页','口径'])
        w.writerows(rows)
    # Local single-browser preview only, no raw membership files served.
    (private/'rooms-preview.json').write_text(json.dumps({'year':2025,'rooms':roomref},ensure_ascii=False),encoding='utf-8')
    print('verified historical rooms',len(rows),sum(r[8]=='一致'for r in rows),'same-name 2026 links',sum(r[9]!='' for r in rows))

if __name__=='__main__':
    import sys
    public=official()
    assert len(public)==330 and sum(len(t['history'])for t in public.values())==1121
    official_ids={r['id']for r in load(data/'schools.json')}
    assert set(public).issubset(official_ids)
    print('above plan',[(k,h['year'],h['total'],h['beds'])for k,v in public.items()for h in v['history']if h['total']<h['beds']][:12])
    if '--private' in sys.argv:
        old=Path('E:/中考资料')
        private_rooms(public)
    if '--write' in sys.argv:
        path=data/'campus-capacity.json'
        text=json.dumps(dict(schema=1,sourceIds={str(year):load(data/f'plan-guide-{year}.json')['sourceId']for year in range(2021,2027)},campuses=public),ensure_ascii=False,separators=(',',':'))+'\n'
        path.write_text(text,encoding='utf-8')
        print(sha(path))
