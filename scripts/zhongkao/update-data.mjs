import {attachQuotaPlans} from './quota-plans.mjs';
import fs from 'node:fs/promises';
import { enrichSchoolProfiles } from './school-profile-data.mjs';
import {preserveReviewedBands} from './preserve-reviewed-bands.mjs';
import {readReviewedTables,annotateAdmissions,archiveNote} from './reviewed-admissions.mjs';
import {applyPlanEvidence} from './plan-evidence.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertDataset,
  fetchBytes,
  gradientIndex,
  hashBytes,
  idFromName,
  inferDistrict,
  parseGeneralAdmissions,
  parseSchoolDirectoryPdf,
  parseScoreBands
} from './data-lib.mjs';
import { BATCH2_PDFS, CONTROL_LINES, INDEX_URL, OFFICIAL_GUIDE_URL, OFFICIAL_QA_URL, SOURCE_PAGES } from './source-config.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outputDir = path.join(root, 'guangzhou-zhongkao', 'data');
const fetchedAt = new Date().toISOString();
import {checkInformationPage,controlSource,controlFromNotice,verifyLineSources,updateEvidence} from './line-evidence.mjs';
const parserVersion = '1.3.0';
const sources = [];
const admissions = [];
const allocations = [];
import {quotaEvidenceGuard,mergeJuniors,updateYearCounts,asAllocation,quotaDigest,reviewedQuotaDigest} from './historic-quotas.mjs';
import {applyHistory,validateControls,annualDigest,reviewedAnnualDigest} from './annual-plan-history.mjs';
const quotaPairs=[],annualPairs=[];
const evidenceFile=async name=>JSON.parse(await fs.readFile(path.join(outputDir,name+'.json'),'utf8'));
const bands = [];
const previousBands=await fs.readFile(path.join(outputDir,'score-bands.json'),'utf8').then(JSON.parse).catch(()=>[]);
const reviewedSources=await fs.readFile(path.join(outputDir,'sources.json'),'utf8').then(JSON.parse).catch(()=>[]);

function sourceId(year, kind) {
  return `official-${year}-${kind}`;
}

async function fetchHtml(year, kind, url) {
  const result = await fetchBytes(url);
  const text = new TextDecoder('utf-8').decode(result.bytes);
  sources.push({ id: sourceId(year, kind), year, kind, title: `${year}年${kind}`, url, fetchedAt, sha256: result.sha256, parserVersion });
  return text;
}

for (const [yearText, pages] of Object.entries(SOURCE_PAGES)) {
  const year = Number(yearText);
  const notice=await fetchBytes(pages.controlLines);
  controlFromNotice(year,new TextDecoder().decode(notice.bytes));
  sources.push(controlSource(year,notice.sha256,fetchedAt));
  const scoreHtml = await fetchHtml(year, 'score-bands', pages.scoreBands);
  const reviewed=await preserveReviewedBands({year,parsed:parseScoreBands(scoreHtml,year,sourceId(year,'score-bands')),previousBands,previousSources:reviewedSources,fetchAsset:fetchBytes});
  bands.push(...reviewed.rows);
  if(reviewed.sourceMetadata)Object.assign(sources.find(s=>s.id===sourceId(year,'score-bands')),reviewed.sourceMetadata);
  for (const batch of [3, 4]) {
    const kind = `batch-${batch}`;
    const html = await fetchHtml(year, kind, pages[`batch${batch}`]);
    const tables=await readReviewedTables({year,batch,html,source:sources.at(-1)});
    admissions.push(...(tables ?? parseGeneralAdmissions(html, year, batch, sourceId(year, kind))));
  }
}

for (const [yearText, url] of Object.entries(BATCH2_PDFS)) {
  const year = Number(yearText);
  const kind = 'batch-2-pdf';
  const result = await fetchBytes(url);
  sources.push({ id: sourceId(year, kind), year, kind, title: `${year}年第二批次名额分配录取分数`, url, fetchedAt, sha256: result.sha256, parserVersion });
  // Historic tables have watermarks and truncated names. Use the reviewed
  // physical rows only when the public PDFs still match both pinned hashes.
  const [matrix,outcome]=await Promise.all([evidenceFile('quota-plans-'+year),evidenceFile('allocation-outcomes-'+year)]);
  const source=sources.at(-1);
  source.parserVersion=outcome.parserVersion;
  const checked=quotaEvidenceGuard(matrix,outcome,source);
  if(year!==2026){
    const guide=reviewedSources.find(g=>g.id===matrix.sourceId);
    if(!guide || !guide.url.startsWith('https://gzzk.gz.gov.cn/attachment/'))throw new Error(year+' 报考指南来源缺失');
    const latest=await fetchBytes(guide.url);
    if(latest.sha256!==matrix.sha256)throw new Error(year+' 报考指南更新；请先核实完整分配矩阵');
    sources.push({...guide,fetchedAt});
  }
  quotaPairs.push({matrix,outcome});
  const parsed=checked.map(row=>asAllocation(row,CONTROL_LINES));
  allocations.push(...parsed);
  process.stdout.write(`${year} batch 2: ${parsed.length} records\n`);
}

if(quotaDigest(quotaPairs)!==reviewedQuotaDigest)throw new Error('第二批原始核对表有变化，拒绝发布');
const guideKind = 'school-directory-pdf';
const guideSourceId = sourceId(2026, guideKind);
const guideResult = await fetchBytes(OFFICIAL_GUIDE_URL);
sources.push({
  id: guideSourceId,
  year: 2026,
  kind: guideKind,
  title: '2026年广州市高中阶段学校招生报考指南',
  url: OFFICIAL_GUIDE_URL,
  fetchedAt,
  sha256: guideResult.sha256,
  parserVersion
});
const schoolDirectory = await parseSchoolDirectoryPdf(guideResult.bytes, guideSourceId);
if (schoolDirectory.length < 150) {
  throw new Error(`2026年学校校址表仅解析到${schoolDirectory.length}所学校，拒绝发布`);
}
const schoolDirectoryById = new Map(schoolDirectory.map((row) => [row.schoolId, row]));
process.stdout.write(`2026 school directory: ${schoolDirectory.length} records\n`);

const lines = Object.fromEntries(Object.entries(CONTROL_LINES).map(([year, line]) => [year, {
  ...line,
  sourceId: sourceId(Number(year), SOURCE_PAGES[year].controlLines ? 'control-lines' : 'score-bands')
}]));

for (const row of [...admissions, ...allocations]) row.gradientIndex = gradientIndex(row.cutoffScore, lines[row.year]);

const schoolMap = new Map();
for (const row of [...admissions, ...allocations]) {
  const existing = schoolMap.get(row.schoolId);
  if (!existing) {
    schoolMap.set(row.schoolId, {
      id: row.schoolId,
      name: row.schoolName,
      district: row.district || inferDistrict(row.schoolName, row.scope),
      ownership: row.ownership,
      category: row.batch === 2 || row.batch === 3 ? '示范性或优质普通高中' : '普通高中或综合高中',
      admissionScopes: [row.scope],
      boarding: null,
      annualFee: null,
      annualFeeSourceId: null,
      sourceIds: [row.sourceId]
    });
  } else {
    if (!existing.admissionScopes.includes(row.scope)) existing.admissionScopes.push(row.scope);
    if (!existing.sourceIds.includes(row.sourceId)) existing.sourceIds.push(row.sourceId);
    if (existing.district === '未标明' && row.district !== '未标明') existing.district = row.district;
  }
}
for (const school of schoolMap.values()) {
  // 本部是荔湾校区的历史名称；仅补充校址，不拼接不同年度录取记录。
  const directoryName = school.name.replace('广东广雅中学（本部校区）', '广东广雅中学（荔湾校区）');
  const directorySchool = [...schoolMap.values()].find(item => item.name === directoryName);
  const location = schoolDirectoryById.get(school.id) || (directorySchool && schoolDirectoryById.get(directorySchool.id));
  school.campusDistrict = location?.campusDistrict || null;
  school.campusAddress = location?.campusAddress || null;
  school.campusDistrictSourceId = location?.sourceId || null;
  if (location) {
    school.district = location.campusDistrict;
    if (!school.sourceIds.includes(location.sourceId)) school.sourceIds.push(location.sourceId);
  } else if (school.district === '全市' || school.district === '老三区') {
    school.district = '未核准';
  }
}
const schools = [...schoolMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
// Carry official affiliation/designation metadata into each regenerated school profile.
const profileControls = await fs.readFile(path.join(outputDir, 'quota-controls-2026.json'), 'utf8').then(JSON.parse).catch(() => null);
if (profileControls) {
  enrichSchoolProfiles(schools, profileControls);
  const profileSources = await fs.readFile(path.join(outputDir, 'sources.json'), 'utf8').then(JSON.parse).catch(() => []);
  for (const item of profileSources.filter(item => item.id === profileControls.sourceId)) {
    if (!sources.some(source => source.id === item.id)) sources.push(item);
  }
}
const sourceSchools = [...new Map(allocations.map((row) => [row.sourceSchoolId, {
  id: row.sourceSchoolId,
  name: row.sourceSchoolName,
  district: row.district
}])).values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));

for(const {matrix} of quotaPairs)mergeJuniors(sourceSchools,matrix);
sourceSchools.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));
const metaSources = [
  { id: 'official-index', kind: 'index', title: '广州招考历年分数', url: INDEX_URL },
  { id: 'official-2026-qa', kind: 'policy', title: '2026年广州市中考志愿填报问答', url: OFFICIAL_QA_URL }
];
for(const item of metaSources)sources.push(await checkInformationPage(item));

// Supplemental blank-result evidence must remain tied to the exact official
// PDF. Never publish a stale supplemental table alongside a changed source.
const outcomesEvidence=await fs.readFile(path.join(outputDir,'allocation-outcomes-2026.json'),'utf8').then(JSON.parse).catch(()=>null);
if(outcomesEvidence){
  const currentSource=sources.find(s=>s.id===outcomesEvidence.sourceId);
  if(!outcomesEvidence.sourceSha256||currentSource?.sha256!==outcomesEvidence.sourceSha256)throw new Error('2026名额分配补充结果与官方PDF版本不一致，拒绝发布；请重新执行比对适配器。');
  const sourceIds=new Set(sourceSchools.map(s=>s.id));
  for(const row of outcomesEvidence.records)if(!sourceIds.has(row.sourceSchoolId)){sourceSchools.push({id:row.sourceSchoolId,name:row.sourceSchoolName,district:inferDistrict(row.sourceSchoolName,row.sourceSchoolName)});sourceIds.add(row.sourceSchoolId);}
  const previousSources=await fs.readFile(path.join(outputDir,'sources.json'),'utf8').then(JSON.parse);
  const quotaSource=previousSources.find(s=>s.id==='official-2026-quota-minimum-controls');
  if(quotaSource&&!sources.some(s=>s.id===quotaSource.id))sources.push(quotaSource);
}

annotateAdmissions(admissions,schools,lines);
const planEvidence=JSON.parse(await fs.readFile(path.join(outputDir,'plan-guide-2026.json'),'utf8'));
applyPlanEvidence(planEvidence,guideResult.sha256,schools,admissions);
const quotaPlanEvidence=JSON.parse(await fs.readFile(path.join(outputDir,'quota-plans-2026.json'),'utf8'));
if(!profileControls||!outcomesEvidence)throw new Error('第二批控制线或结果表缺失，禁止发布');
attachQuotaPlans(quotaPlanEvidence,guideResult.sha256,sourceSchools,outcomesEvidence,allocations,profileControls);
for(const {matrix,outcome} of quotaPairs){
  const {year}=matrix;
  if(year===2026){
    validateControls(profileControls,outcome,lines);
    continue;
  }
  const [guide,control]=await Promise.all([evidenceFile('plan-guide-'+year),evidenceFile('quota-controls-'+year)]);
  const ref=reviewedSources.find(s=>s.id===control.sourceId);
  if(!ref||!ref.url.startsWith('https://gzzk.gz.gov.cn/'))throw new Error('名额控制线来源不完整：'+year);
  sources.push(ref);
  applyHistory(guide,control,outcome,admissions,schools,lines,sources);
  annualPairs.push([guide,control]);
}
if(annualDigest(annualPairs)!==reviewedAnnualDigest)throw new Error('历史计划或控制线证据变化，须重新审核');
assertDataset({ admissions, allocations, bands, schools, lines });

const coverage = Object.fromEntries([2021, 2022, 2023, 2024, 2025, 2026].map((year) => [year, {
  batch2: allocations.filter((row) => row.year === year).length,
  batch3: admissions.filter((row) => row.year === year && row.batch === 3).length,
  batch4: admissions.filter((row) => row.year === year && row.batch === 4).length,
  scoreBands: bands.filter((row) => row.year === year).length
}]));
const schoolLocationDigest = hashBytes(new TextEncoder().encode(JSON.stringify(schoolDirectory)));
const versionSeed = JSON.stringify({ coverage, hashes: sources.map((source) => source.sha256).filter(Boolean), parserVersion, schoolLocationDigest, quotaPlanEvidence, planEvidence, admissions, reviewedQuotaDigest, reviewedAnnualDigest });
const version = `${fetchedAt.slice(0, 10).replaceAll('-', '')}-${hashBytes(new TextEncoder().encode(versionSeed)).slice(0, 8)}`;
const manifest = {
  schemaVersion: '1.0.0',
  version,
  generatedAt: fetchedAt,
  latestPolicyYear: 2026,
  latestAnnualRulesYear: 2026,
  latestPublishedFrameworkYear: 2027,
  latestAdmissionYear: Math.max(...admissions.map(row => row.year)),
  latestScoreDistributionYear: Math.max(...bands.map(row => row.year)),
  defaultForecastYear: Math.max(...admissions.map(row => row.year)) + 1,
  policyReviewVersion: '20261018-policy',
  years: [2021, 2022, 2023, 2024, 2025, 2026],
  coverage,
  counts: { schools: schools.length, schoolLocations: schoolDirectory.length, sourceSchools: sourceSchools.length, admissions: admissions.length, allocations: allocations.length, scoreBands: bands.length, sources: sources.length },
  limitations: [
    archiveNote,
    '官方录取分数表未统一提供每校实际录取人数；相关字段保持为空，不以招生计划推定。',
    '2026年计划与总宿位来自报考指南，不是实际录取人数或个人宿位承诺。部分费用为学期价格折算，其他费用另核。高考表现不参与预测。'
  ]
};
manifest.quotaHistorySha256=reviewedQuotaDigest;
manifest.annualPlanSha256=reviewedAnnualDigest;
manifest.limitations.push('2023年衡美第四批有录取线但原指南未列分项；2025年博萃德有计划但未见同名录取线。2025第三批随迁计划数字合计与表尾相差1，另含非定额条目，不使用该列。');
for(const [guide,control] of annualPairs){
  manifest.counts['planGuide'+guide.year]=guide.records.length;
  manifest.counts['quotaControls'+control.year]=control.records.length;
}
for(const {outcome} of quotaPairs)updateYearCounts(manifest,outcome);
manifest.counts.planGuide2026=planEvidence.records.length;
manifest.counts.quotaSeats2026=outcomesEvidence.counts.seats;
manifest.counts.quotaJuniors2026=quotaPlanEvidence.schools.length;
manifest.quotaReviewSha256=hashBytes(JSON.stringify(quotaPlanEvidence));
if(outcomesEvidence){manifest.counts.allocationOutcomes2026=outcomesEvidence.records.length;manifest.evidenceSummary='evidence-summary.json';manifest.counts.quotaControls2026=109;}

manifest.controlLineSha256=verifyLineSources(lines,sources);
const reviewedEvidence=await evidenceFile('evidence-summary');
updateEvidence(reviewedEvidence,sources,manifest.controlLineSha256);
const previousManifest = await fs.readFile(path.join(outputDir, 'manifest.json'), 'utf8')
  .then((value) => JSON.parse(value))
  .catch(() => null);
if (previousManifest && process.env.ALLOW_ZHONGKAO_DATA_DRIFT !== '1') {
  const driftErrors = [];
  const compareCount = (label, previous, current) => {
    if (!Number.isFinite(previous) || previous <= 0 || !Number.isFinite(current)) return;
    const drift = Math.abs(current - previous) / previous;
    if (drift > 0.15) driftErrors.push(`${label}由${previous}变为${current}（${Math.round(drift * 100)}%）`);
  };
  for (const [year, current] of Object.entries(coverage)) {
    const previous = previousManifest.coverage?.[year];
    if (!previous) continue;
    for (const key of ['batch2', 'batch3', 'batch4', 'scoreBands']) {
      compareCount(`${year}.${key}`, previous[key], current[key]);
    }
  }
  for (const key of ['schools', 'sourceSchools', 'admissions', 'allocations', 'scoreBands']) {
    compareCount(`counts.${key}`, previousManifest.counts?.[key], manifest.counts[key]);
  }
  if (driftErrors.length) {
    throw new Error(`数据记录数异常变化超过15%，拒绝覆盖上一版本：${driftErrors.join('；')}。人工确认后可设置 ALLOW_ZHONGKAO_DATA_DRIFT=1 重建。`);
  }
}

await fs.mkdir(outputDir, { recursive: true });
const writeJson = (name, value) => fs.writeFile(path.join(outputDir, name), JSON.stringify(value, null, 2) + '\n', 'utf8');
await Promise.all([
  writeJson('manifest.json', manifest),
  writeJson('schools.json', schools),
  writeJson('source-schools.json', sourceSchools),
  writeJson('admissions.json', admissions),
  writeJson('score-bands.json', bands),
  writeJson('control-lines.json', lines),
  writeJson('sources.json', sources),
  writeJson('evidence-summary.json',reviewedEvidence),
  writeJson('allocation-outcomes-2026.json',outcomesEvidence),
  writeJson('quota-controls-2026.json',profileControls),
  ...Object.keys(SOURCE_PAGES).map((year) => writeJson(`allocations-${year}.json`, allocations.filter((row) => row.year === Number(year))))
]);

const {feederIndex}=await import('./feeder-index.mjs');
await feederIndex(outputDir,true);
process.stdout.write(`Generated ${version}: ${JSON.stringify(manifest.counts)}\n`);
