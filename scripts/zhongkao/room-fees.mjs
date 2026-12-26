// Reproducible extraction from the verified government PDF, not a school price quote.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const source='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5';

function charge(note,row){
  if(!/住宿|寄宿/.test(note))return null;
  if(/含住宿|含食宿|学费及住宿合计/.test(row.feeBasis))return {type:'included'};
  if(/不含住宿|不含教材费.*住宿费/.test(note))return {type:'separate-unknown'};
  if(/住宿费(?:按|执行)广?州?市?公办/.test(note))return {type:'public-unknown'};
  if(/住宿费(?:、餐费、校服费.*据实|等按实际)/.test(note))return {type:'actual'};
  const key=row.batch+'-'+row.guideRow;
  if(key==='4-60'){
    assert.match(note,/寄宿费:博雅-普高班项目:1\.25万元\/学期.*2\.25万元\/学期/);
    return {type:'separate',period:'term',options:[{label:'博雅普高班',value:12500}],note:'其他项目另计'};
  }
  if(/住宿费:6人间3000元\/学期,4人间4500元\/学期/.test(note))
    return {type:'separate',period:'term',options:[{label:'6 人间',value:3000},{label:'4 人间',value:4500}]};
  const m=note.match(/住宿(?:费(?:用)?)?:?(\d+)元?(?:\/生)?(?:\/|每|一)(学期|学年)/);
  const charge=m?.[1]||note.match(/住宿费每学期(\d+)元/)?.[1];
  assert.ok(charge,key+' '+note);
  const value=Number(charge);
  assert.ok(value>=100&&value<=30000,key);
  return {type:'separate',period:m?.[2]==='学年'?'year':'term',
    options:[{label:/住宿费:\d+元\/学期\(6人间\)/.test(note)?'6 人间':'',value}],
    ...(key==='4-52'?{note:'费用包含范围请先询校',noSum:true}:{})};
}

export function validateRoomFees(guide,published) {
  assert.equal(guide.sha256,source);
  assert.equal(published.sourceId,guide.sourceId);
  assert.equal(published.sha256,source);
  assert.equal(published.year,2026);
  assert.equal(Object.keys(published.records).length,113);
  for(const [id,fee] of Object.entries(published.records)){
    const row=guide.records.find(r=>r.schoolId===id);
    assert.ok(row&&row.pdfPage===fee.page&&row.guideRow===fee.row&&row.batch===fee.batch,id);
    assert.ok(['actual','separate-unknown','included','public-unknown','separate'].includes(fee.type));
    if(fee.type==='separate'){
      assert.ok(['year','term'].includes(fee.period)&&fee.options.length);
      for(const x of fee.options)assert.ok(Number.isInteger(x.value)&&x.value>0&&x.value<31000);
    }else assert.equal(fee.options,undefined);
  }
}

export function extractFees(guide,verified) {
  assert.equal(verified.sha256,source);
  assert.equal(verified.rows.length,guide.records.length);
  const records={};
  for(const {page,batch,cells} of verified.rows){
    const row=guide.records.find(r=>r.batch===batch&&r.guideRow===Number(cells[0]));
    assert.equal(row.programName,cells[1]);assert.equal(page,row.pdfPage);
    const note=cells.at(-1).normalize('NFKC').replace(/\s+/g,'').replace(/(?<=\d),(?=\d{3}\D)/g,'');
    const fee=charge(note,row);
    if(fee) records[row.schoolId]={page,batch,row:row.guideRow,...fee};
  }
  const result={year:guide.year,sourceId:guide.sourceId,sha256:guide.sha256,parserVersion:'room-fees-v1',records};
  validateRoomFees(guide,result);
  return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const json=async f=>JSON.parse(await readFile(new URL('../../'+f,import.meta.url),'utf8'));
  const guide=await json('guangzhou-zhongkao/data/plan-guide-2026.json');
  const data=extractFees(guide,await json('tmp/zhongkao-official/verified-guide-tables.json'));
  const payload=JSON.stringify(data,null,2);
  console.log(Object.entries(Object.groupBy(Object.values(data.records),x=>x.type)).map(([k,v])=>[k,v.length]));
  console.log(createHash('sha256').update(payload).digest('hex'));
  if(process.argv.includes('--write'))await writeFile(new URL('../../guangzhou-zhongkao/data/room-fees-2026.json',import.meta.url),payload+'\n');
}
