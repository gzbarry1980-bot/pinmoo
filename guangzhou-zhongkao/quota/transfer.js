import {latestAdmissionYear,defaultForecastYear} from '../policy-context.js';
import {sameAdmissionRegion} from '../engine.js';
import {DISTRICTS} from '../school-service.js';
export function modelYearFor(profile,manifest){
  return profile?.mode==='replay'?Number(profile.targetYear):latestAdmissionYear(manifest);
}
export function transferIssue(profile,junior,year,manifest){
  const model=modelYearFor(profile,manifest);
  if(year!==model)return '这里仅供查询。当前方案参考 '+model+' 年，请切回该年再填第二批。';
  if(profile?.candidateType==='仅民办')return '当前资格仅模拟民办普通高中，不能参加第二批；仍可查询历史名额。';
  if(profile?.candidateType==='随迁子女')return '随迁子女不能按户籍生参加第二批。可继续查询历史记录。';
  if(profile?.notAdmittedFirstBatch===false)return '已被第一批录取，不再参加第二批。';
  if(profile?.referenceGrade==='E')return '第二批参考科目均须达到 D 级或以上，请核实。';
  const info=junior?.quotaHistory?.[year];
  if(!info)return '请选择当年所在初中。';
  if(!info.total)return '所选初中在这一年没有分到名额，仅供查询。';
  if(profile?.schoolDistrict && profile.schoolDistrict!==info.district)
    return '此初中在'+info.district+'，当前方案学籍区是'+profile.schoolDistrict+'。请先在考生条件中核对学籍区。';
  return '';
}

// A district correction belongs to this draft only. A saved profile changes only
// after the parent confirms qualification and transfers the selected choices.
export function districtReview(profile, junior, year, manifest) {
  const area=junior?.quotaHistory?.[year]?.district;
  if(!profile?.schoolDistrict || !area || profile.schoolDistrict===area || !DISTRICTS.includes(area))return null;
  const cross=Boolean(profile.crossDistrict && DISTRICTS.includes(profile.householdDistrict) && !sameAdmissionRegion(area,profile.householdDistrict));
  if(profile.crossDistrict && !DISTRICTS.includes(profile.householdDistrict))return null;
  const corrected={...profile,schoolDistrict:area,admissionDistrict:cross?profile.householdDistrict:area,crossDistrict:cross};
  if(transferIssue(corrected,junior,year,manifest))return null;
  return {from:profile.schoolDistrict,area,corrected};
}
export function reviewKey(ws,year,sourceId){
  const plan=ws.plans.find(p=>p.id===ws.activePlanId);
  const p=plan?.profile||ws.profile||{};
  return JSON.stringify([plan?.id??null,plan?.savedAt??null,year,sourceId,p.mode,p.targetYear,p.schoolDistrict,p.householdDistrict,
    p.crossDistrict,p.candidateType,p.admissionDistrict,p.quotaEligible,p.sourceSchoolId,p.notAdmittedFirstBatch,p.referenceGrade]);
}
export function quotaSelectionIssue(profile,selected,rows){
  const filled=selected.filter(Boolean);
  if(!filled.length)return '请至少选择一所高中。';
  if(new Set(filled).size!==filled.length)return '第二批不能重复选择同一学校。';
  if(selected.some((v,i)=>v&&selected.slice(0,i).some(x=>!x)))return '请从第一志愿开始连续填写。';
  if(filled.some(id=>profile.rejectedSchoolIds?.includes(id)))return '当前方案已排除此校区，请先恢复推荐。';
  if(filled.some(id=>!rows.some(r=>r.schoolId===id&&Number.isFinite(r.cutoffScore))))return '所选初中没有对应的可用分数，请重新选择。';
  return '';
}

export function transferProfile(base,source,year,manifest) {
  const issue=transferIssue(base,source,year,manifest);
  if(issue)throw new Error(issue);
  const area=source.quotaHistory[year].district;
  if(!DISTRICTS.includes(area))throw new Error('所在初中的学籍区待核实。');
  return {
    mode:'forecast',targetYear:defaultForecastYear(manifest),score:null,scoreLow:null,scoreHigh:null,
    candidateType:'户籍生',householdDistrict:'',referenceGrade:'unknown',riskPreference:'均衡',
    ownershipPreference:'公办',boardingPreference:'不限',maxAnnualFee:null,preferredDistricts:[],
    regionPreference:'household',excludedSchools:[],crossDistrict:false,notAdmittedFirstBatch:true,
    ...base,
    admissionDistrict:base?.crossDistrict?base.householdDistrict:area,
    schoolDistrict:area,quotaEligible:true,sourceSchoolId:source.id
  };
}

export function quotaDraftFor(workspace,manifest) {
  const active=workspace.plans.find(p=>p.id===workspace.activePlanId);
  const profile=active?.profile||workspace.profile;
  const draft=workspace.quotaDraft;
  const year=modelYearFor(profile,manifest);
  const targetId=active?.id??null;
  if(draft && draft.forPlan===targetId && draft.forSavedAt===(active?.savedAt??null) &&
    manifest.years.includes(draft.year) && (!draft.confirmed || draft.year===year))return draft;
  return {year,sourceSchoolId:profile?.sourceSchoolId||'',confirmed:Boolean(profile?.quotaEligible),
    selections:profile?.quotaEligible ? [1,2,3].map(i=>active?.plan.find(r=>r.batch===2&&r.position===i)?.schoolId||'') : []};
}
