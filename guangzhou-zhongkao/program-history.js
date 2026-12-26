// Exact programme names as printed in consecutive Guangzhou guide editions.
// A link is one-way (current -> earlier). No shared campus suffix trimming,
// automatic fuzzy joins, former school-wide rows after splits, or batch 2.
const links=[
 ['广东广雅中学（荔湾校区）','广东广雅中学（本部校区）'],
 ['广州龙涛外国语学校','广州龙涛外国语学校（原南洋英文学校）','广州南洋英文学校'],
 ['广州龙涛外国语学校（公费班）','广州龙涛外国语学校（原南洋英文学校）（公费班）'],
 ['广州天省实验学校','广州天省实验学校（原省实天河）'],
 ['广州市庆丰实验学校','广州市庆丰实验学校（原广大实验）'],
 ['广州南方学院番禺附属中学','广州南方学院番禺附属中学（原华附番禺）'],
 ['广州市实验外语学校','广州市实验外语学校（原广外外校）'],
 ['广州市黄广中学','广州市黄广中学（原黄冈中学广州学校）','黄冈中学广州学校'],
 ['广州市黄广附属学校','广州市黄广附属学校（原黄冈增城）'],
 ['广州理工实验学校','广州理工实验学校（原增城广外）'],
 ['广州理工实验学校（公费班）','广州理工实验学校（原增城广外）（公费班）'],
 ['广州市朝晖高级中学有限公司（原北培）','广州市北培高级中学有限公司'],
 ['广州市朝晖高级中学有限公司（原北培）（公费班）','广州市北培高级中学有限公司（公费班）'],
 ['广州市南郡高级中学有限公司（原央美现代高级中学）','广州市央美现代高级中学有限公司'],
 ['广州市南郡高级中学有限公司（原央美现代高级中学）（公费班）','广州市央美现代高级中学有限公司（公费班）']
];
const pastByName=new Map();
for (const chain of links)chain.forEach((name,i)=>pastByName.set(name,chain.slice(i+1)));
const empty=Object.freeze([]);
export function excludedProgram(name,term){
  return !!name&&!!term&&(name.includes(term)||previousProgramNames(name).some(old=>old.includes(term)));
}
export function previousProgramNames(name) {
  return pastByName.get(name) || empty;
}

// Both the admission code and the printed programme must refer to the current
// target. A saved plan can supply its own name, so never use its label as an ID.
export function comparableRecords(records,record) {
  const direct=records.filter(t=>t.schoolId===record.schoolId&&t.batch===record.batch);
  if(record.batch!==3 && record.batch!==4 || !direct.length)return direct;
  const latest=direct.reduce((a,b)=>a.year>=b.year?a:b);
  const labels=previousProgramNames(latest.schoolName);
  if(!labels.length)return direct;
  const first=Math.min(...direct.map(r=>r.year));
  const existing=new Set(direct.map(r=>r.year));
  const out=[...direct];
  for(const label of labels){
    const historic=records.filter(r=>r.year<first&&!existing.has(r.year)&&r.batch===latest.batch&&r.schoolName===label&&
      r.ownership===latest.ownership && !!r.unifiedThreshold===!!latest.unifiedThreshold);
    if(new Set(historic.map(x=>x.schoolId)).size!==1)continue;
    for(const t of historic){
      out.push({...t,formerId:t.schoolId,schoolId:latest.schoolId});
      existing.add(t.year);
    }
  }
  return out;
}
