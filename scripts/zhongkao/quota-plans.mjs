// Join official seat plans and published outcomes by campus + feeder, never by table order.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {idFromName,hashBytes} from './data-lib.mjs';
const sourceId='official-2026-school-directory-pdf';
const sha256='eae5a876f75d1feb4bdcb2777bf6c3abca7ae920b2147ec8f41e69c0eb8834d5';
const file=name=>new URL('../../guangzhou-zhongkao/data/'+name+'.json',import.meta.url);
const load=async name=>JSON.parse(await readFile(file(name),'utf8'));
const store=async (name,value)=>writeFile(file(name),JSON.stringify(value,null,2)+'\n');
const total=arr=>arr.reduce((a,b)=>a+Number(b),0);
export const schoolNames={
  "华附石牌": "华南师范大学附属中学（石牌校区）",
  "华附知识城": "华南师范大学附属中学（知识城校区）",
  "省实荔湾": "广东实验中学（荔湾校区）",
  "省实白云": "广东实验中学（白云校区）",
  "广雅荔湾": "广东广雅中学（荔湾校区）",
  "广雅花都": "广东广雅中学（花都校区）",
  "执信越秀": "广州市执信中学（执信路校区）",
  "执信天河": "广州市执信中学（天河校区）",
  "二中": "广州市第二中学",
  "六中海珠": "广州市第六中学（海珠校区）",
  "六中从化": "广州市第六中学（从化校区）",
  "六中花都": "广州市第六中学（花都校区）",
  "侨中": "广东华侨中学",
  "协和": "广州协和学校",
  "广附": "广州大学附属中学",
  "铁一越秀": "广州市铁一中学（越秀校区）",
  "铁一番禺": "广州市铁一中学（番禺校区）",
  "铁一白云": "广州市铁一中学（白云校区）",
  "广州外国语": "广州外国语学校",
  "清湾智谷": "清华附中湾区学校（智谷校区）",
  "清湾智慧城": "清华附中湾区学校（智慧城校区）",
  "一中": "广州市第一中学",
  "四中": "广州市第四中学",
  "南海中学": "广州市南海中学",
  "西外": "广州市西关外国语学校",
  "真光本部": "广州市真光中学",
  "真光汾水": "广州市真光中学（汾水校区）",
  "真光广钢": "广州市真光中学（广钢校区）",
  "三中": "广州市第三中学",
  "七中本部": "广州市第七中学",
  "七中麓湖": "广州市第七中学（麓湖校区）",
  "十三中": "广州市第十三中学",
  "十六中本部": "广州市第十六中学",
  "十六中水荫": "广州市第十六中学（水荫校区）",
  "十七中": "广州市第十七中学",
  "省实越秀": "广东实验中学越秀学校",
  "培正": "广州市培正中学",
  "育才": "广州市育才中学",
  "五中本部": "广州市第五中学",
  "五中金碧": "广州市第五中学（金碧校区）",
  "南武本部": "广州市南武中学",
  "南武岭南画派": "广州市南武中学（岭南画派纪念校区）",
  "九十七本部": "广州市第九十七中学",
  "九十七江南新苑": "广州市第九十七中学（江南新苑校区）",
  "四十一中": "广州市第四十一中学",
  "海珠外国语本部": "广州市海珠外国语实验中学",
  "海珠外国语江海": "广州市海珠外国语实验中学（江海校区）",
  "广州中学": "广州中学",
  "七十五中": "广州市第七十五中学",
  "一一三中金融城": "广州市第一一三中学（金融城校区）",
  "一一三中元岗": "广州市第一一三中学（元岗校区）",
  "八十九中": "广州市第八十九中学",
  "天河中学": "广州市天河中学",
  "奥林匹克": "广州奥林匹克中学",
  "天外珠江新城": "广州市天河外国语学校（珠江新城校区）",
  "天外智慧城": "广州市天河外国语学校（智慧城校区）",
  "培英云城": "广州市培英中学（白云新城校区）",
  "培英鹤洞": "广州市培英中学（鹤洞校区）",
  "六十五中江高": "广州市第六十五中学（江高校区）",
  "六十五中同德": "广州市第六十五中学（同德校区）",
  "六十五中江府": "广州市第六十五中学（江府校区）",
  "大同": "广州大同中学",
  "白云中学": "广州市白云中学",
  "彭加木": "广州彭加木纪念中学",
  "广外实验": "广东外语外贸大学实验中学",
  "空港实验": "广州市白云区广州空港实验中学",
  "八十六中": "广州市第八十六中学",
  "玉岩": "广州市玉岩中学",
  "科中": "广州科学城中学",
  "石化中学": "广州石化中学",
  "北师大广实": "北京师范大学广州实验学校",
  "黄埔开元": "广州市黄埔区开元学校",
  "广实": "广州实验中学",
  "黄埔苏元": "广州市黄埔区苏元学校",
  "仲元": "广东仲元中学",
  "番中": "广东番禺中学",
  "番实": "广州市番禺区实验中学",
  "象贤": "广州市番禺区象贤中学",
  "石碁": "广州市番禺区石碁中学",
  "洛溪新城": "广州市番禺区洛溪新城中学",
  "禺山": "广州市禺山高级中学",
  "石北": "广州市番禺区石北中学",
  "石楼": "广州市番禺区石楼中学",
  "南村": "广州市番禺区南村中学",
  "大龙": "广州市番禺区大龙中学",
  "二师番禺附中": "广东第二师范学院番禺附属中学",
  "秀全": "广州市花都区秀全中学",
  "邝维煜本部": "广州市花都区邝维煜纪念中学",
  "邝维煜雅正": "广州市花都区邝维煜纪念中学（雅正校区）",
  "新华中学": "广州市花都区新华中学",
  "花都一中": "广州市花都区第一中学",
  "圆玄": "广州市花都区圆玄中学",
  "南沙一中": "广州市南沙第一中学",
  "东涌": "广州市南沙东涌中学",
  "大岗": "广州市南沙大岗中学",
  "南沙华附": "华南师范大学附属南沙中学",
  "二中天元": "广州市第二中学南沙天元学校",
  "南沙广附": "广州大学附属中学南沙实验学校",
  "从化中学": "广州市从化区从化中学",
  "从化二中": "广州市从化区第二中学",
  "从化五中": "广州市从化区第五中学",
  "流溪中学": "广州市从化区流溪中学",
  "增城中学": "广州市增城区增城中学",
  "郑中钧": "广州市增城区郑中钧中学",
  "增城一中": "广州市增城区第一中学",
  "增城高级": "广州市增城区高级中学",
  "新塘中学": "广州市增城区新塘中学",
  "荔城中学": "广州市增城区荔城中学",
  "增城应元": "广州市增城区应元学校"
};
function compile(raw){
  assert.equal(raw.sha256,sha256);
  const schools=[],districts=[];
  for(const {page,head,rows} of raw.tables){
    const names=head.slice(6).map(short=>{
      assert.ok(schoolNames[short],short);
      return idFromName(schoolNames[short]);
    });
    for(const r of rows){
      assert.ok(r.slice(3).every(x=>/^\d+$/.test(x)));
      const values=r.slice(6).map(Number);
      assert.equal(total(values.slice(0,21)),Number(r[4]));
      assert.equal(total(values.slice(21)),Number(r[5]));
      if(!r[0]){
        districts.push({code:r[1],name:r[2],candidates:Number(r[3]),sums:values,ids:names});
        continue;
      }
      const district=districts.at(-1);
      assert.deepEqual(names,district.ids);
      assert.ok(r[1].startsWith(district.code));
      const seats=Object.fromEntries(values.flatMap((val,i)=>val?[[names[i],val]]:[]));
      schools.push({sourceSchoolId:idFromName(r[2]),sourceSchoolName:r[2],sourceCode:r[1],district:district.name,
        pdfPage:page,guideRow:Number(r[0]),candidates:Number(r[3]),provincialAndCity:Number(r[4]),districtSeats:Number(r[5]),seats});
    }
  }
  for(const d of districts){
    const local=schools.filter(s=>s.district===d.name);
    assert.equal(total(local.map(s=>s.candidates)),d.candidates);
    d.ids.forEach((id,i)=>assert.equal(total(local.map(s=>s.seats[id]||0)),d.sums[i]));
  }
  assert.equal(districts.length,11);
  return {year:2026,sourceId,sha256,parserVersion:'quota-plan-1',schools};
}

export function attachQuotaPlans(data,actualHash,sourceSchools,outcomes,allocations,controls){
  assert.equal(data.sha256,sha256);
  assert.equal(actualHash,sha256);
  assert.equal(data.schools.length,503);
  const juniors=new Map(sourceSchools.map(s=>[s.id,s]));
  const list=new Map();
  const totalBySchool=new Map();
  for(const s of data.schools){
    assert.equal(s.sourceSchoolId,idFromName(s.sourceSchoolName));
    if(!juniors.has(s.sourceSchoolId)){
      const item={id:s.sourceSchoolId,name:s.sourceSchoolName,district:s.district};
      juniors.set(item.id,item);
      sourceSchools.push(item);
    }
    const match=juniors.get(s.sourceSchoolId);
    assert.equal(match.name,s.sourceSchoolName);
    Object.assign(match,{district:s.district,code2026:s.sourceCode,quotaTotal2026:s.provincialAndCity+s.districtSeats,quotaSourceId:sourceId,quotaPage2026:s.pdfPage});
    assert.equal(total(Object.values(s.seats)),match.quotaTotal2026);
    for(const [id,count] of Object.entries(s.seats)){
      assert.ok(Number.isInteger(count)&&count>0);
      list.set(s.sourceSchoolId+'|'+id,{quota:count,planPage:s.pdfPage,planSourceId:sourceId});
      totalBySchool.set(id,(totalBySchool.get(id)||0)+count);
    }
  }
  assert.equal(list.size,7280);
  assert.equal(totalBySchool.size,109);
  assert.equal(total([...totalBySchool.values()]),31858);
  assert.equal(outcomes.records.length,list.size);
  const observed=new Set();
  for(const item of [...outcomes.records,...allocations.filter(r=>r.year===2026)]){
    const key=item.sourceSchoolId+'|'+item.schoolId;
    const plan=list.get(key);
    assert.ok(plan,'分配名额与结果不符：'+item.sourceSchoolName+' → '+item.schoolName);
    assert.equal(item.admittedCount,null);
    if('status' in item)observed.add(key);
    Object.assign(item,plan);
  }
  assert.equal(observed.size,list.size);
  for(const r of controls.records){
    assert.ok(totalBySchool.has(r.schoolId));
    Object.assign(r,{quota:totalBySchool.get(r.schoolId),planSourceId:sourceId});
  }
  outcomes.planSourceId=sourceId;
  outcomes.planSourceSha256=sha256;
  outcomes.counts.seats=31858;
  outcomes.counts.juniors=data.schools.length;
  outcomes.notes[1]='计划数来自2026年报考指南，不是实际录取人数，也不代表下一年名额。';
  sourceSchools.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
}

if(import.meta.main){
  const raw=JSON.parse(await readFile(new URL('../../tmp/zhongkao-official/quota-matrix.json',import.meta.url),'utf8'));
  const plans=compile(raw);
  const [sources,schools,outcomes,allocations,controls,manifest]=await Promise.all(['sources','source-schools','allocation-outcomes-2026','allocations-2026','quota-controls-2026','manifest'].map(load));
  attachQuotaPlans(plans,sources.find(s=>s.id===sourceId).sha256,schools,outcomes,allocations,controls);
  const digest=hashBytes(JSON.stringify(plans));
  if(manifest.quotaReviewSha256!==digest){
    manifest.quotaReviewSha256=digest;
    manifest.generatedAt=new Date().toISOString();
    manifest.version=manifest.generatedAt.slice(0,10).replaceAll('-','')+'-'+hashBytes(manifest.admissionReviewSha256+digest).slice(0,8);
  }
  Object.assign(manifest.counts,{sourceSchools:schools.length,quotaSeats2026:31858,quotaJuniors2026:503});
  for(const [name,data]of Object.entries({'quota-plans-2026':plans,'source-schools':schools,'allocation-outcomes-2026':outcomes,'allocations-2026':allocations,'quota-controls-2026':controls,manifest}))await store(name,data);
  console.log(manifest.version,manifest.counts);
}
