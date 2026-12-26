// Compare an individual fallback with the original sheet. A proposal is
// neither a saved plan nor the family's consent to attend the new school.
import {schoolFamilyKey,canBackUp,evaluatePlan,scenarioShare} from './engine.js';
import {wishSlot,protectPreferences,preferenceChange,beforeSlot,isOrdinaryProgram,matchesConstraints} from './wish-plan.js';

export function openFallbackSlots(profile,plan) {
  const protectedKeys=protectPreferences(profile,plan);
  const wish=wishSlot(profile,plan);
  if(profile.wishSchoolId&&!wish)return [];
  const options=[];
  for(const batch of [4,3]){
    const entries=plan.filter(s=>s.batch===batch).sort((a,b)=>a.position-b.position);
    const target=entries.find(s=>!s.schoolId)||entries.at(-1);
    if(!target||protectedKeys.has(target.key)||wish&&!beforeSlot(wish,target))continue;
    if(entries.some(s=>s.position>target.position&&s.schoolId))continue;
    options.push(target);
  }
  return options.sort((a,b)=>Number(!!a.schoolId)-Number(!!b.schoolId));
}

function comparable(a,b){
  return a.mode==='forecast' && b.mode==='forecast' && !a.dataInsufficient&&!b.dataInsufficient &&
    a.seed===b.seed && a.iterations===b.iterations && a.realistic===b.realistic &&
    a.modelVersion===b.modelVersion && a.usableYears?.length &&
    a.usableYears.join()===b.usableYears?.join() && [a,b].every(x=>x.outcomes?.every(y=>Number.isSafeInteger(y.count)&&y.count>=0)&&
      x.outcomes.reduce((t,y)=>t+y.count,0)===x.iterations);
}

const none=a=>a.outcomes.find(r=>r.key==='none')?.count||0;

export function checkFallback(profile,plan,analysis,score,target,candidate,simulate){
  const source=plan.find(s=>s.key===target?.key);
  if(!source || !openFallbackSlots(profile,plan).some(s=>s.key===source.key) ||
     source.batch!==candidate?.batch || !candidate.schoolId||!candidate.schoolName||!isOrdinaryProgram(candidate)||
     !matchesConstraints(candidate,candidate,profile))return null;
  if(plan.some(s=>s.schoolId&&(s.schoolId===candidate.schoolId||schoolFamilyKey(s.schoolName)===schoolFamilyKey(candidate.schoolName))))return null;
  const draft=plan.map(s=>s.key===source.key?{...candidate,key:s.key,batch:s.batch,position:s.position}:{...s});
  const after=simulate(draft,analysis.seed,analysis.iterations);
  if(!comparable(analysis,after))return null;
  const row=after.slotResults.find(r=>r.key===source.key);
  if(!canBackUp(row)||row.validTrials!==after.iterations||row.schoolId!==candidate.schoolId||row.historicalEvidence?.lastCheck?.disagrees)return null;
  const change=preferenceChange(profile,plan,draft,analysis,after);
  if(change?.blocked || (profile.wishSchoolId||profile.acceptedSchoolIds?.length)&&!change)return null;
  const from=none(analysis),to=none(after);
  if(to>from)return null;
  const evaluated=evaluatePlan(profile,draft,after);
  if(!evaluated.checkedBackups?.includes(source.key)||evaluated.total==null||evaluated.total<score.total)return null;
  // A zero-change alternative is useful only as a stronger downside check,
  // never as a reason to overwrite a chosen school.
  if(from===to&&(source.schoolId||evaluated.acceptableSafeCount<=score.acceptableSafeCount))return null;
  return {target:source,candidate,draft,change,from,to,total:after.iterations,score:evaluated.total,after,
    added:row.admittedScenarioCount,buffer:row.lowerScoreCheck.bufferScore};
}
export function compareFallbacks(choices) {
  return choices.filter(Boolean).sort((a,b)=>a.to-b.to || Number(!!a.target.schoolId)-Number(!!b.target.schoolId) ||
    b.score-a.score)[0]||null;
}
export function fallbackText(proposal){
  const {target,candidate,from,to,total}=proposal;
  const pct=n=>scenarioShare(Math.round(n*1000/total)/10);
  const effect=from===to?'整表落空次数没变，增加了一所通过低分复核的备选。':
    '所填志愿均未录取的模拟比例从 '+pct(from)+' 变为 '+pct(to)+'。';
  return '第'+target.batch+'批第'+target.position+'志愿可考虑'+(target.schoolId?'把「'+target.schoolName+'」换成':'加入')+
    '「'+candidate.schoolName+'」。'+effect+'先确认孩子愿意去，并核实费用与住宿。';
}
