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

import pypdfium2 as pdfium
import numpy as np
from contextlib import closing
def run():
    checked=set()
    items=[]
    count=0
    for row in table(4):
        file=path_of(row)
        if file.suffix.lower()!='.pdf' or row['SHA256'] in checked:
            continue
        checked.add(row['SHA256'])
        assert sha(file)==row['SHA256']
        warnings=set(int(n) for n in row['格式警告页'].split(',') if n)
        blank=[]
        failed=[]
        pages=0
        try:
            with pdfium.PdfDocument(str(file)) as doc:
                pages=len(doc)
                assert pages==int(row['页数或尺寸'])
                for i in range(pages):
                    try:
                        with closing(doc[i]) as page:
                            image=page.render(scale=0.9 if i+1 in warnings else 0.46,grayscale=True)
                            if np.min(image.to_numpy())>249:
                                blank.append(i+1)
                            image.close()
                            count+=1
                    except Exception as err:
                        failed.append(str(i+1)+':'+type(err).__name__)
        except Exception as err:
            failed.append(type(err).__name__)
        items.append([row['来源'],row['路径'],row['SHA256'],pages,len(warnings),','.join(map(str,blank)),','.join(failed),
            '需复查' if failed or blank else '两套引擎逐页可渲染，未见整页空白'])
    write_table('14-警告文档独立引擎复验.csv',['来源','路径','SHA256','页数','首次警告页数','二次近白页','二次失败页','可读性'],items)
    print('复核PDF',len(checked),'页',count,'待复查',sum(1 for r in items if r[-1]=='需复查'),[r[-2][:32] for r in items if r[-2]][:2])
if __name__=='__main__':
    run()
