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

import importlib.util
import os,unicodedata
from concurrent.futures import ProcessPoolExecutor
spec=importlib.util.spec_from_file_location('exam_headers', Path(__file__).with_name('check-exam-headings.py'))
exam=importlib.util.module_from_spec(spec)
spec.loader.exec_module(exam)
np,cv2,fitz=exam.np,exam.cv2,exam.fitz
def local_path(val):
    source,rest=val.split('/',1)
    assert source in ('补','旧')
    return (root if source=='补' else old)/rest
def clean(t):
    return re.sub(r'\s','',unicodedata.normalize('NFKC',t))
def save(cache, data):
    work=cache.with_suffix('.inprogress')
    work.write_text(json.dumps(data,ensure_ascii=False,indent=1),encoding='utf-8')
    work.replace(cache)

tests={
'音乐':r'音乐|作曲家|交响曲|民歌|曲调|乐章','地理':r'地理|经纬|纬度|经度|地球|地形|气候|地势|海拔|经线',
'信息科技':r'信息科技|十进制|二进制|计算机|Python|Flash|图层|程序设计',
'语文':r'语文|文言文|错别字|加点字|字音|成语|文段|作文|注音|诗句|古诗|阅读下面|错别|字形',
'数学':r'数学|二次根式|一次函数|解方程|三角形|实数|有理数|分式|全等|整式|相似|四边形|函数|代数式|抛物线|方程|平行线|点[A-Z]在|a=|正多边形|角平分线|几何|数轴|平方根|正方形|绝对值|坐标|不等式',
'英语':r'英语|词汇表|单词|英译汉|汉译英|Wordsandphrases|Unit[1-9]|the[a-z]{4}|Readand|please|选择最佳答案填空|语法选择',
'物理':r'物理|能量|电功率|重力|运动与力|量程|电阻|机械能|电压|电流|质量|静电|电路|电动机|热量|内能|机械效率|惯性|分子运动|汽油机',
'化学':r'化学|氯化|过滤|氧气|二氧化|硫酸|溶液|氢氧化|反应前|元素|稀酸|盐酸|试剂|混合物',
'生物':r'生物|遗传|细胞|染色体|植物|生态系统|光合作用|果实|无机盐|花粉',
'历史':r'历史|史料|中国古代|中国近代|朝代|帝国|汉朝|辛亥|民国',
'道法':r'道德与法治|道法|道德与法律|思想品德|思想政治|社会主义核心价值观',
'美术':r'美术|经典名作|透视法|山水画|工笔|画家|绘画',
'禁毒':r'禁毒|毒品危害|毒品预防|戒毒',
'自招':r'自主招生|自招试题|自主招考',
'答题卡':r'答题卡|填涂|答题区域|考生粘贴|条形码'}
def scan(arg):
    t,path=arg
    f=local_path(path)
    assert sha(f)==t
    hits={}
    if f.suffix.lower()=='.mp4':
        titles=json.loads(read(audit/'试卷及实验卷首全量.json'))[t]['首部']
        return t,{'视频抽帧':{s:len(re.findall(p,''.join(titles),re.I)) for s,p in tests.items() if re.search(p,''.join(titles),re.I)}}
    fitz.TOOLS.mupdf_display_errors(False);fitz.TOOLS.mupdf_display_warnings(False)
    with fitz.open(f) as pdf:
        for n in dict.fromkeys([0,1,2,3,len(pdf)//2,len(pdf)-1]):
            if n>=len(pdf):continue
            page=pdf[n]
            body=clean(page.get_text())
            if len(re.findall('[一-龥]',body))<35:
                zoom=min(2,1040/page.rect.width)
                pix=page.get_pixmap(matrix=fitz.Matrix(zoom,zoom),alpha=False,colorspace=fitz.csRGB)
                body+=clean(exam.recognize(np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,3)))
            labels={s:len(re.findall(p,body,re.I)) for s,p in tests.items() if re.search(p,body,re.I)}
            hits[str(n+1)]=labels
            if n>0 and (max(labels.values(),default=0)>=5 or len(hits)>=3 and any(sum(rr.values())>3 for rr in hits.values())):break
    return t,hits
if __name__=='__main__':
    catalog=table(1)
    corrected={r['SHA256']:r['同内容首选位置'] for r in catalog if '�' in r['路径']}
    package={r['SHA256']:r['包内路径'] for r in table(5)}
    for h,p in corrected.items():assert sha(local_path(p))==h and Path(package[h]).name==Path(p).name
    batch=[r for r in table(32) if '未' in r['判定'] or r['判定']=='科目需核']
    cache=audit/'卷内学科抽样.json'
    checks=json.loads(read(cache)) if cache.exists() else {}
    todo={r['SHA256']:corrected.get(r['SHA256'],r['路径']) for r in batch if r['SHA256'] not in checks}
    with ProcessPoolExecutor(max_workers=2) as pool:
        for h,res in pool.map(scan,todo.items()):
            checks[h]=res
            save(cache,checks)
            if len(checks)%20==0:print('复查进度',len(checks),flush=True)
    rows=[]
    for r in batch:
        h=r['SHA256']
        path=corrected.get(h,r['路径'])
        evidence=checks[h]
        counts=sum((Counter(z) for z in evidence.values()),Counter())
        main='、'.join(s for s,n in counts.most_common() if n>=2)
        if '�' in r['路径']:tag='原包文件名与正确解压件同字节'
        elif r['判定']=='科目需核':tag='冲突单独见表37'
        elif '答题卡' in path:tag='答题卡单列，不能代替整卷'
        elif r['文件名科目'] and counts[r['文件名科目']]>0:tag='抽样题面有对应学科线索'
        elif not r['文件名科目'] and main:tag='题面有学科线索，合卷不拆分'
        else:tag='仅有弱线索，需对照'
        rows.append([tag,path,r['文件名科目'],main,','.join(evidence),h,r['路径']])
    write_table('50-卷内学科及原包正确文件名.csv',['回查','使用位置','文件名学科','抽样线索非完整目录','页号','SHA256','原目录'],rows)
    print(len(rows),Counter(r[0] for r in rows))
