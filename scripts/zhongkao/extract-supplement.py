"""Unpack only the pinned, public regular high-school supplement workbook."""
from pathlib import Path
from io import BytesIO
from hashlib import sha256
from zipfile import ZipFile

raw = Path('tmp/zhongkao-official')
year23 = (raw / 'supplement-plan-2023.zip').read_bytes()
assert sha256(year23).hexdigest() == '51f628345b67b50dc3767adb3c6c8df343c0902263619421eebf986ef2df9db9'
with ZipFile(BytesIO(year23), metadata_encoding='gb18030') as z:
    (raw / 'supplement-seats-2023.xlsx').write_bytes(z.read('附件1-4/附件1：2023年广州市普通高中补录计划.xlsx'))
archive = (raw / 'supplement-plan-2026.zip').read_bytes()
assert sha256(archive).hexdigest() == '4a19ecef6a6f2a016d8f31c99073e569bfb2b30a952fff98201cbe585252e142'
with ZipFile(BytesIO(archive), metadata_encoding='gb18030') as z:
    inner = z.read('附件/附件2-3.zip')
with ZipFile(BytesIO(inner), metadata_encoding='gb18030') as z:
    sheet = z.read('附件2：2026年广州市普通高中补录计划与最低控制分数线（8449个计划）.xlsx')
(raw / 'supplement-seats-2026.xlsx').write_bytes(sheet)
print(len(sheet), sha256(sheet).hexdigest())
