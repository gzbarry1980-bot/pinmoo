// Historical cut-offs are not interchangeable across reporting formats.
const number = n => Number.isFinite(n) ? n : '—';
function source(row) {
  if (!/^https:\/\/gzzk\.gz\.gov\.cn\/zkzz\/zkxx\/lnfs\/content\/post_\d+\.html$/.test(row.sourceUrl)) return '';
  return '<a href="'+row.sourceUrl+'" rel="noreferrer" target="_blank">'+number(row.year)+' 官方原表 ↗</a>';
}
function planContext(plan) {
  if(!plan || !Number.isInteger(plan.plan) || !Number.isInteger(plan.control) ||
    !/^(5[ABC]|4B1C|4[BC]|3B1C)$/.test(plan.referenceGrade))return '';
  const cap=Number.isInteger(plan.migrantPlanCap)?'，其中随迁最多 '+plan.migrantPlanCap+' 人':
    plan.ownership==='民办'?'，随迁未单列上限':'';
  const grade=plan.referenceGrade;
  const readable=grade.length===2?grade[0]+' 科均达 '+grade[1]:grade[0]+' 科达 B，另 1 科达 C';
  const guide=/^https:\/\/gzzk\.gz\.gov\.cn\/attachment\/[\d/]+\.pdf$/.test(plan.guideUrl)&&Number.isInteger(plan.pdfPage)
    ? ' <a href="'+plan.guideUrl+'#page='+plan.pdfPage+'" target="_blank" rel="noreferrer">'+number(plan.year)+' 招考指南 ↗</a>':'';
  const line=/^https:\/\/gzzk\.gz\.gov\.cn\/[a-z0-9/]+\/post_\d+\.html$/.test(plan.noticeUrl)
    ? ' <a href="'+plan.noticeUrl+'" target="_blank" rel="noreferrer">梯度线 ↗</a>':'';
  return '<small>计划 '+plan.plan+' 人'+cap+'。中考至少 '+plan.control+' 分，'+readable+' 或以上（'+grade+'）。'+guide+line+'</small>';
}
function result(row,plan) {
  const split=row.scoreType==='components';
  const format=value=>split
    ? (value?'校考 '+number(value.assessment)+' · 中考 '+number(value.exam)+' · 同分序号 '+number(value.tieRank):'—')
    : (Number.isFinite(value)?value.toFixed(4):'—');
  const groups=row.ownership==='民办'
    ? [['民办统一',split?row.unified:row.unifiedCompositeScore??row.householdCompositeScore]]
    : [['户籍生',split?row.household:row.householdCompositeScore],
       ['非户籍生',split?row.nonHousehold:row.nonHouseholdCompositeScore]];
  return '<div class="aut-year">'+source(row)+planContext(plan)+groups.map(([label,value])=>
    '<span>'+label+' <b>'+format(value)+'</b></span>').join('')+
    (row.householdTieRank?'<small>户籍生校考和中考均同分，末位考生的中考同分序号为 '+number(row.householdTieRank)+'。</small>':'')+'</div>';
}
export function autonomousHistory(records,plans=[]) {
  const rows=[...records].sort((a,b)=>b.year-a.year);
  const planOnly=plans.filter(t=>t.year===2021&&!records.some(r=>r.year===t.year));
  const render=row=>result(row,plans.find(p=>p.year===row.year&&p.schoolId===row.schoolId));
  if(!rows.length&&!planOnly.length) return '<p class="note">暂未匹配到同名校区的自主招生结果。</p>';
  const older=rows.filter(r=>r.scoreType==='components');
  const recent=rows.filter(r=>r.scoreType!=='components');
  return '<section class="aut-records" aria-label="自主招生往年结果">'+
    (recent.length?'<strong>末位合成成绩 · 满分 100</strong><p>中考折算占 70%，校考占 30%。须先满足当年文化分和等级要求。</p>'+recent.map(render).join(''):'')+
    (older.length?'<details'+(recent.length?'':' open')+'><summary>查看早年末位考生成绩（'+older.length+' 年）</summary><p>这里是同一位末位考生的两项成绩，不是两条最低分数线。</p>'+older.map(render).join('')+'</details>':'')+
    planOnly.map(t=>'<details><summary>2021 年 · 仅有计划及条件</summary><div class="aut-year">'+planContext(t)+'</div><p>未收录可比末位成绩。</p></details>').join('')+
    '<small>计划数不是实录人数，控制线不等于录取分。“—”表示该类未列录取成绩。不同年份、校区请分开看。</small></section>';
}
