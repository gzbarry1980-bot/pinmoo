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

import sys,zipfile,unicodedata,fitz
import xml.etree.ElementTree as ET
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'tmp/zhongkao-audit-libs'))
from concurrent.futures import ProcessPoolExecutor
# Local-only pre-screening. Do not store readable PII, Office metadata or PDF links.
tests={
  '联系号码或电子邮箱':r'(?<!\d)(?:\+?86)?1[3-9]\d{9}(?!\d)|[\w.-]+@[\w.-]+\.(?:cn|org|com|net)(?![a-z])',
  '疑似证件长号':r'(?<!\d)\d{6}(?:19|20)\d{2}[01]\d[0-3]\d\d{3}[\dx](?!\d)',
  '分享限制字样':r'不得(?:向外|对外)?(?:传播|转发|外传)|(?:禁止|严禁|请勿|不许|不要)(?:外传|分享|截屏|转载|上传|转发)|仅限内部|内部资料|会员专属|私密信息',
  '账号或考生信息字样':r'准考证|考生号|学籍号|身份证号|验证码|微信号|密码|家长电话|联系家长|分班名单|录取名单|考生成绩单',
  '二维码或社交引导字样':r'二维码|扫一扫|扫码|加微信|家长群|QQ群|长按识别|微信咨询'
}
tests={k:re.compile(v,re.I) for k,v in tests.items()}
office={'.docx','.pptx','.xlsx'}
def inspect(task):
    i,name,h=task
    f=Path(name)
    assert sha(f)==h
    ext=f.suffix.lower()
    flags=defaultdict(set)
    def screen(t,location):
        t=unicodedata.normalize('NFKC',t)
        # Do not join a page of a score table into a long numeric identifier.
        t=re.sub(r'(?<=[\u4e00-\u9fa5])\s+(?=[\u4e00-\u9fa5])','',t)
        for label,rx in tests.items():
            if rx.search(t):flags[label].add(location)
    units=0
    empty=0
    if ext=='.pdf':
        fitz.TOOLS.mupdf_display_warnings(False)
        fitz.TOOLS.mupdf_display_errors(False)
        with fitz.open(f) as doc:
            screen(' '.join(str(doc.metadata.get(k) or '') for k in ['author','title','subject','keywords']),'元信息')
            if doc.embfile_count():flags['有内嵌附件'].add('文档')
            for page in doc:
                units+=1
                t=page.get_text()
                if len(re.sub(r'\s+','',t))<50:empty+=1
                screen(t,units)
                for link in page.get_links():
                    if link.get('uri') or link.get('file'):
                        flags['含外部链接'].add(units)
                for ann in page.annots():
                    if ann.type[1]=='Ink': flags['手写批注'].add(units)
                    screen(' '.join(str(v or '') for v in ann.info.values()),units)
                for form in page.widgets():
                    if form.field_value and form.field_value!='Off':flags['有填值表单'].add(units)
    elif ext in office:
        with zipfile.ZipFile(f) as stream:
            for member in stream.namelist():
                if member.endswith('.rels'):
                    for elem in ET.fromstring(stream.read(member)):
                        if elem.attrib.get('TargetMode')=='External':flags['含外部链接'].add('关系')
                if '/media/' in member or '/embeddings/' in member:flags['插图或内嵌对象'].add('文档')
                if not member.endswith('.xml'):continue
                elem=ET.fromstring(stream.read(member))
                text=' '.join(elem.itertext())
                units+=1
                screen(text,units)
    elif ext in {'.doc','.ppt'}:
        import olefile
        with olefile.OleFileIO(str(f)) as doc:
            for member in doc.listdir():
                units+=1
                raw=doc.openstream(member).read()
                for ofs in [0,1]:screen(raw[ofs:].decode('utf-16-le',errors='ignore'),units)
        flags['二进制仅筛可读片段'].add('文档')
    else:
        units+=1
        screen(read(f),1)
    return i,[h,ext,units,empty,'、'.join(sorted(flags)), '；'.join(k+':'+','.join(map(str,sorted(v,key=lambda n:str(n).zfill(6)))) for k,v in sorted(flags.items()))]

if __name__=='__main__':
    files={}
    for row in table(1):
        path=path_of(row)
        if path.suffix.lower() not in office|{'.pdf','.doc','.ppt','.txt','.md','.csv','.html'}: continue
        files.setdefault(row['SHA256'],[row['来源']+'/'+row['路径'],path])
    for path in sorted((audit/'官方原件对照').rglob('*')):
        if path.suffix.lower() in {'.pdf','.doc'}:files.setdefault(sha(path),['核/'+str(path.relative_to(audit).as_posix()),path])
    for path in sorted((audit/'回查定位原件').rglob('*.pdf')):
        files.setdefault(sha(path),['核/'+str(path.relative_to(audit).as_posix()),path])
    work=[(k[0],str(k[1]),h)for h,k in files.items()]
    print('本地核文档',len(work),flush=True)
    with ProcessPoolExecutor(max_workers=2)as pool:
        rows=[[i,*r] for i,r in pool.map(inspect,work)]
    write_table('53-逐文档文字层与附件信号.csv',['位置','SHA256','类型','页或部件数','不足50字的PDF页数','复查信号','所在页或部件序号'],rows)
    print('完成',len(rows),'PDF页',sum(r[3] for r in rows if r[2]=='.pdf'),'少字页',sum(r[4]for r in rows))
    print(Counter(k for r in rows for k in r[5].split('、') if k))
