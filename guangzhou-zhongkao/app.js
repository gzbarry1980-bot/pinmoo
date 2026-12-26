import {registrationURL,showRegistrationTip} from './registration-tips.js';
import {openFallbackSlots,checkFallback,compareFallbacks,fallbackText} from './backup-proposal.js';
import {comparableRecords,excludedProgram} from './program-history.js';
import {orderHistory,orderMessage,orderBoundaryMessage,targetBenchmarks} from './target-order.js';
import { estimatedRange, referenceTarget, declineChoice, familyOptions, familyDestinations, protectPreferences, retainedChoices, preferenceChange, preferenceIssue, wishSlot, beforeSlot, prioritizeWish, wishReview, wishDiagnosis, compareWishScores, isOrdinaryProgram, matchesConstraints, scoreSummary } from './wish-plan.js';
import {bucketFor,feederRows} from './feeder-records.js';
import { canBackUp, scenarioShare, sameAdmissionRegion, scopeEligible, eligibleRecords, recordLabel, selectRecord, qualificationIssue, BATCH_LIMITS, evaluatePlan, replayPlan, schoolFamilyKey, simulateOutcomes } from './engine.js?v=20261025-flow-r2';
import { simulateOutcomesRealistic } from './realistic-sim.js?v=20261025-flow-r2';
import {latestAdmissionYear,defaultForecastYear,policyContext,MODEL_VERSION} from './policy-context.js';
import { readWorkspace, updateWorkspace, savePlan, activatePlan, parseAnonymousPlan } from './workspace-store.js';
import { cityTuition, matchesSchool, schoolURL } from './school-service.js?v=20261025-flow-r2';
import {confidenceCopy,plainCopy,simplifyVisibleCopy,readingGuideHTML} from './parent-copy.js?v=20261018-policy';
import {syncRegionLabels,installRegionControls,applyRegionControls,readRegionControls,regionSummary,preferredRegions,matchesRegion,prioritizeRegions,regionValidation} from './region-preference.js?v=20261025-flow-r2';
import {prepareUnifiedWorkspace} from './workflow-ui.js?v=20261013-school';
import {buildIntentDraft,installIntentPlanner,lastPreferredBatch} from './intent-planner.js?v=20261025-flow-r2';
import {officialLineGuide,renderPlanPreview,renderDecisionSummary,primaryOutcome,decisionRisks,latestRuleNote,confirmAdjustment} from './decision-experience.js?v=20261025-flow-r2';

const DISCLAIMER = '本系统依据公开招生政策及历史数据进行模拟分析，所示评分、录取机会和学校建议均为统计估计，不代表官方录取结果或任何录取承诺。招生政策、计划、报考范围、成绩分布和志愿竞争每年可能变化，请以当年广州市教育局、广州市招生考试委员会办公室及中考服务平台最终公布的信息为准。名额分配、随迁子女、跨区及其他资格请向学校或招考部门核实。志愿选择由考生及监护人自行决定。本系统仅供参考。';

const $ = (selector) => document.querySelector(selector);
const navigateTo = (target, options = {}) => {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (element && $('#verifyWorkspace')) {
    const section = element.closest('#analysis, #volunteerForm, #schoolExplorer, #profile, #targetPlanning, #intentPlanning');
    if (section) setWorkflowStep(section.id === 'analysis' ? 'analysis' : ['volunteerForm', 'schoolExplorer'].includes(section.id) ? 'plan' : 'profile');
  }
  if (window.ZhongkaoNavigation?.scrollTo(target, options)) return;
  element?.scrollIntoView({ behavior: 'smooth', block: options.block || 'start' });
};
const storageKey = 'pinmoo-guangzhou-zhongkao-draft-v1';
const realisticPrefKey = 'pinmoo-guangzhou-zhongkao-realistic';
let useRealisticSim = false;

function loadRealisticPref() {
  try { useRealisticSim = localStorage.getItem(realisticPrefKey) === '1'; } catch { useRealisticSim = false; }
  const a = $('#realisticSim'); if (a) a.checked = useRealisticSim;
  const b = $('#realisticSimDirection'); if (b) b.checked = useRealisticSim;
}
function setRealisticSim(value) {
  useRealisticSim = value;
  try { localStorage.setItem(realisticPrefKey, value ? '1' : '0'); } catch { /* 忽略隐私模式下的写入失败 */ }
  const a = $('#realisticSim'); if (a) a.checked = value;
  const b = $('#realisticSimDirection'); if (b) b.checked = value;
}
// 模拟路由：默认走 engine.simulateOutcomes（录取判断不变），开启高保真走 realistic-sim.js
function runSimulation(profile, plan, dataset, seed, iterations) {
  return useRealisticSim
    ? simulateOutcomesRealistic(profile, plan, dataset, { seed, iterations })
    : simulateOutcomes(profile, plan, dataset, seed, iterations);
}
const districts = ['荔湾区', '越秀区', '海珠区', '天河区', '白云区', '黄埔区', '番禺区', '花都区', '南沙区', '从化区', '增城区'];
const batchNames = { 2: '第二批次 · 名额分配', 3: '第三批次 · 示范性及优质高中统招', 4: '第四批次 · 普通高中及综合高中' };
const batchNotes = { 2: '资格优先：只填所在初中有名额且愿意去的学校', 3: '主战场：建议1—2个冲刺、2—3个匹配、至少1个保底', 4: '兜底层：最后2个位置放真正能接受且把握较高的学校' };

let dataset = null;
let plan = [];
let wishSchoolId = '';
let acceptedSchoolIds = [];
let rejectedSchoolIds = [];
let latestAnalysis = null;
let latestScore = null;
let workflowStep = 'profile';
let directionDraft = null;
let directionAnalysis = null;
let directionScore = null;
let targetDraft = null;
let targetDraftProfile = null;
let targetResultData = null;
let pendingDraft = null;
let undoSnapshot = null;
function invalidateResult() {
  latestScore = null; latestAnalysis = null;
  $('#backupProposal')?.remove();
  const panel = $('#analysis');
  if (panel && !panel.hidden) {
    panel.dataset.stale = 'true';
    let notice = $('#staleNotice');
    if (!notice) { notice=document.createElement('div'); notice.id='staleNotice'; notice.className='stale-result'; panel.prepend(notice); }
    notice.textContent='分数、条件或志愿已变化；下方是上次结果，请重新分析当前方案。';
    notice.hidden=false;
  }
}
function rememberPlan() { undoSnapshot = {profile:getProfile(),plan:structuredClone(plan)}; const button=$('#undoPlan'); if(button)button.disabled=false; }
const allocationCache = new Map();

function makePlan() {
  return Object.entries(BATCH_LIMITS).flatMap(([batch, count]) => Array.from({ length: count }, (_, index) => ({
    key: `b${batch}-${index + 1}`,
    batch: Number(batch),
    position: index + 1,
    schoolId: '',
    schoolName: ''
  })));
}

function toast(message) {
  const node = $('#toast');
  node.textContent = plainCopy(message);
  node.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('show'), 2800);
}

async function json(url) {
  const response = await fetch(url,{cache:'no-cache'});
  if (!response.ok) throw new Error(`读取失败：${url} (${response.status})`);
  return response.json();
}

async function loadCoreData() {
  const manifest=await json('/data/manifest.json');
  const versioned=file=>json('/data/'+file+'.json?v='+encodeURIComponent(manifest.version));
  const [schools, sourceSchools, admissions, bands, lines, sources] = await Promise.all([
    versioned('schools'), versioned('source-schools'), versioned('admissions'), versioned('score-bands'), versioned('control-lines'), versioned('sources')
  ]);
  for(const [key,rows] of Object.entries({schools,sourceSchools,admissions,scoreBands:bands,sources})){
    if(rows?.length!==manifest.counts[key])throw new Error('资料版本不一致，请刷新后再试。');
  }
  dataset = { manifest, schools, sourceSchools, admissions, bands, lines, sources, allocations: [] };
  const dataVersionEl = $('#dataVersion');
  if (dataVersionEl) dataVersionEl.textContent = `官方数据 ${manifest.version} · ${manifest.counts.admissions.toLocaleString()}条统招记录`;
}

async function feederAllocations(profile) {
  if(!profile.quotaEligible || !profile.sourceSchoolId)return [];
  const key=bucketFor(profile.sourceSchoolId);
  const version=encodeURIComponent(dataset.manifest.version);
  if(!allocationCache.has(key)){
    allocationCache.set(key,json('/data/feeder-'+key+'.json?v='+version)
      .catch(error=>{allocationCache.delete(key);throw error;}));
  }
  const rows=feederRows(await allocationCache.get(key),profile.sourceSchoolId,dataset);
  return profile.mode==='replay'?rows.filter(r=>r.year===profile.targetYear):rows;
}

function setupSelectors() {
  const districtOptions = '<option value="">请选择区域</option>'+districts.map((item) => `<option value="${item}">${item}</option>`).join('');
  const setDistrict = (id, fallback) => {
    const el = document.getElementById(id);
    if (el) { el.innerHTML = districtOptions; el.value = fallback; }
  };
  setDistrict('admissionDistrict', '天河区');
  setDistrict('householdDistrict', '天河区');
  setDistrict('schoolDistrict', '天河区');
  setDistrict('directionDistrict', '天河区');
  setDistrict('directionHouseholdDistrict', '天河区');
  setDistrict('targetAdmissionDistrict', '天河区');
  setDistrict('targetHouseholdDistrict', '天河区');
  ['', 'direction', 'target'].forEach(prefix=>installRegionControls(prefix,readWorkspace().profile||{}));
  if (document.getElementById('targetYear')) renderTargetYears();
  refreshJuniorList();
  if (document.getElementById('targetSchoolName')) refreshTargetSchoolList();
}

function refreshJuniorList(){
  const field=$('#sourceSchoolId');
  if(!field)return;
  const year=Math.min(Number($('#targetYear').value),latestAdmissionYear(dataset.manifest));
  if(field.dataset.year===String(year))return;
  const prev=field.value;
  field.dataset.year=String(year);
  const options=dataset.sourceSchools.filter(s=>s.quotaHistory?.[year]).map(s=>{
    const total=s.quotaHistory[year].total;
    const option=new Option(s.name+' · '+total+' 个名额',s.id);
    option.disabled=total===0;
    return option;
  });
  field.replaceChildren(new Option('请选择当年所在初中',''),...options);
  field.value=options.some(o=>!o.disabled&&o.value===prev)?prev:'';
}

function renderTargetYears() {
  const targetYearEl = document.getElementById('targetYear');
  if (!targetYearEl) return;
  const modeEl = document.getElementById('mode');
  const replay = modeEl ? modeEl.value === 'replay' : false;
  const latestYear = latestAdmissionYear(dataset.manifest);
  const firstForecast = defaultForecastYear(dataset.manifest);
  const years = replay ? dataset.manifest.years : [firstForecast, firstForecast + 1, firstForecast + 2];
  const current = Number(targetYearEl.value);
  targetYearEl.innerHTML = years.map((year) => `<option value="${year}">${year}年${replay ? '' : '（预测）'}</option>`).join('');
  targetYearEl.value = years.includes(current) ? String(current) : String(replay ? latestYear : firstForecast);
  document.querySelectorAll('.forecast-only').forEach((node) => { node.hidden = replay; });
  document.querySelectorAll('.replay-only').forEach((node) => { node.hidden = !replay; });
  if($('#verifyWorkspace')){
    const score=$('#score').closest('label'),tie=$('#tieRank').closest('label');
    if(replay)tie.before(score);
    else $('.advanced-profile-grid').prepend(score);
    score.firstChild.textContent=replay?'当年中考成绩':'正常发挥估分（默认取中值）';
    const group=$('#scoreLow').closest('fieldset');
    if(group)group.hidden=replay;
    $('#realisticSim').closest('label').hidden=replay;
    $('#riskPreference').closest('label').hidden=replay;
    const generate=$('#generateUnified');
    if(generate)generate.textContent=replay?'填写当年志愿':'生成志愿';
    document.body.dataset.zkMode=replay?'replay':'forecast';
    $('#replayNotice').hidden=!replay;
    $('#replayLabel').textContent=targetYearEl.value+'年历史复盘';
    $('#score').placeholder=replay?'请输入实际成绩':'默认取中间值';
    $('#manualUnified').textContent=plan.some(s=>s.schoolId)?'返回已填志愿':'直接填写';
    refreshJuniorList();
  }
  const policyBannerEl = document.getElementById('policyBanner');
  if (policyBannerEl) {
    const context=policyContext({targetYear: Number(targetYearEl.value), mode: replay ? 'replay' : 'forecast'}, dataset.manifest);
    policyBannerEl.textContent = context.notice;
    if(!replay&&context.sourceURL)policyBannerEl.append(' ',Object.assign(document.createElement('a'),{href:context.sourceURL,target:'_blank',rel:'noreferrer',textContent:'查看政策原文'}));
    policyBannerEl.hidden = replay;
  }
}

function getProfile() {
  const form = new FormData($('#profileForm'));
  return {
    wishSchoolId,
    rejectedSchoolIds:[...rejectedSchoolIds],
    acceptedSchoolIds:acceptedSchoolIds.filter(id=>id!==wishSchoolId&&plan.some(s=>s.schoolId===id)),
    mode: form.get('mode'),
    targetYear: Number(form.get('targetYear')),
    ...estimatedRange(form),
    tieRank: form.get('mode')==='replay'?(Number(form.get('tieRank')) || null):null,
    candidateType: form.get('candidateType'),
    admissionDistrict: form.get('admissionDistrict'),
    householdDistrict: form.get('candidateType')==='户籍生'?form.get('householdDistrict'):'',
    schoolDistrict: form.get('candidateType')!=='户籍生'?form.get('admissionDistrict'):form.get('schoolDistrict'),
    sourceSchoolId: form.get('sourceSchoolId'),
    referenceGrade: form.get('referenceGrade'),
    riskPreference: form.get('riskPreference'),
    ownershipPreference: form.get('candidateType')==='仅民办'?'不限':form.get('ownershipPreference'),
    boardingPreference: form.get('boardingPreference'),
    maxAnnualFee: form.get('maxAnnualFee')==='' || form.get('maxAnnualFee')==null ? null : Number(form.get('maxAnnualFee')),
    ...readRegionControls(''),
    excludedSchools: String(form.get('excludedSchools') || '').split(/[，,、]/).map((item) => item.trim()).filter(Boolean),
    crossDistrict: $('#crossDistrict').checked,
    quotaEligible: $('#quotaEligible').checked,
    notAdmittedFirstBatch: $('#notAdmittedFirstBatch').checked
  };
}

function setWorkspaceMode(mode, shouldScroll = false) {
  // 重构为独立页面后，每个页面只含自己的功能区块（HTML 已默认显示），
  // 不再需要整页切换显隐。此函数仅用于首页控制 landing 显隐；
  // 子页面不含 landing / 各 workspace 区块，调用时无副作用。
  const landing = $('#landing');
  if (landing) landing.hidden = mode !== 'home';
  if (shouldScroll && mode !== 'home') {
    const target = { direction: $('#directionWorkspace'), target: $('#targetWorkspace'), verify: $('#verifyWorkspace') }[mode];
    if (target && !target.hidden) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function getDirectionProfile() {
  const low = Number($('#directionLow').value);
  const high = Number($('#directionHigh').value);
  const district = $('#directionDistrict').value;
  const householdDistrict = $('#directionHouseholdDistrict').value;
  const shared=readWorkspace().profile || {};
  return {
    mode: 'forecast',
    targetYear: defaultForecastYear(dataset.manifest),
    score: Math.round((low + high) / 2),
    scoreLow: low,
    scoreHigh: high,
    tieRank: null,
    candidateType: $('#directionCandidateType').value,
    admissionDistrict: district,
    householdDistrict:$('#directionCandidateType').value==='户籍生'?householdDistrict:'',
    schoolDistrict: district,
    sourceSchoolId: '',
    referenceGrade: shared.referenceGrade || 'unknown',
    riskPreference: $('#directionRisk').value,
    ownershipPreference: $('#directionCandidateType').value==='仅民办'?'不限':$('#directionOwnership').value,
    boardingPreference: shared.boardingPreference || '不限',
    maxAnnualFee: shared.maxAnnualFee ?? null,
    ...readRegionControls('direction'),
    excludedSchools: shared.excludedSchools || [],
    crossDistrict: false,
    quotaEligible: false,
    notAdmittedFirstBatch: true
  };
}

function directionScopeEligible(profile,record) {
  return scopeEligible(profile,record);
}

function directionPattern(risk, batch) {
  if (risk === '稳健') return batch === 3 ? ['冲刺', '匹配', '匹配', '保底', '保底', '保底'] : ['匹配', '保底', '保底', '保底', '保底', '保底'];
  if (risk === '进取') return batch === 3 ? ['冲刺', '冲刺', '冲刺', '匹配', '匹配', '保底'] : ['冲刺', '匹配', '匹配', '保底', '保底', '保底'];
  return batch === 3 ? ['冲刺', '冲刺', '匹配', '匹配', '保底', '保底'] : ['匹配', '匹配', '保底', '保底', '保底', '保底'];
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);
}
function linkSchoolNames(container) {
  if(!container||!dataset)return;
  const names=[...dataset.schools].sort((a,b)=>b.name.length-a.name.length);
  const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('a,button,option,select,script,style'))nodes.push(walker.currentNode);
  for(const node of nodes){let text=node.textContent;const fragment=document.createDocumentFragment();let changed=false;
    while(text){let match=null,index=Infinity;for(const school of names){const found=text.indexOf(school.name);if(found>=0&&found<index){match=school;index=found;}}
      if(!match){fragment.append(document.createTextNode(text));break;}changed=true;fragment.append(document.createTextNode(text.slice(0,index)));const link=document.createElement('a');link.href=schoolURL(match.id);link.textContent=match.name;fragment.append(link);text=text.slice(index+match.name.length);
    }if(changed)node.replaceWith(fragment);
  }
}

function isSchoolSelected(selected, source) {
  if (!source?.schoolId) return false;
  return selected.has(`id:${source.schoolId}`) || selected.has(`family:${schoolFamilyKey(source.schoolName)}`);
}

function addSelectedSchool(selected, source) {
  if (!source?.schoolId) return;
  selected.add(`id:${source.schoolId}`);
  selected.add(`family:${schoolFamilyKey(source.schoolName)}`);
}

function selectedSchools(sources) {
  const selected = new Set();
  sources.filter((source) => source?.schoolId).forEach((source) => addSelectedSchool(selected, source));
  return selected;
}

function directionTierCounts(rows, field) {
  const counts = { 冲刺: 0, 匹配: 0, 保底: 0 };
  rows.forEach((row) => {
    const tier = row[field];
    if (Object.hasOwn(counts, tier)) counts[tier] += 1;
  });
  return counts;
}

function directionTierText(counts) {
  return `${counts.冲刺}冲 ${counts.匹配}稳 ${counts.保底}保`;
}

function directionCandidates(batch, profile, strictPreferences = true) {
  let records = uniqueSchools(recordsForBatch(batch, profile.targetYear, profile)).filter(isOrdinaryProgram);
  records=records.filter(row=>!profile.rejectedSchoolIds?.includes(row.schoolId));
  if (strictPreferences) {
    records=records.filter(row=>matchesConstraints(row,schoolPreferences(row.schoolId),profile));
    records.sort((a, b) => {
      const aSchool = schoolPreferences(a.schoolId);
      const bSchool = schoolPreferences(b.schoolId);
      const aPreferred = matchesRegion(aSchool,profile) ? 1 : 0;
      const bPreferred = matchesRegion(bSchool,profile) ? 1 : 0;
      return bPreferred - aPreferred || (b.cutoffScore || 0) - (a.cutoffScore || 0);
    });
  }
  return records;
}

function chooseDirectionSchool(records, tier, position, profile, selected, list=false) {
  const chanceTarget = tier === '冲刺' ? 30 : tier === '匹配' ? 60 : 84;
  const scoreTarget = tier === '冲刺' ? profile.scoreHigh + 8 : tier === '匹配' ? profile.score : profile.scoreLow - 20;
  const admissionRanks = new Map([...records].sort((a, b) => b.cutoffScore - a.cutoffScore || a.schoolName.localeCompare(b.schoolName, 'zh-CN')).map((record, index) => [record.schoolId, index + 1]));
  const shortlist = records
    .filter((record) => !isSchoolSelected(selected, record))
    .sort((a, b) => Math.abs(a.cutoffScore - scoreTarget) - Math.abs(b.cutoffScore - scoreTarget))
    .slice(0, tier==='保底'?records.length:70);
  if(!shortlist.length)return list?[]:null;
  // Compare all candidates at the same position against the same 600 draws.
  // Only the per-school threshold hits are used, never the hypothetical order.
  const rows=shortlist.map((record,i)=>({key:'screen-'+i,batch:record.batch,position,schoolId:record.schoolId,schoolName:record.schoolName}));
  const sample=runSimulation(profile,rows,dataset,20260722,600).slotResults;
  const candidates=shortlist.map((record,index)=>{
      const screening=sample[index];
      const metric = schoolMetric(record, profile);
      const school = schoolPreferences(record.schoolId);
      const admissionRank = admissionRanks.get(record.schoolId) || records.length;
      const campusDistrict = school.campusDistrict || null;
      const sameHouseholdDistrict = campusDistrict === (profile.candidateType==='户籍生'?profile.householdDistrict:profile.schoolDistrict);
      const rank = Math.abs(screening.chance - chanceTarget) + admissionRank * 0.085 + metric.volatility * 0.18 + (screening.yearsWithData < 3 ? 6 : 0);
      return { record, screening, rank, school, admissionRank, admissionTotal: records.length, schoolDistrict: campusDistrict, sameHouseholdDistrict };
    });
  const usable = candidates.filter(item=>item.screening?.state==='forecast' && item.screening.viableCount>0);
  const preferred = usable.filter(item=>item.screening.tier===tier);
  const proven = tier==='保底' ? preferred.filter(item=>canBackUp(item.screening)) : [];
  const pool=proven.length?proven:preferred.length?preferred:usable;
  const confidenceRank={低:0,中:1,高:2};
  const sorted=prioritizeRegions(pool,profile,{comparable:(a,b)=>a.screening.tier===b.screening.tier&&Math.abs(a.screening.chance-b.screening.chance)<=10&&confidenceRank[a.screening.confidence]>=confidenceRank[b.screening.confidence]});
  return list?sorted:sorted[0]||null;
}

function buildDirectionDraft(profile, { strictPreferences = true, primary = null, retained = [] } = {}) {
  const draft = makePlan();
  const selected = new Set();
  for(const record of retained.length?retained:primary?[primary]:[]){
    const first=draft.find(s=>s.batch===record.batch&&!s.schoolId);
    if(!first)throw new Error('原有意愿超出当前批次容量，未改动志愿。');
    Object.assign(first,recordAsAssignment(record));
    if(record.chosenByFamily===true||record===primary)first.chosenByFamily=true;
    addSelectedSchool(selected,record);
  }
  const startBatch=lastPreferredBatch(retained.length?retained:primary?[primary]:[]);
  for (const batch of [3, 4]) {
    if (batch<startBatch) continue;
    const records = directionCandidates(batch, profile, strictPreferences);
    const pattern = directionPattern(profile.riskPreference, batch);
    const slots = draft.filter((slot) => slot.batch === batch);
    pattern.forEach((tier, index) => {
      if(slots[index].schoolId || (index && !slots[index-1].schoolId)) return;
      const choice = chooseDirectionSchool(records, tier, index + 1, profile, selected);
      if (!choice) return;
      const { record, screening, admissionRank, admissionTotal, schoolDistrict, sameHouseholdDistrict } = choice;
      addSelectedSchool(selected, record);
      Object.assign(slots[index], {
        schoolId: record.schoolId,
        schoolName: record.schoolName,
        directionTier: screening.tier,
        requestedTier: tier,
        latestCutoff: record.cutoffScore,
        latestTieRank: record.cutoffTieRank,
        lastVolunteerNo: record.lastVolunteerNo,
        volatility: schoolMetric(record, profile).volatility,
        screeningChance: screening.chance,
        screeningInterval: screening.interval,
        screeningTier: screening.tier,
        screeningConfidence: screening.confidence,
        screeningYearsWithData: screening.yearsWithData,
        admissionRank,
        admissionTotal,
        schoolDistrict,
        sameHouseholdDistrict,
        regionPreferred: matchesRegion(choice.school,profile)
      }, schoolPreferences(record.schoolId));
    });
  }
  return draft;
}

function renderDirectionResult(profile) {
  const configuredCounts = directionTierCounts(directionAnalysis.slotResults, 'requestedTier');
  const singleSchoolCounts = directionTierCounts(directionAnalysis.slotResults, 'tier');
  const hasTierDeviation = ['冲刺', '匹配', '保底'].some((tier) => configuredCounts[tier] !== singleSchoolCounts[tier]);
  const likely = directionAnalysis.outcomes[0];
  const usableYears = directionAnalysis.usableYears?.join('、') || '现有可用年份';
  updateDirectionRiskSwitch(profile.riskPreference);
  $('#directionTitle').textContent = `${profile.scoreLow}—${profile.scoreHigh}分 · ${profile.riskPreference}方向草案`;
  $('#directionSummary').textContent = `正常发挥估分${profile.score}分 · ${policyContext(profile,dataset.manifest).notice}参考年份：${usableYears}。${useRealisticSim?'已额外考虑发挥和考试难度的波动。':'按常规历史数据模拟。'}最终去向要看整份志愿的顺序，各校机会不能相加。${hasTierDeviation?'与原定冲稳保目标不同的学校已标出。':''}缺失年份会借用同校记录补估，相关结果需更谨慎地看。仅供参考。`;
  $('#directionStats').innerHTML = `
    <div class="direction-stat"><span>估分中心</span><strong>${profile.score}分</strong><small>模拟同时考虑${profile.scoreLow}—${profile.scoreHigh}分波动</small></div>
    <div class="direction-stat"><span>志愿配置</span><strong>${directionTierText(singleSchoolCounts)}</strong><small>${profile.riskPreference} · 其中 ${directionScore.acceptableSafeCount} 个通过低分和家庭条件复核</small></div>
    <div class="direction-stat"><span>方案合理度</span><strong>${directionScore.total}分</strong><small>${directionScore.label} · 不按中考总分高低直接加减分</small></div>
    <div class="direction-stat"><span>方案去向分布</span><strong>${scenarioShare(directionAnalysis.noneProbability)} 未录取</strong><small>最可能去向：${likely?.slot?.schoolName || (likely?.key==='none'?'未被已填志愿录取':'暂不明确')}</small></div>`;
  $('#directionGroups').innerHTML = [3, 4].map((batch) => {
    const rows = directionAnalysis.slotResults.filter((row) => row.batch === batch).sort((a, b) => a.position - b.position);
    return `<section class="direction-group"><div class="direction-group-head"><strong>第${batch}批方向</strong><small>${batch === 3 ? '优先安排目标学校，再逐步降低风险' : '重点补足真正愿意就读的保底学校'}</small></div>${rows.map((row) => {
      if(row.state!=='forecast')return '<p>第'+row.position+'志愿 · '+escapeHtml(row.schoolName)+'：'+escapeHtml(row.reason)+'</p>';
      const singleInterval = row.interval;
      const singleTier = row.tier==='保底'&&!canBackUp(row)?'保底待核':row.tier;
      const targetTier = row.requestedTier || singleTier;
      const tierLabel = targetTier === singleTier ? `配置${targetTier}` : `目标${targetTier} · 实测${singleTier}`;
      const singleConfidence = row.confidence;
      return `<div class="direction-school"><span class="direction-position">第${row.position}志愿</span><div><strong>${row.schoolName}${row.sameHouseholdDistrict ? '<em class="same-district-badge">'+(profile.candidateType==='户籍生'?'户籍同区':'学籍同区')+'</em>' : ''}</strong><small>${row.schoolDistrict || '区域待核'} · 录取门槛排序${row.admissionRank}/${row.admissionTotal} · 最新录取分${row.latestCutoff}分${row.lastVolunteerNo ? ` · 往年最后录到第${row.lastVolunteerNo}志愿` : ''}</small></div><div class="direction-chance"><b>学校机会 ${singleInterval[0]}%—${singleInterval[1]}%</b><span>${tierLabel} · ${confidenceCopy(singleConfidence).label}</span><em>经此志愿到校的模拟占比 ${scenarioShare(row.outcomeProbability)}</em></div></div>`;
    }).join('')}</section>`;
  }).join('');
  $('#directionResult').hidden = false;
  let regionNote=$('#directionRegionNote');if(!regionNote){regionNote=document.createElement('p');regionNote.id='directionRegionNote';regionNote.className='notice';$('#directionStats').before(regionNote);}const preferredCount=directionDraft.filter(s=>s.schoolId&&matchesRegion(s,profile)).length;regionNote.textContent=`区域偏好：${regionSummary(profile)}。${preferredRegions(profile).length?`本草案${preferredCount}/${directionDraft.filter(s=>s.schoolId).length}所学校位于偏好区；其他区域学校用于保留更合适的冲稳保选择。`:'本草案不因校址区域排序。'}区域偏好不代表报考资格。`;
  if(!$('#directionResult .parent-reading-guide'))$('#directionResult').insertAdjacentHTML('beforeend',readingGuideHTML());
  simplifyVisibleCopy($('#directionResult'));
  linkSchoolNames($('#directionGroups'));linkSchoolNames($('#directionStats'));
  navigateTo($('#directionResult'));
  window.ZhongkaoAccess?.applyContentGating();
}

function updateDirectionRiskSwitch(activeRisk) {
  document.querySelectorAll('[data-direction-risk]').forEach((button) => {
    const isActive = button.dataset.directionRisk === activeRisk;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  });
}

async function switchDirectionRisk(riskPreference) {
  if (!riskPreference || $('#directionRisk').value === riskPreference) {
    updateDirectionRiskSwitch(riskPreference);
    return;
  }
  const buttons = [...document.querySelectorAll('[data-direction-risk]')];
  const before=directionDraft?structuredClone(directionDraft):null;
  const previousRisk=directionAnalysis?getDirectionProfile().riskPreference:null;
  const oldRisk=directionAnalysis?.noneProbability;
  $('#directionRisk').value = riskPreference;
  buttons.forEach((button) => { button.classList.add('is-loading'); button.disabled = true; });
  try {
    await generateDirection();
    if(before&&directionDraft){
      const changed=directionDraft.filter(r=>r.schoolId!==before.find(b=>b.key===r.key)?.schoolId);
      let box=$('#directionChanges');if(!box){box=document.createElement('details');box.id='directionChanges';box.className='notice';$('#directionStats').after(box);}
      box.innerHTML=`<summary>${previousRisk||'原方案'} → ${riskPreference}：调整${changed.length}个位置；未录取模拟占比${scenarioShare(oldRisk)} → ${scenarioShare(directionAnalysis.noneProbability)}</summary><ul>${changed.map(r=>`<li>第${r.batch}批第${r.position}志愿：${escapeHtml(before.find(b=>b.key===r.key)?.schoolName||'未填')} → <a href="${schoolURL(r.schoolId)}">${escapeHtml(r.schoolName)}</a></li>`).join('')}</ul>`;
    }
  } finally {
    buttons.forEach((button) => { button.classList.remove('is-loading'); button.disabled = false; });
  }
}

async function generateDirection(event) {
  event?.preventDefault();
  const profile = getDirectionProfile();
  if(regionValidation(profile))return toast(regionValidation(profile));
  if (!Number.isFinite(profile.scoreLow) || !Number.isFinite(profile.scoreHigh) || profile.scoreLow < 0 || profile.scoreHigh > 810 || profile.scoreLow > profile.scoreHigh) {
    return toast('估分区间应满足：0 ≤ 下限 ≤ 上限 ≤ 810。');
  }
  const generateButton = $('#generateDirection');
  generateButton.classList.add('is-loading');
  generateButton.disabled = true;
  generateButton.textContent = '正在生成…';
  try {
    updateWorkspace(s=>{s.profile=profile;});
    dataset.allocations = [];
    directionDraft = buildDirectionDraft(profile,{strictPreferences:true});
    if (!directionDraft.some(s=>s.schoolId)) throw new Error(noDraftReason(profile));
    directionAnalysis = runSimulation(profile, directionDraft, dataset, 20260722, 10000);
    directionScore = evaluatePlan(profile, directionDraft, directionAnalysis);
    renderDirectionResult(profile);
  } catch (error) {
    console.error(error);
    toast(`生成失败：${error.message}`);
  } finally {
    generateButton.classList.remove('is-loading');
    generateButton.disabled = false;
    generateButton.textContent = '生成我的填报方向';
  }
}

async function adoptDirection() {
  if (!directionDraft) return toast('请先生成填报方向。');
  const profile = getDirectionProfile();
  try { savePlan(profile,directionDraft,{name:`${profile.scoreLow}—${profile.scoreHigh}分 · ${profile.riskPreference}`,forceNew:true}); }
  catch { return toast('本机保存失败，请先检查浏览器存储。'); }
  if (!document.getElementById('verifyWorkspace')) {
    localStorage.setItem(storageKey, JSON.stringify({
      profile,
      plan: directionDraft,
      savedAt: new Date().toISOString(),
      source: 'direction'
    }));
    window.location.href = '../verify/?draft=direction#volunteerForm';
    return;
  }
  setProfile(profile);
  plan = directionDraft.map((slot) => ({ ...slot }));
  if (directionAnalysis) {
    latestAnalysis = directionAnalysis;
    latestScore = directionScore;
  } else {
    latestAnalysis = null;
    latestScore = null;
  }
  renderBatchForms();
  await refreshBatchOptions();
  setWorkspaceMode('verify', true);
  navigateTo($('#volunteerForm'));
  toast('方向草案已带入求证版，点“分析当前方案”即可计算完整机会。');
}

function getTargetProfile() {
  if($('#verifyWorkspace'))return referenceTarget(getProfile());
  const shared=readWorkspace().profile || {};
  const currentText = $('#targetCurrentScore').value.trim();
  const currentScore = currentText === '' ? null : Number(currentText);
  return {
    mode: 'forecast',
    targetYear: defaultForecastYear(dataset.manifest),
    score: currentScore,
    scoreLow: currentScore != null ? Math.max(0, currentScore - 5) : null,
    scoreHigh: currentScore != null ? Math.min(810, currentScore + 5) : null,
    currentScore,
    tieRank: null,
    candidateType: $('#targetCandidateType').value,
    admissionDistrict: $('#targetAdmissionDistrict').value,
    householdDistrict: $('#targetCandidateType').value==='户籍生'?$('#targetHouseholdDistrict').value:'',
    schoolDistrict: $('#targetAdmissionDistrict').value,
    sourceSchoolId: '',
    referenceGrade: shared.referenceGrade || 'unknown',
    riskPreference: '均衡',
    ownershipPreference: '不限',
    boardingPreference: shared.boardingPreference || '不限',
    maxAnnualFee: shared.maxAnnualFee ?? null,
    ...readRegionControls('target'),
    excludedSchools: shared.excludedSchools || [],
    crossDistrict: false,
    quotaEligible: false,
    notAdmittedFirstBatch: true
  };
}

function targetEligibleRecords(profile = getTargetProfile()) {
  const bySchool = new Map();
  for (const batch of [3, 4]) {
    const rows = uniqueSchools(recordsForBatch(batch, profile.targetYear, profile))
      .filter((record) => directionScopeEligible(profile, record));
    for (const row of rows) {
      if (!bySchool.has(row.schoolId) || row.batch < bySchool.get(row.schoolId).batch) bySchool.set(row.schoolId, row);
    }
  }
  return [...bySchool.values()].sort((a, b) => b.cutoffScore - a.cutoffScore || a.schoolName.localeCompare(b.schoolName, 'zh-CN'));
}

function refreshTargetSchoolList() {
  if (!dataset) return;
  const nameEl = document.getElementById('targetSchoolName');
  if (!nameEl) return;
  renderTargetOptions();
  // Conditions may change eligibility, but must not silently clear the chosen school.
  const resultEl = document.getElementById('targetResult');
  if (resultEl) resultEl.hidden = true;
  targetResultData = null;
  targetDraft = null;
}

function renderTargetOptions(){
  const input=$('#targetSchoolName');
  if(!dataset||!input)return;
  const query=input.value.trim();
  const records=targetEligibleRecords().filter(isOrdinaryProgram);
  const list=$('#targetSchoolList');
  if(list)list.innerHTML=records.map(record=>`<option value="${escapeHtml(record.schoolName)}">第${record.batch}批 · ${record.year}年 ${record.cutoffScore}分</option>`).join('');
  let box=$('#targetMatches');
  if(!box){
    box=document.createElement('div');
    box.id='targetMatches';
    box.className='target-matches';
    box.setAttribute('aria-live','polite');
    input.closest('label').after(box);
    input.setAttribute('aria-controls',box.id);
    box.addEventListener('click',event=>{
      const button=event.target.closest('[data-choose-campus]');
      if(!button)return;
      input.value=button.dataset.chooseCampus;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.focus();
    });
  }
  box.hidden=!query || records.some(r=>r.schoolName===query);
  if(box.hidden){
    input.setAttribute('list','targetSchoolList');
    box.replaceChildren();
    return;
  }
  input.removeAttribute('list');
  const matches=records.filter(r=>matchesSchool({id:r.schoolId,name:r.schoolName},query));
  box.innerHTML=matches.length ? '<p>请选择校区'+(matches.length>6?'（共'+matches.length+'条，可加区名缩小范围）':'')+'</p>'+
    matches.slice(0,6).map(r=>`<button type="button" data-choose-campus="${escapeHtml(r.schoolName)}"><b>${escapeHtml(r.schoolName)}</b><small>第${r.batch}批 · ${escapeHtml(recordLabel(r))} · ${r.year}年 ${r.cutoffScore}分</small></button>`).join('')
    : '<p>按当前报考条件没有找到普通班，请核对校名与升学区。</p>';
}

function selectedTargetRecord(profile) {
  const name = $('#targetSchoolName').value.trim();
  const records = targetEligibleRecords(profile).filter(isOrdinaryProgram);
  const exact = records.find((record) => record.schoolName === name);
  if (exact) return exact;
  const partial = records.filter((record) => matchesSchool({name:record.schoolName},name));
  return name && partial.length === 1 ? partial[0] : null;
}

function targetHistoryRows(record, profile) {
  return eligibleRecords(comparableRecords(dataset.admissions,record),profile).sort((a,b)=>b.year-a.year);
}

function targetPersonalChance(profile, record) {
  const slot = { key: 'target-'+record.schoolId, batch: record.batch, position: 1, schoolId: record.schoolId, schoolName: record.schoolName };
  return runSimulation(profile, [slot], dataset, 20260722, 10000).slotResults[0];
}

function buildTargetDraft(profile, data) {
  targetDraftProfile = { ...profile, wishSchoolId:data.record.schoolId };
  if(!Number.isFinite(profile.currentScore))throw new Error('请先补充孩子的估分。');
  const draft=buildDirectionDraft(targetDraftProfile,{strictPreferences:true,primary:data.record});
  return draft;
}

function renderOrderHistory(profile, record, history, score) {
  const el=$('#targetHistory');
  const old=history.map(row=>`<div class="target-history-row"><b>${row.year}</b><span>${row.lastVolunteerNo ? '末位第'+row.lastVolunteerNo+'志愿' : '志愿序号未提供'} · ${escapeHtml(recordLabel(row)+(row.formerId?' · 当年名称：'+row.schoolName:''))}</span><strong>${row.cutoffScore}分</strong></div>`).join('');
  const detail=orderBoundaryMessage(profile,record,dataset,score);
  const boundary=detail?'<p class="note">'+escapeHtml(detail)+' 仅解释当年顺序，不是未来录取线。</p>':'';
  const evidence=officialLineGuide(dataset,record);
  if(score==null) {el.innerHTML=boundary+old+evidence;return;}
  const check=orderHistory(profile,record,dataset,score);
  const stateName={pass:'可投',fail:'未达',uncertain:'待定',ineligible:'不符','no-data':'缺资料'};
  const status=s=>`<b class="order-${s.state}">${stateName[s.state]}</b>`;
  const reason=result=>result.state==='uncertain' && result.reason.includes('同分')?'同分顺序未知':result.reason;
  const rowHTML=check.checks.map(({row,mappedScore,label,first,second,skipped,edge})=>{
    const raw='最低 '+row.cutoffScore+' 分'+(row.lastVolunteerNo?' · 末位第 '+row.lastVolunteerNo+' 志愿':'')+(Number.isFinite(row.lastCandidateScore)?' '+row.lastCandidateScore+' 分':'');
    const hint=skipped|| (first.reason===second.reason ? reason(first) : '第一：'+reason(first)+'；第二：'+reason(second));
    return `<li><div class="order-grid"><b>${row.year}</b><span>${skipped?'—':mappedScore+' 分'}</span>${skipped?'<span>—</span><span>—</span>':status(first)+status(second)}</div><small>${escapeHtml(label+' · '+raw)}</small><small>${escapeHtml(hint)}${edge?' · 超出分段表，按边界粗估':''}</small></li>`;
  }).join('');
  el.innerHTML=`<p class="order-summary">${escapeHtml(orderMessage(check))}</p>${boundary}
    <details class="order-evidence"><summary>逐年看分数和顺序${check.uncertainYears?' · '+check.uncertainYears+' 年待定':''}</summary>
    <p class="note">用 ${check.referenceYear} 年分数段估算同位次分数，仅对比该校两个位置。假设符合当年报考条件，前面未录取。待定年份不算作可投，结果仅供参考。</p>
    <div class="order-grid"><span>年份</span><span>换算分</span><span>第 1 志愿</span><span>第 2 志愿</span></div><ul>${rowHTML}</ul></details>${evidence}`;
}

function renderTargetResult(profile, data) {
  const { record, history, reachScore, matchScore, safeScore, currentMetric, position, matchSchools, safetySchools, fourthSchools } = data;
  const school = schoolPreferences(record.schoolId);
  const hasScale=Number.isFinite(reachScore);
  const personal=profile.currentScore==null?'':!currentMetric?.interval?'个人机会暂无法估算':
    '估分 '+scoreSummary(profile)+(useRealisticSim?'，已加测波动':'')+'，'+(currentMetric.viableCount===0?'1 万次模拟中暂未达到该校投档条件':
      '第一志愿模拟区间 '+currentMetric.interval[0]+'%—'+currentMetric.interval[1]+'%')+(currentMetric.usesBandEdge?'（分数段表外粗估）':currentMetric.yearsWithData<3?'（同口径不足 3 年，需谨慎）':currentMetric.interval[1]-currentMetric.interval[0]>=50?'（各年差别大，请看逐年结果）':'');
  $('#targetTitle').textContent = record.schoolName+(hasScale?' · 冲刺参考 '+reachScore+' 分起':' · 先看往年录取');
  $('#targetSummary').textContent = [school.campusDistrict||'校址待核','第'+record.batch+'批',data.years+(data.renamed?' 年记录（含旧名，谨慎参考）':' 年同口径记录'),personal].filter(Boolean).join(' · ');
  const stat=(label,score,hint)=>'<div class="direction-stat"><span>'+escapeHtml(label)+'</span><strong>'+score+' 分</strong><small>'+escapeHtml(hint)+'</small></div>';
  $('#targetStats').innerHTML=stat(record.year+' · '+recordLabel(record),record.cutoffScore,record.lastVolunteerNo?'末位第 '+record.lastVolunteerNo+' 志愿':'末位志愿序号未提供')+
    (hasScale?stat('冲刺起步',reachScore,'模拟达到 35% 的起点')+stat('匹配参考',matchScore,'模拟达到 60% 的起点')+stat('再高一档',safeScore,'模拟达到 75% 的起点，不保证录取'):'');
  $('#targetMethod').textContent=(data.reason?data.reason+'，'+(hasScale?'参考分要谨慎看。':'不倒推出具体目标分。'):'')+
    (hasScale?'以 '+data.referenceYear+' 年分数段为参照，固定分数试算第一志愿。估分波动只影响个人模拟，不改变上面的参考分。':'建议先核实今年的招生计划和报考范围。');
  renderOrderHistory(profile, record, history, profile.currentScore);
  const named=rows=>rows.map(r=>'第'+r.position+'志愿「'+r.schoolName+'」').join('、');
  const gapAdvice = !hasScale?'实录有限，不能用往年最低分当作今年要考的分数。':profile.currentScore == null
    ? `补充当前估分后，可进一步判断距离${reachScore}分冲刺线还有多少差距。`
    : profile.currentScore < reachScore
      ? `当前估分距离冲刺起步分约${reachScore - profile.currentScore}分，目标校应作为高风险冲刺，同时必须补足匹配和保底。`
      : profile.currentScore < matchScore
        ? `当前估分已进入冲刺区间，距离匹配目标约${matchScore - profile.currentScore}分，建议继续提高稳定发挥分。`
        : profile.scoreLow<matchScore?`估分中间值已达到匹配参考，但按下限看还差 ${matchScore-profile.scoreLow} 分。请保留愿意就读的备选。`:`估分下限也达到了匹配参考，仍要保留愿意就读的备选。`;
  $('#adoptTarget').textContent=data.schoolOnly?'补充估分，再生成个人志愿':'生成包含目标校的方案';
  $('#targetAdvice').innerHTML = data.schoolOnly?'<li>填入孩子的估分，就能看相差多少分、放第一或第二志愿有什么不同。</li>':[
    '第'+record.batch+'批第一志愿放「'+record.schoolName+'」。同梯度内，排得靠后可能错过。',
    gapAdvice,
    matchSchools.length?'同批匹配：'+named(matchSchools)+'。':'',
    safetySchools.length?'同批备选：'+named(safetySchools)+'。请确认愿意就读。':'同批暂未找到达到保底档的备选，不要只押这一所。',
    record.batch===3?(fourthSchools.length?'第四批备选：'+named(fourthSchools)+'。':'第四批暂无符合条件的保底校，请核实可接受的学费和范围。'):'第三批先留空。只把更想去的学校放在心愿校之前。'
  ].filter(Boolean).map((item) => `<li>${escapeHtml(item)}</li>`).join('');
  $('#targetResult').hidden = false;
  if(!data.schoolOnly)$('#targetSummary').textContent+=` 配套学校区域偏好：${regionSummary(profile)}；不会替换你指定的目标学校。`;
  simplifyVisibleCopy($('#targetResult'));
  linkSchoolNames($('#targetAdvice'));
  const targetProfileLink=document.getElementById('targetProfileLink')||document.createElement('a');targetProfileLink.id='targetProfileLink';targetProfileLink.className='button-secondary';targetProfileLink.href=schoolURL(record.schoolId);targetProfileLink.textContent='查看目标学校完整档案';$('#targetResult .direction-result-actions').append(targetProfileLink);
  navigateTo($('#targetResult'));
}

async function analyzeTarget(event) {
  event?.preventDefault();
  const profile = getTargetProfile();
  if(regionValidation(profile))return toast(regionValidation(profile));
  if(profile.mode==='replay')return showForecastChoice();
  if (!$('#verifyWorkspace')&&profile.currentScore !== null && (!Number.isFinite(profile.currentScore) || profile.currentScore < 0 || profile.currentScore > 810)) return toast('当前估分应在0—810分之间。');
  const schoolOnly=profile.currentScore===null;
  if($('#verifyWorkspace')){
    const failures=validateProfile(profile,{schoolOnly});
    if(failures.length)return showProfileIssue(failures);
  }
  const record = selectedTargetRecord(profile);
  if (!record) {
    const q=$('#targetSchoolName').value.trim();
    const found=q && dataset.schools.find(s=>s.name===q);
    const possible=found && dataset.admissions.filter(r=>r.year===latestAdmissionYear(dataset.manifest)&&r.schoolId===found.id);
    const reason=possible?.length && qualificationIssue(profile,possible[0],found,possible);
    return toast(reason||'请核对校区、考生类别和升学区，从候选列表中选择目标学校。');
  }
  $('#targetSchoolName').value=record.schoolName;
  renderTargetOptions();
  if(!isOrdinaryProgram(record))return toast('这个项目有独立条件，请在学校档案查看要求，不按普通班倒推。');
  const issue=preferenceIssue(record,schoolPreferences(record.schoolId),profile);
  if(issue)return toast(record.schoolName+'：'+issue+'。请核对条件或查看学校档案。');
  $('#analyzeTarget').disabled = true;
  $('#analyzeTarget').textContent = '正在倒推分值…';
  try {
    if(!schoolOnly)updateWorkspace(s=>{s.profile=profile;});
    const history = targetHistoryRows(record, profile);
    const benchmarks=targetBenchmarks(profile,record,dataset);
    if(!benchmarks.years)return toast(benchmarks.reason);
    const currentMetric=schoolOnly?null:targetPersonalChance(profile,record);
    targetResultData={record,history,...benchmarks,currentMetric,position:1};
    if(schoolOnly){
      targetDraft=null;
      targetDraftProfile=null;
      Object.assign(targetResultData,{schoolOnly:true,matchSchools:[],safetySchools:[],fourthSchools:[]});
      renderTargetResult(profile,targetResultData);
      return;
    }
    targetDraft=buildTargetDraft(profile,targetResultData);
    const screened=runSimulation(targetDraftProfile,targetDraft,dataset,20260722,10000);
    const others=screened.slotResults.filter(r=>r.state==='forecast' && r.schoolId!==record.schoolId);
    const same=others.filter(r=>r.batch===record.batch);
    Object.assign(targetResultData,{
      matchSchools:same.filter(r=>r.tier==='匹配').slice(0,2),
      safetySchools:same.filter(canBackUp).slice(-2),
      fourthSchools:record.batch===3?others.filter(r=>r.batch===4&&canBackUp(r)).slice(0,2):[]
    });
    renderTargetResult(profile, targetResultData);
  } catch (error) {
    console.error(error);
    toast(`目标学校分析失败：${error.message}`);
  } finally {
    $('#analyzeTarget').disabled = false;
    $('#analyzeTarget').textContent = '分析目标学校';
  }
}

async function adoptTarget() {
  if (!targetResultData) return toast('请先完成目标学校分析。');
  if(targetResultData.schoolOnly){
    if(!$('#verifyWorkspace')){
      $('#targetCurrentScore').focus();
      return toast('请先填入孩子的估分，再分析目标学校。');
    }
    navigateTo($('#profile'));
    $('#scoreLow').focus({preventScroll:true});
    return toast('请补充估分范围，再分析目标学校。不会用建议分数代替孩子的估分。');
  }
  if (selectedTargetRecord(getTargetProfile())?.schoolId!==targetResultData.record.schoolId) return toast('目标学校已变更，请重新分析。');
  if (!targetDraft || !targetDraftProfile) return toast('目标学校草案生成失败，请重新分析。');
  if($('#verifyWorkspace')){
    rememberPlan();const profile=getProfile();const quotaRows=plan.filter(s=>s.batch===2).map(s=>({...s}));
    profile.wishSchoolId=targetResultData.record.schoolId;
    plan=targetDraft.map(s=>s.batch===2?quotaRows.find(q=>q.key===s.key):({...s}));
    [3,4].forEach(compactBatch);
    setProfile(profile);renderBatchForms();await refreshBatchOptions();saveDraft();$('#analysis').hidden=true;updateCoach();navigateTo($('#volunteerForm'));return;
  }
  try { savePlan(targetDraftProfile,targetDraft,{name:`目标校 · ${$('#targetSchoolName').value}`,forceNew:true}); }
  catch { return toast('本机保存失败，请先检查浏览器存储。'); }
  if (!document.getElementById('verifyWorkspace')) {
    localStorage.setItem(storageKey, JSON.stringify({
      profile: targetDraftProfile,
      plan: targetDraft,
      savedAt: new Date().toISOString(),
      source: 'target'
    }));
    window.location.href = '../verify/?draft=target#volunteerForm';
    return;
  }
  setProfile(targetDraftProfile);
  plan = targetDraft.map((slot) => ({ ...slot }));
  latestAnalysis = null;
  latestScore = null;
  renderBatchForms();
  await refreshBatchOptions();
  setWorkspaceMode('verify', true);
  navigateTo($('#volunteerForm'));
  toast('目标学校与配套志愿已带入求证版，点“分析当前方案”即可计算整张表的机会。');
}

function setProfile(profile = {}) {
  wishSchoolId = profile.wishSchoolId || '';
  rejectedSchoolIds=Array.isArray(profile.rejectedSchoolIds)?[...new Set(profile.rejectedSchoolIds)].filter(id=>dataset.schools.some(s=>s.id===id)):[];
  acceptedSchoolIds=Array.isArray(profile.acceptedSchoolIds)?[...profile.acceptedSchoolIds]:[];
  for (const [key, value] of Object.entries(profile)) {
    const field = document.getElementById(key);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = Boolean(value);
    else field.value = Array.isArray(value) ? value.join('、') : value ?? '';
  }
  applyRegionControls('',profile);
  renderTargetYears();
  const targetYearEl = $('#targetYear');
  if (profile.targetYear && targetYearEl) targetYearEl.value = String(profile.targetYear);
  refreshJuniorList();
  if(profile.sourceSchoolId && $('#sourceSchoolId'))$('#sourceSchoolId').value=profile.sourceSchoolId;
  syncQuotaInterface();
  $('#intentPlanning')?.dispatchEvent(new Event('refresh-choices'));
}

function syncDistrictRule(changed=''){
  if(!$('#admissionDistrict'))return;
  const migrant=$('#candidateType').value!=='户籍生';
  const school=$('#schoolDistrict'),area=$('#admissionDistrict'),home=$('#householdDistrict'),cross=$('#crossDistrict');
  if(migrant||changed==='admissionDistrict'&&!cross.checked)school.value=area.value;
  const invalidCross=migrant||sameAdmissionRegion(home.value,school.value);
  if(invalidCross && cross.checked){
    cross.checked=false;
    if(changed==='crossDistrict')toast('同一招生区域不用办理跨区。请先选实际学籍区和户籍区。');
  }
  if(!migrant && changed){
    if(cross.checked)area.value=home.value;
    else if(['schoolDistrict','crossDistrict','householdDistrict'].includes(changed))area.value=school.value;
  }
  const msg=$('#districtRule');
  syncRegionLabels();
  const type=$('#candidateType').value;
  const helper=$('#admissionScopeHelp');
  const tipProfile={mode:$('#mode')?.value,targetYear:$('#targetYear')?.value,candidateType:type,quotaEligible:!migrant&&$('#quotaEligible')?.checked};
  showRegistrationTip(helper,tipProfile,'public');
  showRegistrationTip($('#quotaDetails'),tipProfile,'quota');
  if(helper){
    helper.hidden=!migrant;
    helper.textContent=type==='仅民办'?'只列本市招生的民办普通班。请先核实民办报考资格和年学费上限。':'须已确认随迁子女公办报考资格，区属公办以学籍招生区核对。';
    if(migrant){
      const year=Number($('#targetYear').value);
      if(year>=2026)helper.append(' ',Object.assign(document.createElement('a'),{href:year===2026?'https://gzzk.gz.gov.cn/gkmlpt/content/10/10705/post_10705165.html':year===2027?registrationURL:'https://jyj.gz.gov.cn/gkmlpt/content/10/10296/post_10296980.html',textContent:'查看资格条件',target:'_blank',rel:'noreferrer'}));
    }
  }
  if(msg)msg.textContent=$('#candidateType').value==='仅民办'?'当前按已确认只能报考民办普高的条件模拟。学校收费与特殊班资格还要分别核对。':migrant?'随迁子女按学籍所在招生区核对区属公办。':(cross.checked?'已办理跨区：第三、四批按户籍区 '+home.value+'。':'未办理跨区：第三、四批按学籍招生区 '+area.value+'。')+'越秀、海珠、荔湾同属老三区。第二批只看所在初中。';
}

function syncQuotaInterface({ clearWhenDisabled = false } = {}) {
  const quotaEl = document.getElementById('quotaEligible');
  if(quotaEl)syncDistrictRule();
  if (!quotaEl) return;
  const migrant=$('#candidateType').value!=='户籍生';
  const district=$('#admissionDistrict');
  const parent=district.closest('label');
  const label=parent.querySelector('.field-title')||parent.firstChild;
  if(label.nodeType===Node.TEXT_NODE||label.classList?.contains('field-title'))label.textContent=migrant?'学籍所在区':'升学区域';
  district.setAttribute('aria-label',migrant?'学籍所在区':'升学区域');
  if(migrant){
    $('#schoolDistrict').value=district.value;
    $('#crossDistrict').checked=false;
    quotaEl.checked=false;
  }
  $('#schoolDistrict').closest('label').hidden=migrant;
  $('#crossDistrict').closest('label').hidden=migrant;
  quotaEl.disabled=migrant;
  quotaEl.closest('label').hidden=migrant;
  const panel=quotaEl.closest('details');
  if(panel)panel.hidden=migrant;
  const enabled = quotaEl.checked;
  const detailsEl = document.getElementById('quotaDetails');
  if (detailsEl) detailsEl.hidden = !enabled;
  if(panel && enabled && !panel.dataset.quotaSeen){panel.open=true;panel.dataset.quotaSeen='true';}
  const schoolBatchEl = document.getElementById('schoolBatch');
  if (schoolBatchEl) {
    const batchOption = schoolBatchEl.querySelector('option[value="2"]');
    if (batchOption) batchOption.disabled = !enabled;
    if (!enabled && schoolBatchEl.value === '2') schoolBatchEl.value = '3';
  }
  if (!enabled && (clearWhenDisabled || migrant)) {
    const sourceEl = document.getElementById('sourceSchoolId');
    if (sourceEl) sourceEl.value = '';
    plan.filter((slot) => slot.batch === 2).forEach(clearSchoolAssignment);
  }
}

function saveDraft({keepResult=false,clearActiveQuota=false,saveEmptyEdit=false}={}) {
  if(wishSchoolId && !plan.some(s=>s.batch>=3&&s.schoolId===wishSchoolId))wishSchoolId='';
  const profile=getProfile();
  acceptedSchoolIds=profile.acceptedSchoolIds;
  renderPlanPreview(profile,plan);
  if(!keepResult){
    invalidateResult();
    for(const id of ['intentOrderExplanation','intentSafetyNotice','adjustmentComparison'])$('#'+id)?.remove();
  }
  try {
    localStorage.setItem(storageKey, JSON.stringify({ profile, plan, savedAt: new Date().toISOString() }));
    // An empty new sheet must not silently overwrite a previous saved plan.
    if (plan.some(row=>row.schoolId)||(saveEmptyEdit&&readWorkspace().activePlanId)) savePlan(profile,plan,{name:$('#planName')?.value.trim(),preserveResult:keepResult});
    else updateWorkspace(s=>{
      s.profile=profile;
      if(!clearActiveQuota)return;
      if(s.quotaDraft?.forPlan===(s.activePlanId??null))delete s.quotaDraft;
      const active=s.plans.find(p=>p.id===s.activePlanId);
      if(active&&active.plan.some(r=>r.batch===2&&r.schoolId)&&!active.plan.some(r=>r.batch!==2&&r.schoolId)){
        active.plan=structuredClone(plan);
        active.profile=profile;
        active.savedAt=new Date().toISOString();
        delete active.result;
      }
    });
    if($('#saveStatus')) $('#saveStatus').textContent='已保存到当前浏览器';
  } catch { if($('#saveStatus')) $('#saveStatus').textContent='本机保存失败，请导出方案备份'; toast('本机保存失败，请检查空间或导出匿名方案。'); }
}

function batchHasGap(batch) {
  const rows = plan.filter((slot) => slot.batch === batch).sort((a, b) => a.position - b.position);
  let foundEmpty = false;
  for (const row of rows) {
    if (!row.schoolId) foundEmpty = true;
    else if (foundEmpty) return true;
  }
  return false;
}

function updateWorkflowGuide(profile = getProfile()) {
  if (!$('#workflowHint')) return;
  const selectedCount = plan.filter((slot) => slot.schoolId).length;
  const rangeReady = profile.mode !== 'forecast' || (profile.scoreLow <= profile.score && profile.score <= profile.scoreHigh);
  const profileReady = Number.isFinite(profile.score) && profile.score >= 0 && profile.score <= 810 && Boolean(profile.admissionDistrict) && rangeReady;
  const planReady = selectedCount > 0 && ![2, 3, 4].some((batch) => batchHasGap(batch));
  const confirmAction = $('#analyzePlan');
  if (confirmAction && !/正在|计算中/.test(confirmAction.textContent)) {
    confirmAction.disabled = selectedCount === 0;
    const manual=$('#manualUnified');
    const manualText=selectedCount?'返回已填志愿':'直接填写';
    if(manual&&manual.textContent!==manualText)manual.textContent=manualText;
    const actionLabel=!profileReady&&selectedCount?'先补充考生成绩':'确认志愿，查看评估';
    if(confirmAction.textContent!==actionLabel)confirmAction.textContent=actionLabel;
    confirmAction.title = selectedCount ? '' : '请先选择至少一所学校';
  }
  // 三步模型：1 填写条件 / 2 调整志愿 / 3 查看结果（与 workflow-ui.js 移除 school 步后的 DOM 一致）
  const steps = ['profile', 'plan', 'analysis'];
  const stepIndex = { profile: 0, plan: 1, analysis: 2 };
  const activeStep = workflowStep === 'analysis' && !latestScore ? 'plan' : workflowStep;
  const activeIdx = stepIndex[activeStep];
  const states = {
    profile: { done: profileReady, text: profileReady ? '条件已填写' : '待填写' },
    plan: { done: planReady, text: selectedCount ? `已填${selectedCount}个志愿` : '待填写' },
    analysis: { done: Boolean(latestScore), text: latestScore ? latestScore.total==null?latestScore.label:`${latestScore.total}分 · 已评估` : '待评估' }
  };
  const stateIds = { profile: '#flowProfileState', plan: '#flowPlanState', analysis: '#flowAnalysisState' };
  const lockReason = { plan: '先核对条件', analysis: '先确认评估' };
  steps.forEach((key) => {
    const button = document.querySelector(`[data-flow-step="${key}"]`);
    if (!button) return;
    const isActive = key === activeStep;
    const isComplete = key === 'profile' ? profileReady && activeIdx > 0 : key === 'plan' ? Boolean(latestScore) : false;
    const isLocked = key === 'plan' ? !profileReady&&!selectedCount&&document.body.dataset.entryMode!=='manual' : key === 'analysis' ? !latestScore : false;
    button.classList.toggle('active', isActive);
    button.classList.toggle('done', states[key].done);
    if (isActive) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    if (isComplete) button.setAttribute('data-complete', 'true');
    else button.removeAttribute('data-complete');
    if (isLocked) { button.setAttribute('data-locked', 'true'); button.disabled = true; button.title = lockReason[key]; }
    else { button.removeAttribute('data-locked'); button.disabled = false; button.removeAttribute('title'); }
    const label = $(stateIds[key]);
    if (label) label.textContent = isLocked ? lockReason[key] : states[key].text;
  });
  const next = {
    profile: { target: '#profile', label: '下一步：填写考生信息', hint: '核对分数和区域，生成草案后先排志愿，再确认评估。' },
    plan: { target: '#volunteerForm', label: '下一步：确认志愿，查看评估', hint: selectedCount ? '请确认学校与顺序，点击“确认志愿，查看评估”。' : '先选择学校并排好志愿，再确认评估。' },
    analysis: { target: '#analysis', label: '下一步：查看分析与建议', hint: latestScore ? latestScore.total==null?latestScore.label:`当前方案${latestScore.total}分。重点查看未录取风险、逐志愿机会和一键补强建议。` : '完成分析后，可查看逐志愿机会、未录取风险和一键补强建议。' }
  }[activeStep];
  $('#workflowHint').textContent = next.hint;
  $('#guideStart').dataset.nextTarget = next.target;
  $('#guideStart').textContent = next.label;
  document.body.dataset.workflowStep = activeStep;
}

function setWorkflowStep(step) {
  if (!['profile', 'plan', 'analysis'].includes(step)) return;
  workflowStep = step;
  if (dataset && $('#verifyWorkspace')) updateWorkflowGuide();
}

function renderDeclined(){
  const panel=$('#declinedPanel');
  if(!panel)return;
  panel.hidden=!rejectedSchoolIds.length||!window.ZhongkaoAccess?.isEntitled();
  if(panel.hidden)return;
  panel.querySelector('summary').textContent='本方案不再推荐的校区或项目（'+rejectedSchoolIds.length+'）';
  const root=$('#declinedList'),signature=JSON.stringify(rejectedSchoolIds);
  if(root.dataset.signature===signature)return;
  root.dataset.signature=signature;
  root.replaceChildren(...rejectedSchoolIds.map(id=>{
    const name=dataset.schools.find(s=>s.id===id)?.name||'已移出项目';
    const row=document.createElement('div');row.className='family-choice';
    const title=document.createElement('span');title.textContent=name;
    const button=document.createElement('button');button.type='button';button.textContent='恢复推荐';
    button.setAttribute('aria-label','恢复推荐：'+name);button.dataset.restoreChoice=id;
    row.append(title,button);return row;
  }));
}
async function changeFamilyChoice(id,restore){
  if(!id||!window.ZhongkaoAccess?.guard())return;
  const school=dataset.schools.find(s=>s.id===id);
  if(!school)return;
  if(restore){
    if(!rejectedSchoolIds.includes(id))return;
    rememberPlan();
    rejectedSchoolIds=rejectedSchoolIds.filter(item=>item!==id);
  }else{
    const profile=getProfile(),change=declineChoice(profile,plan,id);
    if(!change)return;
    const locations=plan.filter(s=>s.schoolId===id).map(s=>'第'+s.batch+'批第'+s.position+'志愿');
    if(!confirm('移出「'+school.name+'」（'+locations.join('、')+'）？其余志愿在各自批次内顺延，本方案不再推荐该校区或项目。'))return;
    rememberPlan();
    plan=change.draft;
    rejectedSchoolIds=change.rejectedSchoolIds;
    acceptedSchoolIds=change.acceptedSchoolIds;
  }
  saveDraft({saveEmptyEdit:true});
  renderBatchForms();
  await refreshBatchOptions();
  renderWishEditor(getProfile());
  $('#intentPlanning')?.dispatchEvent(new Event('refresh-choices'));
  const next=restore?$('#declinedPanel:not([hidden]) summary'):$('#familyPanel:not([hidden]) summary');
  (next||$('#declinedPanel:not([hidden]) summary')||$('#undoPlan'))?.focus({preventScroll:true});
  toast(restore?'已恢复推荐。不会自动填入，其他报考条件和偏好仍生效。':'已按批次顺延。现在可撤销上次调整。');
}

function renderFamilyOptions(profile) {
  const panel=$('#familyPanel');
  if(!panel)return;
  const options=familyOptions(profile,plan);
  panel.hidden=profile.mode!=='forecast'||!options.length;
  if(panel.hidden)return;
  const selected=options.filter(s=>s.accepted).length;
  $('#familySummary').textContent='孩子还愿意去哪几所？'+(selected?' 已选 '+selected+' 所':'（选填）');
  const root=$('#familyOptions');
  const sig=JSON.stringify(options.map(s=>[s.key,s.schoolId,s.schoolName]));
  // Keep keyboard focus and the open disclosure when only a checkbox changes.
  if(root.dataset.signature!==sig){
    root.dataset.signature=sig;
    root.replaceChildren(...options.map(s=>{
      const label=document.createElement('label');
      const control=Object.assign(document.createElement('input'),{type:'checkbox',value:s.schoolId});
      label.append(control,document.createTextNode(s.schoolName));
      const row=document.createElement('div');row.className='family-choice';
      const button=document.createElement('button');
      button.type='button';button.textContent='移出并不再推荐';
      button.setAttribute('aria-label','移出并不再推荐：'+s.schoolName);
      button.dataset.decline=s.schoolId;
      row.append(label,button);
      return row;
    }));
  }
  root.querySelectorAll('input').forEach((control,i)=>control.checked=options[i].accepted);
}

function familyReportHTML(profile,analysis) {
  const stats=familyDestinations(profile,plan,analysis);
  if(!stats)return '';
  const confirmed=stats.wish+stats.accepted;
  const pct=count=>scenarioShare(Math.round(count/stats.total*1000)/10);
  const groups=[['心愿校',stats.wish],['认可的备选',stats.accepted],['未确认意愿',stats.unchecked],['所填均未录',stats.none]];
  if(!profile.wishSchoolId)groups.shift();
  const top=stats.topUnchecked;
  const fallback=new Set(latestScore?.checkedBackups||[]);
  const confirmedBackup=plan.some(s=>fallback.has(s.key)&&profile.acceptedSchoolIds?.includes(s.schoolId));
  return '<div class="family-results"><h3>能去孩子愿意读的学校吗？</h3>'+
    '<p>这组模拟中，'+confirmed.toLocaleString('zh-CN')+' / '+stats.total.toLocaleString('zh-CN')+' 次去了'+(profile.wishSchoolId?'心愿校或':'')+'已认可的备选（'+pct(confirmed)+'）。</p>'+
    '<div class="family-cells">'+groups.map(([label,n])=>'<div><span>'+label+'</span><b>'+pct(n)+'</b></div>').join('')+'</div>'+
    (top?'<p>先和孩子确认「<a href="'+schoolURL(top.slot.schoolId)+'">'+escapeHtml(top.slot.schoolName)+'</a>」愿不愿去：有 '+top.count.toLocaleString('zh-CN')+' 次模拟去到这里。这所学校还没有勾选。</p>':'')+
    (fallback.size&&!confirmedBackup?'<p>有学校通过低分复核，但孩子还没确认愿意去。选一所能接受的备选，比多填几所更重要。</p>':'')+
    (stats.issues?'<p>有 '+stats.issues+' 个志愿在部分或全部情景中没有可用数据或不符合条件。请先查看下方逐校说明。</p>':'')+
    '<small>每次只计最先录取的学校，同校跨批不重复。未勾选不等于不愿意。模拟占比仅供参考。</small>'+
    (familyOptions(profile,plan).length?'<button type="button" class="button-secondary" data-review-family>回第 2 步确认意愿</button>':'')+'</div>';
}

function renderWishEditor(profile) {
  const box=$('#wishEditor');
  if(!box)return;
  renderDeclined();
  const choices=plan.filter(s=>s.schoolId && s.batch>=3);
  const wish=wishSlot(profile,plan);
  box.hidden=!choices.length || !window.ZhongkaoAccess?.isEntitled();
  if(box.hidden)return;
  renderFamilyOptions(profile);
  const select=$('#wishChoice');
  const options=[new Option('暂不指定，按整份方案评估',''),...choices.map(s=>new Option(s.schoolName,s.schoolId))];
  select.replaceChildren(...options);
  select.value=wishSchoolId;
  const first=$('#wishFirst');
  first.hidden=!wish || wish.position===1;
  const earlier=wish?plan.filter(s=>s.schoolId && s.schoolId!==wish.schoolId && beforeSlot(s,wish)):[];
  $('#wishHint').textContent=!wish?'选一所心愿校，评估时会单独检查顺序影响。':
    '第'+wish.batch+'批第'+wish.position+'志愿。'+(earlier.length
    ? '前面有'+earlier.length+'所其他学校，先录取就不会再投到这里。'
    : wish.batch===4?'第三批可以不填。只有更想去的学校才值得放在它之前。':'已排在本批最前面，后面请保留愿意就读的备选。');
}

async function moveWishFirst(reanalyze=false) {
  if(!window.ZhongkaoAccess?.guard())return;
  const wish=wishSlot(getProfile(),plan);
  if(!wish || wish.position===1)return;
  rememberPlan();
  plan=prioritizeWish(plan,wish);
  invalidateResult();
  renderBatchForms();
  await refreshBatchOptions();
  saveDraft();
  if(reanalyze) await analyze();
  else toast('已把心愿校移到本批第一，其他学校依次顺延；可撤销。');
}

function renderWishReport(profile,analysis) {
  const box=$('#wishReport');
  if(!box)return;
  box.hidden=true;
  if(!window.ZhongkaoAccess?.isEntitled())return;
  const report=wishReview(profile,plan,analysis,(draft,seed,n)=>runSimulation(profile,draft,dataset,seed,n));
  const familyHTML=familyReportHTML(profile,analysis);
  if(!report?.row&&!familyHTML)return;
  const lines=[];
  if(report?.row){
  const {wish,row,earlierBatches,blockers,alternative}=report;
  const record=schoolRecordForYear(profile,wish,Math.min(profile.targetYear,latestAdmissionYear(dataset.manifest)));
  lines.push('<span class="note">心愿校 · 第'+wish.batch+'批第'+wish.position+'志愿</span>',
    '<h3><a href="'+schoolURL(wish.schoolId)+'">'+escapeHtml(wish.schoolName)+'</a></h3>');
  if(record){
    const gap=profile.score-record.cutoffScore;
    lines.push('<p>'+record.year+'年'+recordLabel(record)+' '+record.cutoffScore+' 分，'+(gap===0?'与当前分数相同':gap>0?'当前高 '+gap+' 分':'当前差 '+(-gap)+' 分')+'。这不是未来录取线。</p>');
  }
  if(row.state!=='forecast')lines.push('<p>'+escapeHtml(row.reason)+'</p>');
  else {
    const preceding=blockers[0];
    const shifts=compareWishScores(profile,plan,analysis,(variant,slots,seed,n)=>runSimulation(variant,slots,dataset,seed,n));
    const diagnosis=wishDiagnosis(report,analysis,shifts);
    if(diagnosis){
      lines.push('<div class="wish-diagnosis"><b>'+analysis.iterations.toLocaleString('zh-CN')+' 次模拟中，有 '+report.totalCount.toLocaleString('zh-CN')+' 次到了这所学校</b><p>'+escapeHtml(diagnosis.msg)+'</p>'+
        (diagnosis.why.length&&diagnosis.lead!=='admitted'?'<ul>'+diagnosis.why.map(t=>'<li>'+escapeHtml(t)+'</li>').join('')+'</ul>':'')+
        '</div><details class="wish-shift"><summary>查看每种结果的次数</summary><dl class="wish-counts">'+
        diagnosis.rows.map(r=>'<div><dt>'+escapeHtml(r.label)+'</dt><dd>'+r.count.toLocaleString('zh-CN')+' 次</dd></div>').join('')+
        '</dl><small>先看是否已通过任一批次录到心愿校；没到时，按所填位置的条件拆解。每次只记一项，缺失年度可能使用同校等位估算。</small>');
    }
    const stats=[['本位置达到条件',row.viableCount],['其中先被其他校录取',report.blockedCount],['经此志愿到校',row.admittedScenarioCount]];
    lines.push('<div class="wish-stats">'+stats.map(([label,count])=>'<div><span>'+label+'</span><strong>'+count.toLocaleString('zh-CN')+' 次</strong></div>').join('')+'</div>');
    lines.push('<p>同一组 '+analysis.iterations.toLocaleString('zh-CN')+' 次模拟。'+(preceding?'最常先录取的是第'+preceding.slot.batch+'批第'+preceding.slot.position+'志愿「'+escapeHtml(preceding.slot.schoolName)+'」，共 '+preceding.count+' 次。':row.viableCount?'没有出现同时够到心愿校却先被其他学校录取的情况。':'当前组合没有模拟到该校。请核对分数区间、梯度和志愿顺序。')+'</p>');
    if(report.earlierCount)lines.push('<p>另有 '+report.earlierCount+' 次通过前批次进入同一校，其中 '+report.sameSchoolOverlap+' 次也够到本位置。两条路径合计 '+report.totalCount+' 次，每次模拟只算一次。</p>');
    if(diagnosis)lines.push('</details>');
    if(earlierBatches.length)lines.push('<p>更早批次另有 '+earlierBatches.length+' 个志愿。排到本批第一，也不能跳过前面的批次。</p>');
    for(const item of report.batchChecks){
      const format=n=>n.toLocaleString('zh-CN')+' 次';
      const row=(key,from,to)=>'<tr><th scope="row">'+key+'</th><td>'+format(from)+'</td><td>'+format(to)+'</td></tr>';
      const risk=item.noneTo>item.noneFrom?'所填志愿都未录取的情景多了 '+format(item.noneTo-item.noneFrom)+'。':'本组模拟未显示额外落空，下一年仍可能变化。';
      const extra=item.sameCampus?'前一批也填了同一所学校，留空会失去那次机会。':'';
      lines.push('<details class="wish-shift"><summary>如果第'+item.batch+'批留空，结果会变吗？</summary>'+
        (item.skipped?'<p>'+escapeHtml(item.skipped)+'</p>':
        '<p>只对照这 '+item.schools+' 个志愿，其他批次、估分和顺序不变。'+extra+'</p>'+
        '<table><thead><tr><th scope="col">模拟去向</th><th scope="col">现在</th><th scope="col">留空后</th></tr></thead><tbody>'+
        row('心愿校',item.from,item.to)+
        (item.accepted||item.familyFrom!==item.from||item.familyTo!==item.to?row('认可校（含心愿）',item.familyFrom,item.familyTo):'')+
        row('均未录取',item.noneFrom,item.noneTo)+'</tbody></table>'+
        '<p>'+risk+' 如果更喜欢前批的学校，请保留。</p>')+
        '<small>只作比较，没改动志愿。不是建议放弃前批。</small></details>');
    }
    if(alternative){
      lines.push('<div class="wish-compare"><b>只把它移到本批第一，会怎样？</b><p>到心愿校的模拟占比：'+scenarioShare(report.share)+' → '+scenarioShare(alternative.share)+'<br>整份志愿未录取的模拟占比：'+scenarioShare(analysis.noneProbability)+' → '+scenarioShare(alternative.noneProbability)+'</p><button type="button" data-prioritize-wish>移到本批第一并重评</button></div>');
    }
    if(shifts.length>1){
      const competes=shifts.some((t,i)=>i&&t.totalCount<shifts[i-1].totalCount&&t.earlierOthers>shifts[i-1].earlierOthers);
      lines.push('<details class="wish-shift"><summary>如果多考 5 分或 10 分，会去哪里？</summary><p>学校和顺序不变，估分上下限一起调整。只比较情景，不改你的分数。</p>'+
        '<table><thead><tr><th scope="col">估分</th><th scope="col">到心愿校</th><th scope="col">所填均未录取</th></tr></thead><tbody>'+
        shifts.map(v=>'<tr'+(!v.delta?' class="current"':'')+'><th scope="row">'+v.score+' 分'+(!v.delta?'（当前）':'')+'</th><td>'+scenarioShare(v.share)+'</td><td>'+scenarioShare(v.noneProbability)+'</td></tr>').join('')+
        '</tbody></table>'+(competes?'<p>分数提高后，前面的学校也更有可能先录取。如果最想去这所学校，先核对前面几个志愿是否更喜欢。</p>':'')+
        '<small>同一组情景中最先录取的去向。包含同校不同批次，不是达到某分就一定录取。</small></details>');
    }
    lines.push('<small>次数是历史情景模拟，不是录取人数。只统计所填志愿，不含其他学校和补录。仅供参考。</small>');
  }
  }
  lines.push(familyHTML);
  box.innerHTML=lines.join('');
  box.querySelector('[data-review-family]')?.addEventListener('click',()=>{
    if(!window.ZhongkaoAccess?.guard())return;
    $('#familyPanel').open=true;
    navigateTo($('#volunteerForm'));
    $('#familySummary').focus({preventScroll:true});
  });
  box.querySelector('[data-prioritize-wish]')?.addEventListener('click',()=>moveWishFirst(true));
  $('#analysis .panel-heading').after(box);
  box.hidden=false;
}

function updateCoach() {
  if (!dataset || !$('#coachProgress')) return;
  const profile = getProfile();
  renderWishEditor(profile);
  const quotaActive = profile.quotaEligible && profile.candidateType === '户籍生';
  const skipThird=wishSlot(profile,plan)?.batch===4 && !plan.some(s=>s.batch===3&&s.schoolId);
  const relevant = plan.filter((slot) => slot.batch !== 2 && !(skipThird&&slot.batch===3));
  const filled = relevant.filter((slot) => slot.schoolId).length;
  const batch3Filled = plan.filter((slot) => slot.batch === 3 && slot.schoolId).length;
  const batch4Filled = plan.filter((slot) => slot.batch === 4 && slot.schoolId).length;
  const noGaps = ![2, 3, 4].some((batch) => batchHasGap(batch));
  const profileReady = Number.isFinite(profile.score) && profile.score >= 0 && profile.score <= 810 && Boolean(profile.admissionDistrict);
  const quotaReady = !quotaActive || Boolean(profile.sourceSchoolId);
  const checks = [
    { label: '考生信息', done: profileReady },
    { label: quotaActive ? '名额资格与初中' : '第二批不参与', done: quotaReady },
    { label: skipThird?'第三批暂留空':`第三批 ${batch3Filled}/6`, done: skipThird || batch3Filled >= 4, warn: batch3Filled > 0 },
    { label: `第四批 ${batch4Filled}/6`, done: batch4Filled >= 3, warn: batch4Filled > 0 },
    { label: '无中间空档', done: noGaps },
    ...(latestScore ? [{ label: latestScore.total==null?latestScore.label:`已分析 ${latestScore.total}分`, done: latestScore.total==null||latestScore.total >= 70, warn: true }] : [])
  ];
  $('#coachProgress').textContent = `已填写 ${filled}/${relevant.length} 个可用志愿`;
  $('#coachChecklist').innerHTML = checks.map((item) => `<span class="coach-check ${item.done ? 'done' : item.warn ? 'warn' : ''}">${item.done ? '✓ ' : ''}${item.label}</span>`).join('');
  if (!profileReady) $('#coachHint').textContent = '先把分数和升学区域填完整，学校范围才会准确。';
  else if (quotaActive && !profile.sourceSchoolId) $('#coachHint').textContent = '你勾选了名额分配资格，请先选择所在初中，再填写第二批。';
  else if (!filled) $('#coachHint').textContent = '建议先从第三批筛选：最想去的放前面，再逐步加入匹配和保底学校。';
  else if (!noGaps) $('#coachHint').textContent = '志愿中间有空档，请连续填写，避免浪费前面的志愿位置。';
  else if (batch4Filled < 2) $('#coachHint').textContent = '第四批保底还不完整，建议至少加入2所真正愿意就读的学校。';
  else if (!latestScore) $('#coachHint').textContent = '请确认学校与顺序，再点击“确认志愿，查看评估”，查看机会与调整建议。';
  else $('#coachHint').textContent = `当前方案评为“${latestScore.label}”，请按下方具体建议继续调整。`;
  const selectedCount = plan.filter((slot) => slot.schoolId).length;
  $('#coachAnalyze').disabled = selectedCount === 0;
  $('#analyzePlan').disabled = selectedCount === 0;
  const analyzeTopBtn = $('#analyzeTop'); if (analyzeTopBtn) analyzeTopBtn.textContent = selectedCount ? `分析当前方案（${selectedCount}）` : '从考生信息开始';
  $('#selectedCount').textContent = selectedCount ? `已选 ${selectedCount} 所` : '尚未选择学校';
  const batch2Card = document.querySelector('[data-batch-card="2"]');
  if (batch2Card && profile.quotaEligible && profile.sourceSchoolId) batch2Card.open = true;
  if (batch2Card && !profile.quotaEligible && !plan.some((slot) => slot.batch === 2 && slot.schoolId)) batch2Card.open = false;
  updateWorkflowGuide(profile);
}

function prepareDraftRestore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    const validPlan = Array.isArray(saved?.plan) && saved.plan.length === 15;
    pendingDraft = validPlan && (saved.plan.some((slot) => slot.schoolId)||saved.profile?.rejectedSchoolIds?.length) ? saved : null;
  } catch {
    localStorage.removeItem(storageKey);
    pendingDraft = null;
  }
}

async function restoreDraft() {
  if (!pendingDraft) return toast('当前没有可恢复的志愿草稿。');
  setProfile(pendingDraft.profile);
  plan = pendingDraft.plan.map((slot) => ({ ...slot }));
  pendingDraft = null;
  renderBatchForms();
  await refreshBatchOptions();
  toast('已恢复上次主动保存的志愿草稿。');
}

function recordsForBatch(batch, year, profile) {
  const actualYear = Math.min(year, latestAdmissionYear(dataset.manifest));
  if (batch === 2) {
    return dataset.allocations.filter((row) => row.year === actualYear && row.sourceSchoolId === profile.sourceSchoolId);
  }
  return eligibleRecords(dataset.admissions.filter(row=>row.year===actualYear && row.batch===batch),profile);
}

function uniqueSchools(records) {
  const rows = new Map();
  for (const record of records) {
    if (!rows.has(record.schoolId) || (record.cutoffScore || 0) > (rows.get(record.schoolId).cutoffScore || 0)) rows.set(record.schoolId, record);
  }
  return [...rows.values()].sort((a, b) => (b.cutoffScore || 0) - (a.cutoffScore || 0) || a.schoolName.localeCompare(b.schoolName, 'zh-CN'));
}

function schoolPreferences(schoolId) {
  const school = dataset.schools.find((item) => item.id === schoolId);
  return school ? {
    district: school.district,
    campusDistrict: school.campusDistrict,
    campusAddress: school.campusAddress,
    ownership: school.ownership,
    boarding: school.boarding,
    annualFee: school.annualFee ?? cityTuition(school),
    annualFeeMax: school.planGuide?.annualFeeMax ?? school.annualFee ?? cityTuition(school)
  } : { district: null, campusDistrict: null, campusAddress: null, ownership: null, boarding: null, annualFee: null };
}

let refreshRequest=0;
async function refreshBatchOptions() {
  const profile = getProfile();
  const selectedYear=Math.min(profile.targetYear,latestAdmissionYear(dataset.manifest));
  const entry=dataset.sourceSchools.find(s=>s.id===profile.sourceSchoolId)?.quotaHistory?.[selectedYear];
  const hint=$('#sourceQuotaHint');
  if(hint)hint.textContent=entry?selectedYear+' 年分得 '+entry.total+' 个名额；有录取分数的学校才可模拟。':'';
  const token=++refreshRequest;
  const rows=await feederAllocations(profile);
  if(token!==refreshRequest)return;
  dataset.allocations=rows;
  for (const select of document.querySelectorAll('.school-select')) {
    const batch = Number(select.dataset.batch);
    const slot = plan.find((item) => item.key === select.dataset.key);
    const schools = uniqueSchools(recordsForBatch(batch, profile.targetYear, profile))
      .filter((record) => !profile.rejectedSchoolIds?.includes(record.schoolId) && !profile.excludedSchools.some((name) => excludedProgram(record.schoolName,name)));
    const options = schools.map((record) => `<option value="${record.schoolId}" data-name="${record.schoolName}">${record.schoolName} · ${record.cutoffScore}分</option>`).join('');
    select.innerHTML = `<option value="">请选择学校</option>${options}`;
    if(slot.schoolId && !schools.some(record=>record.schoolId===slot.schoolId)) {
      select.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(slot.schoolId)}" data-name="${escapeHtml(slot.schoolName)}">${escapeHtml(slot.schoolName)} · 当前条件/口径待核对</option>`);
    }
    select.value = slot.schoolId || '';
    if (select.value) Object.assign(slot, schoolPreferences(slot.schoolId));
  }
  updateSlotMeta();
  renderSchoolTable();
  updateCoach();
}

function renderBatchForms() {
  const profile = getProfile();
  const batches = profile.quotaEligible ? [2, 3, 4] : [3, 4];
  $('#batchForms').innerHTML = batches.map((batch) => {
    const rows = plan.filter((slot) => slot.batch === batch).map((slot) => `
      <div class="volunteer-row" draggable="true" data-key="${slot.key}" data-batch="${batch}">
        <div class="volunteer-label"><span class="drag-handle" aria-hidden="true">⋮⋮</span>第${slot.position}志愿</div>
        <select class="school-select" data-key="${slot.key}" data-batch="${batch}" aria-label="${batchNames[batch]}第${slot.position}志愿"><option value="">请选择学校</option></select>
        <span class="slot-meta" data-meta="${slot.key}">等待选择</span>
        <div class="row-actions">
          <a class="compact-link slot-school-link" data-slot-school="${slot.key}" href="${slot.schoolId?schoolURL(slot.schoolId):'/schools/'}">查看学校</a>
          <button type="button" data-move="up" data-key="${slot.key}" aria-label="上移">↑</button>
          <button type="button" data-move="down" data-key="${slot.key}" aria-label="下移">↓</button>
          <button type="button" data-remove="${slot.key}" aria-label="清空">×</button>
        </div>
      </div>`).join('');
    if (batch === 2) {
      const hasSelection = plan.some((slot) => slot.batch === 2 && slot.schoolId);
      const open = hasSelection || (profile.quotaEligible && profile.sourceSchoolId);
      return `<details class="batch-card batch-card-optional" data-batch-card="2" ${open ? 'open' : ''}><summary class="batch-head"><strong>${batchNames[batch]}</strong><span>${profile.quotaEligible ? batchNotes[batch] : '可选：确认有资格后再展开填写，不影响先完成第三、第四批'}</span></summary><div class="batch-body">${rows}</div></details>`;
    }
    return `<section class="batch-card"><div class="batch-head"><strong>${batchNames[batch]}</strong><span>${batchNotes[batch]}</span></div>${rows}</section>`;
  }).join('');
  bindPlanRows();
}

function swapSlots(from,to) {
  const original={...from};
  copySchoolAssignment(from,to);
  copySchoolAssignment(to,original);
  for(const s of [from,to])for(const k of Object.keys(s))if(k.startsWith('screening')||['directionTier','requestedTier'].includes(k))delete s[k];
}
function moveSlot(key, direction) {
  const slot = plan.find((item) => item.key === key);
  if(!slot)return;
  const target = plan.find((item) => item.batch === slot.batch && item.position === slot.position + direction);
  if (!target) return;
  rememberPlan();
  swapSlots(slot,target);
  refreshBatchOptions();
  saveDraft();
}

function bindPlanRows() {
  document.querySelectorAll('.school-select').forEach((select) => select.addEventListener('change', () => {
    const slot = plan.find((item) => item.key === select.dataset.key);
    if (select.value && plan.some((item) => item.key !== slot.key && item.batch===slot.batch && item.schoolId === select.value)) {
      select.value = slot.schoolId || '';
      toast('同一批次不能重复选择相同学校和项目。');
      return;
    }
    rememberPlan();
    clearSchoolAssignment(slot);
    if(select.value)Object.assign(slot,{schoolId:select.value,schoolName:select.selectedOptions[0].dataset.name,chosenByFamily:true},schoolPreferences(select.value));
    latestScore = null;
    latestAnalysis = null;
    updateSlotMeta();
    updateCoach();
    saveDraft();
  }));
  document.querySelectorAll('.volunteer-row [data-move]').forEach((button) => button.addEventListener('click', () => moveSlot(button.dataset.key, button.dataset.move === 'up' ? -1 : 1)));
  document.querySelectorAll('.volunteer-row [data-remove]').forEach((button) => button.addEventListener('click', () => {
    rememberPlan();
    const slot = plan.find((item) => item.key === button.dataset.remove);
    clearSchoolAssignment(slot);
    refreshBatchOptions();
    saveDraft();
  }));
  let dragged = null;
  document.querySelectorAll('.volunteer-row').forEach((row) => {
    row.addEventListener('dragstart', () => { dragged = row.dataset.key; row.classList.add('dragging'); });
    row.addEventListener('dragend', () => { dragged = null; row.classList.remove('dragging'); });
    row.addEventListener('dragover', (event) => event.preventDefault());
    row.addEventListener('drop', (event) => {
      event.preventDefault();
      const from = plan.find((item) => item.key === dragged);
      const to = plan.find((item) => item.key === row.dataset.key);
      if (!from || !to || from.batch !== to.batch) return;
      rememberPlan();
      if(from===to)return;
      swapSlots(from,to);
      refreshBatchOptions();
      saveDraft();
    });
  });
}

function tierForSlot(batch, position) {
  const row = latestAnalysis?.slotResults?.find((r) => r.batch === batch && r.position === position);
  return row?.tier==='保底'&&!canBackUp(row)?'保底待核':row?.tier || null;
}

function updateSlotMeta() {
  const profile = getProfile();
  for (const slot of plan) {
    const link=document.querySelector(`[data-slot-school="${slot.key}"]`);
    if(link) { link.href=slot.schoolId?schoolURL(slot.schoolId)+`&from=plan&slot=${slot.key}`:'/schools/'; link.textContent=slot.schoolId?'查看学校':'查学校'; }
    const meta = document.querySelector(`[data-meta="${slot.key}"]`);
    if (!meta) continue;
    const marked=slot.schoolId && slot.schoolId===profile.wishSchoolId && slot.batch!==2;
    meta.closest('.volunteer-row')?.classList.toggle('is-wish',Boolean(marked));
    const record = recordsForBatch(slot.batch, profile.targetYear, profile).find((row) => row.schoolId === slot.schoolId);
    if (!record) { meta.textContent = slot.schoolId ? '所选考生类别和招生条件暂无记录' : '等待选择'; continue; }
    const difference = record.cutoffScore - profile.score;
    const preliminary = !Number.isFinite(profile.score)?'估分待填':difference > 0 ? `比估分高${difference}分` : difference < 0 ? `比估分低${-difference}分` : '与估分相同';
    const orderRisk = record.lastVolunteerNo && slot.position > record.lastVolunteerNo ? ` · 往年最后录到第${record.lastVolunteerNo}志愿` : '';
    const tier = tierForSlot(slot.batch, slot.position);
    const tierClass = tier === '冲刺' ? 'tier-reach' : tier === '匹配' ? 'tier-match' : tier === '保底' ? 'tier-safe' : '';
    meta.innerHTML = (marked?'<span class="wish-mark">心愿校</span>':slot.chosenByFamily===true?'<span class="chosen-mark">自选</span>':'') + (tier ? `<span class="tier-tag ${tierClass}">${tier}</span>` : '') + `${record.year}年${recordLabel(record)} ${record.cutoffScore}分 · ${preliminary}${orderRisk}`;
  }
}

function schoolMetric(record, profile) {
  const candidates=comparableRecords(record.batch===2?dataset.allocations:dataset.admissions,record).filter(item=>Number.isFinite(item.cutoffScore));
  const rows=eligibleRecords(candidates,profile).filter(item=>item.candidateType===record.candidateType &&
    Boolean(item.unifiedThreshold)===Boolean(record.unifiedThreshold) && item.ownership===record.ownership);
  const scores = rows.map((item) => item.cutoffScore);
  const mean = scores.reduce((sum, value) => sum + value, 0) / Math.max(1, scores.length);
  const variance = scores.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, scores.length);
  return { years: new Set(rows.map((item) => item.year)).size, volatility: Math.round(Math.sqrt(variance)) };
}

function renderSchoolTable() {
  if (!dataset) return;
  const profile = getProfile();
  const batch = Number($('#schoolBatch').value);
  const search = $('#schoolSearch').value.trim().toLowerCase();
  const ownership = $('#schoolOwnership').value;
  const scopeFilter = $('#schoolScope').value;
  let records = uniqueSchools(recordsForBatch(batch, profile.targetYear, profile));
  records = records.filter((row) => matchesSchool({name:row.schoolName},search));
  records = records.filter((row) => ownership === '不限' || row.ownership === ownership);
  records = records.filter((row) => scopeFilter === '不限' || (scopeFilter === '全市' ? row.scope === '全市' : row.scope !== '全市'));
  records = records.filter((row) => !profile.rejectedSchoolIds?.includes(row.schoolId) && !profile.excludedSchools.some((name) => excludedProgram(row.schoolName,name)));
  const selectedCount = plan.filter((slot) => slot.schoolId).length;
  $('#schoolCount').textContent = `${records.length}所可查询`;
  $('#schoolTableBody').innerHTML = records.slice(0, 120).map((record) => {
    const metric = schoolMetric(record, profile);
    const selectedSlot = plan.find((slot) => slot.batch===batch && slot.schoolId === record.schoolId);
    const buttonLabel = selectedSlot ? `已在第${selectedSlot.batch}批第${selectedSlot.position}志愿` : `加入第${batch}批`;
    return `<tr><td><a href="${schoolURL(record.schoolId)}">${escapeHtml(record.schoolName)}</a></td><td>${record.ownership} · ${record.scope}</td><td>${record.year}年 · ${recordLabel(record)}<br>${record.cutoffScore}分</td><td>${metric.volatility}分</td><td>${metric.years}年</td><td><button class="add-school" data-add-school="${record.schoolId}" data-name="${escapeHtml(record.schoolName)}" data-batch="${batch}" type="button" ${selectedSlot ? 'disabled' : ''}>${buttonLabel}</button></td></tr>`;
  }).join('') || '<tr><td colspan="6">当前筛选条件下暂无学校；第二批请先选择所在初中。</td></tr>';
  document.querySelectorAll('[data-add-school]').forEach((button) => button.addEventListener('click', () => addSchoolToPlan(Number(button.dataset.batch), button.dataset.addSchool, button.dataset.name)));
}

function addSchoolToPlan(batch, schoolId, schoolName) {
  if(rejectedSchoolIds.includes(schoolId))return toast('此校区已移出，请在第 2 步先恢复推荐。');
  if (plan.some((slot) => slot.batch===batch && slot.schoolId === schoolId)) return toast('同一批次不能重复选择相同学校和项目。');
  const target = plan.find((slot) => slot.batch === batch && !slot.schoolId);
  if (!target) return toast(`第${batch}批志愿已填满，请先清空一个位置。`);
  rememberPlan();
  target.schoolId = schoolId;
  target.schoolName = schoolName;
  target.chosenByFamily = true;
  Object.assign(target, schoolPreferences(schoolId));
  latestScore = null;
  latestAnalysis = null;
  refreshBatchOptions();
  saveDraft();
  toast(`已加入第${batch}批第${target.position}志愿：${schoolName}`);
}

function renderSelectedPreview() {
  const rows = plan.map((slot) => `
    <li class="preview-slot ${slot.schoolId ? 'preview-slot--filled' : 'preview-slot--empty'}">
      <span class="preview-slot-key">第${slot.batch}批 · ${slot.position}</span>
      <span class="preview-slot-name">${slot.schoolName || '未填报'}</span>
    </li>`).join('');
  $('#selectedPreview').innerHTML = `<ol class="preview-list">${rows}</ol>`;
}

function toggleSelectedPreview() {
  const panel = $('#selectedPreview');
  if (panel.hidden) {
    renderSelectedPreview();
    panel.hidden = false;
    $('#viewPlan').setAttribute('aria-expanded', 'true');
  } else {
    panel.hidden = true;
    $('#viewPlan').setAttribute('aria-expanded', 'false');
  }
}

function showForecastChoice(){
  const advanced=$('#advancedProfile');
  if(advanced)advanced.open=true;
  navigateTo($('#profile'));
  $('#mode').focus();
  toast('当前是历史复盘。想查目标分或排心仪校，请将分析模式切换为“未来预测”。');
}
function showProfileIssue(failures){
  const badScore=failures.some(t=>/估分|中考成绩/.test(t));
  if(badScore&&$('#verifyWorkspace')){
    navigateTo($('#profile'));
    const field=$('#mode').value==='replay'?$('#score'):(!$('#scoreLow').value?$('#scoreLow'):!$('#scoreHigh').value?$('#scoreHigh'):$('#scoreLow'));
    field.focus({preventScroll:true});
  }
  return toast(failures.join('；'));
}

function validateProfile(profile,{schoolOnly=false}={}) {
  const failures = [];
  if(!['户籍生','随迁子女','仅民办'].includes(profile.candidateType))failures.push('请选择考生类别');
  if(regionValidation(profile))failures.push(regionValidation(profile));
  if (!schoolOnly&&(!Number.isFinite(profile.score) || profile.score < 0 || profile.score > 810)) failures.push(profile.mode==='replay'?'请填写当年中考成绩（0—810分）':'请填写估分下限、上限，系统会取中间值作为正常发挥估分');
  if(!districts.includes(profile.admissionDistrict)||!districts.includes(profile.schoolDistrict))failures.push('请核对升学区和学籍区');
  if(profile.candidateType==='户籍生'&&!districts.includes(profile.householdDistrict))failures.push('请选择实际户籍所在区');
  if(!profile.crossDistrict && !sameAdmissionRegion(profile.admissionDistrict,profile.schoolDistrict))failures.push('未办理跨区时按学籍所在招生区升学，请核对区域');
  if(profile.crossDistrict && (profile.candidateType!=='户籍生'||sameAdmissionRegion(profile.householdDistrict,profile.schoolDistrict)||profile.admissionDistrict!==profile.householdDistrict))failures.push('跨区需核对学籍区、户籍区和办理状态');
  const junior=dataset.sourceSchools.find(s=>s.id===profile.sourceSchoolId)?.quotaHistory?.[Math.min(profile.targetYear,latestAdmissionYear(dataset.manifest))];
  if(profile.quotaEligible && profile.candidateType!=='户籍生')failures.push('请先核实第二批名额分配资格');
  if(profile.quotaEligible && junior?.district && junior.district!==profile.schoolDistrict)failures.push('第二批所选初中在'+junior.district+'，请核对学籍所在区；跨区也仍按所在初中分配');
  if(profile.quotaEligible&&profile.sourceSchoolId&&!junior?.total)failures.push('所选初中在参考年没有可用名额，请重新核对初中或先取消第二批');
  if(profile.quotaEligible&&profile.referenceGrade==='E')failures.push('第二批要求四门参考科目均达到 D 级或以上，请先确认资格');
  if (profile.mode === 'forecast' && (profile.scoreLow > profile.score || profile.scoreHigh < profile.score)) failures.push('估分应满足：下限 ≤ 中心分值 ≤ 上限');
  if(!schoolOnly&&profile.mode==='forecast'&&Number.isFinite(profile.score)&&(!Number.isFinite(profile.scoreLow)||!Number.isFinite(profile.scoreHigh)||profile.scoreLow<0||profile.scoreHigh>810||$('#scoreLow')?.value===''||$('#scoreHigh')?.value==='')) failures.push('请完整填写0—810分的估分上下限');
  if(profile.maxAnnualFee!=null && (!Number.isFinite(profile.maxAnnualFee)||profile.maxAnnualFee<0))failures.push('学费上限不能小于0元');
  if(profile.mode==='replay'&&profile.tieRank!=null&&(!Number.isInteger(profile.tieRank)||profile.tieRank<=0))failures.push('同分序号应为正整数');
  if(profile.quotaEligible && !profile.sourceSchoolId)failures.push('勾选名额分配后，请先选择所在初中，或取消勾选');
  if (!profile.notAdmittedFirstBatch) failures.push('本工具只能在“未被第一批录取”的前提下模拟第二至第四批');
  return failures;
}

function alternativeSuggestion(profile, scoreResult, analysis) {
  if (profile.mode !== 'forecast' || scoreResult.total==null || scoreResult.acceptableSafeCount > 0 || !analysis?.iterations) return null;
  if(analysis.slotResults.some(r=>r.state==='ineligible'||r.state==='no-data'))return null;
  const selected=selectedSchools(plan);
  const suggestions=[];
  for(const target of openFallbackSlots(profile,plan)){
    const options=chooseDirectionSchool(directionCandidates(target.batch,profile),'保底',target.position,profile,selected,true);
    for(const option of options.filter(o=>canBackUp(o.screening)).slice(0,3)){
      const candidate={...recordAsAssignment(option.record),batch:target.batch};
      const result=checkFallback(profile,plan,analysis,scoreResult,target,candidate,
        (draft,seed,n)=>runSimulation(profile,draft,dataset,seed,n));
      if(result)suggestions.push(result);
    }
  }
  return compareFallbacks(suggestions);
}

function offerFallback(proposal,analysis,score) {
  $('#backupProposal')?.remove();
  if(!proposal)return;
  const section=document.createElement('div');
  section.id='backupProposal';
  const {candidate,from,to,total,change,added,target,buffer}=proposal;
  const trips=n=>n.toLocaleString('zh-CN');
  const cell=(label,a,b)=>'<div><span>'+label+'</span><b>'+trips(a)+' → '+trips(b)+' 次</b></div>';
  const title='第'+target.batch+'批第'+target.position+'志愿 · '+(target.schoolId?'替换为':'补入')+candidate.schoolName;
  section.innerHTML='<h3>先比较这一所</h3><a href="'+schoolURL(candidate.schoolId)+'">'+escapeHtml(title)+'</a>'+
   '<div class="family-cells">'+(change&&getProfile().wishSchoolId?cell('去心愿校',change.wishFrom,change.wishTo):'')+
   (change?cell('去已认可学校（含心愿）',change.from,change.to):'')+cell('所填均未录',from,to)+'</div>'+
   '<p>按 '+buffer+' 分换算，近三年该位置均可投。同组 '+trips(total)+' 次模拟中，'+(added?'有 '+trips(added)+' 次去到这所学校。':'尚未轮到这所学校，主要用于防范低分。')+
   ' 不会自动勾选为愿意就读。</p><button class="button-secondary" type="button">查看调整前后，决定是否采用</button>';
  const fingerprint=()=>JSON.stringify([getProfile(),plan,useRealisticSim]);
  const initial=fingerprint();
  const current=()=>analysis===latestAnalysis&&score===latestScore&&initial===fingerprint()&&$('#analysis').dataset.stale!=='true';
  const button=section.querySelector('button');
  button.onclick=async()=>{
    if(!window.ZhongkaoAccess?.guard())return;
    if(!current())return toast('条件已变化，请重新分析后查看。');
    button.disabled=true;
    try {
      const accepted=await confirmAdjustment(plan,proposal.draft,score.total,proposal.score,analysis,proposal.after,change);
      if(!accepted)return;
      if(!window.ZhongkaoAccess?.guard()||!current())return toast('条件已变化，原方案未改。');
      const original=structuredClone(plan);
      rememberPlan();
      try{
        plan=structuredClone(proposal.draft);
        renderBatchForms();
        await refreshBatchOptions();
        saveDraft();
        await analyze();
        if(!latestScore?.checkedBackups?.includes(target.key)||latestScore.total!==proposal.score)
          throw new Error('复核结果有变化');
        toast('备选已加入，可在第 2 步确认意愿或撤销。');
      } catch(error) {
        plan=original;
        renderBatchForms();
        await refreshBatchOptions();
        saveDraft();
        navigateTo($('#volunteerForm'));
        toast('未能完成复核，已恢复原方案。');
      }
    } finally {button.disabled=false;}
  };
  $('#adviceList').after(section);
}

async function analyze() {
  const profile = getProfile();
  const failures = validateProfile(profile);
  if (failures.length) return showProfileIssue(failures);
  if (!plan.some((slot) => slot.schoolId)) return toast('请至少填写一个学校志愿。');
  const gaps=[2,3,4].filter(batchHasGap);
  if(gaps.length){
    rememberPlan();
    gaps.forEach(compactBatch);
    await refreshBatchOptions();
    saveDraft();
    navigateTo($('#volunteerForm'));
    return toast('第'+gaps.join('、')+'批有空档，已按原顺序向前补齐。请核对后再确认评估，可撤销。');
  }
  $('#analyzePlan').disabled = true;
  const analyzeTopBtn = $('#analyzeTop'); if (analyzeTopBtn) analyzeTopBtn.disabled = true;
  try {
    const fingerprint=JSON.stringify([profile,plan,useRealisticSim]);
    const rows=await feederAllocations(profile);
    if(fingerprint!==JSON.stringify([getProfile(),plan,useRealisticSim]))return toast('分析期间条件已变动，请确认后重新评估。');
    dataset.allocations=rows;
    latestAnalysis = profile.mode === 'replay'
      ? replayPlan(profile, plan, dataset)
      : runSimulation(profile, plan, dataset, 20260722, 10000);
    latestScore = evaluatePlan(profile, plan, latestAnalysis);
    renderAnalysis(profile, latestAnalysis, latestScore);
    updateCoach();
    updateSlotMeta();
    saveDraft({keepResult:true});
    try {updateWorkspace(s=>{const current=s.plans.find(p=>p.id===s.activePlanId);if(current)current.result={score:latestScore.total,label:latestScore.label,noneProbability:latestAnalysis.mode!=='forecast'||latestAnalysis.dataInsufficient||!latestAnalysis.usableYears?.length?null:latestAnalysis.noneProbability??null,mostLikely:primaryOutcome(latestAnalysis),majorRisk:decisionRisks(profile,latestAnalysis,latestScore)[0]||'采用前请核对当年条件',modelVersion:latestAnalysis.modelVersion||'replay',dataVersion:dataset.manifest.version,analyzedAt:new Date().toISOString()};});}catch{}
    try {sessionStorage.setItem('zk-analysis-cache',JSON.stringify({profile,plan,analysis:latestAnalysis,score:latestScore,version:dataset.manifest.version,realistic:useRealisticSim}));}catch{}
    $('#analysis').dataset.stale='false';
    if($('#staleNotice'))$('#staleNotice').hidden=true;
    $('#analysis').hidden = false;
    navigateTo($('#analysis'));
    window.ZhongkaoAccess?.applyContentGating();
  } catch (error) {
    console.error(error);
    toast(`分析失败：${error.message}`);
  } finally {
    $('#analyzePlan').disabled = false;
    const analyzeTopBtn = $('#analyzeTop'); if (analyzeTopBtn) analyzeTopBtn.disabled = false;
  }
}

function renderChance(row,score) {
  const title='第'+row.batch+'批第'+row.position+'志愿 · '+escapeHtml(row.schoolName);
  if(row.state!=='forecast')return '<article class="chance-row"><strong>'+title+'</strong><p>'+escapeHtml(row.reason)+'</p></article>';
  const verified=score.checkedBackups?.includes(row.key);
  const notFallback=score.notFallbackKeys?.includes(row.key);
  const label=row.tier!=='保底'?row.tier:notFallback?'机会较高 · 不作后备':verified?'保底 · 已过低分复核':row.batch===2?'名额分配 · 不作兜底':'保底待核';
  const reason=row.tier==='保底' && !verified ? notFallback?'心愿校及其之前的志愿不能为心愿校落选兜底':row.backup?.ok?'未通过家庭条件复核':row.backup?.reason : '';
  const floor=row.lowerScoreCheck;
  let checks='';
  if(floor&&row.batch>=3){
    const lines=floor.checks.map(c=>'<li><b>'+c.year+' 年</b> · 等位约 '+c.mappedScore+' 分：'+escapeHtml(c.reason)+
       '<br>再降分测试约 '+c.stressedScore+' 分：'+escapeHtml(c.stressReason)+'</li>').join('');
    checks='<p>按 '+floor.score+' 分和更低的 '+floor.bufferScore+' 分，分别换算到近三年，再核对第 '+row.position+' 志愿。仅使用同口径实录，不补缺年。</p>'+
      (lines?'<ul>'+lines+'</ul>':'<p>缺少可比资料，请核对校区和考生类别。</p>');
  }
  const zero=row.viableCount===0;
  const detail='有 '+row.yearsWithData+(row.renamed?' 年记录（含旧名） · ':' 年同口径数据 · ')+confidenceCopy(row.confidence).label;
  const check=row.historicalEvidence?.lastCheck;
  const alert=check?.disagrees||check?.state==='uncertain';
  if(check&&!alert)checks='<p>'+escapeHtml(latestRuleNote(row))+'</p>'+checks;
  const notes=(row.notes||[]).map(s=>'<p>'+escapeHtml(plainCopy(s))+'</p>').join('');
  return '<article class="chance-row"><div class="chance-row-head"><div><strong>'+title+'</strong><small>'+label+' · 经此志愿到校的模拟占比 '+scenarioShare(row.outcomeProbability)+'</small></div>'+
    '<span class="chance-value"><small>单看该位置</small>'+(zero?'模拟中未达到':row.interval[0]+'%—'+row.interval[1]+'%')+'</span></div>'+
    '<div class="chance-track"><i style="--chance:'+(zero?0:row.chance)+'"></i></div>'+
    (alert?'<p class="floor-flag">'+escapeHtml(latestRuleNote(row))+'</p>':'')+
    (reason?'<p class="floor-flag">'+escapeHtml(reason)+'</p>':'')+
    '<details class="floor-detail"><summary>'+(row.batch===2?'查看名额依据':'查看低分复核')+' · '+escapeHtml(detail)+'</summary>'+checks+notes+'</details></article>';
}

function renderAnalysis(profile, analysis, score) {
  const alternative=alternativeSuggestion(profile,score,analysis);
  if(score.fallbackMessage)score.suggestions=score.suggestions.filter(t=>t!==score.fallbackMessage);
  score.fallbackMessage=alternative?fallbackText(alternative):'';
  if(score.fallbackMessage)score.suggestions.push(score.fallbackMessage);
  let assumptions=$('#analysisAssumptions');if(!assumptions){assumptions=document.createElement('p');assumptions.id='analysisAssumptions';assumptions.className='notice';$('#analysis .panel-heading').after(assumptions);}
  assumptions.textContent=`区域偏好：${regionSummary(profile)}，用于推荐与偏好匹配，不改变投档规则；同区优先不因外区校址扣分。${profile.referenceGrade==='unknown'&&(profile.quotaEligible||profile.targetYear<=2023)?'参考科目等级尚未确认，本次结果以满足当年要求为前提。':''}学校收费、住宿缺少已核验数据时不会自动当作免费或可住宿，采用方案前须逐校确认。`;
  const showScore=Number.isFinite(score.total);
  $('#analysis').classList.toggle('without-score',!showScore);
  $('#scoreRing').hidden=!showScore;
  const detailFold=$('#improvementSection').closest('details')||$('#improvementSection');
  detailFold.hidden=!showScore;
  $('#scoreCaps').hidden=!showScore;
  $('#totalScore').textContent = showScore?score.total:'—';
  $('#scoreLabel').textContent = score.label;
  $('#scoreRing').style.setProperty('--score', score.total);
  const labels = { validity: '资格与有效性', utilization: '槽位利用', structure: '分数与学校适配', order: '顺序与梯度', safety: '保底与偏好' };
  const maximums = { validity: 20, utilization: 15, structure: 25, order: 25, safety: 15 };
  $('#dimensionGrid').innerHTML = Object.entries(score.dimensions).map(([key, value]) => `<div class="dimension-card"><strong>${value}/${maximums[key]}</strong><span>${labels[key]}</span></div>`).join('');
  if(showScore)renderImprovements(score);
  else {$('#scoreCaps').replaceChildren();$('#improvementList').replaceChildren();}

  if (analysis.mode === 'forecast') {
    $('#mostLikely').textContent = '主要模拟情景：'+primaryOutcome(analysis);
    $('#noneRisk').textContent = analysis.usableYears?.length&&!analysis.dataInsufficient ? `未被当前志愿录取的模拟比例：${scenarioShare(analysis.noneProbability)}` : '历史资料不足，暂不显示比例';
    $('#chanceList').innerHTML=analysis.slotResults.map(row=>renderChance(row,score)).join('');
    const countText=n=>n.toLocaleString('zh-CN')+' 次';
    const outcomeNote=$('#outcomeList').parentElement.querySelector('.section-hint');
    if(outcomeNote)outcomeNote.textContent=analysis.dataInsufficient?'当前没有可比较的结果。':
      countText(analysis.iterations)+'模拟，每次只计最先录到的学校。这里是去向次数，不是单校机会或录取承诺。点校名看学校。';
    $('#outcomeList').innerHTML = analysis.dataInsufficient||!analysis.usableYears?.length ? '<p class="notice">资料不足，暂不展示录取去向比例。</p>' : analysis.outcomes.map((row) => row.slot ? `
      <button type="button" class="outcome-row school-outcome-button" data-count="${row.count}" data-trials="${analysis.iterations}" data-school-detail="${escapeHtml(row.slot.schoolId)}" data-slot-key="${escapeHtml(row.slot.key)}">
        <span class="outcome-row-main"><strong>${escapeHtml(row.slot.schoolName)}</strong><small>${row.paths.map(p=>`第${p.batch}批第${p.position}志愿${row.paths.length>1?" · "+countText(p.count):""}`).join(" / ")}</small></span>
        <span class="outcome-row-value"><b>${countText(row.count)}</b><small>查看学校 ›</small></span>
      </button>` : `<div class="outcome-row" data-count="${row.count}" data-trials="${analysis.iterations}"><span>未被当前志愿录取</span><b>${countText(row.count)}</b></div>`).join('');
  } else {
    const outcomeNote=$('#outcomeList').parentElement.querySelector('.section-hint');
    if(outcomeNote)outcomeNote.textContent='只按所选年份的记录核对，不做概率模拟。';
    $('#mostLikely').textContent = analysis.admitted ? `历史复盘结果：${analysis.admitted.schoolName}` : analysis.unresolved ? '历史复盘：前序结果待确认' : '历史复盘：当前志愿未检出可投档学校';
    $('#noneRisk').textContent = analysis.admitted ? `第${analysis.admitted.batch}批第${analysis.admitted.position}志愿达到当年公开投档条件` : '如同分序号或资格信息缺失，结果只能作条件判断。';
    const stateText = { pass: '可投档', fail: '不能投档', uncertain: '结果不确定', conditional: '有条件可投档', stopped: '后续停止', ineligible: '资格不符', 'no-data': '数据不足' };
    $('#chanceList').innerHTML = analysis.slotResults.map((row) => `<article class="chance-row"><div class="chance-row-head"><div><strong>第${row.batch}批第${row.position}志愿 · ${row.schoolName}</strong><small>${row.reason}</small></div><span class="tier-badge ${row.state === 'pass' ? 'safe' : ['uncertain','conditional'].includes(row.state) ? 'match' : 'reach'}">${stateText[row.state]}</span></div></article>`).join('');
    $('#outcomeList').innerHTML = analysis.admitted ? `
      <button type="button" class="outcome-row school-outcome-button" data-school-detail="${escapeHtml(analysis.admitted.schoolId)}" data-slot-key="${escapeHtml(analysis.admitted.key)}">
        <span class="outcome-row-main"><strong>${escapeHtml(analysis.admitted.schoolName)}</strong><small>第${analysis.admitted.batch}批第${analysis.admitted.position}志愿</small></span>
        <span class="outcome-row-value"><b>按当年数据可投档</b><small>查看学校 ›</small></span>
      </button>` : '<div class="outcome-row"><span>未形成确定录取结果</span><b>请检查提示</b></div>';
  }
  const supplementEntry=document.getElementById('supplementEntry');
  if(supplementEntry){
    const risk=analysis.mode==='replay'?analysis.noneProbability===100:
      !analysis.dataInsufficient&&analysis.usableYears?.length>0&&analysis.noneProbability>0;
    supplementEntry.hidden=!risk;
  }
  $('#adviceList').innerHTML = score.suggestions.map((item) => `<li>${escapeHtml(plainCopy(item))}</li>`).join('');
  const methodNotes = [
    policyContext(profile,dataset.manifest).notice,
    ...(analysis.mode==='replay'?['按所选年度的投档规则和实际分数表逐项核对，不做概率模拟。']:[
    `模型v${analysis.modelVersion}按历史数据模拟10,000次。相同条件、数据和模拟设置会得到相同结果。`,
    `只使用同时具备分数段、梯度线和所选批次数据的年份（${analysis.usableYears?.join('、') || '按现有数据'}），避免把整批缺失误算为落选。`,
    '先参考官方成绩分布，把分数换成大致排名（位次），再按梯度、志愿顺序和录取分数模拟。第三、四批缺失年份可能按同校同口径邻年补估；第二批只用同一初中和高中有分数的年份。',
    '官方公布的 400—750 分之间按相邻分段估算位次，超出分段的分数从边界向 0 或 810 分等比例延伸，超出对照年位次范围时只取分段边界。不是实际一分一位排名。同分或末位信息缺失时使用估计假设，并提示资料局限。',
    '也会参考学校历年录取门槛的变化，以及是否经常在第一志愿就录满。变化大、数据不足时，预测要更谨慎地看。',
    '冲刺/匹配/保底只是机会风险标签，不是平行志愿规则；广州仍按梯度投档、同梯度志愿优先录取。',
    '保底机会档还要看低分复核：估分下限和下限再低10分，近三年同口径同位置都可投档，且无显著计划或性质变化。只计符合家庭条件的三、四批志愿。低10分是压力测试设定，不是官方规定或保证。',
    '单校区间按可比情景估算（展示范围 5%—95%）；去向按全部情景中第一次投档成功统计。两者不能相加。',
    ...(useRealisticSim ? ['已额外考虑发挥波动、不同年份的考试难度，以及刚好接近录取门槛时的不确定性。'] : [])])
  ];
  $('#methodText').innerHTML = `<ul>${methodNotes.map((item) => `<li>${item}</li>`).join('')}${dataset.manifest.limitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>${officialLineGuide(dataset)}`;
  if(profile.mode==='forecast'&&analysis.policyContext?.sourceURL)$('#methodText').append(Object.assign(document.createElement('a'),{href:analysis.policyContext.sourceURL,target:'_blank',rel:'noreferrer',textContent:'查看本年度适用政策依据'}));
  if(!$('#analysis .parent-reading-guide'))$('#analysis .analysis-grid').before(Object.assign(document.createElement('div'),{innerHTML:readingGuideHTML()}));
  simplifyVisibleCopy($('#analysis'));
  ['#chanceList','#adviceList','#mostLikely'].forEach(id=>linkSchoolNames($(id)));
  offerFallback(alternative,analysis,score);
  renderDecisionSummary(profile,plan,analysis,score,dataset,runSimulation);
  renderWishReport(profile,analysis);
}

function schoolRecordForYear(profile, slot, year) {
  const source = slot.batch === 2 ? dataset.allocations : dataset.admissions;
  const possible = source.filter((row) => row.year === year && row.batch === slot.batch && row.schoolId === slot.schoolId);
  return selectRecord(possible,profile,slot);
}

function sourceLabel(source) {
  const kind = source?.kind || '';
  const batch = kind.match(/batch-(\d)/)?.[1];
  if (batch) return `${source.year || ''}年第${batch}批官方录取数据`;
  if (kind === 'school-directory-pdf') return `${source.year || ''}年官方报考指南`;
  return `${source?.year || ''}年广州招考官方资料`;
}

function latestThresholdRank(profile, slot, year) {
  let records = recordsForBatch(slot.batch, year, profile);
  if (slot.batch !== 2) records = records.filter((record) => directionScopeEligible(profile, record));
  const ranked = uniqueSchools(records).sort((a, b) => (b.cutoffScore || 0) - (a.cutoffScore || 0));
  const index = ranked.findIndex((record) => record.schoolId === slot.schoolId);
  return index >= 0 ? { rank: index + 1, total: ranked.length } : null;
}

function openSchoolDetail(schoolId) {
  document.dispatchEvent(new CustomEvent('zk-school-preview',{detail:{id:schoolId,trigger:document.activeElement}}));
}
function locateVolunteerSlot(key) {
  const row = document.querySelector(`.volunteer-row[data-key="${CSS.escape(key)}"]`);
  if (!row) return;
  row.closest('details')?.setAttribute('open', '');
  $('#schoolDetailDialog')?.close();
  navigateTo(row, { block: 'center' });
  row.querySelector('select')?.focus({ preventScroll: true });
}

function clearSchoolAssignment(slot) {
  Object.keys(slot).forEach((key) => {
    if (!['key', 'batch', 'position'].includes(key)) delete slot[key];
  });
  slot.schoolId = '';
  slot.schoolName = '';
}

function copySchoolAssignment(target, source) {
  const identity = { key: target.key, batch: target.batch, position: target.position };
  clearSchoolAssignment(target);
  const assignment = Object.fromEntries(Object.entries(source || {}).filter(([key]) => !['key', 'batch', 'position'].includes(key)));
  Object.assign(target, assignment, identity);
}

function autoPreferenceEligible(source, profile, requirePreferredDistrict = true) {
  if (!source?.schoolId || !isOrdinaryProgram(source) || !matchesConstraints(source,schoolPreferences(source.schoolId),profile)) return false;
  if (profile.excludedSchools.some((name) => excludedProgram(source.schoolName,name))) return false;
  const school = { ...schoolPreferences(source.schoolId), ...source };
  if (profile.ownershipPreference === '公办' && school.ownership !== '公办') return false;
  if (profile.maxAnnualFee && Number.isFinite(school.annualFee) && school.annualFee > profile.maxAnnualFee) return false;
  if (profile.boardingPreference === '需要住宿' && school.boarding === false) return false;
  if (requirePreferredDistrict && profile.preferredDistricts.length && !profile.preferredDistricts.includes(school.campusDistrict || school.district)) return false;
  return true;
}

function recordAsAssignment(record) {
  return record ? {
    schoolId: record.schoolId,
    schoolName: record.schoolName,
    latestCutoff: record.cutoffScore,
    latestTieRank: record.cutoffTieRank,
    lastVolunteerNo: record.lastVolunteerNo,
    ...schoolPreferences(record.schoolId)
  } : null;
}

function autoSourcesForBatch(batch, profile, autoDraft, requirePreferredDistrict = false) {
  const generated = autoDraft.filter((slot) => slot.batch === batch && slot.schoolId && autoPreferenceEligible(slot, profile, requirePreferredDistrict));
  let records = uniqueSchools(recordsForBatch(batch, profile.targetYear, profile));
  if (batch !== 2) records = records.filter((record) => directionScopeEligible(profile, record));
  const fallback = records.map(recordAsAssignment).filter((source) => autoPreferenceEligible(source, profile, requirePreferredDistrict));
  const seen = new Set();
  return [...generated, ...fallback].filter((source) => source.schoolId && !seen.has(source.schoolId) && seen.add(source.schoolId));
}

function compactBatch(batch) { compactDraft(plan,batch); }
function compactDraft(draft,batch) {
  const slots = draft.filter((slot) => slot.batch === batch).sort((a, b) => a.position - b.position);
  const assignments = slots.filter((slot) => slot.schoolId).map((slot) => ({ ...slot }));
  slots.forEach(clearSchoolAssignment);
  assignments.forEach((assignment, index) => copySchoolAssignment(slots[index], assignment));
}

async function autoImprovePlan(key) {
  const improvement = latestScore?.improvements?.find((item) => item.key === key);
  if (!improvement || !latestAnalysis) return toast('请先重新分析当前方案。');
  const profile = getProfile();
  if (profile.mode !== 'forecast' && ['structure', 'order', 'safety'].includes(key)) return toast('该项需要切换到“未来预测”模式后才能自动选择。');
  const buttons = [...document.querySelectorAll('[data-auto-improve]')];
  buttons.forEach((button) => { button.classList.add('is-loading'); button.disabled = true; button.textContent = '正在补强…'; });
  const beforePlan = plan.map((slot) => ({ ...slot }));
  const fingerprint=JSON.stringify([profile,plan,useRealisticSim]);
  const unchanged=()=>fingerprint===JSON.stringify([getProfile(),plan,useRealisticSim]);
  const draft=structuredClone(plan);
  let applied=false;
  const protectedKeys=protectPreferences(profile,beforePlan);
  const before = new Map(plan.map((slot) => [slot.key, slot.schoolId]));
  const previousTotal = latestScore.total;
  const previousAnalysis = latestAnalysis;
  const previousDimension = latestScore.dimensions[key];
  const previousCapCount = latestScore.caps?.length || 0;
  try {
    if (profile.quotaEligible && profile.sourceSchoolId) {
      const allocations=await feederAllocations(profile);
      if(!unchanged())return toast('当前条件已改变，请重新评估。');
      dataset.allocations=allocations;
    }
    const autoDraft = profile.mode === 'forecast' ? buildDirectionDraft(profile, { strictPreferences: true }) : makePlan();
    const invalidKeys = new Set(latestAnalysis.slotResults.filter((row) => ['ineligible', 'no-data'].includes(row.state)).map((row) => `b${row.batch}-${row.position}`));

    if (key === 'validity') {
      const selected = selectedSchools(draft.filter((slot) => slot.schoolId && !invalidKeys.has(slot.key)));
      for (const slot of draft.filter((item) => invalidKeys.has(item.key) && !protectedKeys.has(item.key))) {
        const source = autoSourcesForBatch(slot.batch, profile, autoDraft).find((item) => !isSchoolSelected(selected, item));
        if (source) {
          copySchoolAssignment(slot, source);
          addSelectedSchool(selected, source);
        } else clearSchoolAssignment(slot);
      }
      const seen = new Set();
      draft.forEach((slot) => {
        if (!slot.schoolId) return;
        const id=slot.batch+'|'+slot.schoolId;
        if (seen.has(id)) clearSchoolAssignment(slot);
        else seen.add(id);
      });
      [2, 3, 4].forEach(batch=>compactDraft(draft,batch));
    }

    if (key === 'utilization') {
      const selected = selectedSchools(draft.filter((slot) => slot.schoolId));
      const missing = draft.filter((slot) => !slot.schoolId && !protectedKeys.has(slot.key) && slot.batch !== 2);
      for (const slot of missing) {
        const sources = autoSourcesForBatch(slot.batch, profile, autoDraft);
        const source = sources.find((item) => item.position === slot.position && !isSchoolSelected(selected, item)) || sources.find((item) => !isSchoolSelected(selected, item));
        if (!source) continue;
        copySchoolAssignment(slot, source);
        addSelectedSchool(selected, source);
      }
    }

    if (key === 'structure') {
      const rows = latestAnalysis.slotResults.filter((row) => row.chance !== undefined);
      const keepKeys = new Set(protectedKeys);
      for (const batch of [3, 4]) {
        const pattern = directionPattern(profile.riskPreference, batch);
        draft.filter((slot) => slot.batch === batch).forEach((slot) => {
          const row = rows.find((item) => item.batch === batch && item.position === slot.position);
          if (slot.schoolId && row?.tier === pattern[slot.position - 1] && (row.tier!=='保底'||canBackUp(row)) && autoPreferenceEligible(slot, profile)) keepKeys.add(slot.key);
        });
      }
      const selected = selectedSchools(draft.filter((slot) => slot.batch === 2 || keepKeys.has(slot.key)));
      for (const batch of [3, 4]) {
        const pattern = directionPattern(profile.riskPreference, batch);
        const sources = autoSourcesForBatch(batch, profile, autoDraft);
        for (const slot of draft.filter((item) => item.batch === batch && !keepKeys.has(item.key))) {
          const desired = pattern[slot.position - 1];
          const source = sources.find((item) => item.directionTier === desired && !isSchoolSelected(selected, item)) || sources.find((item) => !isSchoolSelected(selected, item));
          if (!source) continue;
          copySchoolAssignment(slot, source);
          addSelectedSchool(selected, source);
        }
      }
    }

    if (key === 'order') {
      for (const batch of [2, 3, 4]) {
        const slots = draft.filter((slot) => slot.batch === batch && !protectedKeys.has(slot.key)).sort((a, b) => a.position - b.position);
        const assignments = slots.filter((slot) => slot.schoolId).map((slot) => ({
          source: { ...slot },
          chance: latestAnalysis.slotResults.find((row) => row.batch === batch && row.position === slot.position)?.chance ?? 100
        })).sort((a, b) => a.chance - b.chance);
        slots.forEach(clearSchoolAssignment);
        assignments.forEach((item, index) => copySchoolAssignment(slots[index], item.source));
      }
    }

    if (key === 'safety') {
      const rows = latestAnalysis.slotResults.filter((row) => row.chance !== undefined);
      const replaceKeys = new Set(draft.filter((slot) => slot.batch>=3 && slot.schoolId && !protectedKeys.has(slot.key) && !autoPreferenceEligible(slot, profile)).map((slot) => slot.key));
      const safeReplacementKeys = new Set();
      const safeTarget = profile.riskPreference === '进取' ? 1 : 2;
      const safeRows=rows.filter(row=>latestScore.checkedBackups.includes(row.key)&&!replaceKeys.has(row.key));
      if (safeRows.length < safeTarget) {
        const needed = safeTarget - safeRows.length;
        draft.filter((slot) => [3, 4].includes(slot.batch) && !protectedKeys.has(slot.key))
          .sort((a,b)=>Number(!!a.schoolId)-Number(!!b.schoolId) || b.batch-a.batch || (a.schoolId?b.position-a.position:a.position-b.position))
          .filter(slot=>!safeRows.some(r=>r.key===slot.key))
          .slice(0, needed).forEach((slot) => { replaceKeys.add(slot.key); safeReplacementKeys.add(slot.key); });
      }
      const selected = selectedSchools(draft.filter((slot) => slot.schoolId && !replaceKeys.has(slot.key)));
      for (const slot of draft.filter((item) => replaceKeys.has(item.key))) {
        const sources = autoSourcesForBatch(slot.batch, profile, autoDraft, true);
        const currentTier = rows.find((row) => row.batch === slot.batch && row.position === slot.position)?.tier;
        const desiredTier = safeReplacementKeys.has(slot.key) ? '保底' : currentTier;
        const choice=desiredTier==='保底' ? chooseDirectionSchool(directionCandidates(slot.batch,profile),'保底',slot.position,profile,selected):null;
        const source=desiredTier==='保底' ? (canBackUp(choice?.screening)?recordAsAssignment(choice.record):null)
          : sources.find(item=>item.directionTier===desiredTier&&!isSchoolSelected(selected,item))||sources.find(item=>!isSchoolSelected(selected,item));
        if (!source) continue;
        copySchoolAssignment(slot, source);
        addSelectedSchool(selected, source);
      }
    }

    if(key==='safety')[3,4].forEach(batch=>compactDraft(draft,batch));
    if(draft.some(s=>protectedKeys.has(s.key)&&before.get(s.key)!==s.schoolId)){
      return toast('这项调整会影响心愿、自选、前序或已认可的志愿，已保留原方案。请按孩子的意愿手动确认。');
    }
    const changed = draft.filter((slot) => before.get(slot.key) !== slot.schoolId);
    if (!changed.length) return toast('当前限制下暂无可自动替换的合资格学校，请检查偏好或资格信息。');
    const proposedAnalysis=profile.mode==='replay'?replayPlan(profile,draft,dataset):runSimulation(profile,draft,dataset,20260722,10000);
    const proposedScore=evaluatePlan(profile,draft,proposedAnalysis);
    const change=preferenceChange(profile,beforePlan,draft,previousAnalysis,proposedAnalysis);
    if(change?.blocked){return toast(change.reason);}
    const improves=proposedScore.dimensions[key]>previousDimension || (proposedScore.caps?.length||0)<previousCapCount;
    if(proposedScore.total==null||proposedScore.total<previousTotal||proposedScore.total===previousTotal&&!improves){
      return toast('本次调整没有改善合理度或对应问题，已保留原方案。');
    }
    if(!await confirmAdjustment(beforePlan,draft,previousTotal,proposedScore.total,previousAnalysis,proposedAnalysis,change)){
      return toast('已保留原方案。');
    }
    if(!unchanged())return toast('当前条件已改变，未应用建议，请重新评估。');
    rememberPlan();
    plan=draft;
    applied=true;
    latestScore = null;
    latestAnalysis = null;
    renderBatchForms();
    await refreshBatchOptions();
    saveDraft();
    await analyze();
    if (!latestScore) throw new Error('重新分析未返回评分');
    const targetImproved = latestScore.dimensions[key] > previousDimension || (latestScore.caps?.length || 0) < previousCapCount;
    if (latestScore.total < previousTotal || (latestScore.total === previousTotal && !targetImproved)) {
      plan = beforePlan.map((slot) => ({ ...slot }));
      latestScore = null;
      latestAnalysis = null;
      renderBatchForms();
      await refreshBatchOptions();
      saveDraft();
      await analyze();
      toast('本次自动替换未能提高总分，系统已恢复原方案；当前限制下建议保留现有选择。');
      return;
    }
    const summary = changed.slice(0, 3).map((slot) => `第${slot.batch}批第${slot.position}志愿`).join('、');
    let comparison=$('#adjustmentComparison');if(!comparison){comparison=document.createElement('details');comparison.id='adjustmentComparison';comparison.className='notice';$('#analysis .panel-heading').after(comparison);}
    comparison.innerHTML=`<summary>本次补强：合理度 ${previousTotal} → ${latestScore.total}分 · 调整${changed.length}个位置</summary><ul>${changed.map(slot=>`<li>第${slot.batch}批第${slot.position}志愿：${escapeHtml(beforePlan.find(s=>s.key===slot.key)?.schoolName||'未填')} → <a href="${schoolURL(slot.schoolId)}">${escapeHtml(slot.schoolName||'未填')}</a></li>`).join('')}</ul><p>采用后已重新模拟。可使用顶部“撤销上次调整”恢复。</p>`;
    toast(`系统已自动调整${changed.length}个位置（${summary}${changed.length > 3 ? '等' : ''}），评分已更新。`);
  } catch (error) {
    console.error(error);
    if(applied&&plan===draft){
      plan=beforePlan;
      invalidateResult();
      renderBatchForms();
      saveDraft();
      try { await refreshBatchOptions();await analyze(); } catch(e){console.error(e);}
    }
    toast('未应用这次补强，已保留原方案。请检查条件后再试。');
  } finally {
    document.querySelectorAll('[data-auto-improve]').forEach((button) => { button.classList.remove('is-loading'); button.disabled = false; button.textContent = '帮我自动调整'; });
  }
}

function renderImprovements(score) {
  const gap = Math.max(0, 100 - score.total);
  $('#scoreGap').textContent = gap ? `距100分还差${gap}分` : '当前100分';
  $('#improvementTitle').textContent = gap ? '点一项建议，让系统帮你调整学校或顺序' : '按当前评分规则，方案已无扣分项';
  $('#scoreCaps').innerHTML = (score.caps || []).map((cap) => `<div class="score-cap"><b>${cap.limit}分封顶</b><span>${cap.reason}：${cap.action}</span></div>`).join('');
  if (!score.improvements?.length) {
    $('#improvementList').innerHTML = '<div class="improvement-complete"><b>已无结构性扣分项</b><span>仍请逐校核实当年招生范围、收费、住宿及最新政策。</span></div>';
    return;
  }
  $('#improvementList').innerHTML = score.improvements.map((item, index) => `
    <article class="improvement-card">
      <div class="improvement-rank">${index + 1}</div>
      <div class="improvement-copy"><div><strong>${item.label}</strong><span>${item.current}/${item.maximum}分</span></div><p>${item.action || '按该维度提示调整后重新分析。'}</p></div>
      <div class="improvement-points"><b>最高+${item.points}分</b>${item.key==='order'&&score.wishAction?'<button type="button" data-check-wish>查看心愿校顺序影响</button>':'<button type="button" data-auto-improve="'+item.key+'">帮我自动调整</button>'}</div>
    </article>`).join('');
}

function exportPlan() {
  const profile=getProfile(), failures=validateProfile(profile);
  if(failures.length)return showProfileIssue(failures);
  // Never export arbitrary text entered in the exclusions field.
  const excludedSchools=profile.excludedSchools.filter(term=>dataset.schools.some(s=>s.name.includes(term)));
  const omitted=excludedSchools.length!==profile.excludedSchools.length;
  if(!confirm((omitted?'未能匹配学校名称的排除词不会写入文件。':'')+'导出仅包含匿名考生条件、志愿、统计分析及免责声明，不含身份信息。继续？'))return;
  if($('#analysis')?.dataset.stale==='true')return toast('方案已变化，请重新分析后再导出结果。');
  const payload = {
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    privacy: '不包含姓名、准考证或联系方式',
    dataVersion: dataset.manifest.version,
    profile: {...profile,excludedSchools},
    plan,
    analysis: latestAnalysis,
    score: latestScore,
    disclaimer: DISCLAIMER
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `广州中考志愿模拟-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importPlanFile(file) {
  if(file.size>2000000)throw new Error('方案文件过大');
  const parsed = parseAnonymousPlan(JSON.parse(await file.text()),dataset.schools);
  setProfile(parsed.profile);
  plan = parsed.plan;
  renderBatchForms();
  await refreshBatchOptions();
  saveDraft();
  toast('方案已导入。');
}

function renderSources() {
  const coverage = Object.entries(dataset.manifest.coverage).map(([year, row]) => `<tr><td>${year}</td><td>${row.batch2.toLocaleString()}</td><td>${row.batch3.toLocaleString()}</td><td>${row.batch4.toLocaleString()}</td><td>${row.scoreBands}</td></tr>`).join('');
  $('#sourceContent').innerHTML = `
    <p>数据版本：<strong>${dataset.manifest.version}</strong>，生成于 ${new Date(dataset.manifest.generatedAt).toLocaleString('zh-CN')}。</p>
    <table><thead><tr><th>年度</th><th>第二批</th><th>第三批</th><th>第四批</th><th>分数段</th></tr></thead><tbody>${coverage}</tbody></table>
    <h3>官方来源</h3>${dataset.sources.map((source) => `<div class="source-row"><a href="${source.url}" target="_blank" rel="noreferrer">${source.title}</a><small>${source.sha256 ? `SHA-256 ${source.sha256.slice(0, 16)}…` : '政策或索引入口'}</small></div>`).join('')}
    <h3>已知局限</h3><ul>${dataset.manifest.limitations.map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

function loadSample() {
  setProfile({ mode: 'forecast', targetYear: defaultForecastYear(dataset.manifest), score: 710, scoreLow: 700, scoreHigh: 720, candidateType: '户籍生', admissionDistrict: '天河区', referenceGrade: 'C', riskPreference: '均衡', ownershipPreference: '不限', quotaEligible: false, notAdmittedFirstBatch: true });
  plan = makePlan();
  const names = ['华南师范大学附属中学（石牌校区）', '广州市第二中学', '广州市第六中学（海珠校区）', '广东华侨中学', '广州市第十六中学（水荫校区）', '广州市天河中学'];
  const slots = plan.filter((slot) => slot.batch === 3);
  names.forEach((name, index) => {
    const school = dataset.schools.find((item) => item.name === name);
    if (school) Object.assign(slots[index], { schoolId: school.id, schoolName: school.name }, schoolPreferences(school.id));
  });
  renderBatchForms();
  refreshBatchOptions();
  saveDraft();
  toast('已载入710分均衡策略示例，可继续修改。');
}

function handleAnalyzeTop() {
  if (plan.some((slot) => slot.schoolId)) return analyze();
  setWorkspaceMode('verify', true);
  navigateTo($('#profile'));
  $('#score').focus({ preventScroll: true });
  toast('先确认分数和升学区域，再选择学校进入志愿表。');
}

function syncUnifiedRisk(){document.querySelectorAll('[data-unified-risk]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.unifiedRisk===$('#riskPreference').value)));}
async function generateIntentPlan({selections,strategy,allowSupplement,confirmSelections,status}){
  const profile=getProfile(),failures=validateProfile(profile);
  if(failures.length){status.textContent=failures.join('；');return showProfileIssue(failures);}
  if(profile.mode!=='forecast')return showForecastChoice();
  const quota=plan.filter(s=>s.batch===2).map(s=>({...s}));
  const chosen=selections.find(s=>s.priority)||selections[0];
  const intentProfile={...profile,wishSchoolId:chosen?.id||''};
  if(quota.some(s=>s.schoolId)){
    const original=JSON.stringify([profile,plan,useRealisticSim]);
    const rows=await feederAllocations(profile);
    if(original!==JSON.stringify([getProfile(),plan,useRealisticSim]))throw new Error('条件已改变，请按当前选择重新生成。');
    dataset.allocations=rows;
  }
  const records=[...directionCandidates(3,profile,true),...directionCandidates(4,profile,true)];
  const invalid=selections.filter(s=>!records.some(r=>r.schoolId===s.id));
  if(invalid.length)throw new Error(`${invalid.map(s=>dataset.schools.find(x=>x.id===s.id)?.name||s.id).join('、')}：当前考生类别、招生范围或公民办/学费/住宿/排除条件下没有可用记录。请调整条件或移除，系统不会偷偷替换。`);
  const empty=makePlan().map(s=>s.batch===2?(quota.find(q=>q.key===s.key)||s):s);
  const supplements=allowSupplement?retained=>buildDirectionDraft({...intentProfile,
    riskPreference:strategy==='safe'?'稳健':profile.riskPreference},{strictPreferences:true,retained}):[];
  const output=buildIntentDraft({selections,records,emptyPlan:empty,strategy,supplements,
    simulate:draft=>runSimulation(intentProfile,draft,dataset,20260722,10000)});
  if(output.rejected.length)throw new Error('所选学校在同一批次超过6个位置，且无其他批次可安排。请减少学校或调整选择。');
  rememberPlan();
  wishSchoolId=output.wishSchoolId;
  acceptedSchoolIds=confirmSelections?selections.map(s=>s.id).filter(id=>id!==wishSchoolId):[];
  plan=output.draft.map(s=>s.schoolId?{...s,...schoolPreferences(s.schoolId)}:s);
  renderBatchForms();await refreshBatchOptions();saveDraft();$('#analysis').hidden=true;updateCoach();
  let box=$('#intentOrderExplanation');if(!box){box=document.createElement('details');box.id='intentOrderExplanation';box.className='workflow-disclosure';$('#volunteerForm').prepend(box);}
  const safe=evaluatePlan(getProfile(),plan,output.result).acceptableSafeCount>0;
  const earlier=plan.filter(s=>s.schoolId&&s.schoolId!==wishSchoolId&&beforeSlot(s,wishSlot({wishSchoolId},plan)));
  const warning=earlier.length?'第'+earlier[0].batch+'批第'+earlier[0].position+'志愿等排在心愿校前，如果先录取，就不能再投心愿校。':'';
  box.innerHTML=`<summary>意向学校排序依据 · 已填${output.reasons.length}个位置</summary><p>排序与评估使用同一组 1 万次模拟。${output.keptEarlierSlots?'你有第四批意向校，第三批空位不自动补校，避免提前录走。':''}${output.skipped.length?'不自动填入在该位置没有可投档情景的学校。':''}${output.added.length?`补充${output.added.length}所学校，请逐一确认是否愿意就读。`:'只使用你选择的学校，未自动补充。'}</p><ul>${output.reasons.map(r=>`<li>第${r.batch}批第${r.position}志愿：<a href="${schoolURL(r.schoolId)}">${escapeHtml(r.schoolName)}</a>。${escapeHtml(r.text)}</li>`).join('')}</ul>${safe?'':'<p class="notice">目前还缺少独立保底校。可返回意向模块允许补充，或增加愿意就读、录取门槛更低的学校。</p>'}`;
  box.open=false;
  let safetyNotice=$('#intentSafetyNotice');if(!safetyNotice){safetyNotice=document.createElement('p');safetyNotice.id='intentSafetyNotice';safetyNotice.className='notice';$('#volunteerForm .panel-heading').after(safetyNotice);}
  safetyNotice.hidden=safe&&!warning;safetyNotice.textContent=warning+(safe?'':'目前缺少独立保底校。请在心愿校后增加愿意就读的备选，确认后再评估。');
  const names={priority:'优先意向',balanced:'兼顾风险',safe:'更稳妥'};
  status.textContent=`已生成“${names[strategy]}”草案。请在第2步确认学校与顺序。`;
  $('#generationStatus').textContent=status.textContent;navigateTo($('#volunteerForm'));return true;
}
function noDraftReason(profile) {
  const year=latestAdmissionYear(dataset.manifest),line=dataset.lines[year];
  if(profile.scoreHigh<line.privateMinimum)return '估分上限低于'+year+'年民办普高最低控制线（'+line.privateMinimum+'分）。请同时了解中职等路径；当年控制线可能变化。';
  if(profile.candidateType==='仅民办')return '当前仅模拟民办普通班，符合学费、住宿与分数条件的选择不足。请核对年度计划，原志愿未改。';
  if(profile.scoreHigh<line.publicMinimum)return '估分上限低于'+year+'年公办普高线（'+line.publicMinimum+'分）。可核实民办学费、住宿和其他升学路径。';
  return '现有条件下没有找到可投档的模拟情景。请先核对区域、学费、住宿及估分，原志愿未改。';
}
async function generateUnifiedPlan(){
  const profile=getProfile(),failures=validateProfile(profile);
  if(failures.length)return showProfileIssue(failures);
  if(profile.mode!=='forecast')return navigateTo($('#volunteerForm'));
  const button=$('#generateUnified');button.disabled=true;button.textContent='正在生成志愿…';
  try{
    const quota=plan.filter(s=>s.batch===2).map(s=>({...s}));
    const wish=wishSlot(profile,plan);
    const current=[3,4].flatMap(batch=>directionCandidates(batch,profile));
    const {retained,unavailable}=retainedChoices(profile,plan,current);
    if(unavailable.length)throw new Error('第'+unavailable[0].batch+'批第'+unavailable[0].position+'志愿「'+unavailable[0].schoolName+'」与当前条件不符，请先核对。原方案未改。');
    const primary=wish&&retained.find(r=>r.batch===wish.batch&&r.schoolId===wish.schoolId);
    const draft=buildDirectionDraft(profile,{strictPreferences:true,primary,retained});
    if(!draft.some(s=>s.schoolId))throw new Error(noDraftReason(profile));
    rememberPlan();
    plan=draft.map(s=>s.batch===2?quota.find(q=>q.key===s.key):s);
    renderBatchForms();await refreshBatchOptions();saveDraft();$('#analysis').hidden=true;updateCoach();navigateTo($('#volunteerForm'));
    $('#generationStatus').textContent=`已生成${profile.riskPreference}方案。${retained.length?'已保留 '+retained.length+' 个心愿、自选、前序或认可志愿。':''}${lastPreferredBatch(retained)===4?'你有第四批意愿，第三批空位不自动填。':''}可调整学校与顺序。`;
  }catch(error){$('#generationStatus').textContent=error.message;toast(error.message);}
  finally{button.disabled=false;button.textContent='重新生成';}
}

function bindEvents() {
  $('#familyOptions')?.addEventListener('click',event=>changeFamilyChoice(event.target.closest('[data-decline]')?.dataset.decline,false));
  $('#declinedList')?.addEventListener('click',event=>changeFamilyChoice(event.target.closest('[data-restore-choice]')?.dataset.restoreChoice,true));
  $('#familyOptions')?.addEventListener('change',event=>{
    if(event.target.type!=='checkbox'||!window.ZhongkaoAccess?.guard())return;
    rememberPlan();
    acceptedSchoolIds=Array.from($('#familyOptions').querySelectorAll('input:checked'),el=>el.value);
    saveDraft();
    renderFamilyOptions(getProfile());
  });
  $('#wishChoice')?.addEventListener('change',event=>{
    rememberPlan();
    wishSchoolId=event.target.value;
    acceptedSchoolIds=acceptedSchoolIds.filter(id=>id!==wishSchoolId);
    saveDraft();
    updateSlotMeta(); updateCoach();
  });
  $('#wishFirst')?.addEventListener('click',()=>moveWishFirst());
  window.ZhongkaoAccess?.onChange(()=>{
    if(!$('#wishEditor'))return;
    renderWishEditor(getProfile());
    if(latestAnalysis)renderWishReport(getProfile(),latestAnalysis);
  });
  loadRealisticPref();
  $('#generateUnified')?.addEventListener('click',generateUnifiedPlan);
  $('#manualUnified')?.addEventListener('click',()=>navigateTo($('#volunteerForm')));
  document.querySelectorAll('[data-unified-risk]').forEach(button=>button.addEventListener('click',async()=>{
    $('#riskPreference').value=button.dataset.unifiedRisk;syncUnifiedRisk();saveDraft();
    if(plan.some(s=>s.batch!==2&&s.schoolId))await generateUnifiedPlan();
  }));
  $('#undoPlan')?.addEventListener('click',async()=>{if(!undoSnapshot)return;const previous=undoSnapshot;undoSnapshot=null;setProfile(previous.profile);plan=structuredClone(previous.plan);renderBatchForms();await refreshBatchOptions();saveDraft({saveEmptyEdit:true});$('#undoPlan').disabled=true;toast('已恢复调整前的方案，请重新分析。');});
  $('#saveAsPlan')?.addEventListener('click',()=>{try{savePlan(getProfile(),plan,{name:$('#planName').value.trim()||'方案副本',forceNew:true});toast('已另存一份方案，原方案保留。');}catch{toast('保存失败，请导出匿名方案备份。');}});
  $('#saveNamedPlan')?.addEventListener('click',()=>{saveDraft({keepResult:true});toast($('#saveStatus')?.textContent || '方案已保存到当前浏览器。');});
  const dirSim = $('#realisticSimDirection');
  if (dirSim) dirSim.addEventListener('change', async () => {
    setRealisticSim(dirSim.checked);
    if (directionDraft) await generateDirection();
    toast(dirSim.checked ? '波动压力测试已开启，结果已按额外不确定性重新计算。' : '已恢复标准历史情景模拟。');
  });
  $('#landingDirection')?.addEventListener('click', () => setWorkspaceMode('direction', true));
  $('#landingTarget')?.addEventListener('click', () => setWorkspaceMode('target', true));
  $('#landingVerify')?.addEventListener('click', () => setWorkspaceMode('verify', true));
  const homeLink = $('#homeLink'); if (homeLink) homeLink.addEventListener('click', (e) => { e.preventDefault(); setWorkspaceMode('home'); });
  // 首页保留同页回到首屏；独立子页面必须遵循真实链接返回助手首页。
  const homeReturn = $('#homeReturn');
  if (homeReturn && $('#landing')) homeReturn.addEventListener('click', (e) => { e.preventDefault(); setWorkspaceMode('home'); });
  $('#directionForm')?.addEventListener('submit', generateDirection);
  $('#directionForm')?.addEventListener('change',event=>{
    if(!event.target.closest('.region-picker')&&!['directionRegionPreference','directionHouseholdDistrict'].includes(event.target.id))return;
    directionDraft=null;directionAnalysis=null;directionScore=null;$('#directionResult').hidden=true;
    try{updateWorkspace(s=>{s.profile=getDirectionProfile();});}catch{toast('区域偏好保存失败，请检查浏览器存储。');}
  });
  $('#adoptDirection')?.addEventListener('click', adoptDirection);
  document.querySelectorAll('[data-direction-risk]').forEach((button) => button.addEventListener('click', () => switchDirectionRisk(button.dataset.directionRisk)));
  $('#targetForm')?.addEventListener('submit', analyzeTarget);
  $('#targetForm')?.addEventListener('change',event=>{
    if(!event.target.closest('.region-picker')&&!['targetRegionPreference','targetHouseholdDistrict'].includes(event.target.id))return;
    targetDraft=null;targetDraftProfile=null;targetResultData=null;$('#targetResult').hidden=true;
    try{updateWorkspace(s=>{s.profile=getTargetProfile();});}catch{toast('区域偏好保存失败，请检查浏览器存储。');}
  });
  $('#adoptTarget')?.addEventListener('click', adoptTarget);
  $('#improvementList')?.addEventListener('click', (event) => {
    if(event.target.closest('[data-check-wish]')){
      if(!window.ZhongkaoAccess?.guard())return;
      const box=$('#wishReport');
      return navigateTo(box && !box.hidden?box:$('#volunteerForm'));
    }
    const button = event.target.closest('[data-auto-improve]');
    if (!button) return;
    autoImprovePlan(button.dataset.autoImprove);
  });
  $('#outcomeList')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-school-detail]');
    if (button) openSchoolDetail(button.dataset.schoolDetail, button.dataset.slotKey);
  });
  $('#closeSchoolDetail')?.addEventListener('click', () => $('#schoolDetailDialog')?.close());
  $('#schoolDetailContent')?.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-school-detail]')) $('#schoolDetailDialog')?.close();
    const locate = event.target.closest('[data-locate-slot]');
    if (locate) locateVolunteerSlot(locate.dataset.locateSlot);
  });
  ['targetCandidateType', 'targetAdmissionDistrict', 'targetHouseholdDistrict'].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener('change', refreshTargetSchoolList); });
  $('#targetSchoolName')?.addEventListener('input', () => { renderTargetOptions(); $('#targetResult').hidden = true; targetDraft = null; targetResultData = null; });
  $('#targetCurrentScore')?.addEventListener('input', () => { $('#targetResult').hidden = true; targetDraft = null; targetResultData = null; });
  $('#resumeForecast')?.addEventListener('click',()=>{
    $('#mode').value='forecast';
    $('#mode').dispatchEvent(new Event('change',{bubbles:true}));
    const active=document.body.dataset.entryMode;
    if(active==='target'||active==='intent')document.querySelector('[data-start-mode="'+active+'"]')?.click();
    else navigateTo($('#profile'));
  });
  let forecastCenter=$('#mode')?.value==='forecast'?$('#score')?.value:'',replayScore=$('#mode')?.value==='replay'?$('#score')?.value:'';
  $('#mode')?.addEventListener('change', async () => {
    if($('#mode').value==='replay'){
      forecastCenter=$('#score').value;$('#score').value=replayScore;
    }else{
      replayScore=$('#score').value;$('#score').value=forecastCenter;
    }
    renderTargetYears();syncQuotaInterface();await refreshBatchOptions();saveDraft();
  });
  $('#profileForm')?.addEventListener('change', async (event) => {
    if (event.target.id === 'targetYear') { renderTargetYears();syncDistrictRule(); }
    if(['admissionDistrict','schoolDistrict','crossDistrict','householdDistrict','candidateType'].includes(event.target.id))syncDistrictRule(event.target.id);
    if(['candidateType','admissionDistrict'].includes(event.target.id)){
      const hadQuota=$('#quotaEligible').checked;
      syncQuotaInterface();
      if(hadQuota && !$('#quotaEligible').checked){
        renderBatchForms();
        toast('随迁子女按学籍区核查，已关闭名额分配。');
      }
    }
    latestScore = null;
    latestAnalysis = null;
    if(event.target.id==='sourceSchoolId'){
      const entry=dataset.sourceSchools.find(s=>s.id===event.target.value)?.quotaHistory?.[Math.min(Number($('#targetYear').value),latestAdmissionYear(dataset.manifest))];
      if(entry?.district && $('#schoolDistrict').value!==entry.district) {
        $('#schoolDistrict').value=entry.district;
        syncDistrictRule('schoolDistrict');
        toast('已按所选初中更新学籍区为'+entry.district+'，请核对升学区。');
      }
      if(plan.some(s=>s.batch===2 && s.schoolId)){
        plan.filter(s=>s.batch===2).forEach(clearSchoolAssignment);
        renderBatchForms();
        toast('初中已变更，第二批志愿需按新学校的名额重新选择。');
      }
    }
    if (event.target.id === 'quotaEligible') {
      syncQuotaInterface({ clearWhenDisabled: true });
      renderBatchForms();
      toast(event.target.checked ? '第二批已启用，请选择所在初中。' : '已取消第二批，并清空第二批志愿。');
    }
    if (['targetYear', 'candidateType', 'sourceSchoolId', 'admissionDistrict', 'householdDistrict', 'schoolDistrict', 'crossDistrict', 'quotaEligible', 'excludedSchools'].includes(event.target.id)) await refreshBatchOptions();
    if (event.target.id === 'realisticSim') {
      setRealisticSim(event.target.checked);
      toast(event.target.checked ? '波动压力测试已开启，将重新计算临界学校机会。' : '已恢复标准历史情景模拟。');
    }
    // Changing conditions must never skip the family's review at step 2.
    updateSlotMeta();
    updateCoach();
    saveDraft({clearActiveQuota:['sourceSchoolId','quotaEligible','candidateType'].includes(event.target.id)});
    if($('#generateUnified')){syncUnifiedRisk();if($('#targetResult')){$('#targetResult').hidden=true;targetResultData=null;refreshTargetSchoolList();}}
  });
  $('#profileForm')?.addEventListener('input', (event) => {
    if($('#generateUnified')&&['scoreLow','scoreHigh'].includes(event.target.id))
      $('#score').value=$('#scoreLow').value!==''&&$('#scoreHigh').value!==''?Math.round((Number($('#scoreLow').value)+Number($('#scoreHigh').value))/2):'';
    if(event.target.matches('select,input[type=checkbox]'))return;
    latestScore = null; latestAnalysis = null; updateSlotMeta(); updateCoach(); saveDraft();
    if($('#targetResult')){$('#targetResult').hidden=true;targetResultData=null;}
  });
  ['schoolSearch', 'schoolBatch', 'schoolOwnership', 'schoolScope'].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener(id === 'schoolSearch' ? 'input' : 'change', renderSchoolTable); });
  $('#analyzePlan')?.addEventListener('click', analyze);
  // 顶部“分析当前方案”入口已移除（功能由 landing 进入求证版 + 内部分析按钮承担）
  $('#coachAnalyze')?.addEventListener('click', analyze);
  $('#viewPlan')?.addEventListener('click', toggleSelectedPreview);
  $('#clearPlan')?.addEventListener('click', () => { if(!confirm('清空当前志愿？可使用“撤销上次调整”恢复。'))return;rememberPlan();plan = makePlan(); wishSchoolId=''; renderBatchForms(); refreshBatchOptions(); saveDraft(); toast('志愿表已清空。'); });
  $('#loadSample')?.addEventListener('click', loadSample);
  $('#restoreDraft')?.addEventListener('click', restoreDraft);
  $('#exportPlan')?.addEventListener('click', exportPlan);
  $('#printPlan')?.addEventListener('click', () => window.print());
  $('#importPlan')?.addEventListener('click', () => $('#importFile').click());
  $('#importFile')?.addEventListener('change', async (event) => {
    try { if (event.target.files[0]) await importPlanFile(event.target.files[0]); }
    catch (error) { toast(`导入失败：${error.message}`); }
    event.target.value = '';
  });
  const showSourcesBtn = $('#showSources');
  if (showSourcesBtn) showSourcesBtn.addEventListener('click', () => { renderSources(); $('#sourceDialog').showModal(); });
  $('#closeSources')?.addEventListener('click', () => $('#sourceDialog').close());
  $('#guideStart')?.addEventListener('click', () => {
    let target = document.querySelector($('#guideStart').dataset.nextTarget || '#profile');
    if (!target || target.hidden) target = $('#volunteerForm');
    navigateTo(target);
    if (target.id === 'profile') $('#score').focus({ preventScroll: true });
  });
  document.querySelectorAll('[data-guide-target]').forEach((button) => button.addEventListener('click', () => {
    let target = document.querySelector(button.dataset.guideTarget);
    if (button.dataset.guideTarget === '#analysis' && target.hidden) {
      target = $('#volunteerForm');
      toast('先填写至少一个志愿并点击分析，系统才会生成机会和建议。');
    }
    navigateTo(target);
  }));
  document.addEventListener('zk-workflow-navigate', event => setWorkflowStep(event.detail?.step));
}

async function init() {
  try {
    await prepareUnifiedWorkspace();
    plan = makePlan();
    await loadCoreData();
    setupSelectors();
    const query=new URLSearchParams(location.search);
    let shared=readWorkspace();
    const explicitResume=query.get('plan')||query.get('resume')==='1'||['direction','target'].includes(query.get('draft'));
    if(query.get('new')==='1'||($('#verifyWorkspace')&&!explicitResume)) {updateWorkspace(s=>s.activePlanId=null);shared=readWorkspace();}
    if(query.get('plan')) {activatePlan(query.get('plan')); shared=readWorkspace();}
    if(shared.profile) {
      if($('#profileForm'))setProfile({...shared.profile,wishSchoolId:explicitResume?shared.profile.wishSchoolId:'',acceptedSchoolIds:explicitResume?shared.profile.acceptedSchoolIds:[],rejectedSchoolIds:explicitResume?shared.profile.rejectedSchoolIds:[]});
      const map={directionLow:'scoreLow',directionHigh:'scoreHigh',directionCandidateType:'candidateType',directionDistrict:'admissionDistrict',directionHouseholdDistrict:'householdDistrict',directionRisk:'riskPreference',directionOwnership:'ownershipPreference',targetCandidateType:'candidateType',targetAdmissionDistrict:'admissionDistrict',targetHouseholdDistrict:'householdDistrict',targetCurrentScore:'score'};
      Object.entries(map).forEach(([id,key])=>{if($('#'+id)&&shared.profile[key]!=null)$('#'+id).value=shared.profile[key];});
      ['direction','target'].forEach(prefix=>applyRegionControls(prefix,shared.profile));
    }
    if($('#planName'))$('#planName').value=shared.plans.find(p=>p.id===shared.activePlanId)?.name||'我的志愿方案';
    if(query.get('school')&&$('#targetSchoolName')) {const s=dataset.schools.find(s=>s.id===query.get('school'));if(s)$('#targetSchoolName').value=s.name;}
    if(query.get('targetSchool')&&$('#targetSchoolName')){const school=dataset.schools.find(s=>s.id===query.get('targetSchool'));if(school){$('#targetSchoolName').value=school.name;$('#targetPlanning').open=true;}}
    syncQuotaInterface();
    prepareDraftRestore();
    bindEvents();
    if (window.ZhongkaoAccess) {
      const syncLock = (s) => document.body.classList.toggle('is-locked', !s.entitled);
      window.ZhongkaoAccess.onChange(syncLock);
      syncLock(window.ZhongkaoAccess.getState());
    }
    // 重构为独立页面：每个页面只含自己的功能区块，HTML 已默认显示，无需整页切换显隐。
    // 仅求证版页面需要初始化志愿表与学校表（依赖 verifyWorkspace 内元素）。
    const isVerify = !!document.getElementById('verifyWorkspace');
    if (isVerify) {
      renderBatchForms();
      const transferSource = new URLSearchParams(window.location.search).get('draft');
      // 从方向版或目标学校版进入时自动恢复刚生成的草案；普通访问仍由家长决定是否恢复旧草稿。
      if (pendingDraft && (['direction', 'target'].includes(transferSource) || query.get('plan') || query.get('resume')==='1')) {
        setWorkspaceMode('verify');
        await restoreDraft();
      } else {
        setWorkspaceMode(pendingDraft ? 'verify' : 'home');
      }
    } else {
      // 首页及其他独立页：pendingDraft 只服务于求证版，首页必须始终显示三大模块入口，
      // 不能因 localStorage 残留草稿而把 #landing 隐藏（否则会只剩扩展查询工具/功能概览）。
      setWorkspaceMode('home');
    }
    // 同页锚点深链（如 /verify/#volunteerForm）：元素已显示则平滑滚动到位
    const deepHash = location.hash;
    if (deepHash && deepHash !== '#main') {
      const deepId = deepHash.slice(1);
      const targetEl = document.getElementById(deepId);
      if (targetEl && !targetEl.hidden) {
        setTimeout(() => window.ZhongkaoNavigation?.scrollTo(targetEl), 60);
      }
    }
    if (isVerify) await refreshBatchOptions();
    if(isVerify)syncUnifiedRisk();
    if(isVerify && query.get('school')) {
      const s=dataset.schools.find(s=>s.id===query.get('school'));
      const slot=plan.find(r=>r.batch===Number(query.get('batch'))&&r.position===Number(query.get('position')));
      if(s&&rejectedSchoolIds.includes(s.id))toast('这份方案已排除此校区，请在第 2 步先恢复推荐。');
      else if(s&&slot&&!plan.some(r=>r.batch===slot.batch && r.schoolId===s.id)) {
        if(!slot.schoolId||confirm(`用“${s.name}”替换第${slot.batch}批第${slot.position}志愿“${slot.schoolName}”？`)) {rememberPlan();clearSchoolAssignment(slot);Object.assign(slot,{schoolId:s.id,schoolName:s.name,chosenByFamily:true},schoolPreferences(s.id));await refreshBatchOptions();saveDraft();toast('学校已放入指定位置，请检查资格和连续志愿。');}
      } else if(s)toast('该校已在方案中，或志愿位置无效。');
    }
    if(isVerify && (query.get('resume')==='1'||query.get('plan'))) {
      try{const cached=JSON.parse(sessionStorage.getItem('zk-analysis-cache')||'null');
        if(cached&&cached.score?.checkedBackups&&cached.version===dataset.manifest.version&&(cached.analysis.mode==='replay'||cached.analysis.modelVersion===MODEL_VERSION)&&cached.realistic===useRealisticSim&&JSON.stringify(cached.profile)===JSON.stringify(getProfile())&&JSON.stringify(cached.plan)===JSON.stringify(plan)) {
          latestAnalysis=cached.analysis;latestScore=cached.score;renderAnalysis(getProfile(),latestAnalysis,latestScore);$('#analysis').hidden=false;$('#analysis').dataset.stale='false';updateCoach();updateSlotMeta();
          if(location.hash==='#analysis')navigateTo($('#analysis'));
        }
      }catch{}
    }
    if(isVerify && (query.get('fromQuota')==='1'||query.get('quotaEdit')==='1')){
      const panel=$('#quotaEligible')?.closest('details');
      if(panel&&!panel.hidden)panel.open=true;
      if(query.get('quotaEdit')==='1')$('#advancedProfile').open=true;
      const text=query.get('fromQuota')==='1'?'已带入第二批。请先核对估分、户籍区和学籍区，再生成第三、四批志愿。':'先核对学籍区、是否跨区及考生类别，确认后返回第二批。';
      const note=document.createElement('p');note.className='notice';note.textContent=text;
      $('#profileForm').prepend(note);
      if(query.get('quotaEdit')==='1')note.append(Object.assign(document.createElement('a'),{href:'/quota/',textContent:' 返回第二批 →'}));
    }
    if(isVerify){
      renderPlanPreview(getProfile(),plan);
      const requestedStep=query.get('step');
      if(requestedStep==='analysis'&&latestScore)navigateTo($('#analysis'));
      else if(['analysis','plan'].includes(requestedStep)&&plan.some(r=>r.schoolId))navigateTo($('#volunteerForm'));
    }
    // 兜底：确保付费闸门打码已应用（access-gate 解析完成后会再触发，这里保证初次渲染即生效）
    window.ZhongkaoAccess?.applyContentGating?.();
    if(isVerify){installIntentPlanner({dataset,getProfile,generate:generateIntentPlan});document.body.dataset.uiReady='true';$('#generateUnified').disabled=false;document.querySelectorAll('[data-unified-risk]').forEach(b=>b.disabled=false);}
  } catch (error) {
    console.error(error);
    $('#main').insertAdjacentHTML('afterbegin', `<div class="error-box">官方数据加载失败：${error.message}。请稍后刷新重试。</div>`);
    const dataVersionErr = $('#dataVersion');
    if (dataVersionErr) dataVersionErr.textContent = '数据加载失败';
  }
}

window.setWorkspaceMode = setWorkspaceMode;

init();
