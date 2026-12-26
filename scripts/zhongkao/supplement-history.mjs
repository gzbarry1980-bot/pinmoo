// Historical reference only. Never imported by admissions engine or recommendation model.
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {htmlRows} from './data-lib.mjs';

const official=new URL('../../tmp/zhongkao-official/',import.meta.url);
const target=new URL('../../guangzhou-zhongkao/data/',import.meta.url);
const raw=name=>fs.readFile(new URL('supplement-'+name,official));
const json=async name=>JSON.parse(await raw(name+'.json'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const hashes={
  "2021": [
    "6e01a0dfa81d980f0ef9fda6fe53c33cec1a0927fffd9ae498bbf9e34325433f",
    "e75924229c4ab83ea52653b9778dd00105c011858ff9ce1a36aa5df5419ca1fa",
    "e75924229c4ab83ea52653b9778dd00105c011858ff9ce1a36aa5df5419ca1fa"
  ],
  "2022": [
    "7c0bd7e534088b0a64223771ee97d4bd22ec9c20e0db421aa1d8ea944619861d",
    "b0b3357c62adfa5ad98cc534a012f6a8b81cefdb32bfb02d5a80d31d5d472c4f",
    "b0b3357c62adfa5ad98cc534a012f6a8b81cefdb32bfb02d5a80d31d5d472c4f"
  ],
  "2023": [
    "66a3a88c2da8f6f874d9dc517475e45828c938c8332779a52852cb9c7e356ddd",
    "51f628345b67b50dc3767adb3c6c8df343c0902263619421eebf986ef2df9db9",
    "eae7a2c582b77b65070ef53e157138a43361c1b8d611e85564c0d445434495b7"
  ],
  "2024": [
    "11dab07e6223360be7db6c816610f030c4051e48b1878f8433c05f80ee6d828e",
    "2dcb9a1556af52640684800dc54c73835903275a78e69571a4fb739aafdfb622",
    "2dcb9a1556af52640684800dc54c73835903275a78e69571a4fb739aafdfb622"
  ],
  "2025": [
    "5464de992b1d034b6690ebce36f77094d86ec506051c60c3588578b3a7b5f6d4",
    "503f1e4d21ef166943839769574221dce05ffe054e73ba91424c50c049d5472a",
    "503f1e4d21ef166943839769574221dce05ffe054e73ba91424c50c049d5472a"
  ],
  "2026": [
    "7ab6c9c335daa0ce453115ec2838a3b7a52ba82c1b39c2e0de28fcfa4c9ceb56",
    "4a19ecef6a6f2a016d8f31c99073e569bfb2b30a952fff98201cbe585252e142",
    "82b09b85fc9598cbe298836ab54d1602db9b834f945b3e48bd9e2d016a668d42"
  ]
};
const expected={ // rows, published seats, no result, excluded non-high-school programmes
  2021:[115,4477,8,0],2022:[115,3863,4,0],2023:[124,4749,15,0],
  2024:[130,7843,12,0],2025:[142,10651,36,2],2026:[146,8449,29,0]
};
const norm=name=>name.normalize('NFKC').replace(/\s/g,'').replace(/\(面向(?:本区|全市)\)$/,'');
const key=(name,scope)=>norm(name)+'|'+scope;
const years=Object.keys(expected).map(Number);
const planScope=(year,index)=>year!==2021||index<87?'全市':index<104?'老三区':index<106?'天河区':index<108?'从化区':'增城区';
const reviewedHome=/^(广州市(?:第十六中学|第九十七中学|南武中学|花都区邝维煜纪念中学|真光中学|海珠外国语实验中学))\(校本部\)$/;
function campusId(name,schools){
  // Special classes are listed explicitly, but never credited to an ordinary class.
  const title=norm(name).replace(reviewedHome,'$1').replace(/^广州外国语学校\(统一计划\)$/,'广州外国语学校');
  const matches=schools.filter(s=>norm(s.name)===title);
  assert.ok(matches.length<=1,title);
  return matches[0]?.id??null;
}
function ruleHints(name,notes){
  const english=notes.match(/英语单科成绩(?:不低于|限制[：:])(\d+)分/)?.[1];
  assert.ok(!notes.includes('英语单科')||english,name);
  return [
    english?'英语至少 '+english+' 分':'',
    /专业测试|考试合格|术科/.test(notes)?'须核对专业测试要求':'',
    /港澳子弟班|港澳台/.test(name)?'须核对身份资格':'',
    /中外合作|中加高中|中美加班|AP课程/.test(name)?'单独项目，先核对收费与课程':'',
    name.includes('公费班')?'公费班单列，核实资格与费用':'',
    name.includes('综合高中')?'综合高中，核对专业与学籍安排':''
  ].filter(Boolean);
}

async function readRows(year){
  if(year===2021){
    const text=await fs.readFile(new URL('reviewed-supplement-2021.txt',import.meta.url),'utf8');
    return text.trim().split(/\r?\n/).map(x=>x.split(' '));
  }
  if(year<2024){
    const all=htmlRows((await raw(year+'.html')).toString());
    const pos=all.findIndex(t=>t[0]?.startsWith('说明'));
    assert.equal(pos,expected[year][0]+1);
    return all.slice(1,pos);
  }
  return json('cells-'+year);
}
async function buildYear(year,schools){
  const [result,plan,source,grid]=await Promise.all([json(year),json('plan-'+year),json('seats-'+year),readRows(year)]);
  for(const [index,entry] of [result,plan].entries()){
    const ext=entry.file?.url.split('.').at(-1)||'html';
    const hash=sha(await raw((index?'plan-':'')+year+'.'+ext));
    assert.equal(hash,hashes[year][index]);
    assert.equal(hash,entry.file?.sha256??entry.sha256);
  }
  assert.equal(source.digest,hashes[year][2]);
  const [count,total,,omit]=expected[year];
  assert.equal(grid.length,count);
  assert.equal(source.rows.length,count);
  assert.equal(source.rows.reduce((n,t)=>n+t[3],0),total);
  const byName=new Map(source.rows.map((t,i)=>[key(t[1],planScope(year,i)),t]));
  assert.equal(byName.size,count);
  const records=[];
  let skipped=0;
  for(const [index,row] of grid.entries()){
    const [no,name,type,scope,cut,tie,order,last,rank]=row;
    // In 2026 serial numbers skip 66,67 and reuse 127,128. Never use them as keys.
    assert.equal(+no,index+1+(year===2026&&index>=65&&index<126?2:0));
    const join=key(name,scope);
    const match=byName.get(join);
    assert.ok(match,year+' '+join);
    byName.delete(join);
    const [planNo,,kind,seats,floor,notes]=match;
    if(year===2022&&name.includes('中外合作办学项目')){
      assert.equal(kind,'中外合作');assert.equal(type,'民办');
    }else assert.equal(type,kind);
    if(name.includes('中本贯通')){
      assert.ok(year===2025&&seats===1);skipped++;continue;
    }
    const empty=/^[-—]{2}$/.test(cut.replace(/\s/g,''));
    assert.ok(empty?!row.slice(5).some(Boolean):row.length===9&&row.slice(4).every(x=>/^\d+$/.test(x)));
    records.push({year,seq:index+1,sourceNo:+no,planNo,schoolId:campusId(name,schools),name,scope,kind,
      ...(kind!==type?{publishedType:type}:{}),seats,floor,cutoff:empty?null:+cut,
      tie:empty?null:+tie,order:empty?null:+order,last:empty?null:+last,rank:empty?null:+rank,hints:ruleHints(name,notes||'')});
  }
  assert.equal(byName.size,0);assert.equal(skipped,omit);
  const ref=r=>({page:r.url,url:r.file?.url??r.url,fetchedAt:r.fetchedAt,sha256:r.file?.sha256??r.sha256});
  return {records,origin:{plan:{...ref(plan),sheetSha256:source.digest},result:ref(result)}};
}

export async function compileHistory(){
  const schools=JSON.parse(await fs.readFile(new URL('schools.json',target)));
  const pkg={schema:1,parser:'supplement-1.0',origins:{},records:[]};
  for(const year of years){
    const {records,origin}=await buildYear(year,schools);
    pkg.origins[year]=origin;pkg.records.push(...records);
    console.log(year,records.length,records.filter(t=>t.schoolId).length,records.filter(t=>!t.cutoff).length);
  }
  verifySupplement(pkg,schools);
  return pkg;
}

export function verifySupplement(pkg,schools){
  assert.equal(pkg.parser,'supplement-1.0');
  assert.equal(pkg.records.length,770);
  // Lock reviewed rows as well as totals: swapped seats/ties or a misassigned campus can keep year totals intact.
  assert.equal(sha(JSON.stringify(pkg.records)),'e2301b4ce7448176dcb204fba6c485b04fcf14916efc11ac9df19520657a13aa','补录逐项核对未通过，请重新核对原表及校区');
  assert.deepEqual(Object.keys(pkg.origins),years.map(String));
  for(const y of years){
    const [count,total,empty,omitted]=expected[y];
    const rows=pkg.records.filter(t=>t.year===y);
    assert.equal(rows.length,count-omitted);
    assert.equal(new Set(rows.map(t=>key(t.name,t.scope))).size,rows.length);
    assert.equal(rows.reduce((n,t)=>n+t.seats,0),total-omitted);
    assert.equal(rows.filter(t=>t.cutoff===null).length,empty);
    const {plan,result}=pkg.origins[y];
    assert.deepEqual([result.sha256,plan.sha256,plan.sheetSha256],hashes[y]);
    for(const entry of [plan,result]){
      for(const url of [entry.page,entry.url])assert.equal(new URL(url).origin,'https://gzzk.gz.gov.cn');
      assert.ok(Number.isFinite(Date.parse(entry.fetchedAt)));
    }
    for(const t of rows){
      assert.ok(!t.name.includes('中本贯通')&&t.name&&!/[<>]/.test(t.name));
      assert.equal(t.schoolId,campusId(t.name,schools));
      if(!t.schoolId)assert.match(t.name,/广州市(?:美术|艺术)中学|港澳子弟班/);
      assert.ok(Number.isInteger(t.seats)&&t.seats>0);
      assert.ok(Number.isInteger(t.floor)&&t.floor>=400&&t.floor<=810);
      assert.ok(['公办','民办','中外合作'].includes(t.kind));
      assert.ok(y===2021||t.scope==='全市');
      if(t.cutoff===null){
        assert.ok([t.tie,t.order,t.last,t.rank].every(x=>x===null));
        continue;
      }
      assert.ok([t.cutoff,t.tie,t.order,t.last,t.rank].every(x=>Number.isInteger(x)&&x>0));
      assert.ok(t.cutoff>=t.floor&&t.last>=t.cutoff&&t.last<=810&&t.order<=(y<2025?6:8));
    }
  }
  return true;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const pkg=await compileHistory();
  await fs.writeFile(new URL('supplement-history.json',target),JSON.stringify(pkg)+'\n');
}
