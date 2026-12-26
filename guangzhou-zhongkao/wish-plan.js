import {excludedProgram} from './program-history.js';
// A preference changes the order of the family's options, never the admission rules.
// Empty and zero have different meanings. Never default a family to a sample
// score, reuse the previous midpoint after editing, or store a reverse target.
export function estimatedRange(form) {
  const field=key=>{
    const text=String(form.get(key)??'').trim();
    return text===''?NaN:Number(text);
  };
  const center=field('score');
  if(form.get('mode')==='replay')return {score:center,scoreLow:center,scoreHigh:center};
  const scoreLow=field('scoreLow'),scoreHigh=field('scoreHigh');
  const score=Number.isFinite(center)?center:Math.round((scoreLow+scoreHigh)/2);
  return {score,scoreLow,scoreHigh};
}
export function scoreSummary(profile={}) {
  const {mode,score,scoreLow,scoreHigh}=profile||{};
  const valid=n=>Number.isFinite(n)&&n>=0&&n<=810;
  if(mode==='replay')return valid(score)?'当年 '+score+' 分':'当年成绩待填';
  if(!valid(scoreLow)||!valid(scoreHigh)||scoreLow>scoreHigh)return '估分待填';
  return scoreLow===scoreHigh?scoreLow+'分':scoreLow+'—'+scoreHigh+'分';
}
export function referenceTarget(profile) {
  if(profile.mode!=='forecast'||[profile.score,profile.scoreLow,profile.scoreHigh].some(Number.isFinite))
    return {...profile,currentScore:profile.score};
  // A zero-width range only specifies zero uncertainty for the search
  // variable. A personal score is never assigned in school-only mode.
  return {...profile,currentScore:null,score:null,scoreLow:null,scoreHigh:null};
}

export function wishSlot(profile,plan) {
  if (!profile.wishSchoolId) return null;
  return plan.filter(row=>row.schoolId===profile.wishSchoolId)
    .sort((a,b)=>b.batch-a.batch || a.position-b.position)[0] || null;
}

// Risk switches are not permission to replace a chosen school. Keep the
// current prefix to the wish, then other self-selected or accepted alternatives in their batch.
export function retainedChoices(profile,plan,records) {
  const keep=protectPreferences(profile,plan);
  const retained=[],unavailable=[];
  const keys=new Set();
  for (const slot of [...plan].sort((a,b)=>a.batch-b.batch||a.position-b.position)){
    if(!slot.schoolId||slot.batch<3||!keep.has(slot.key))continue;
    const key=slot.batch+'|'+slot.schoolId;
    if(keys.has(key))continue;
    keys.add(key);
    const record=records.find(r=>r.schoolId===slot.schoolId&&r.batch===slot.batch);
    if(!record)unavailable.push(slot);
    else retained.push(slot.chosenByFamily===true?{...record,chosenByFamily:true}:record);
  }
  return {retained,unavailable};
}

// Use the same draws to compare the outcomes that matter to the family.
// A higher form score is never enough to justify losing an agreed placement.
export function preferenceChange(profile,beforePlan,afterPlan,before,after){
  const a=familyDestinations(profile,beforePlan,before);
  const b=familyDestinations(profile,afterPlan,after);
  if(!a&&!b)return null;
  if(!a||!b||a.total!==b.total||before.seed!==after.seed||before.realistic!==after.realistic||
     before.modelVersion!==after.modelVersion||JSON.stringify(before.usableYears)!==JSON.stringify(after.usableYears))
    return {blocked:true,reason:'两次模拟的条件或数据不同，先保留原方案。'};
  const from=a.wish+a.accepted,to=b.wish+b.accepted;
  let reason='';
  if(b.wish<a.wish)reason='会减少进入心愿校的模拟次数（'+a.wish+' → '+b.wish+'）';
  else if(to<from)reason='会减少进入孩子已认可学校的模拟次数（'+from+' → '+to+'）';
  else if(b.none>a.none)reason='会增加所填志愿均未录取的模拟次数（'+a.none+' → '+b.none+'）';
  else if(b.issues>a.issues)reason='会增加缺少可比资料的志愿';
  return {blocked:!!reason,reason:reason?reason+'，已保留原方案。':'',from,to,total:a.total,hasWish:!!wishSlot(profile,beforePlan),hasOther:familyOptions(profile,beforePlan).some(s=>s.accepted),wishFrom:a.wish,wishTo:b.wish,noneFrom:a.none,noneTo:b.none};
}

// Families decide which campuses they would attend. A matching score, cost
// or location is not a proxy for that choice. One school may have two paths.
export function familyOptions(profile,plan) {
  const seen=new Set([profile.wishSchoolId]);
  const selected=new Set(Array.isArray(profile.acceptedSchoolIds)?profile.acceptedSchoolIds:[]);
  return [...plan].sort((a,b)=>a.batch-b.batch||a.position-b.position)
    .filter(s=>{
      if(!s.schoolId||seen.has(s.schoolId))return false;
      seen.add(s.schoolId);
      return true;
    }).map(s=>({...s,accepted:selected.has(s.schoolId)}));
}

export function protectPreferences(profile,plan) {
  const wish=wishSlot(profile,plan);
  const keep=new Set(familyOptions(profile,plan).filter(s=>s.accepted).map(s=>s.schoolId));
  return new Set(plan.filter(s=>(s.schoolId&&s.chosenByFamily===true) || keep.has(s.schoolId) || (wish&&(s.schoolId===wish.schoolId||beforeSlot(s,wish)))).map(s=>s.key));
}

// A deliberate no is not the same as an unchecked box. Remove the exact
// programme from every route; keep keys/positions fixed within each batch.
export function declineChoice(profile,plan,id) {
  if(!id||!plan.some(s=>s.schoolId===id))return null;
  if(id===profile.wishSchoolId)return null;
  const draft=plan.map(s=>({...s}));
  for(const batch of [2,3,4]) {
    const slots=draft.filter(s=>s.batch===batch).sort((a,b)=>a.position-b.position);
    if(!slots.some(s=>s.schoolId===id))continue;
    const kept=slots.filter(s=>s.schoolId&&s.schoolId!==id).map(s=>({...s}));
    slots.forEach((s,i)=>{
      const {key,batch,position}=s;
      for(const k of Object.keys(s))delete s[k];
      Object.assign(s,kept[i]||{schoolId:'',schoolName:''},{key,batch,position});
    });
  }
  return {draft,rejectedSchoolIds:[...new Set([...(profile.rejectedSchoolIds||[]),id])],
    acceptedSchoolIds:(profile.acceptedSchoolIds||[]).filter(s=>s!==id)};
}

export function familyDestinations(profile,plan,analysis) {
  if(analysis?.mode!=='forecast'||analysis.dataInsufficient||!analysis.iterations||!analysis.outcomes?.length)return null;
  const wish=wishSlot(profile,plan);
  const options=familyOptions(profile,plan);
  const accepted=new Set(options.filter(s=>s.accepted).map(s=>s.schoolId));
  if(!wish&&!accepted.size)return null;
  const result={wish:0,accepted:0,unchecked:0,none:0,total:analysis.iterations,topUnchecked:null,issues:0};
  for(const out of analysis.outcomes){
    if(!Number.isSafeInteger(out.count)||out.count<0)return null;
    if(out.key==='none')result.none+=out.count;
    else if(!out.slot?.schoolId)return null;
    else if(out.slot.schoolId===wish?.schoolId)result.wish+=out.count;
    else if(accepted.has(out.slot.schoolId))result.accepted+=out.count;
    else{
      result.unchecked+=out.count;
      if(out.count>(result.topUnchecked?.count||0)){
        const slot=options.find(s=>s.schoolId===out.slot.schoolId);
        if(!slot)return null;
        result.topUnchecked={slot,count:out.count};
      }
    }
  }
  if(result.wish+result.accepted+result.unchecked+result.none!==result.total)return null;
  result.issues=(analysis.slotResults||[]).filter(s=>s.state!=='forecast'||s.validTrials<result.total).length;
  return result;
}

export function beforeSlot(a,b) {
  return a.batch<b.batch || (a.batch===b.batch && a.position<b.position);
}

export function prioritizeWish(plan,wish) {
  const result = plan.map(row=>({...row}));
  if (!wish || wish.position===1) return result;
  const rows=result.filter(row=>row.batch===wish.batch).sort((a,b)=>a.position-b.position);
  const first=rows.find(row=>row.key===wish.key);
  if (!first) return result;
  const ordered=[first,...rows.filter(row=>row!==first&&row.schoolId),...rows.filter(row=>!row.schoolId)];
  const reordered=new Map(rows.map(({key,batch,position},i)=>[key,{...ordered[i],key,batch,position}]));
  return result.map(row=>reordered.get(row.key)||row);
}

export function wishPlacement(profile,plan) {
  const wish=wishSlot(profile,plan);
  if(!wish)return '';
  const earlier=plan.filter(s=>s.schoolId && s.schoolId!==wish.schoolId && beforeSlot(s,wish));
  const position='心愿校排在第'+wish.batch+'批第'+wish.position+'志愿。';
  if(earlier.length) return position+'前面另有'+earlier.length+'所学校，若先被录取，就不会再投到心愿校。';
  return position+(wish.batch===4?'第三批可留空，别把更不想去的学校排在它前面。':'后面请保留愿意就读的备选。');
}

function wishTotals(analysis,wish) {
  const paths=analysis.slotResults.filter(r=>r.schoolId===wish.schoolId && r.state==='forecast');
  const totalCount=paths.reduce((n,r)=>n+r.admittedScenarioCount,0);
  const earlierCount=paths.filter(r=>beforeSlot(r,wish)).reduce((n,r)=>n+r.admittedScenarioCount,0);
  return {totalCount,earlierCount,share:Math.round(totalCount/analysis.iterations*1000)/10};
}

export function wishReview(profile,plan,analysis,simulate) {
  const wish=wishSlot(profile,plan);
  if (!wish) return null;
  const row=analysis.slotResults.find(item=>item.key===wish.key);
  const earlier=plan.filter(s=>s.schoolId&&beforeSlot(s,wish) && s.schoolId!==wish.schoolId);
  const earlierBatches=earlier.filter(s=>s.batch<wish.batch);
  const summary={wish,row,earlier,earlierBatches,blockers:[],alternative:null,batchChecks:[]};
  if (!row || row.state!=='forecast' || !analysis.iterations) return summary;
  // Counts are paired within a single simulation, never derived by subtracting
  // a clipped single-school estimate from a plan-level proportion.
  Object.assign(summary,wishTotals(analysis,wish));
  summary.blockers=(row.blockedBy||[]).map(b=>({...b,slot:earlier.find(s=>s.key===b.key)})).filter(b=>b.slot);
  summary.blockedCount=summary.blockers.reduce((total,b)=>total+b.count,0);
  summary.sameSchoolOverlap=(row.blockedBy||[]).reduce((sum,b)=>sum+b.count,0)-summary.blockedCount;
  if (wish.position>1 && simulate) {
    const draft=prioritizeWish(plan,wish);
    const preview=simulate(draft,analysis.seed,analysis.iterations);
    const proposal=preview.slotResults.find(s=>s.batch===wish.batch&&s.position===1);
    if (proposal?.state==='forecast') {
      const totals=wishTotals(preview,proposal);
      summary.alternative={draft,proposal,...totals,noneProbability:preview.noneProbability,
        change:Math.round((totals.share-summary.share)*10)/10};
    }
  }
  // Test omitting ONE complete earlier batch at a time. Read-only:
  // do not expose a draft that might erase an earlier quota opportunity.
  if(simulate && analysis.mode==='forecast'){
    const totals=x=>x.outcomes?.find(o=>o.key==='none')?.count||0;
    for(const batch of new Set(earlierBatches.map(s=>s.batch))){
      const slots=plan.filter(s=>s.batch===batch&&s.schoolId);
      const excluded=analysis.slotResults.filter(s=>s.batch===batch);
      const base={batch,schools:slots.length,sameCampus:slots.some(s=>s.schoolId===wish.schoolId),
        accepted:slots.filter(s=>s.schoolId!==wish.schoolId&&profile.acceptedSchoolIds?.includes(s.schoolId)).length};
      if(excluded.length!==slots.length||excluded.some(s=>s.state!=='forecast'||s.validTrials!==analysis.iterations)){
        summary.batchChecks.push({...base,skipped:'该批有资格或可比记录缺口，暂不比较。'});
        continue;
      }
      const variant=plan.map(s=>s.batch===batch?{...s,schoolId:'',schoolName:''}:{...s});
      const preview=simulate(variant,analysis.seed,analysis.iterations);
      const test=preview.slotResults.find(r=>r.key===wish.key);
      if(test?.state!=='forecast'||analysis.iterations!==preview.iterations||preview.seed!==analysis.seed||
        analysis.realistic!==preview.realistic||JSON.stringify(analysis.usableYears)!==JSON.stringify(preview.usableYears)||
        test.validTrials!==row.validTrials||test.viableCount!==row.viableCount){
        summary.batchChecks.push({...base,skipped:'可比情景发生变化，暂不比较。'});
        continue;
      }
      const counts=wishTotals(preview,test);
      const family=familyDestinations(profile,plan,analysis);
      const after=familyDestinations(profile,variant,preview);
      if(!family||!after)continue;
      summary.batchChecks.push({...base,from:summary.totalCount,to:counts.totalCount,
        noneFrom:totals(analysis),noneTo:totals(preview),
        familyFrom:family.wish+family.accepted,familyTo:after.wish+after.accepted});
    }
  }
  return summary;
}

// Explain one counterfactual at a time. Never turn scenario counts into
// a personal guarantee or advise removing a genuinely preferred earlier school.
export function wishDiagnosis(report,analysis,shifts=[]) {
  const t=analysis?.wishTrace;
  if(!report?.wish||!t||t.key!==report.wish.key||analysis.mode!=='forecast')return null;
  const labels={admitted:'通过任一批次到心愿校',earlier:'够到该志愿，但先被其他校录取',
    below:'未达到该校当年最低分',order:'同梯度轮到该志愿时已录满',
    lastScore:'未达到末位志愿的实际分数',uncertain:'同分或末位资料不全，按假设未投上',missing:'该年没有可比记录'};
  const rows=Object.entries(labels).map(([key,label])=>({key,label,count:t[key]}));
  if(rows.some(r=>!Number.isSafeInteger(r.count)||r.count<0)||
     rows.reduce((sum,r)=>sum+r.count,0)!==analysis.iterations||report.totalCount!==t.admitted)return null;
  const misses=rows.slice(1).filter(r=>r.count).sort((a,b)=>b.count-a.count);
  const lead=misses[0]?.key||'admitted';
  const first=report.alternative, before=report.blockers[0]?.slot;
  const lifted=shifts.find(s=>s.delta===5);
  const delta=first?first.totalCount-t.admitted:null;
  const n=count=>count.toLocaleString('zh-CN');
  const msg={
    admitted:'本轮模拟都到达了心愿校。仍要保留愿意去的备选，年度计划和竞争会变。',
    earlier:before?'先看第'+before.batch+'批第'+before.position+'志愿「'+before.schoolName+'」：如果它更喜欢，就保留原顺序。'+(before.batch<report.wish.batch?'前一批一旦录取，后面不会再投。':''):'先核对排在前面的学校是否更想去。',
    below:'没到心愿校的情景中，主要是分数没够。先看提分变化，再选一所低分时也愿意去的学校。',
    order:'主要卡在志愿顺序。同一梯度里，这个位置轮到之前就已录满。',
    lastScore:'最低分不等于这个位置的门槛。要看该校末位志愿实际录到了多少分。',
    uncertain:'主要差在同分或末位信息。不要把同分当作一定录取，建议保留备选。',
    missing:'缺少同口径记录的情景较多，不能把资料空白当成孩子分数不够。'
  }[lead];
  const why=[];
  if(delta!=null)why.push('只移到本批第一：'+(delta===0?'到校次数不变':(delta>0?'多 ':'少 ')+n(Math.abs(delta))+' 次'));
  if(lifted){
    const diff=lifted.totalCount-t.admitted;
    why.push('只把估分提高 5 分：'+(diff===0?'到校次数不变':(diff>0?'多 ':'少 ')+n(Math.abs(diff))+' 次'));
  }
  if(first&&first.noneProbability>analysis.noneProbability)why.push('前移后，整份志愿都没录取的模拟占比也会上升，请一起核对');
  return {lead,msg,why,rows:[rows[0],...misses]};
}

// Paired counterfactual: same funnel, same years/ties/difficulty. Shift
// the entire estimate range without persisting a fictitious score to the draft.
export function compareWishScores(profile,plan,analysis,simulate) {
  const wish=wishSlot(profile,plan);
  if(!wish || analysis?.mode!=='forecast'||!analysis.iterations||typeof simulate!=='function')return [];
  if(!analysis.slotResults.some(r=>r.schoolId===wish.schoolId && r.state==='forecast'))return [];
  const rows=[];
  const offsets=[-5,0,5,10];
  for(const delta of offsets){
    const score=profile.score+delta;
    if(score<0||score>810)continue;
    const variant={...profile,score,scoreLow:Math.max(0,(profile.scoreLow??profile.score)+delta),scoreHigh:Math.min(810,(profile.scoreHigh??profile.score)+delta)};
    const result=delta===0?analysis:simulate(variant,plan,analysis.seed,analysis.iterations);
    if(result.dataInsufficient)continue;
    const totals=wishTotals(result,wish);
    const earlierOthers=result.outcomes.filter(o=>o.slot&&o.slot.schoolId!==wish.schoolId).reduce((n,o)=>
      n+(o.paths??[]).filter(p=>beforeSlot(p,wish)).reduce((m,p)=>m+p.count,0),0);
    rows.push({delta,score,low:variant.scoreLow,high:variant.scoreHigh,...totals,earlierOthers,noneProbability:result.noneProbability});
  }
  return rows;
}

export function isOrdinaryProgram(record) {
  return !/中外合作|综合高中|港澳子弟班|国际课程|国际部|港澳台?班|足球人才/.test(record.schoolName||'') &&
    record.ownership!=='中外合作';
}

export function preferenceIssue(record,school,profile) {
  if(profile.rejectedSchoolIds?.includes(record.schoolId))return '孩子明确不考虑这个校区或项目，请先在排除清单中恢复';
  if ((profile.excludedSchools||[]).some(name=>excludedProgram(record.schoolName,name))) return '在你排除的学校中';
  if (profile.candidateType==='仅民办' && record.ownership!=='民办')return '当前资格只考虑民办普通班';
  if (profile.ownershipPreference==='公办' && record.ownership!=='公办') return '你选择了只考虑公办';
  const amount=school.annualFeeMax??school.planGuide?.annualFeeMax??school.annualFee;
  if (profile.maxAnnualFee!=null && !Number.isFinite(amount)) return '还未核实学费，无法确认在预算内';
  if (profile.maxAnnualFee!=null && amount>profile.maxAnnualFee) return '年学费上限超出预算';
  if (profile.boardingPreference==='需要住宿' && school.boarding!==true) return school.boarding===false?'该校区没有宿位':'还未核实宿位';
  return '';
}

export function matchesConstraints(record,school,profile) {
  return !preferenceIssue(record,school,profile);
}

export function estimateTargetScore(chanceAt,threshold,low=0) {
  let high=810;
  if (!(chanceAt(high)>=threshold)) return null;
  while(low<high){
    const middle=Math.floor((low+high)/2);
    if(chanceAt(middle)>=threshold) high=middle;
    else low=middle+1;
  }
  return low;
}
