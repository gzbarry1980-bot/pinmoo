import {verifySupplement} from './zhongkao/supplement-history.mjs';
import {verifyFirstOther} from './zhongkao/first-other.mjs';
import {verifyAutoHistory} from './zhongkao/autonomous-plans.mjs';
import {assertEarlierPlans} from './zhongkao/earlier-projects.mjs';
import {verifyLineSources} from './zhongkao/line-evidence.mjs';
import {validateRoomFees} from './zhongkao/room-fees.mjs';
import {verifyFirstPlans} from './zhongkao/first-projects.mjs';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {feederIndex} from './zhongkao/feeder-index.mjs';
import {applyHistory,validateControls,annualDigest,reviewedAnnualDigest} from './zhongkao/annual-plan-history.mjs';
import {quotaEvidenceGuard,quotaDigest,reviewedQuotaDigest} from './zhongkao/historic-quotas.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appDir = path.join(root, 'dist', 'zhongkao');
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };
const read = (file) => fs.readFile(path.join(appDir, file), 'utf8').catch(() => '');

const [index, verifyIndex, mainApp, navigation, styles, specialIndex, specialApp, unlockIndex, unlockApp, serialManagerIndex, privacyIndex, firstBatchText, manifestText, schoolsText, admissionsText, robots, sitemap] = await Promise.all([
  read('index.html'), read('verify/index.html'), read('app.js'), read('navigation.js'), read('styles.css'), read('special/index.html'), read('special/app.js'), read('unlock/index.html'), read('unlock/unlock.js'), read('serial-key/index.html'), read('privacy/index.html'), read('data/first-batch-2026.json'), read('data/manifest.json'), read('data/schools.json'), read('data/admissions.json'), read('robots.txt'), read('sitemap.xml')
]);
expect(serialManagerIndex.includes('noindex, nofollow, noarchive, nosnippet'), 'serial manager must not be indexed');
expect(privacyIndex.includes('隐私说明') && privacyIndex.includes('本系统不要求填写姓名'), 'privacy notice is incomplete');
expect(robots.includes('Disallow: /serial-key/'), 'robots must disallow the serial manager');
expect(index.includes('class="quick-return"') && specialIndex.includes('class="quick-return"') && unlockIndex.includes('class="quick-return"'), 'three pages must expose quick return controls');
expect(navigation.includes('scrollHistory') && navigation.includes('data-smart-back') && navigation.includes('sameOriginReferrer'), 'safe return navigation is incomplete');
expect(navigation.includes('window.location.assign(homeReturn.href)') && !navigation.includes('homeReturn && !document.body.classList.contains(\'zhongkao-home\') && sameOriginReferrer()'), '助手首页仍可能被浏览历史劫持');
expect(verifyIndex.includes('id="schoolDetailDialog"') && mainApp.includes('openSchoolDetail'), '预计录取去向缺少学校详情入口');
expect(index.includes('https://zhongkao.pinmooconsulting.com/'), 'canonical 或 og:url 不是 zhongkao.pinmooconsulting.com');
expect(index.includes('本系统仅供参考'), '页面缺少完整免责声明');
expect(index.includes('./home.js') && index.includes('data-school-search'), '首页缺少学校搜索及应用脚本');
expect(styles.includes('[hidden] { display: none !important; }'), '隐藏字段缺少全局样式保护');
expect(index.includes('./special/'), '主页面缺少第一批次资格查询入口');
expect(specialIndex.includes('https://zhongkao.pinmooconsulting.com/special/'), '资格查询页 canonical 不正确');
expect(index.includes('href="./unlock/"') && specialIndex.includes('href="../unlock/"'), '全站顶栏缺少账户与解锁入口');
expect(unlockIndex.includes('id="serialForm"') && unlockIndex.includes('每个序列号最多绑定两台设备'), '解锁页缺少序列号和两设备规则说明');
expect(unlockIndex.includes('本系统仅供参考') && !unlockIndex.includes('本机测试') && !unlockIndex.includes('testUnlock'), '解锁页仍暴露本机测试或缺少免责声明');
expect(unlockApp.includes('/api/access/serial/redeem') && !unlockApp.includes('testUnlock'), '账户页未接入真实序列号验证接口');
expect(specialIndex.includes('本系统仅供参考'), '资格查询页缺少完整免责声明');
expect(specialIndex.includes('./app.js') && specialApp.includes('first-batch-2026.json'), '资格查询应用入口或数据契约缺失');
expect(specialIndex.includes('id="talentProject"') && specialApp.includes("'足球'"), '特长生页面缺少按项目归类的学校筛选入口');
expect(specialApp.includes('projectDetails') && (await read('talent-projects.js')).includes('talentHistory'), '特长生学校卡片缺少逐项目官方结果展示');
expect(robots.includes('Sitemap: https://zhongkao.pinmooconsulting.com/sitemap.xml'), 'robots sitemap 不正确');
expect(sitemap.includes('<loc>https://zhongkao.pinmooconsulting.com/</loc>'), 'sitemap URL 不正确');
expect(sitemap.includes('<loc>https://zhongkao.pinmooconsulting.com/special/</loc>'), 'sitemap 缺少资格查询页');

try {
  const firstBatch = JSON.parse(firstBatchText);
  verifyFirstPlans(firstBatch);
  assertEarlierPlans(JSON.parse(await read('data/talent-plan-history.json')),JSON.parse(await read('data/sources.json')),JSON.parse(await read('data/control-lines.json')),firstBatch);
  const results=JSON.parse(await read('data/autonomous-results.json'));
  verifySupplement(JSON.parse(await read('data/supplement-history.json')),JSON.parse(schoolsText));
  for(const path of ['index.html','lookup.js','history.js','history.css'])expect((await read('schools/supplement/'+path)).length>120,'补录查询文件缺失：'+path);
  verifyFirstOther(JSON.parse(await read('data/first-other-history.json')),JSON.parse(schoolsText),JSON.parse(await read('data/sources.json')),JSON.parse(await read('data/control-lines.json')));
  verifyAutoHistory(JSON.parse(await read('data/autonomous-plan-history.json')),JSON.parse(await read('data/sources.json')),JSON.parse(await read('data/control-lines.json')),JSON.parse(schoolsText),results,firstBatch);
  const schoolIds=new Set(JSON.parse(schoolsText).map(s=>s.id));
  for(const [year,n] of Object.entries({2022:36,2023:38,2024:50,2025:56,2026:56})){
    const rows=results.records.filter(r=>r.year===Number(year));
    expect(rows.length===n&&new Set(rows.map(r=>r.schoolId)).size===n&&rows.every(r=>schoolIds.has(r.schoolId)),year+'自主招生历史校区对应有误');
    expect(rows.every(r=>r.scoreType===(r.year<2025?'components':'composite')&&results.sources.some(s=>s.id===r.sourceId&&s.year===r.year&&s.url===r.sourceUrl&&s.sha256?.length===64)),year+'自主招生成绩口径或来源异常');
  }
  expect(results.records.length===236 && results.records.some(r=>r.householdCompositeScore===90.6148&&r.householdTieRank===14),'自主招生行数或同分说明有误');
  expect(firstBatch.year === 2026, '第一批次数据年度不是2026');
  expect(firstBatch.counts.generalHighSchoolTalentEntries >= 110, '普通高中特长生学校／项目记录不足');
  expect(firstBatch.counts.talentResultEntries >= 375, '2026第一批特长生录取结果记录不足');
  expect(firstBatch.counts.autonomousSchools === 56, '自主招生学校应为56所');
  expect(firstBatch.talentResults.length >= 375, '2026第一批特长生录取结果数据不完整');
  expect(firstBatch.talentResults.filter((row) => Number.isFinite(row.compositeScore)).length >= 300, '特长生末位合成成绩有效记录不足');
  expect(firstBatch.talentResults.every((row) => row.sourceId === 'official-2026-first-batch-result'), '特长生录取结果来源标识不一致');
  expect(firstBatch.specialTalent.every((row) => row.scoreReference?.display), '特长生学校缺少文化分参考');
  expect(firstBatch.autonomous.every((row) => row.prospectusUrl?.startsWith('https://gzzk.gz.gov.cn/attachment/')), '存在缺少官方简章的自主招生学校');
  expect(new Set(firstBatch.specialTalent.map((row) => row.id)).size === firstBatch.specialTalent.length, '特长生记录主键不唯一');
} catch(error) {
  failures.push('第一批数据异常：'+error.message);
}

const roomFees=JSON.parse(await read('data/room-fees-2026.json'));
validateRoomFees(JSON.parse(await read('data/plan-guide-2026.json')),roomFees);
expect(createHash('sha256').update(JSON.stringify(roomFees,null,2)).digest('hex')==='0b21f183ec40b49803e9cb2a130719337e463c26a5f56483e9c63b7ffb10eb16','住宿费用项目有变，请核对学年、学期及是否已包含住宿');
const capacity=await read('data/campus-capacity.json');
expect(createHash('sha256').update(capacity.trim()).digest('hex')==='840fcf9b0aab297896e47f67548fcd5ce804f60216d75fa0ceb9827bcbe0d604','住宿及学校座机资料有变化，请核实官方原表');
const buildPaths=await fs.readdir(appDir,{recursive:true});
expect(!buildPaths.some(p=>/(?:^|[\\/])(?:research|server|scripts|本地核验|member-resources\.json|rooms-preview\.json|\.workbuddy)(?:[\\/]|$)/i.test(p)),'发现非公开资料或开发目录');
let manifest = null;
try { manifest = JSON.parse(manifestText); } catch { failures.push('manifest.json 不是有效JSON'); }
if (manifest) {
  await feederIndex(path.join(appDir,'data'));
  expect(manifest.years.join(',') === '2021,2022,2023,2024,2025,2026', '历史年度覆盖不完整');
  expect(manifest.counts.allocations > 20000, '第二批名额分配记录不足');
  expect(manifest.counts.admissions > 1500, '第三、第四批录取记录不足');
  expect(manifest.counts.schoolLocations >= 250, '2026 school location records are incomplete');
}

try {
  const schools = JSON.parse(schoolsText);
  const admissions = JSON.parse(admissionsText);
  const schoolById = new Map(schools.map((school) => [school.id, school]));
  const guide=JSON.parse(await read('data/plan-guide-2026.json'));
  const evidenceSources=JSON.parse(await read('data/sources.json'));
  const guideSource=evidenceSources.find(s=>s.id==='official-2026-school-directory-pdf');
  const juniors=JSON.parse(await read('data/source-schools.json'));
  const quotaPairs=[],annualPairs=[];
  const lines=JSON.parse(await read('data/control-lines.json'));
  const noticeDigest=verifyLineSources(lines,evidenceSources);
  const sourceSummary=JSON.parse(await read('data/evidence-summary.json'));
  expect(manifest.controlLineSha256===noticeDigest&&sourceSummary.controlLineSha256===noticeDigest,'梯度线来源与复核记录不一致');
  expect(evidenceSources.length===manifest.counts.sources&&evidenceSources.every(s=>s.sha256&&sourceSummary.officialSourceIds.includes(s.id)),'来源清单缺项或不完整');
  const unmodified=JSON.stringify(admissions);
  let modelCount=0;
  for(const year of manifest.years){
    const matrix=JSON.parse(await read('data/quota-plans-'+year+'.json'));
    const outcome=JSON.parse(await read('data/allocation-outcomes-'+year+'.json'));
    const model=JSON.parse(await read('data/allocations-'+year+'.json'));
    const guide=evidenceSources.find(s=>s.id===matrix.sourceId);
    const source=evidenceSources.find(s=>s.id===outcome.sourceId);
    const scored=quotaEvidenceGuard(matrix,outcome,source,model,schools);
    expect(guide?.sha256===matrix.sha256&&guide?.url.startsWith('https://gzzk.gz.gov.cn/'),year+' 年名额计划来源不符');
    const expected=new Map(scored.map(r=>[r.schoolId+'|'+r.sourceSchoolId,r]));
    expect(model.length===expected.size&&model.every(r=>{
      const key=r.schoolId+'|'+r.sourceSchoolId,ref=expected.get(key);
      return ref&&r.year===year&&r.quota===ref.quota&&r.admittedCount===null&&r.cutoffScore!=null&&
        r.sourceId===ref.sourceId&&r.planSourceId===ref.planSourceId&&expected.delete(key);
    }),year+' 年第二批数据重复、缺失或混入无分记录');
    expect(model.length===manifest.coverage[year].batch2&&outcome.counts.seats===manifest.counts['quotaSeats'+year],year+' 年名额统计不符');
    const mapped=new Map(juniors.filter(j=>j.quotaHistory?.[year]).map(j=>[j.id,j.quotaHistory[year]]));
    expect(mapped.size===matrix.schools.length&&matrix.schools.every(j=>{
      const ref=mapped.get(j.sourceSchoolId);
      return ref?.code===j.sourceCode&&ref.total===j.provincialAndCity+j.districtSeats&&ref.pdfPage===j.pdfPage;
    }),year+' 年初中计划信息不一致');
    modelCount+=model.length;
    quotaPairs.push({matrix,outcome});
    const control=JSON.parse(await read('data/quota-controls-'+year+'.json'));
    validateControls(control,outcome,lines);
    if(year<2026){
      const annual=JSON.parse(await read('data/plan-guide-'+year+'.json'));
      applyHistory(annual,control,outcome,admissions,schools,lines,evidenceSources);
      annualPairs.push([annual,control]);
    }
  }
  expect(unmodified===JSON.stringify(admissions),'历史招生计划未同步到录取记录');
  expect(annualDigest(annualPairs)===reviewedAnnualDigest&&manifest.annualPlanSha256===reviewedAnnualDigest,'历年计划与名额控制线证据不完整');
  expect(modelCount===manifest.counts.allocations,'第二批总计不符');
  expect(quotaDigest(quotaPairs)===reviewedQuotaDigest&&manifest.quotaHistorySha256===reviewedQuotaDigest,'第二批证据指纹不符');
  expect(guide.sha256===guideSource?.sha256 && guide.records.length===257,'2026报考指南文件或记录数变化，请复核');
  expect(schoolById.size===schools.length && admissions.length===manifest.counts.admissions,'学校主键或录取计数异常');
  for(const year of manifest.years)for(const batch of [3,4])
    expect(admissions.some(row=>row.year===year && row.batch===batch && Number.isFinite(row.cutoffScore)),year+'年第'+batch+'批无分数');
  for(const item of guide.records){
    const s=schoolById.get(item.schoolId);
    expect(s?.planGuide?.guideRow===item.guideRow && s.annualFee===item.annualFee && s.boarding===(item.beds>0),'学校计划核验失败：'+item.programName);
  }
  const currentSchoolIds = new Set(admissions.filter((row) => row.year === 2026).map((row) => row.schoolId));
  const missingLocations = [...currentSchoolIds].filter((schoolId) => !schoolById.get(schoolId)?.campusDistrict);
  expect(missingLocations.length === 0, `2026 current schools missing verified campus districts: ${missingLocations.length}`);
} catch {
  failures.push('school location validation files are not valid JSON');
}

for (const file of ['app.js', 'engine.js', 'navigation.js', 'styles.css', 'favicon.svg', 'assets/og-cover.png', 'assets/previews/direction-result.webp', 'assets/previews/target-result.webp', 'assets/previews/analysis-score.webp', 'special/index.html', 'special/app.js', 'special/special.css', 'unlock/index.html', 'unlock/unlock.js', 'unlock/unlock.css', 'data/first-batch-2026.json', 'data/schools.json', 'data/admissions.json', 'data/allocations-2026.json']) {
  const stat = await fs.stat(path.join(appDir, file)).catch(() => null);
  expect(Boolean(stat?.isFile()), `缺少 ${file}`);
}
for (const file of ['experience.css','experience.js','site-shell.js','school-service.js','workspace-store.js','parent-copy.js','region-preference.js','schools/index.html','schools/detail/index.html','schools/compare/index.html','plans/index.html','plans/compare/index.html','admissions/index.html','my/index.html','assets/campus-editorial-20261005.webp','unlock/validation.js']) {
  const stat=await fs.stat(path.join(appDir,file)).catch(()=>null);
  expect(Boolean(stat?.isFile()),`改版缺少 ${file}`);
}
const shell=await read('site-shell.js');
for(const file of ['target-order.js','quota/transfer.js','special/filters.js','wish-plan.js','wish.css','decision-experience.js','policy-context.js','score-distribution.js'])
  expect(Boolean(await fs.stat(path.join(appDir,file)).catch(()=>null)),'缺少心愿分析依赖：'+file);
expect(!await fs.stat(path.join(appDir,'research')).catch(()=>null),'研究资料不得进入公开构建');
expect(shell.includes('查学校')&&shell.includes('我的方案')&&shell.includes('我的')&&!shell.includes("['/admissions/','招生信息']"),'批次改版导航缺少主要入口');
expect(index.includes('batch-entry-grid')&&index.includes('./quota/')&&mainApp.includes('generateUnifiedPlan'),'批次入口或统一志愿流程缺失');
for(const file of ['workflow-ui.js','batch-layout.css','quota/index.html','quota/quota.js'])expect(Boolean(await fs.stat(path.join(appDir,file)).catch(()=>null)),`批次改版缺少 ${file}`);
expect(mainApp.includes('invalidateResult')&&mainApp.includes('undoPlan')&&mainApp.includes('saveAsPlan'),'方案状态与撤销不完整');
for(const privatePath of ['docs','research','qa','miniprogram','.workbuddy','handover-2026-07-25.md','serial-key/API.md']){
  expect(!await fs.stat(path.join(appDir,privatePath)).catch(()=>null),`发布包泄漏内部资料：${privatePath}`);
}

const assets=(await fs.readdir(appDir,{recursive:true})).map(f=>f.split(path.sep).join('/'));
const available=new Set(assets);
const revisions=new Set();
let dependencyCount=0;
for(const file of assets.filter(f=>/\.(html|css|js)$/.test(f))){
  const source=await read(file);
  // Same-origin literal module imports, stylesheets, scripts and @imports.
  const imports=/(?:\b(?:src|href)\s*=\s*|\bfrom\s+|\bimport\s*\(?\s*|@import\s+)(["'`])((?!\/\/)[-\w./]+\.(?:js|css))(\?[^"'`\s]*)?\1/g;
  for(const [, ,url,query] of source.matchAll(imports)){
    const ref=path.posix.resolve('/',path.posix.dirname(file),url).slice(1);
    expect(available.has(ref),'静态资源不存在：'+file+' → '+ref);
    expect(/^\?v=[0-9a-f]{16}$/.test(query||''),'资源未带统一版本：'+file+' → '+url);
    if(query)revisions.add(query);
    dependencyCount++;
  }
}
expect(revisions.size===1 && dependencyCount>20,'网页引用了不同的脚本或样式版本');
console.log('Checked '+dependencyCount+' script/style references, '+revisions.size+' revision');
if (failures.length) {
  console.error(`中考助手构建检查失败，共${failures.length}项：`);
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}
console.log(`中考助手构建检查通过：${manifest.version}，${manifest.counts.allocations}条名额分配记录。`);
