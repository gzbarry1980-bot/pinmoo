"""Read only published special programme totals; raw guide data stays in tmp."""
import json, hashlib, fitz, unicodedata, re
from pathlib import Path
root=Path(__file__).resolve().parents[2]
tmp=root/'tmp/zhongkao-official'
data=root/'guangzhou-zhongkao/data'
read=lambda path: json.loads(path.read_text(encoding='utf-8-sig'))
clean=lambda s: re.sub(r'\s','',unicodedata.normalize('NFKC',s or ''))
tables={2021:(78,642,160),2022:(89,764,330),2023:(80,802,600),2024:(88,1135,600),2025:(84,1184,600),2026:(58,1222,720)}
def parse(y):
    guide=read(data/f'plan-guide-{y}.json')
    f=tmp/f'{y}-official-guide.pdf'
    assert hashlib.sha256(f.read_bytes()).hexdigest()==guide['sha256']
    first,fa,hk=tables[y]
    with fitz.open(f) as pdf:
        for pageNo,total,isHK in [(first,fa,False),(first+1,hk,True)]:
            page=pdf[pageNo-1]
            raw=page.find_tables().tables[0].extract()
            a=[[clean(v)for v in line]for line in raw]
            lines=[line for line in a if line[0].isdigit()]
            assert sum(int(l[8]) for l in lines)==total==int(a[-1][8])
            if not isHK and a[-1][9]:
                assert sum(int(l[9]) for l in lines if l[9]!='不限')==int(a[-1][9])
            for no,line in enumerate(lines,1):
                assert no==int(line[0])
                name=line[1].replace('(黄埔校区()播音主持)','(黄埔校区)(播音主持)')
                kind='港澳子弟班' if isHK else ('外语类' if '外语' in name or '外国语' in name else '艺术类')
                if y==2021:
                    rule='普通高中第三梯度投档控制线' if isHK else ('普通高中第一梯度投档控制线' if kind=='外语类' else '普通高中录取最低控制线')
                    assert rule in re.sub(r'[0-9]','',line[-1])
                else:
                    rule=line[-2]
                assert line[7] in ('全市','老三区')
                row={'year':y,'page':pageNo,'number':no,'name':name,'category':kind,'scope':line[7],'seats':int(line[8]),'rule':rule}
                if not isHK:row['migrantCeiling']=int(line[9]) if line[9].isdigit()else line[9]
                if '广州外国语学校(统一计划)' in name:
                    text=clean(page.get_text()).split(name,1)[1]
                    n=re.search(r'学校总计划(\d+),总宿位(\d+)个',text[:200])
                    assert n
                    row.update(total=int(n[1]),beds=int(n[2]))
                yield row

if __name__=='__main__':
    rows=[r for y in tables for r in parse(y)]
    print('By year',[sum(t['year']==y for t in rows)for y in tables])
    print('Control references',sorted(set(t['rule']for t in rows)))
    (tmp/'first-other-plans.json').write_text(json.dumps(rows,ensure_ascii=False,indent=2),encoding='utf-8')
