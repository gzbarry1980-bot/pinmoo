import {comparableRecords} from './program-history.js';
import {estimateTargetScore} from './wish-plan.js';
import {simulateOutcomes,eligibleRecords,evaluateRecord,qualificationIssue,recordLabel} from './engine.js';
import {latestScoreDistributionYear} from './policy-context.js';
import {compileDistribution,convertScore,outsideBands} from './score-distribution.js';

// Search the school threshold for a fixed point on the reference-year scale.
// The personal range and optional stress test must never move this scale.
export function targetBenchmarks(profile, record, dataset, simulate=simulateOutcomes) {
  const slot={key:'target-'+record.schoolId,batch:record.batch,position:1,schoolId:record.schoolId,schoolName:record.schoolName};
  const cache=new Map();
  function sample(score) {
    if(!cache.has(score)){
      const fixed={...profile,mode:'forecast',currentScore:null,score,scoreLow:score,scoreHigh:score,estimateBias:0,tieRank:null};
      cache.set(score,simulate(fixed,[slot],dataset,20260722,10000,false).slotResults[0]);
    }
    return cache.get(score);
  }
  const referenceYear=latestScoreDistributionYear(dataset);
  const evidence=sample(810);
  if(!evidence||evidence.state!=='forecast'||!evidence.validTrials)return {referenceYear,reason:evidence?.reason||'暂无可比录取资料',years:0};
  const years=evidence.yearsWithData;
  const oldYears=new Set((evidence.historicalEvidence?.previousNames||[]).map(t=>t.year)).size;
  const currentYears=Math.max(0,years-oldYears);
  const unstableName=evidence.renamed && currentYears<3;
  const reason=unstableName?'现校名同项目只有 '+currentYears+' 年记录，旧名仅作对照':years<3?'同口径实录不足 3 年':evidence.programChange?'招生类别有变化':evidence.planShift?'最近两年计划数变动至少 25%':'';
  const base={referenceYear,years,currentYears,reason,renamed:!!evidence.renamed};
  if(years<3||unstableName||evidence.programChange)return base;
  const at=score=>{
    const row=sample(score);
    return row?.state==='forecast' && row.validTrials ? row.viableCount*100/row.validTrials : null;
  };
  const [reachScore,matchScore,safeScore]=[35,60,75].map(t=>estimateTargetScore(at,t));
  if([reachScore,matchScore,safeScore].some(n=>n==null))return {...base,reason:'可比情景不足以推算完整区间'};
  return {...base,reachScore,matchScore,safeScore};
}

// Only observed rows of the same campus, batch, scope and admission category may cast a vote.
export function orderHistory(profile,record,dataset,score) {
  const referenceYear=latestScoreDistributionYear(dataset);
  const bands=year=>compileDistribution(dataset.bands.filter(row=>row.year===year));
  const ref=bands(referenceYear);
  const rows=eligibleRecords(comparableRecords(dataset.admissions,record).filter(row=>row.year<=referenceYear && Number.isFinite(row.cutoffScore)),profile)
    .sort((a,b)=>b.year-a.year);
  const school=dataset.schools?.find(row=>row.id===record.schoolId);
  const checks=rows.map(row=>{
    const item={row,label:recordLabel(row)+(row.formerId?' · 当年名称：'+row.schoolName:'')};
    if(row.candidateType!==record.candidateType || Boolean(row.unifiedThreshold)!==Boolean(record.unifiedThreshold)
      || row.ownership!==record.ownership || Boolean(row.localDistrict)!==Boolean(record.localDistrict))
      return {...item,skipped:'招生口径有变，仅展示原分数'};
    if(!Number.isFinite(score))return {...item,skipped:'未填估分'};
    if(!dataset.lines[row.year])return {...item,skipped:'缺少当年梯度线'};
    const issue=qualificationIssue({...profile,targetYear:row.year},row,school,[row]);
    if(issue)return {...item,skipped:issue};
    const other=bands(row.year);
    const raw=row.year===referenceYear ? score : convertScore(score,ref,other);
    if(!Number.isFinite(raw))return {...item,skipped:'分数段不足，无法换算'};
    const mappedScore=Math.round(raw);
    const at=position=>evaluateRecord(profile,{batch:row.batch,position},row,mappedScore,dataset.lines,null);
    return {...item,mappedScore,edge:row.year!==referenceYear && outsideBands(score,ref,other),first:at(1),second:at(2)};
  });
  const usable=checks.filter(c=>c.first&&c.second);
  const lost=usable.filter(c=>c.first.state==='pass'&&c.second.state==='fail');
  const uncertain=usable.filter(c=>c.first.state==='uncertain'||c.second.state==='uncertain');
  return {checks,score,referenceYear,years:usable.length,lostYears:lost.map(c=>c.row.year),uncertainYears:uncertain.length,
    first:usable.filter(c=>c.first.state==='pass').length,second:usable.filter(c=>c.second.state==='pass').length};
}

// Use the actual edition and the same rules as replay. A tie at the
// published mark is a possibility, never a pass without its tie rank.
export function observedBoundary(profile,row,dataset,position) {
  if(!row || ![3,4].includes(row.batch)||!Number.isInteger(position)||position<1||position>6||
     !Number.isInteger(row.cutoffScore)||!dataset.lines[row.year])return null;
  const school=dataset.schools?.find(s=>s.id===row.schoolId);
  if(qualificationIssue({...profile,targetYear:row.year},row,school,[row])||
    !eligibleRecords([row],profile).length)return null;
  let pending=null,why='';
  for(let n=row.cutoffScore;n<=810;n++){
    const r=evaluateRecord(profile,{batch:row.batch,position},row,n,dataset.lines,null);
    if(r.state==='uncertain'&&pending==null){pending=n;why=r.reason;}
    if(r.state==='pass')return {score:n,pending,why,protected:r.reason==='受高梯度优先保护'};
    if(r.state==='ineligible'||r.state==='no-data')return null;
  }
  return {score:null,pending,why,protected:false};
}
export function orderBoundaryMessage(profile,record,dataset,point){
  const a=observedBoundary(profile,record,dataset,1),b=observedBoundary(profile,record,dataset,2);
  if(!a||!b)return '';
  const first=side=>{
    if(side.pending!=null){
      if(side.why.includes('同分'))return side.pending+' 分要看同分序号'+(side.score!=null?'，'+side.score+' 分起可投':'');
      return '末位资料不全'+(side.score!=null?'，'+side.score+' 分起可按梯度优先投档':'，无法判断');
    }
    if(side.score===null)return '即使再提分也无法排到（同梯度已录满）';
    return side.score+' 分起可投'+(side.protected?'（高一梯度优先）':'');
  };
  const gap=Number.isFinite(point)&&b.score!=null&&b.pending==null&&a.score!=null&&point>=a.score&&point<b.score
    ? '与估分中间值相差 '+(b.score-point)+' 分。':'';
  const head='只看 '+record.year+' 年这条招生记录，假设前面未录取：';
  if(JSON.stringify(a)===JSON.stringify(b))return head+'放第一、第二志愿都一样，'+first(a)+'。';
  return head+'第一志愿'+first(a)+'；第二志愿'+first(b)+'。'+gap;
}

export function orderMessage(check) {
  if(!check.years)return '没有足够的同口径数据比较志愿顺序。';
  const head='按 '+check.score+' 分换算，'+check.years+' 年中，放第 1 志愿有 '+check.first+' 年可投，放第 2 志愿有 '+check.second+' 年可投。';
  if(check.lostYears.length>3)return head+'其中 '+check.lostYears.length+' 年仅因后移一位就错过了。';
  if(check.lostYears.length)return head+'在 '+check.lostYears.join('、')+' 年，后移一位就错过了。';
  if(!check.first && !check.uncertainYears)return head+'只调顺序还不够，建议同时保留其他愿意就读的学校。';
  if(check.uncertainYears)return head+'同分或资料不全的年份无法判断，别仅据此调换顺序。';
  return head+'即使两者一样，前一所录取后也不会再投这所学校。';
}
