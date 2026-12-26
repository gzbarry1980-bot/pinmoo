"""Local-only inventory. No network, no extraction, no changes to original materials."""
from __future__ import annotations
from pathlib import Path
from collections import defaultdict, Counter
from concurrent.futures import ProcessPoolExecutor
import csv, hashlib, json, re, zipfile, sys, os, subprocess
import fitz
from PIL import Image

root = Path(__file__).resolve().parents[2] / "guangzhou-zhongkao/research/member-update-20261206"
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tmp/zhongkao-audit-libs"))
legacy = Path("E:/中考资料")
audit = root / "本地核验"
image_types = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
pdf_types = {".pdf"}
office_types = {".docx", ".pptx", ".xlsx", ".zip"}


def save_table(name, headers, rows):
    with (audit / name).open("w", encoding="utf-8-sig", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(headers)
        for row in rows:
            writer.writerow(["'" + cell if isinstance(cell, str) and cell[:1] in {"=", "+", "-", "@"} else cell for cell in row])


def sha(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def files():
    for base, group in [(legacy, "旧"), (root, "补")]:
        for child in sorted(base.iterdir()):
            if child == audit or child.name.startswith(("_", ".")) or child.is_symlink():
                continue
            if base == legacy and not re.match(r"^\d\d_", child.name):
                continue
            for f in sorted(child.rglob("*")) if child.is_dir() else [child]:
                if f.is_file() and not f.is_symlink() and not any(p.startswith(".") for p in f.relative_to(base).parts):
                    yield group, f.relative_to(base).as_posix(), f


def check_rar(file, data):
    import rarfile
    with rarfile.RarFile(file) as archive:
        items = [m for m in archive.infolist() if m.is_file()]
        if archive.needs_password() or sum(m.file_size for m in items)>2500000000:
            raise ValueError("压缩包需手动检查")
        checked = json.loads(subprocess.check_output(["node", str(Path(__file__).with_name("audit-rar.cjs")),str(file)],timeout=80))
        if len(checked) != len(items) or any(m.filename!=name or m.CRC!=crc for m,(name,h,crc) in zip(items,checked)):
            raise ValueError("RAR 目录与解压校验结果不符")
        data["members"]=[[name,h] for name,h,crc in checked]
        data["risk"].append("扩展名与格式不同")
        data["status"]=f"实为RAR，逐文件CRC通过{len(items)}项"


def inspect(file):
    ext = file.suffix.lower()
    data = {"status": "未检查格式", "pages": [], "warnings": [], "blank": [], "risk": []}
    try:
        if not file.stat().st_size:
            raise ValueError("空文件")
        if ext in pdf_types:
            fitz.TOOLS.mupdf_display_errors(False)
            fitz.TOOLS.mupdf_display_warnings(False)
            fitz.TOOLS.mupdf_warnings()
            with fitz.open(file) as doc:
                if doc.needs_pass or not doc.page_count:
                    raise ValueError("需密码或无页")
                for i, page in enumerate(doc, 1):
                    pix = page.get_pixmap(matrix=fitz.Matrix(0.55, 0.55), colorspace=fitz.csGRAY, alpha=False)
                    raw = pix.samples
                    if min(raw) > 249:
                        data["blank"].append(i)
                    text = re.sub(r"\s+", "", page.get_text())
                    data["pages"].append([hashlib.sha256(raw).hexdigest(), hashlib.sha256(text.encode()).hexdigest() if len(text) > 70 else ""])
                    if re.search(r"请勿外传|禁止外传|不得外传|严禁外传|仅限内部", text):
                        data["risk"].append("限制外传提示")
                    if re.search(r"(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{17}[\dXx](?!\d)", text):
                        data["risk"].append("疑似联系方式或证件号码")
                    warning = fitz.TOOLS.mupdf_warnings()
                    if warning:
                        data["warnings"].append(i)
                data["status"] = "逐页渲染通过"
        elif ext in image_types:
            with Image.open(file) as im:
                im.verify()
            with Image.open(file) as im:
                im.load()
                data["size"] = f"{im.width}×{im.height}"
                data["format"] = im.format
                data["status"] = "像素可读"
                if im.width < 32 or im.height < 32:
                    data["risk"].append("疑似占位图")
                if im.format.lower().replace("jpeg", "jpg") != ext[1:].replace("jpeg", "jpg"):
                    data["risk"].append("扩展名与格式不同")
        elif ext in {".doc",".ppt",".xls"}:
            import olefile
            with olefile.OleFileIO(str(file)) as ole:
                for member in ole.listdir():
                    if len(ole.openstream(member).read())!=ole.get_size(member):
                        raise ValueError("OLE 数据流不完整")
                data["status"]="OLE 数据流可读"
        elif ext==".zip" and not zipfile.is_zipfile(file):
            check_rar(file,data)
        elif ext in office_types:
            with zipfile.ZipFile(file) as z:
                if any(m.flag_bits & 1 for m in z.infolist()):
                    raise ValueError("加密压缩包")
                if sum(m.file_size for m in z.infolist()) > 2500000000:
                    raise ValueError("解压总大小需另行核验")
                if z.testzip() is not None:
                    raise ValueError("CRC不一致")
                data["status"] = "CRC通过"
                if ext == ".zip":
                    data["members"] = []
                    for m in z.infolist():
                        if not m.is_dir():
                            with z.open(m) as handle:
                                data["members"].append([m.filename, hashlib.file_digest(handle, "sha256").hexdigest()])
        elif ext in {".json",".py",".csv",".html"}:
            text = file.read_text(encoding="utf-8-sig")
            if ext==".json":
                json.loads(text)
            data["status"]="清单或辅助文本可读"
        elif ext in {".txt", ".md"}:
            text = file.read_text(encoding="utf-8-sig")
            data["status"] = f"可读取{len(text)}字符"
            if re.search(r"(?<!\d)1[3-9]\d{9}(?!\d)|(?<!\d)\d{17}[\dXx](?!\d)|微信号", text):
                data["risk"].append("疑似联系方式或证件号码")
            if re.search(r"勿外传|禁止外传|不得外传|严禁外传|仅限内部", text):
                data["risk"].append("限制外传提示")
            if re.search(r"群聊|昵称|个人信息|同学.{0,12}\d{3}分|考生姓名|考号", text):
                data["risk"].append("需核人名与成绩")
        elif ext == ".mp4":
            import cv2
            reader = cv2.VideoCapture(str(file))
            expected = int(reader.get(cv2.CAP_PROP_FRAME_COUNT))
            frames = 0
            while reader.grab():
                frames += 1
            reader.release()
            if not expected or frames != expected:
                raise ValueError(f"解码帧数 {frames}/{expected}")
            data["status"] = f"视频逐帧可读{frames}帧，未核音轨"
    except Exception as e:
        data["status"] = f"需复查：{e!s}"[:160]
    data["risk"] = sorted(set(data["risk"]))
    return data


def digest(item):
    group, name, f = item
    return group, name, f, f.stat().st_size, sha(f)


def examine(item):
    h, path = item
    return h, inspect(path)


def priority(r):
    path = r[1]
    return (r[0] != "旧", "/解压文件/" in path, "待确认其他来源" in path, "复核" not in path, len(path), path)


def run():
    audit.mkdir(exist_ok=True)
    records = list(files())
    print(f"索引原文件 {len(records)}", flush=True)
    cache_file = audit / "逐页指纹.json"
    cache = json.loads(cache_file.read_text(encoding="utf-8")) if cache_file.exists() else {}
    groups = defaultdict(list)
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 2)) as workers:
        for r in workers.map(digest, records, chunksize=10):
            groups[r[4]].append(r)
        for rows in groups.values():
            rows.sort(key=priority)
        print("字节核验完成", len(groups), flush=True)
        tasks = [(h, rows[0][2]) for h, rows in groups.items() if h not in cache or cache[h]['status'].startswith(('需复查','未检查'))]
        for i, (h, result) in enumerate(workers.map(examine, tasks, chunksize=2), 1):
            cache[h] = result
            if i % 100 == 0:
                print(f"验证格式 {i}/{len(tasks)}", flush=True)
                cache_file.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    cache_file.write_text(json.dumps(cache, ensure_ascii=False), encoding="utf-8")
    report(groups, cache)


def report(groups, cache):
    entries, links, issues, pages, members = [], [], [], [], []
    visual, text = defaultdict(set), defaultdict(set)
    tally = Counter()
    def label(record):
        return record[0] + "/" + record[1]
    for h, records in sorted(groups.items(), key=lambda item: priority(item[1][0])):
        canonical = label(records[0])
        info = cache[h]
        for name, inside in info.get("members", []):
            members.append([canonical, name, inside, label(groups[inside][0]) if inside in groups else "仅在压缩包内或与现存文件不同"])
        if info["pages"]:
            seen, common = Counter(), Counter()
            for v, t in info["pages"]:
                seen.update(visual[v])
                if t:
                    common.update(text[t])
            for other in set(seen) | set(common):
                if max(seen[other], common[other]) >= min(2, len(info["pages"])):
                    pages.append([canonical, len(info["pages"]), other, seen[other], common[other]])
            for v, t in info["pages"]:
                visual[v].add(canonical)
                if t:
                    text[t].add(canonical)
        for i, (group, name, file, size, _) in enumerate(records):
            kind = "旧档" if group == "旧" else "与旧档相同" if records[0][0] == "旧" else "本次同内容副本" if i else "本次不同字节"
            flags = info["risk"].copy()
            if "解压文件/" in name or "待确认其他来源" in name:
                flags.append("来源或解压版本待核")
            if "群聊" in name or file.suffix.lower() in image_types:
                flags.append("图像或群聊应人工核私隐")
            if name.endswith("manifest.json") or file.suffix in {".py", ".json", ".csv", ".html"} or name == "核对进度.md":
                flags.append("非正文")
            item = [group, name, size, h, kind, canonical, info["status"], len(info["pages"]) or info.get("size",""), ",".join(map(str,info["warnings"])), ",".join(map(str,info["blank"])), "；".join(flags)]
            entries.append(item)
            tally[kind] += 1
            if i:
                links.append([h, canonical, label(records[i]), kind])
            if info["status"].startswith(("需复查", "未检查")) or info["warnings"] or info["blank"] or any(x in flags for x in ["疑似占位图","扩展名与格式不同","来源或解压版本待核","限制外传提示"]):
                issues.append(item)
    header = ["来源","路径","字节","SHA256","归类","同内容首选位置","可读校验","页数或尺寸","格式警告页","近白页","复查提示"]
    save_table("01-文件全量清单.csv", header, entries)
    save_table("02-重复来源映射.csv", ["SHA256","保留关联","副本路径","范围"], links)
    save_table("03-逐页相似项.csv", ["本卷","本卷页数","已见资料","一致渲染页数","一致文字页数"], sorted(pages))
    save_table("04-需人工复查.csv", header, issues)
    save_table("05-压缩包逐项对照.csv", ["来源","包内路径","SHA256","本地相同文件"], members)
    print(json.dumps(dict(tally), ensure_ascii=False))
    print("单独内容的PDF及页数", sum(bool(cache[h]["pages"]) for h in groups), sum(len(cache[h]["pages"]) for h in groups))
    print("异常/警告/其他复查",len(issues),"包内文件",len(members),"疑似整卷或部分重合",len(pages))


if __name__ == "__main__":
    run()
