// These are the values published in the allocation table, not the most
// recent ordinary-admission line found under a school's current name.
export function quotaControlExplanation(row) {
  if(!row || !Number.isInteger(row.year) || !Array.isArray(row.previousHouseholdCutoffs))return null;
  const ref=row.previousHouseholdCutoffs.filter(t=>Number.isInteger(t.score)&&t.score>0&&t.score<=810);
  if(!ref.length||!Number.isInteger(row.effectiveMinimum)||!Number.isInteger(row.publishedMinimum))return null;
  const average=Math.floor(ref.reduce((n,t)=>n+t.score,0)/ref.length);
  const discount=row.year<2023?20:40;
  if(average!==row.threeYearAverage || average-discount!==row.publishedMinimum
      || row.effectiveMinimum<row.publishedMinimum || ref.some(t=>!Number.isInteger(t.year)||t.year>=row.year))return null;
  const base=ref.map(t=>t.year+' 年 '+t.score+' 分').join('、');
  const equation=ref.length+' 年平均取整数部分 '+average+' 分，减 '+discount+' 分，得 '+row.publishedMinimum+' 分。';
  const floor=row.effectiveMinimum>row.publishedMinimum?'还要达到当年公办普高最低控制线，实际门槛为 '+row.effectiveMinimum+' 分。':'';
  const note=row.year===2026?campusRule2026(row.schoolName):'请按该年度原表中的校名、校区和取值说明核实。';
  return {base,equation,floor,note,summary:row.effectiveMinimum+' 分怎么算？'};
}
function campusRule2026(name=''){
  if(name==='广州外国语学校')return '这所学校用第一批外语类的分数。2025 年取 733 分，不能用第三批户籍生的 700 分。';
  if(['广州实验中学','广州市黄埔区苏元学校'].includes(name))return '2024 年才开始招生，按两年计算，未招生的年份不记为 0 分。';
  if(name==='广州市第七中学（麓湖校区）')return '2023、2024 年用原七中，2025 年用原桂花校区。仅用于本次名额分配控制线。';
  if(name==='广州市第六中学（花都校区）')return '2023 年用原六中，2024 年用海珠和从化校区的平均分。';
  if(name==='广州市真光中学（广钢校区）')return '2023、2024 年分别取校本部与汾水校区当年的平均分。';
  if(name==='广州市第六十五中学（江府校区）')return '2023、2024 年分别取江高校区与同德校区当年的平均分。';
  if(name==='广州市第九十七中学（江南新苑校区）')return '2023、2024 年按第九十七中学校本部计算。';
  if(/^(华南师范大学附属中学|广东实验中学|广州市第六中学)（/.test(name))return '2023 年按原校取值，并非这个校区单独的录取线。';
  if(/^(广州市第七中学$|广州市海珠外国语实验中学|广州市天河外国语学校)/.test(name))return '2023、2024 年按原校取值，并非各校区单独的录取线。';
  if(/^(清华附中湾区学校|广州市第一一三中学)/.test(name))return '按原校的录取最低分计算，不代表拆分后各校区的录取线相同。';
  return '取官方控制线表列出的户籍生分数，不一定是最低的那个批次。';
}
export function controlDetail(row) {
  const info=quotaControlExplanation(row);
  if(!info)return null;
  const wrap=document.createElement('details');
  wrap.className='method-details';
  const summary=document.createElement('summary');
  summary.textContent=info.summary;
  wrap.append(summary);
  for(const text of [info.base,info.equation+info.floor,info.note]){
    const p=document.createElement('p');p.textContent=text;wrap.append(p);
  }
  return wrap;
}
