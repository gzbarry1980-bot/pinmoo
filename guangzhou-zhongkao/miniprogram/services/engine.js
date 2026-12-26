const {compileDistribution,convertScore,outsideBands,estimatePercentile,estimateScore}=(()=>{
// Linear estimates within published score bands, not observed one-point ranks.
function rows(bands){return (bands||[]).filter(r=>Number.isFinite(r.score)&&Number.isFinite(r.cumulativeRatio)).sort((a,b)=>b.score-a.score);}
function percentileFrom(score,ordered){
 if(!ordered.length||!Number.isFinite(score))return null;
 if(score>=ordered[0].score)return ordered[0].cumulativeRatio;
 for(let i=1;i<ordered.length;i++){const upper=ordered[i-1],lower=ordered[i];if(score>=lower.score){const fraction=(upper.score-score)/(upper.score-lower.score);return upper.cumulativeRatio+fraction*(lower.cumulativeRatio-upper.cumulativeRatio);}}
 return ordered.at(-1).cumulativeRatio;
}
function scoreFrom(percentile,ordered){
 if(!ordered.length||!Number.isFinite(percentile))return null;
 if(percentile<=ordered[0].cumulativeRatio)return ordered[0].score;
 for(let i=1;i<ordered.length;i++){const upper=ordered[i-1],lower=ordered[i];if(percentile<=lower.cumulativeRatio){const span=lower.cumulativeRatio-upper.cumulativeRatio;if(span<=0)return lower.score;return upper.score-(percentile-upper.cumulativeRatio)/span*(upper.score-lower.score);}}
 return ordered.at(-1).score;
}

function compileDistribution(bands) {
 const ordered=rows(bands);
 return {min:ordered.at(-1)?.score,max:ordered[0]?.score,
   firstRatio:ordered[0]?.cumulativeRatio,lastRatio:ordered.at(-1)?.cumulativeRatio,
   percentile:score=>percentileFrom(score,ordered),
   score:percentile=>scoreFrom(percentile,ordered)};
}
// Outside published bands, join the converted boundary to the exam's
// endpoint. This is a continuity assumption, never a claim about actual rank.
function convertScore(raw,from,to) {
 if(!Number.isFinite(raw)||!Number.isFinite(from?.min)||!Number.isFinite(to?.min))return null;
 if(from===to)return raw;
 if(raw<from.min && from.min>0)return raw/from.min*to.score(from.lastRatio);
 if(raw>from.max && from.max<810){
   const edge=to.score(from.firstRatio);
   return edge+(raw-from.max)/(810-from.max)*(810-edge);
 }
 return to.score(from.percentile(raw));
}
function outsideBands(raw,from,to) {
 if(!Number.isFinite(raw)||!Number.isFinite(from?.min)||!Number.isFinite(to?.min))return true;
 if(raw<from.min||raw>from.max)return true;
 const ratio=from.percentile(raw);
 return ratio<to.firstRatio || ratio>to.lastRatio;
}
function estimatePercentile(score,bands){return percentileFrom(score,rows(bands));}
function estimateScore(percentile,bands){return scoreFrom(percentile,rows(bands));}

return {compileDistribution,convertScore,outsideBands,estimatePercentile,estimateScore};
})();

const {POLICY_REVIEW_VERSION,MODEL_VERSION,POLICY_SOURCES,REFORM_2027,latestAdmissionYear,defaultForecastYear,analysisIsCurrent,latestScoreDistributionYear,policyContext,applyPolicyContext}=(()=>{
// Policy publication, annual admissions rules and observed score data have separate years.
const POLICY_REVIEW_VERSION = '20261226-policy';
const MODEL_VERSION = '2.10';
const POLICY_SOURCES = {
  reform: 'https://jyj.gz.gov.cn/gkmlpt/content/10/10296/post_10296980.html',
  explanation: 'https://jyj.gz.gov.cn/yw/jyyw/content/post_10298181.html',
  guide2026: 'https://gzzk.gz.gov.cn/attachment/8/8027/8027351/10816553.pdf'
};
const REFORM_2027 = Object.freeze({
  firstYear: 2027, lastYear: 2029, publishedAt: '2025-06-05', totalScore: 810,
  subjectScores: { '语文': 140, '数学': 150, '英语': 140, '体育与健康': 70, '道德与法治': 70, '历史': 70, '物理': 100, '化学': 70 },
  migrantPlanRatio: [0.08, 0.20],
  sharedAdmissionDistricts: ['越秀区', '海珠区', '荔湾区'],
  referenceGrades: { demonstration: 'C', other: 'D', appliesTo: ['自主招生', '名额分配'] },
  talentWithinAutonomous: true, sourceURL: POLICY_SOURCES.reform,
  reviewedAt: '2026-12-26', annualDetailsStatus: 'not_reviewed'
});
const validYear = value => Number.isInteger(Number(value)) && Number(value) >= 2000 ? Number(value) : null;
function latestAdmissionYear(manifest = {}) {
  return validYear(manifest.latestAdmissionYear)
    || Math.max(0, ...(manifest.years || []).map(validYear).filter(Boolean))
    || validYear(manifest.latestPolicyYear) || 2026;
}
function defaultForecastYear(manifest = {}) {
  return validYear(manifest.defaultForecastYear) || latestAdmissionYear(manifest) + 1;
}
function analysisIsCurrent(result, manifest = {}) {
  return Boolean(result && result.dataVersion === manifest.version && [MODEL_VERSION, 'replay'].includes(result.modelVersion));
}
function latestScoreDistributionYear(dataset) {
  const years = [...new Set((dataset.bands || []).map(row => validYear(row.year)).filter(Boolean))];
  const explicit = validYear(dataset.manifest?.latestScoreDistributionYear);
  return explicit && years.includes(explicit) ? explicit : Math.max(0, ...years) || latestAdmissionYear(dataset.manifest);
}
function policyContext(profile, manifest = {}) {
  const targetYear = validYear(profile.targetYear) || defaultForecastYear(manifest);
  const referenceDataYear = latestAdmissionYear(manifest);
  const reform = targetYear >= 2027 && targetYear <= 2029;
  const unknownCycle = targetYear > 2029;
  const historical = profile.mode === 'replay';
  return {
    version: POLICY_REVIEW_VERSION, targetYear, referenceDataYear,
    frameworkYear: reform ? 2027 : unknownCycle ? null : targetYear,
    annualRulesYear: historical ? targetYear : validYear(manifest.latestAnnualRulesYear) || 2026,
    annualDetailsStatus: historical ? 'historical' : targetYear <= (validYear(manifest.latestAnnualRulesYear) || 2026) ? 'reviewed' : 'not_reviewed',
    structuralChange: !historical && targetYear >= 2027 && referenceDataYear < 2027,
    sourceURL: reform ? POLICY_SOURCES.reform : targetYear === 2026 ? POLICY_SOURCES.guide2026 : null,
    notice: historical ? `${targetYear}年历史复盘，按当年已收录规则和录取结果核对。`
      : reform ? `${targetYear}年：已收录2027—2029改革政策；年度招生细则与计划待核对。录取数据截至${referenceDataYear}年。`
      : unknownCycle ? `${targetYear}年政策尚未收录，当前只能按已有规则和截至${referenceDataYear}年的数据作参考。`
      : `${targetYear}年模拟，录取参考截至${referenceDataYear}年；请核对当年招生细则。`
  };
}
function applyPolicyContext(analysis, profile, dataset) {
  const context = policyContext(profile, dataset.manifest);
  const note = '2027起科目分值调整；当前用2026及以前成绩分布作参考，机会尚未经新政策录取结果校准';
  return {
    ...analysis, modelVersion: MODEL_VERSION,
    policyContext: { ...context, scoreDistributionYear: latestScoreDistributionYear(dataset), uncertaintyNote: context.structuralChange ? note : null },
    slotResults: (analysis.slotResults || []).map(row => context.structuralChange && row.state === 'forecast'
      ? { ...row, confidence: '低', policyUncertainty: true, interval: row.interval ? [Math.max(5,row.interval[0]-5), Math.min(95,row.interval[1]+5)] : row.interval }
      : row)
  };
}

return {POLICY_REVIEW_VERSION,MODEL_VERSION,POLICY_SOURCES,REFORM_2027,latestAdmissionYear,defaultForecastYear,analysisIsCurrent,latestScoreDistributionYear,policyContext,applyPolicyContext};
})();

const {excludedProgram,previousProgramNames,comparableRecords}=(()=>{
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
function excludedProgram(name,term){
  return !!name&&!!term&&(name.includes(term)||previousProgramNames(name).some(old=>old.includes(term)));
}
function previousProgramNames(name) {
  return pastByName.get(name) || empty;
}

// Both the admission code and the printed programme must refer to the current
// target. A saved plan can supply its own name, so never use its label as an ID.
function comparableRecords(records,record) {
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

return {excludedProgram,previousProgramNames,comparableRecords};
})();
const YEAR_WEIGHTS = { 2021: 0.05, 2022: 0.08, 2023: 0.12, 2024: 0.2, 2025: 0.25, 2026: 0.3 };
const BATCH_LIMITS = { 2: 3, 3: 6, 4: 6 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function triangular(random, min, mode, max) {
  if (max <= min) return min;
  const u = random();
  const split = (mode - min) / (max - min);
  if (u < split) return min + Math.sqrt(u * (max - min) * (mode - min));
  return max - Math.sqrt((1 - u) * (max - min) * (max - mode));
}

function weightedYear(random, availableYears) {
  const weights = availableYears.map((year) => YEAR_WEIGHTS[year] || 0.01);
  const total = weights.reduce((sum, value) => sum + value, 0);
  let point = random() * total;
  for (let index = 0; index < availableYears.length; index += 1) {
    point -= weights[index];
    if (point <= 0) return availableYears[index];
  }
  return availableYears.at(-1);
}

function scenarioYearsForPlan(dataset, records, slots) {
  const batches = [...new Set(slots.map((slot) => slot.batch))];
  // The feeder shard contains just one junior school. Missing a pair/year in
  // that shard does not mean the city's whole second batch is unavailable.
  // Only use city coverage to choose the draw years; never invent a cutoff.
  const supported = dataset.manifest.years.filter(year => dataset.lines[year] && batches.every(batch =>
    (batch===2 && dataset.manifest.coverage?.[year]?.batch2>0) ||
    records.some(row=>row.year===year && row.batch===batch)));
  const complete = supported.filter(year=>dataset.bands.some(row=>row.year===year));
  return complete.length ? complete : supported;
}

function gradientIndex(score, line) {
  if (!line) return 99;
  for (let index = 0; index < line.gradients.length; index += 1) {
    if (score >= line.gradients[index]) return index + 1;
  }
  if (score >= line.publicMinimum) return line.gradients.length + 1;
  if (line.privateMinimum < line.publicMinimum) {
    // 2026: public floor 492, followed by separate 452 and 412 private tiers.
    return line.gradients.length + 1 + Math.ceil((line.publicMinimum - Math.max(score,line.privateMinimum)) / 40)
      + Number(score < line.privateMinimum);
  }
  return line.gradients.length + 2;
}

const sharedRegion = ['越秀区','荔湾区','海珠区','老三区'];
function sameAdmissionRegion(a,b) {
  return Boolean(a && b && (a===b || sharedRegion.includes(a) && sharedRegion.includes(b)));
}

function scopeEligible(profile, record) {
  if (!record) return false;
  if (record.batch===2 || record.scope==='送生初中') return true;
  if(profile.candidateType==='仅民办' && record.ownership!=='民办')return false;
  const migrant = profile.candidateType==='随迁子女'||profile.candidateType==='仅民办';
  const district = migrant ? profile.schoolDistrict || profile.admissionDistrict : profile.admissionDistrict || profile.schoolDistrict;
  const scope=migrant&&record.migrantScope || record.scope;
  if (scope!=='全市' && scope && !sameAdmissionRegion(scope,district)) return false;
  if (!record.localDistrict || record.unifiedThreshold) return true;
  if (!district) return false;
  const local = sameAdmissionRegion(record.localDistrict,district);
  if (migrant) return local;
  return local ? record.candidateType!=='外区生' : record.candidateType==='外区生';
}

function candidateTypeFor(profile, record) {
  if (profile.candidateType === '户籍生') {
    if (record?.candidateType === '外区生') return '外区生';
    return '户籍生';
  }
  return '随迁子女';
}

function recordFor(records, profile, slot, year) {
  const possible = records.filter((row) => row.year === year && row.batch === slot.batch && row.schoolId === slot.schoolId);
  return selectRecord(possible, profile, slot);
}

function selectRecord(possible, profile, slot) {
  if (slot.batch === 2) {
    return possible.find((row) => row.sourceSchoolId === profile.sourceSchoolId && Number.isFinite(row.cutoffScore)) || null;
  }
  const preferredType = ['随迁子女','仅民办'].includes(profile.candidateType) ? '随迁子女' : '户籍生';
  return possible.find((row) => (row.unifiedThreshold || row.candidateType === preferredType) && scopeEligible(profile, row))
    || (preferredType==='户籍生' && possible.find(row=>row.candidateType==='外区生' && scopeEligible(profile,row)))
    || null;
}

function eligibleRecords(rows,profile) {
  const groups = new Map();
  for (const row of rows) {
    const key = [row.year,row.batch,row.schoolId].join('|');
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  return [...groups.values()].map(group=>selectRecord(group,profile,group[0])).filter(Boolean);
}

function recordLabel(record) {
  return record?.unifiedThreshold ? '统一录取线' : record?.localDistrict && record.candidateType==='户籍生' ? '本区户籍生' : record?.candidateType || '待核对';
}

function buildSimulationIndex(records, slots, years) {
  const selected = new Set(slots.map((slot) => `${slot.batch}|${slot.schoolId}`));
  const allowedYears = new Set(years);
  const byYearBatchSchool = new Map();
  const byBatchSchool = new Map();
  const yearsBySlot = new Map(slots.map((slot) => [slot.key, new Set()]));
  const slotKeyBySchool = new Map(slots.map((slot) => [`${slot.batch}|${slot.schoolId}`, slot.key]));

  for (const row of records) {
    const schoolKey = `${row.batch}|${row.schoolId}`;
    if (!allowedYears.has(row.year) || !selected.has(schoolKey)) continue;
    const key = `${row.year}|${schoolKey}`;
    if (!byYearBatchSchool.has(key)) byYearBatchSchool.set(key, []);
    byYearBatchSchool.get(key).push(row);
    if (!byBatchSchool.has(schoolKey)) byBatchSchool.set(schoolKey, []);
    byBatchSchool.get(schoolKey).push(row);
    yearsBySlot.get(slotKeyBySchool.get(schoolKey))?.add(row.year);
  }

  // Only enrich historical context for a known latest programme. Keep replay,
  // current-year eligibility and programme IDs separate.
  for(const [key,rows] of byBatchSchool){
    const latest=rows.reduce((a,b)=>a.year>=b.year?a:b);
    if(latest.batch===2||!previousProgramNames(latest.schoolName).length)continue;
    for(const old of comparableRecords(records,latest)){
      if(!old.formerId||!allowedYears.has(old.year))continue;
      const annual=old.year+'|'+key;
      if(!byYearBatchSchool.has(annual))byYearBatchSchool.set(annual,[]);
      byYearBatchSchool.get(annual).push(old);
      rows.push(old);
      yearsBySlot.get(slotKeyBySchool.get(key))?.add(old.year);
    }
  }
  return { byYearBatchSchool, byBatchSchool, yearsBySlot };
}

function indexedRecordFor(index, profile, slot, year) {
  const possible = index.byYearBatchSchool.get(`${year}|${slot.batch}|${slot.schoolId}`) || [];
  return selectRecord(possible, profile, slot);
}

function mappedHistoricalScore(score, sourceYear, targetYear, bandsByYear) {
  if (!Number.isFinite(score) || sourceYear === targetYear) return score;
  return convertScore(score,compileDistribution(bandsByYear.get(sourceYear)),compileDistribution(bandsByYear.get(targetYear))) ?? score;
}

function scenarioRecordFor(index, profile, slot, year, dataset, bandsByYear) {
  const direct = indexedRecordFor(index, profile, slot, year);
  if (direct) return { record: direct, imputed: false };
  // A second-batch feeder's seat lottery can change each year. There is
  // no basis to impute a year with no published result for that exact pair.
  if (slot.batch===2) return {record:null,imputed:false};
  // An explicit restriction or empty external intake isn't a missing document.
  if (index.byYearBatchSchool.has(`${year}|${slot.batch}|${slot.schoolId}`)) return {record:null,imputed:false};
  const schoolRows = index.byBatchSchool.get(`${slot.batch}|${slot.schoolId}`) || [];
  const rowsByYear = new Map();
  schoolRows.forEach((row) => {
    if (!rowsByYear.has(row.year)) rowsByYear.set(row.year, []);
    rowsByYear.get(row.year).push(row);
  });
  const alternatives = [...rowsByYear.entries()]
    .map(([sourceYear, rows]) => ({ sourceYear, record: selectRecord(rows, profile, slot) }))
    .filter((item) => item.record)
    .sort((a, b) => Math.abs(a.sourceYear - year) - Math.abs(b.sourceYear - year) || b.sourceYear - a.sourceYear);
  const source = alternatives[0];
  if (!source) return { record: null, imputed: false };
  // Equal-rank conversion cannot override the receiving year's statutory
  // minimum. This matters when projecting a 2026 private-school line back
  // into a year in which the public and private minimums were the same.
  const mapped = mappedHistoricalScore(source.record.cutoffScore, source.sourceYear, year, bandsByYear);
  const line=dataset.lines[year];
  const floor = source.record.ownership==='公办'?line.publicMinimum:line.privateMinimum??line.publicMinimum;
  const cutoffScore = Math.max(mapped,Number.isFinite(floor)?floor:0);
  const last = mappedHistoricalScore(source.record.lastCandidateScore, source.sourceYear, year, bandsByYear);
  const lastCandidateScore = Number.isFinite(last)?Math.max(cutoffScore,last):null;
  return {
    imputed: true,
    record: {
      ...source.record,
      year,
      cutoffScore,
      imputedFloorApplied:cutoffScore>mapped,
      cutoffTieRank: null,
      lastCandidateScore,
      lastCandidateTieRank: null,
      gradientIndex: gradientIndex(cutoffScore, dataset.lines[year]),
      imputedFromYear: source.sourceYear
    }
  };
}

function historicalEvidenceFor(index, profile, slot, availableYears, bandsByYear, latestYear) {
  const rows = availableYears
    .map((year) => indexedRecordFor(index, profile, slot, year))
    .filter(Boolean)
    .sort((a, b) => a.year - b.year);
  const mappedCutoffs = rows
    .map((row) => mappedHistoricalScore(row.cutoffScore, row.year, latestYear, bandsByYear))
    .filter(Number.isFinite);
  const cutoffRange = mappedCutoffs.length
    ? [Math.min(...mappedCutoffs), Math.max(...mappedCutoffs)]
    : null;
  const volunteerRows = rows.filter((row) => Number.isFinite(row.lastVolunteerNo));
  const volunteerReachRate = volunteerRows.length
    ? Math.round((volunteerRows.filter((row) => row.lastVolunteerNo >= slot.position).length / volunteerRows.length) * 100)
    : null;
  const firstChoiceOnlyRate = volunteerRows.length
    ? Math.round((volunteerRows.filter((row) => row.lastVolunteerNo === 1).length / volunteerRows.length) * 100)
    : null;
  return {
    directYears: rows.map((row) => row.year),
    previousNames: rows.filter(r=>r.formerId).map(r=>({year:r.year,name:r.schoolName,schoolId:r.formerId,sourceId:r.sourceId})),
    cutoffRange,
    cutoffSpan: cutoffRange ? cutoffRange[1] - cutoffRange[0] : null,
    volunteerReachRate,
    firstChoiceOnlyRate
  };
}

function evaluateRecord(profile, slot, record, candidateScore, lines, tieRank = null) {
  if (!record || !Number.isFinite(record.cutoffScore)) return { state: 'no-data', reason: '该年度和考生口径暂无可核验记录' };
  if (!scopeEligible(profile, record)) return { state: 'ineligible', reason: `招生范围为${record.scope}` };
  if (slot.batch === 2 && (!profile.quotaEligible || profile.candidateType !== '户籍生')) {
    return { state: 'ineligible', reason: '第二批名额分配仅适用于符合资格的户籍生' };
  }
  const line = lines[record.year];
  const candidateGradient = gradientIndex(candidateScore, line);
  const schoolGradient = line ? gradientIndex(record.cutoffScore, line) : record.gradientIndex;
  if (candidateScore < record.cutoffScore) return { state: 'fail', reason: `低于当年最低分${record.cutoffScore}分`, record };
  if (candidateGradient > schoolGradient) return { state: 'fail', reason: `考生位于第${candidateGradient}梯度，学校在第${schoolGradient}梯度完成计划`, record };
  if (candidateGradient < schoolGradient) return { state: 'pass', reason: '受高梯度优先保护', record };
  if (!record.lastVolunteerNo) return { state: 'uncertain', reason: '缺少末位考生志愿序号，无法按同梯度志愿优先规则判断', record };
  if (slot.position > record.lastVolunteerNo) {
    return { state: 'fail', reason: `学校在同梯度第${record.lastVolunteerNo}志愿已完成计划`, record };
  }

  const atLastVolunteer = slot.position === record.lastVolunteerNo;
  if (atLastVolunteer && !Number.isFinite(record.lastCandidateScore)) {
    return { state: 'uncertain', reason: `第${record.lastVolunteerNo}志愿缺少末位考生分数，结果不能确定`, record };
  }
  const thresholdScore = atLastVolunteer ? record.lastCandidateScore : record.cutoffScore;
  const thresholdTieRank = atLastVolunteer ? record.lastCandidateTieRank : record.cutoffTieRank;
  const thresholdLabel = atLastVolunteer ? `第${record.lastVolunteerNo}志愿末位考生分数` : '录取最低分';
  if (candidateScore < thresholdScore) {
    return { state: 'fail', reason: `低于${thresholdLabel}${thresholdScore}分`, record };
  }
  if (candidateScore === thresholdScore && record.imputedFromYear && !thresholdTieRank) {
    return {state:'uncertain',reason:'恰好达到折算门槛，缺少该年度同分序号',record};
  }
  if (candidateScore === thresholdScore && thresholdTieRank) {
    if (!tieRank) return { state: 'uncertain', reason: `同为${candidateScore}分，需填写同分序号再判断`, record };
    if (tieRank > thresholdTieRank) return { state: 'fail', reason: `同分序号晚于${thresholdLabel}末位${thresholdTieRank}`, record };
  }
  return { state: 'pass', reason: atLastVolunteer ? '达到末位志愿分数和同分序号要求' : '达到录取最低分和志愿序号要求', record };
}

function qualificationIssue(profile,slot,school,possible=[]) {
  if (profile.notAdmittedFirstBatch===false) return '已被第一批录取，不再参加后续批次投档';
  // Since 2024 ordinary third/fourth batch applications do not use this
  // subject-grade requirement. Replay uses the designation of that edition.
  const year=Number(profile.targetYear || possible[0]?.year);
  const gradeApplies=slot.batch===2||year>0&&year<=2023;
  if(gradeApplies){
    const designation=possible.find(r=>r.designation)?.designation || (year>=2026?school?.schoolDesignation:'');
    if(profile.referenceGrade==='E')return '本批要求四门参考科目均达到 D 级或以上';
    if(profile.referenceGrade==='D' && designation?.includes('示范性'))return '该年度示范性高中本批要求四门参考科目均达到 C 级';
  }
  if (slot.batch===2) {
    if(!profile.quotaEligible || profile.candidateType!=='户籍生') return '第二批需要已确认的名额分配资格';
    if(!profile.sourceSchoolId) return '请先选择分配名额的所在初中';
    return '';
  }
  if(profile.candidateType==='仅民办' && (possible[0]?.ownership||school?.ownership||slot.ownership)!=='民办')return '按当前资格只模拟民办普通高中，不能报公办或其他单列项目';
  if (!possible.length || selectRecord(possible,profile,slot)) return '';
  const row=possible[0];
  if(profile.candidateType==='随迁子女' && row.localDistrict && !sameAdmissionRegion(row.localDistrict,profile.schoolDistrict||profile.admissionDistrict))
    return '随迁子女报区属公办须在学籍招生区域内，该校属'+row.localDistrict;
  if(row.scope && row.scope!=='全市' && !possible.some(r=>scopeEligible(profile,r)))return '该批招生范围为'+row.scope+'，请核对升学区';
  return '';
}

function orderedSlots(plan) {
  return [...plan].filter((slot) => slot.schoolId).sort((a, b) => a.batch - b.batch || a.position - b.position);
}

function replayPlan(profile, plan, dataset) {
  const year = Number(profile.targetYear);
  const records = [...dataset.admissions, ...(dataset.allocations || [])];
  const results = [];
  let admitted = null, unresolved = false, conditional = null;
  for (const slot of orderedSlots(plan)) {
    const record = recordFor(records, profile, slot, year);
    const possible=records.filter(r=>r.year===year&&r.batch===slot.batch&&r.schoolId===slot.schoolId);
    const issue=qualificationIssue(profile,slot,dataset.schools?.find(s=>s.id===slot.schoolId),possible);
    const outcome = admitted || conditional
      ? { state: 'stopped', reason: admitted ? `已在${admitted.batch}批第${admitted.position}志愿录取` : '此前志愿已满足投档条件，后续不再投档' }
      : issue ? {state:'ineligible',reason:issue}
      : evaluateRecord(profile, slot, record, Number(profile.score), dataset.lines, Number(profile.tieRank) || null);
    if(unresolved && outcome.state==='pass') {
      outcome.state='conditional';
      outcome.reason='若前面结果未定的志愿没有录取，才可投档到这里';
    }
    const result = { ...slot, ...outcome };
    results.push(result);
    if (outcome.state === 'pass') admitted = result;
    if (outcome.state === 'conditional') conditional = result;
    if (['uncertain','no-data'].includes(outcome.state)) unresolved=true;
  }
  return { mode: 'replay', slotResults: results, admitted, conditional, unresolved, noneProbability: admitted || conditional ? 0 : unresolved ? null : 100 };
}

function weightedQuantile(rows, point) {
  if (!rows.length) return null;
  const ordered = [...rows].sort((a, b) => a.value - b.value);
  const total = ordered.reduce((sum, row) => sum + (YEAR_WEIGHTS[row.year] || 0.01), 0);
  let cumulative = 0;
  for (const row of ordered) {
    cumulative += (YEAR_WEIGHTS[row.year] || 0.01) / total;
    if (cumulative >= point) return row.value;
  }
  return ordered.at(-1).value;
}

function scenarioShare(value) {
  if (!Number.isFinite(value)) return '资料不足';
  if (value >= 100) return '超过99.9%';
  if (value <= 0) return '不足0.1%';
  return value + '%';
}

function chanceTier(value) {
  if (value < 45) return '冲刺';
  if (value < 75) return '匹配';
  return '保底';
}

// The opportunity band is descriptive. A fallback must *also* survive a
// lower-score replay, without interpolated schools or a favorable tie draw.
// This is a household planning guardrail, not an official admission rule.
function backupCheck(row) {
  if (row?.tier!=='保底')return {ok:false,reason:'该位置未到保底机会档'};
  if (row.batch===2)return {ok:false,reason:'名额分配不能代替第三、四批的保底'};
  if (row.programChange || row.planShift)return {ok:false,reason:'近年招生性质或计划变化较大'};
  const floor=row.lowerScoreCheck;
  if(!floor || floor.checks.length<3)return {ok:false,reason:'近三年同口径资料不全'};
  if(floor.checks.some(s=>s.state!=='pass')){
    const failed=floor.checks.filter(s=>s.state!=='pass');
    return {ok:false,reason:'按下限 '+floor.score+' 分，'+failed.map(s=>s.year).join('、')+' 年未能确定投档'};
  }
  if(floor.checks.some(s=>!s.bufferPass)){
    return {ok:false,reason:'低于估分下限 10 分时，有年份在该位置投不上或结果未定'};
  }
  return {ok:true,reason:'按下限再减 10 分（'+floor.bufferScore+' 分），近三年同位置均达到公开投档条件'};
}

function canBackUp(row) {
  return row?.tier==='保底'&&row.batch>=3&&row.backup?.ok===true;
}

function simulateOutcomes(profile, plan, dataset, seed = 20260722, iterations = 10000, realistic=false) {
  return applyPolicyContext(simulateHistoricalOutcomes(profile, plan, dataset, seed, iterations, realistic), profile, dataset);
}

function simulateHistoricalOutcomes(profile, plan, dataset, seed, iterations, realistic) {
  const slots = orderedSlots(plan);
  const records = slots.some(s=>s.batch===2) ? [...dataset.admissions, ...(dataset.allocations || [])] : dataset.admissions;
  const random = mulberry32(seed);
  const availableYears = scenarioYearsForPlan(dataset, records, slots);
  if (!availableYears.length) {
    return { mode: 'forecast', slotResults: slots.map(s=>({...s,state:'no-data',reason:'缺少该批次可用记录',yearsWithData:0})), outcomes: [], noneProbability: null, dataInsufficient:true, iterations, seed, usableYears: [] };
  }
  const index = buildSimulationIndex(records, slots, availableYears);
  const bandsByYear = new Map(availableYears.map((year) => [year, dataset.bands.filter((row) => row.year === year)]));
  const referenceYear = latestScoreDistributionYear(dataset);
  const latestBands = dataset.bands.filter(row => row.year === referenceYear);
  bandsByYear.set(referenceYear, latestBands);
  const hits = new Map(slots.map((slot) => [slot.key, 0]));
  const blocked = new Map(slots.map(slot=>[slot.key,new Map()]));
  const issueBySlot = new Map();
  const latest=dataset.manifest.latestAdmissionYear || Math.max(...availableYears);
  for (const slot of slots) {
    const current=index.byYearBatchSchool.get([latest,slot.batch,slot.schoolId].join('|'))||[];
    const school=dataset.schools?.find(s=>s.id===slot.schoolId);
    const issue=qualificationIssue(profile,slot,school,current);
    if(issue) issueBySlot.set(slot.key,{state:'ineligible',reason:issue});
    else if(slot.batch===2 && dataset.manifest.latestAdmissionYear && !selectRecord(current,profile,slot))
      issueBySlot.set(slot.key,{state:'no-data',reason:latest+' 年本初中与目标高中间没有可核实的录取分数，请查询该年分配表。不能借用其他初中的分数'});
    else if(slot.batch!==2 && school?.planGuide?.requiresSpecialStatus)
      issueBySlot.set(slot.key,{state:'no-data',reason:'港澳台班有单独身份要求，当前资料不能判断资格，不纳入预测'});
    else if(slot.batch!==2 && school?.planGuide?.englishMinimum)
      issueBySlot.set(slot.key,{state:'no-data',reason:'中外合作项目另要求英语单科不低于'+school.planGuide.englishMinimum+'分，不参与普通班模拟'});
    else if(slot.batch!==2 && dataset.manifest.latestAdmissionYear && (!current.length || !selectRecord(current,profile,slot)))
      issueBySlot.set(slot.key,{state:'no-data',reason:'最近一年没有本校这一批次、这一考生类别的可用记录，请核对校区与计划'});
  }
  const scenarios=new Map(availableYears.map(year=>[year,slots.map(slot=>issueBySlot.has(slot.key)?{record:null}:scenarioRecordFor(index,profile,slot,year,dataset,bandsByYear))]));
  const yearTotals = new Map();
  const yearHits = new Map(slots.map((slot) => [slot.key, new Map()]));
  const outcomes = new Map();
  const imputedCounts = new Map(slots.map((slot) => [slot.key, 0]));
  const uncertainCounts = new Map(slots.map((slot) => [slot.key, 0]));
  let low = Number(profile.scoreLow ?? profile.score);
  const mode = Number(profile.score);
  let high = Number(profile.scoreHigh ?? profile.score);
  if(realistic && low===high) {low=Math.max(0,mode-12);high=Math.min(810,mode+12);}
  const bias=realistic?Number(profile.estimateBias || 0):0;
  const tieRandom=mulberry32(seed ^ 0x7a6341);
  // Generate every draw with the same RNG streams. Groups share only an
  // identical year, integer equivalent score and tie outcome. Resolve each
  // group once, preserving the first occurrence for deterministic tie order.
  const distributions=new Map([...bandsByYear].map(([year,bands])=>[year,compileDistribution(bands)]));
  const reference=distributions.get(referenceYear);
  const groups=new Map();
  // Each draw belongs to exactly one bucket. A seat via an earlier path
  // to the same campus is a success, not a missed wish. For other campuses
  // "earlier" only counts when this slot itself would also have qualified.
  let wishIndex=-1;
  if(profile.wishSchoolId)for(let i=0;i<slots.length;i++) {
    if(slots[i].schoolId===profile.wishSchoolId && (wishIndex<0||slots[i].batch>slots[wishIndex].batch))wishIndex=i;
  }
  const wishTrace=wishIndex>=0&&!issueBySlot.has(slots[wishIndex].key)?{
    key:slots[wishIndex].key,admitted:0,earlier:0,below:0,order:0,lastScore:0,uncertain:0,missing:0
  }:null;
  function equivalentScore(raw,year) {
    return year===referenceYear?raw:convertScore(raw,reference,distributions.get(year)) ?? raw;
  }

  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const year = weightedYear(random, availableYears);
    yearTotals.set(year, (yearTotals.get(year) || 0) + 1);
    const rawScore = clamp(triangular(random, low, mode, high)+bias,0,810);
    const equivalent=equivalentScore(rawScore,year);
    const mappedScore = clamp(Math.round(equivalent*(realistic?1+(random()-.5)*.016:1)),0,810);
    const winsTie=tieRandom()<0.5;
    const code=(year*811+mappedScore)*2+Number(winsTie);
    const group=groups.get(code);
    if(group)group.count++;
    else groups.set(code,{year,mappedScore,winsTie,count:1});
  }
  for(const {year,mappedScore,winsTie,count} of groups.values()){
    let admittedKey = null;
    let admittedId = null, wishState='missing';
    const scenario=scenarios.get(year);
    for (let s=0;s<slots.length;s++) {
      const slot=slots[s],scenarioRecord=scenario[s];
      if (scenarioRecord.imputed) imputedCounts.set(slot.key, imputedCounts.get(slot.key) + count);
      const outcome = evaluateRecord(profile, slot, scenarioRecord.record, mappedScore, dataset.lines, null);
      if(outcome.state==='uncertain')uncertainCounts.set(slot.key,uncertainCounts.get(slot.key)+ count);
      const viable = outcome.state === 'pass' || (outcome.state === 'uncertain' && winsTie);
      if(wishTrace&&s===wishIndex) {
        const rule=scenarioRecord.record;
        if(viable)wishState='earlier';
        else if(outcome.state==='uncertain')wishState='uncertain';
        else if(outcome.state==='fail'){
          if(mappedScore<rule.cutoffScore)wishState='below';
          else if(slot.position>rule.lastVolunteerNo)wishState='order';
          else wishState='lastScore';
        }
      }
      if (viable) {
        hits.set(slot.key, hits.get(slot.key) + count);
        const byYear = yearHits.get(slot.key);
        byYear.set(year, (byYear.get(year) || 0) + count);
        if (!admittedKey) {admittedKey=slot.key;admittedId=slot.schoolId;}
        else {
          const previous=blocked.get(slot.key);
          previous.set(admittedKey,(previous.get(admittedKey)||0)+ count);
        }
      }
    }
    if(wishTrace)wishTrace[admittedId===profile.wishSchoolId?'admitted':wishState]+=count;
    outcomes.set(admittedKey || 'none', (outcomes.get(admittedKey || 'none') || 0) + count);
  }

  const slotResults = slots.map((slot) => {
    if(issueBySlot.has(slot.key))return {...slot,...issueBySlot.get(slot.key),yearsWithData:0,confidence:'低'};
    const slotIndex=slots.indexOf(slot);
    const usableYears=availableYears.filter(year=>scenarios.get(year)[slotIndex].record && yearTotals.has(year));
    const validTrials=usableYears.reduce((sum,year)=>sum+yearTotals.get(year),0);
    if(!validTrials)return {...slot,state:'no-data',reason:'暂无可比年度，不计算录取机会',confidence:'低',yearsWithData:0};
    // The single-slot rate is conditional on a comparable scenario. The
    // whole-plan destination is still measured on ALL shared trials.
    const chance = clamp(Math.round((hits.get(slot.key) / validTrials) * 100), 5, 95);
    const yearly = usableYears.map((year) => ({ year, value: ((yearHits.get(slot.key).get(year) || 0) / yearTotals.get(year)) * 100 }));
    let lower = weightedQuantile(yearly, 0.2);
    let upper = weightedQuantile(yearly, 0.8);
    if (lower === null || upper === null) [lower, upper] = [chance - 15, chance + 15];
    if (Math.abs(upper - lower) < 8) [lower, upper] = [chance - 5, chance + 5];
    const imputedRatio = imputedCounts.get(slot.key) / validTrials;
    const boundedYears=usableYears.filter(y=>scenarios.get(y)[slotIndex].record.imputedFloorApplied);
    const historicalEvidence = historicalEvidenceFor(index, profile, slot, availableYears, bandsByYear, referenceYear);
    const yearsWithData = historicalEvidence.directYears.length;
    if(!yearsWithData)return {...slot,state:'no-data',reason:'缺少符合考生类别和招生范围的历史记录，暂不显示机会',yearsWithData:0,confidence:'低',historicalEvidence};
    const omittedRatio=1-validTrials/iterations;
    const plans=historicalEvidence.directYears.map(y=>indexedRecordFor(index,profile,slot,y)).filter(r=>Number.isInteger(r?.quota)&&r.quota>0);
    const renamed=historicalEvidence.previousNames.length>0;
    const lastTwo=plans.slice(-2);
    const planShift=lastTwo.length===2 && lastTwo[1].year-lastTwo[0].year===1 && Math.abs(lastTwo[1].quota/lastTwo[0].quota-1)>=.25;
    const programChange=new Set(plans.map(r=>r.ownership).filter(Boolean)).size>1;
    const usesBandEdge=usableYears.some(year=>year!==referenceYear &&
      (outsideBands(clamp(low+bias,0,810),reference,distributions.get(year))||
       outsideBands(clamp(high+bias,0,810),reference,distributions.get(year))));
    const extraWidth=(usesBandEdge?7:0)+(yearsWithData<3?10:0)+(omittedRatio>.25?7:0)+(planShift||programChange?8:0)+(renamed?5:0);
    lower-=extraWidth;upper+=extraWidth;
    if (imputedRatio > 0.4) [lower, upper] = [lower - 10, upper + 10];
    else if (imputedRatio > 0.1) [lower, upper] = [lower - 6, upper + 6];
    if (historicalEvidence.cutoffSpan >= 30) [lower, upper] = [lower - 10, upper + 10];
    else if (historicalEvidence.cutoffSpan >= 18) [lower, upper] = [lower - 6, upper + 6];
    const interval = [clamp(Math.round(Math.min(chance,lower)), 5, 95), clamp(Math.round(Math.max(chance,upper)), 5, 95)];
    const confidence = yearsWithData >= 5 && imputedRatio <= 0.1 && interval[1] - interval[0] <= 20 && historicalEvidence.cutoffSpan < 18
      ? '高'
      : yearsWithData >= 3 && imputedRatio <= 0.4 && historicalEvidence.cutoffSpan < 30 ? '中' : '低';
    const outcomeProbability = Math.round(((outcomes.get(slot.key) || 0) / iterations) * 1000) / 10;
    const notes = [];
    if(renamed)notes.push('含旧名记录：'+[...new Set(historicalEvidence.previousNames.map(t=>t.name))].join('、')+'。校名或办学安排有变化，区间已加宽');
    if(usesBandEdge)notes.push('部分分数或对应位次超出官方分数段范围，边界换算仅供粗略参考，区间已加宽');
    if(validTrials<iterations)notes.push('单校只看有可比数据的 '+validTrials+' 次；其余情景跳过这个志愿，继续看后面的学校');
    if(planShift)notes.push('近两年'+(slot.batch===2?'本初中分配名额':'该批计划')+'从 '+lastTwo[0].quota+' 变为 '+lastTwo[1].quota+'，区间已加宽');
    if(programChange)notes.push('招生性质有变化，参考价值有限');
    if (imputedRatio > 0) notes.push(`部分情景按同校最近年份位次折算（${Math.round(imputedRatio * 100)}%）`);
    if (boundedYears.length) notes.push(boundedYears.join('、')+'年同校缺少记录，按位次折算后低于当年最低控制线，改用当年控制线作为下限；这不是学校实际录取分');
    if (yearsWithData < 3) notes.push('直接同口径历史不足3年');
    if (historicalEvidence.cutoffSpan >= 18) notes.push(`近年等位门槛跨度${historicalEvidence.cutoffSpan}分，已放宽区间`);
    if (historicalEvidence.firstChoiceOnlyRate >= 50 && slot.position > 1) notes.push(`近年${historicalEvidence.firstChoiceOnlyRate}%记录在第一志愿完成计划`);
    const uncertainRatio=uncertainCounts.get(slot.key)/validTrials;
    if(uncertainRatio>0.05)notes.push(`约${Math.round(uncertainRatio*100)}%情景缺少同分或末位信息；当前按中性假设处理，结果需谨慎参考`);
    const blockedBy=[...blocked.get(slot.key)].map(([key,count])=>({key,count,probability:Math.round(count/iterations*1000)/10})).sort((a,b)=>b.count-a.count);
    const floorScore=clamp(Math.round(low+bias),0,810);
    const bufferScore=Math.max(0,floorScore-10);
    const checks=[];
    const current=indexedRecordFor(index,profile,slot,latest);
    // Independently check the latest *published* row at the entered score.
    // This is a single-position comparison, not a second admission model.
    if(current&&referenceYear===latest){
      const point=Math.round(mode);
      const prior=evaluateRecord(profile,slot,current,point,dataset.lines,null);
      const comparable=prior.state==='pass'||prior.state==='fail';
      historicalEvidence.lastCheck={
        year:latest,point,state:prior.state,reason:prior.reason,cutoff:current.cutoffScore,
        lastVolunteerNo:current.lastVolunteerNo,lastScore:current.lastCandidateScore,
        disagrees:comparable&&(prior.state==='pass')!==(chance>=50)
      };
    }
    for(let year=latest-2;year<=latest;year++){
      if(!availableYears.includes(year))continue;
      const direct=indexedRecordFor(index,profile,slot,year);
      if(!direct || direct.formerId || !current || direct.candidateType!==current.candidateType ||
         Boolean(direct.unifiedThreshold)!==Boolean(current.unifiedThreshold) || direct.ownership!==current.ownership)continue;
      const mappedScore=clamp(Math.round(equivalentScore(floorScore,year)),0,810);
      const check=evaluateRecord(profile,slot,direct,mappedScore,dataset.lines,null);
      const stressedScore=clamp(Math.round(equivalentScore(bufferScore,year)),0,810);
      const stress=evaluateRecord(profile,slot,direct,stressedScore,dataset.lines,null);
      checks.push({year,mappedScore,stressedScore,bufferPass:stress.state==='pass',stressReason:stress.reason,state:check.state,reason:check.reason,cutoff:direct.cutoffScore,lastVolunteerNo:direct.lastVolunteerNo});
    }
    const lowerScoreCheck={score:floorScore,bufferScore,checks};
    const tier=chanceTier(chance);
    const backup=backupCheck({...slot,tier,planShift,programChange,lowerScoreCheck});
    return { ...slot, state: 'forecast', chance, interval, tier, lowerScoreCheck, backup, outcomeProbability, blockedBy, viableCount:hits.get(slot.key), admittedScenarioCount:outcomes.get(slot.key)||0, validTrials,usableYears,planShift,programChange,renamed,usesBandEdge, confidence:renamed||usesBandEdge||uncertainRatio>0.4||planShift||programChange||omittedRatio>.4?'低':confidence, yearsWithData, imputedRatio, uncertainRatio, historicalEvidence, notes: notes.length ? notes : undefined };
  });

  // Each run contributes exactly one destination. Multiple pathways to one
  // campus (e.g. quota and ordinary admission) are mutually exclusive.
  const destinations=new Map();
  for (const [key,count] of outcomes) {
    const slot=slots.find(s=>s.key===key)||null;
    const id=slot?.schoolId||'none';
    if(!destinations.has(id)) destinations.set(id,{key,slot,paths:[],count:0});
    const dest=destinations.get(id);
    if(slot)dest.paths.push({key,batch:slot.batch,position:slot.position,count});
    dest.count+=count;
  }
  const outcomeRows=[...destinations.values()].map(dest=>({
    ...dest, paths:dest.paths.sort((a,b)=>a.batch-b.batch||a.position-b.position),
    probability: Math.round(dest.count / iterations * 1000) / 10
  })).sort((a,b)=>b.count-a.count);
  return {
    mode: 'forecast',
    slotResults,
    outcomes: outcomeRows,
    ...(wishTrace?{wishTrace}:{}),
    noneProbability: slotResults.some(row=>row.state==='forecast')?(outcomeRows.find((row) => row.key === 'none')?.probability || 0):null,
    dataInsufficient:slotResults.every(row=>row.state!=='forecast'),
    realistic,
    iterations,
    seed,
    usableYears: availableYears,
    excludedYears: dataset.manifest.years.filter((year) => !availableYears.includes(year))
  };
}

function firstGap(slots, batch) {
  const rows = slots.filter((slot) => slot.batch === batch).sort((a, b) => a.position - b.position);
  let emptySeen = false;
  for (const row of rows) {
    if (!row.schoolId) emptySeen = true;
    else if (emptySeen) return row.position;
  }
  return null;
}

function schoolFamilyKey(schoolName) {
  return String(schoolName || '').replace(/[（(].*$/u, '').replace(/\s+/g, '').trim();
}

function evaluatePlan(profile, plan, analysis) {
  if(analysis.mode==='replay'||analysis.dataInsufficient){
    const replay=analysis.mode==='replay';
    const uncertain=analysis.slotResults.find(r=>r.state==='uncertain'||r.state==='no-data');
    const first=analysis.admitted || uncertain || analysis.slotResults.find(r=>r.state==='ineligible') || analysis.slotResults[0];
    const label=replay ? analysis.admitted?'按当年条件可投档':uncertain?'投档结果待确认':'未检出可投档志愿' : '资料不足，暂不评分';
    const suggestions=[];
    if(first)suggestions.push('第'+first.batch+'批第'+first.position+'志愿「'+first.schoolName+'」：'+first.reason+'。');
    if(analysis.conditional)suggestions.push('若前面未录取，才有机会投到第'+analysis.conditional.batch+'批第'+analysis.conditional.position+'志愿「'+analysis.conditional.schoolName+'」。');
    if(replay)suggestions.push('复盘只核对所选年份的公开条件，不用预测模型给历史方案打分。');
    else suggestions.push('请核对考生类别、招生范围和校区，已有资料无法给出可比较的方案评分。');
    return {total:null,rawTotal:null,label,dimensions:{},tierCounts:{},acceptableSafeCount:0,checkedBackups:[],suggestions,improvements:[],caps:[]};
  }
  const filled = plan.filter((slot) => slot.schoolId);
  const excludedNames = Array.isArray(profile.excludedSchools) ? profile.excludedSchools : [];
  const excludedRows = filled.filter((slot) => profile.rejectedSchoolIds?.includes(slot.schoolId) || excludedNames.some((name) => excludedProgram(slot.schoolName,name)));
  const districtRows = Array.isArray(profile.preferredDistricts) && profile.preferredDistricts.length
    ? filled.filter((slot) => slot.district && !profile.preferredDistricts.includes(slot.district))
    : [];
  const boardingRows = profile.boardingPreference === '需要住宿'
    ? filled.filter((slot) => slot.boarding === false)
    : [];
  const feeRows = profile.maxAnnualFee!=null
    ? filled.filter((slot) => Number.isFinite(slot.annualFeeMax??slot.annualFee) && (slot.annualFeeMax??slot.annualFee) > profile.maxAnnualFee)
    : [];
  const wish=filled.find(s=>s.batch>=3 && s.schoolId===profile.wishSchoolId);
  const protectsFourth=wish?.batch===4&&!filled.some(s=>s.batch===3);
  // Optional quotas are not targets to fill, and must not inflate the score.
  const relevantSlots = protectsFourth?6:12;
  const duplicateIds = [...new Set(filled.filter((slot,i)=>filled.some((other,j)=>j<i && other.schoolId===slot.schoolId && other.batch===slot.batch)).map(s=>s.schoolId))];
  const familyRows = new Map();
  filled.forEach((slot) => {
    const key = schoolFamilyKey(slot.schoolName);
    if (!key) return;
    if (!familyRows.has(key)) familyRows.set(key, []);
    familyRows.get(key).push(slot);
  });
  const duplicateFamilies = [...familyRows.entries()].filter(([, rows]) => new Set(rows.map((row) => row.schoolId)).size > 1);
  const gaps = [2, 3, 4].map((batch) => ({ batch, position: firstGap(plan, batch) })).filter((item) => item.position);
  const invalidRows = analysis.slotResults.filter((row) => ['ineligible', 'no-data'].includes(row.state));

  let validity = 20;
  validity -= duplicateIds.length * 6 + gaps.length * 4 + invalidRows.length * 4;
  validity = clamp(validity, 0, 20);
  const utilization = Math.round(clamp(filled.filter(s=>s.batch>=3).length / relevantSlots, 0, 1) * 15);

  const forecastRows = analysis.slotResults.filter((row) => row.chance !== undefined);
  const pendingFees=profile.maxAnnualFee==null?[]:filled.filter(s=>!Number.isFinite(s.annualFeeMax??s.annualFee));
  const notPublic=profile.ownershipPreference==='公办'?filled.filter(s=>s.ownership!=='公办'):[];
  const unsuitable=new Set([...excludedRows,...feeRows,...boardingRows,...pendingFees,...notPublic,...filled.filter(s=>
    profile.boardingPreference==='需要住宿' && s.boarding!==true ||
    s.ownership==='中外合作' || /综合高中|港澳台?班/.test(s.schoolName||''))].map(s=>s.key));
  const afterWish=s=>!wish || (s.schoolId!==wish.schoolId && (s.batch>wish.batch || (s.batch===wish.batch&&s.position>wish.position)));
  const backups=new Set();
  const acceptableSafe=forecastRows.filter(s=>{
    if(!canBackUp(s)||unsuitable.has(s.key)||!afterWish(s)||backups.has(s.schoolId))return false;
    backups.add(s.schoolId);
    return true;
  });
  const notFallbackKeys=forecastRows.filter(s=>!afterWish(s)).map(s=>s.key);
  const checkedBackups=acceptableSafe.map(r=>r.key);
  const wishRow=forecastRows.find(r=>r.key===wish?.key);
  const lostToOthers=(wishRow?.blockedBy||[]).filter(b=>filled.some(r=>r.key===b.key&&r.schoolId!==wish.schoolId));
  const firstBlocker=filled.find(s=>s.key===lostToOthers[0]?.key);
  const wishConflict=firstBlocker?'第'+firstBlocker.batch+'批第'+firstBlocker.position+'志愿「'+firstBlocker.schoolName+'」在部分情景先录取，后面的心愿校「'+wish.schoolName+'」就不再投档。':'';
  const tierCounts = { 冲刺: 0, 匹配: 0, 保底: 0 };
  const ordinaryRows=forecastRows.filter(row=>row.batch>=3);
  ordinaryRows.forEach((row) => { if(Object.hasOwn(tierCounts,row.tier))tierCounts[row.tier] += 1; });
  const usable=ordinaryRows.filter(r=>!unsuitable.has(r.key));
  const hasPriority=!!wishRow && !unsuitable.has(wishRow.key);
  const needsReach=profile.riskPreference!=='稳健' && !hasPriority && !usable.some(r=>r.tier==='冲刺');
  // A deliberate first choice and tested fallbacks serve the family's goal;
  // do not require them to insert a less preferred reach for points.
  const suitableMatches=usable.filter(r=>r.tier==='匹配').length;
  const missingMatches=Math.max(0,2-suitableMatches-(hasPriority?acceptableSafe.filter(r=>r.key!==wishRow.key).length:0));
  let structure = 5;
  if (!needsReach && usable.length) structure += 5;
  if (!missingMatches) structure += 7;
  if (acceptableSafe.length >= (profile.riskPreference === '进取' ? 1 : 2)) structure += 8;
  structure = clamp(structure, 0, 25);

  let order = 25;
  const orderIssues = [];
  for (const batch of [2, 3, 4]) {
    const rows = forecastRows.filter((row) => row.batch === batch).sort((a, b) => a.position - b.position);
    for (let index = 1; index < rows.length; index += 1) {
      if (rows[index].chance + 10 < rows[index - 1].chance && rows[index-1].schoolId!==wish?.schoolId) {
        order -= 5;
        orderIssues.push({ previous: rows[index - 1], current: rows[index] });
      }
    }
  }
  if(wishConflict&&!orderIssues.some(issue=>issue.current.key===wishRow.key))order-=5;
  order = clamp(order, 0, 25);

  const safetyTarget = profile.riskPreference === '稳健' ? 10 : profile.riskPreference === '进取' ? 25 : 15;
  let safety = 15;
  if (forecastRows.length && acceptableSafe.length === 0) safety -= 8;
  if (analysis.noneProbability > safetyTarget) safety -= Math.min(7, Math.ceil((analysis.noneProbability - safetyTarget) / 5));
  safety -= Math.min(5, excludedRows.length * 2 + districtRows.length + boardingRows.length * 2 + feeRows.length * 3);
  safety -= Math.min(3, duplicateFamilies.length);
  safety = clamp(safety, 0, 15);

  const rawTotal = Math.round(validity + utilization + structure + order + safety);
  const caps = [];
  if (invalidRows.some((row) => row.state === 'ineligible')) caps.push({ limit: 59, reason: '存在无报考资格学校', action: '替换无资格学校并重新核对户籍、学籍、跨区和名额分配资格' });
  if (forecastRows.length && acceptableSafe.length === 0) caps.push({ limit: 69, reason: '没有通过复核的独立保底校', action: wish?'在心愿校后面补一所符合条件、愿意就读的学校，再看整表风险':'在志愿末段保留一所符合条件、愿意就读的学校' });
  if (feeRows.length) caps.push({ limit: 69, reason: '存在超过明确学费上限的学校', action: '替换超预算学校，不建议仅为提高评分而放宽真实预算' });
  let total = rawTotal;
  caps.forEach((cap) => { total = Math.min(total, cap.limit); });
  total = Math.round(total);
  const label = total >= 85 ? '结构合理' : total >= 70 ? '基本合理' : total >= 55 ? '需要优化' : '建议重排';
  const suggestions = [];
  if(wishConflict)suggestions.push(wishConflict+(firstBlocker.batch===wish.batch?'若更想去心愿校，先比较前移效果。':'请确认是否真的更愿意去前一批的学校。'));
  for (const item of gaps) suggestions.push(`第${item.batch}批第${item.position}志愿前存在空档，请按志愿序号连续填写。`);
  if (duplicateIds.length) suggestions.push('同一批次不能重复填报相同的招生项目，请替换重复志愿。');
  if (!wishConflict && wish && filled.some(s=>s.batch<wish.batch&&s.schoolId!==wish.schoolId)) suggestions.push('第'+wish.batch+'批第'+wish.position+'志愿是心愿校。前一批录取后不会继续投档，请只在前面保留更愿意去的学校。');
  for (const [family, rows] of duplicateFamilies.slice(0, 2)) {
    suggestions.push(`“${family}”出现了${rows.length}个不同校区或招生项目。它们可能使用不同学校代码，但会降低方案分散度；如无明确校区偏好，建议只保留其中一个。`);
  }
  for (const row of invalidRows.slice(0, 3)) suggestions.push(`第${row.batch}批第${row.position}志愿“${row.schoolName}”：${row.reason}。`);
  if (forecastRows.length && !acceptableSafe.length) {
    const candidate=forecastRows.find(r=>r.tier==='保底'&&r.batch>=3&&afterWish(r)&&!unsuitable.has(r.key));
    if(candidate)suggestions.push('第'+candidate.batch+'批第'+candidate.position+'志愿「'+candidate.schoolName+'」：'+(candidate.backup?.reason||'仍需核实低分时的投档情况')+'。请另留一个愿意去的备选。');
    else suggestions.push(wish?'心愿校和排在它之前的志愿不作后备。请在它之后保留另一所愿意去、符合预算和住宿要求的学校。':'三、四批还缺独立保底。请在末段留一所愿意就读、符合预算和住宿要求的学校。');
  }
  for(const row of pendingFees.slice(0,1))suggestions.push('第'+row.batch+'批第'+row.position+'志愿「'+row.schoolName+'」学费未核实，暂不计入预算内保底。');
  for(const row of notPublic.slice(0,1))suggestions.push('第'+row.batch+'批第'+row.position+'志愿「'+row.schoolName+'」不符合只选公办的要求。');
  if (analysis.noneProbability > safetyTarget) suggestions.push(`未被当前普通高中志愿录取的估算风险为${scenarioShare(analysis.noneProbability)}，高于${profile.riskPreference}策略的${safetyTarget}%目标。`);
  for (const row of excludedRows.slice(0, 2)) suggestions.push(`第${row.batch}批第${row.position}志愿“${row.schoolName}”在排除清单中，请替换为明确愿意就读的学校。`);
  for (const row of feeRows.slice(0, 2)) suggestions.push(`第${row.batch}批第${row.position}志愿“${row.schoolName}”当年费用参考${row.annualFeeMax??row.annualFee}元/年，超过填写的${profile.maxAnnualFee}元上限，建议替换。`);
  for (const row of boardingRows.slice(0, 2)) suggestions.push(`第${row.batch}批第${row.position}志愿“${row.schoolName}”与住宿刚需不符，请先核实住宿条件或替换。`);
  if (districtRows.length) suggestions.push(`有${districtRows.length}个志愿不在偏好区域内；如属于可接受保底，请保留，否则建议从相同机会档位替换。`);
  for (const batch of [3, 4]) {
    const rows = forecastRows.filter((row) => row.batch === batch).sort((a, b) => a.position - b.position);
    for (let index = 1; index < rows.length; index += 1) {
      if (rows[index].chance + 10 < rows[index - 1].chance && rows[index-1].schoolId!==wish?.schoolId) {
        suggestions.push(`第${batch}批第${rows[index].position}志愿“${rows[index].schoolName}”比前一志愿更难，建议前移或替换为更稳的学校。`);
        break;
      }
    }
  }
  if (!suggestions.length) suggestions.push('当前梯度和顺序基本合理，建议重点核对每所学校的招生范围、住宿与收费信息。');

  const improvements = [];
  const addImprovement = (key, labelName, current, maximum, actions, target = '#volunteerForm') => {
    if (current >= maximum) return;
    improvements.push({ key, label: labelName, current, maximum, points: maximum - current, action: actions.filter(Boolean).join('；'), target });
  };
  const duplicateNames = [...new Set(filled.filter((slot) => duplicateIds.includes(slot.schoolId)).map((slot) => slot.schoolName).filter(Boolean))];
  addImprovement('validity', '资格与表格有效性', validity, 20, [
    gaps.length ? `补齐${gaps.map((item) => `第${item.batch}批第${item.position}志愿前的空档`).join('、')}` : '',
    duplicateNames.length ? `删除或替换重复学校：${duplicateNames.join('、')}` : '',
    invalidRows.length ? `替换资格或数据不符的志愿：${invalidRows.slice(0, 3).map((row) => `第${row.batch}批第${row.position}志愿“${row.schoolName}”`).join('、')}` : ''
  ]);

  const relevantPlan = plan.filter(s=>s.batch!==2 && !(protectsFourth && s.batch===3));
  const missingSlots = relevantPlan.filter((slot) => !slot.schoolId);
  addImprovement('utilization', '志愿槽位利用', utilization, 15, [
    missingSlots.length ? `补齐剩余${missingSlots.length}个可用位置，优先从${missingSlots.slice(0, 4).map((slot) => `第${slot.batch}批第${slot.position}志愿`).join('、')}开始` : '',
    '只增加真正愿意就读且符合资格的学校'
  ]);

  const structureActions = [];
  if (!forecastRows.length) structureActions.push('历史复盘不生成冲稳保机会档；如需优化结构，请切换未来预测模式');
  if (needsReach) structureActions.push('先选最想去的学校；没有更想去的冲刺校，可以直接指定心愿校');
  if (missingMatches) structureActions.push('在三、四批再找 '+missingMatches+' 个愿意去的匹配志愿'+(hasPriority?'，也可在心愿校后面选通过低分复核的备选':''));
  const safeTarget = profile.riskPreference === '进取' ? 1 : 2;
  if (forecastRows.length && acceptableSafe.length < safeTarget) structureActions.push(`再增加${safeTarget - acceptableSafe.length}个符合家庭要求、低分复核通过的保底志愿`);
  addImprovement('structure', '分数与学校适配', structure, 25, structureActions);

  addImprovement('order', '志愿顺序与梯度', order, 25, [
    wishConflict,
    orderIssues.length ? orderIssues.slice(0, 3).map(({ current }) => `将第${current.batch}批第${current.position}志愿“${current.schoolName}”前移，或替换为机会更高的学校`).join('；') : ''
  ]);

  const safetyActions = [];
  if (forecastRows.length && !acceptableSafe.length) safetyActions.push('在第三或第四批最后两个位置加入可接受保底学校');
  if (analysis.noneProbability > safetyTarget) safetyActions.push(`把未录取风险从${scenarioShare(analysis.noneProbability)}降到${safetyTarget}%以内`);
  if (excludedRows.length) safetyActions.push(`替换排除清单中的${excludedRows.map((row) => `“${row.schoolName}”`).join('、')}`);
  if (feeRows.length) safetyActions.push(`替换超过${profile.maxAnnualFee}元年学费上限的学校`);
  if (boardingRows.length) safetyActions.push('替换不满足住宿刚需的学校，或先核实住宿条件');
  if (duplicateFamilies.length) safetyActions.push(`减少同一学校体系的重复校区或项目：${duplicateFamilies.map(([family]) => family).join('、')}`);
  if (districtRows.length) safetyActions.push(`将${districtRows.length}个非偏好区域志愿替换为同机会档的可接受学校`);
  addImprovement('safety', '保底完整性与偏好', safety, 15, safetyActions);

  return { total, rawTotal, label, dimensions: { validity, utilization, structure, order, safety }, tierCounts, acceptableSafeCount:acceptableSafe.length, checkedBackups, notFallbackKeys, wishConflict, wishAction:wishConflict ? (firstBlocker.batch===wish.batch && wish.position>1?'promote':'review') : null, suggestions, improvements, caps };
}


// Generated from guangzhou-zhongkao/engine.js. Do not edit by hand.
module.exports = { YEAR_WEIGHTS, BATCH_LIMITS, gradientIndex, sameAdmissionRegion, scopeEligible, candidateTypeFor, selectRecord, eligibleRecords, recordLabel, evaluateRecord, qualificationIssue, replayPlan, scenarioShare, backupCheck, canBackUp, simulateOutcomes, schoolFamilyKey, evaluatePlan };
