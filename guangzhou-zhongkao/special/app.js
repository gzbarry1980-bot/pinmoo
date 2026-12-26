import {installFirstOther} from './other-programs.js';
import {setupProjectArchive} from './plan-history.js';
import {specialMatch} from './filters.js';
import {DISTRICTS} from '../school-service.js';
import {currentProjects,projectDetails} from '../talent-projects.js';
import {autonomousHistory} from '../autonomous-history.js';
import {simplifyVisibleCopy} from '../parent-copy.js';
import {foldSpecialInformation} from '../workflow-ui.js?v=20261013-school';
foldSpecialInformation();
const DATA_URL = '../data/first-batch-2026.json';
const EVENTS_URL = '../data/autonomous-school-events-2026.json';
const RESULTS_URL = '../data/autonomous-results.json';
const state = { mode: 'talent', data: null, events: null, results: null, selectedAutonomousSchoolId: null };
const $ = (selector) => document.querySelector(selector);
const navigateTo = (target, options = {}) => {
  if (window.ZhongkaoNavigation?.scrollTo(target, options)) return;
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  element?.scrollIntoView({ behavior: 'smooth', block: options.block || 'start' });
};
const PROJECT_GROUPS = [
  { label: '球类项目', items: ['足球', '男子足球', '女子足球', '篮球', '男子篮球', '女子篮球', '排球', '男子排球', '女子排球', '羽毛球', '乒乓球', '网球', '手球', '曲棍球', '棒垒球', '棒球', '毽球', '匹克球'] },
  { label: '田径、水上与户外', items: ['田径', '游泳', '定向越野', '攀岩', '冰雪运动'] },
  { label: '综合体育', items: ['武术', '击剑', '跆拳道', '射击', '科技体育', '无线电测向', '棋类', '跳绳', '啦啦操', '健美操', '艺术体操', '体育舞蹈', '飞镖'] },
  { label: '音乐、舞蹈与美术', items: ['舞蹈', '合唱', '交响乐', '民乐', '古琴', '美术', '书法'] },
  { label: '语言与非遗', items: ['语言艺术', '粤剧', '非遗粤歌', '剪纸', '版画', '灰塑', '压花', '非遗广彩'] }
];

function escapeHtml(value = '') {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
}

function setMode(mode) {
  const switched=state.mode!==mode;
  if(state.data && !switched)return;
  state.mode = mode;
  const url=new URL(location.href);
  if(url.searchParams.get('mode')!==mode){
    url.searchParams.set('mode',mode);
    history.replaceState(history.state,'',url);
  }
  for(const link of document.querySelectorAll('a[href*="special/?mode="]')){
    const active=new URL(link.href).searchParams.get('mode')===mode;
    link.classList.toggle('is-current',active);
    if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');
  }
  const isTalent = mode === 'talent';
  $('#talentTab').classList.toggle('active', isTalent);
  $('#talentTab').setAttribute('aria-selected', String(isTalent));
  $('#autonomousTab').classList.toggle('active', !isTalent);
  $('#autonomousTab').setAttribute('aria-selected', String(!isTalent));
  $('#talentStatusField').hidden = !isTalent;
  $('#graduatePrompt').textContent=isTalent?'是否为应届初中毕业生或返穗生':'是否为2026届初中应届毕业生';
  $('#guangzhouConnection').closest('label').hidden=isTalent;
  if(switched)$('#currentGraduate').value='unknown';
  $('#talentProjectPicker').hidden = !isTalent;
  $('#projectArchive').hidden=!isTalent;
  $('#qualificationForm').classList.toggle('autonomous-mode', !isTalent);
  $('#qualificationStepLabel').textContent = isTalent ? '按特长找学校' : '通用条件核对（选填）';
  $('#qualificationTitle').textContent = isTalent ? '选择特长项目' : '通用资格自检（选填）';
  const qualificationCard=$('.qualification-card'),schoolSection=$('.school-section');
  if(qualificationCard&&schoolSection){if(isTalent)schoolSection.before(qualificationCard);else schoolSection.after(qualificationCard);}
  $('#optionalCheckNote').textContent = isTalent
    ? '资格自检仅供参考，以官方审核与测试为准。'
    : '资格自检仅供参考，不替代报名、审核与考核。';
  state.selectedAutonomousSchoolId = null;
  $('#autonomousSchoolChecker').hidden = true;
  $('#autonomousCheckerForm').hidden = true;
  $('#autonomousSchoolResult').hidden = true;
  $('#schoolSearch').value = '';
  $('#districtFilter').value = '';
  $('#scopeFilter').value = '';
  $('#viewMatchedSchools').disabled = !isTalent || !$('#talentProject').value;
  $('#schoolTitle').textContent = isTalent ? '查找特长项目与对应学校' : '查看目标校开放日与往年自招成绩';
  $('#schoolStepLabel').textContent = isTalent ? '对应学校' : '学校资料与历史参考';
  $('.compact-back').textContent=isTalent?'← 重选特长项目':'核对通用条件 ↓';
  $('#schoolSearch').placeholder = isTalent ? '例如：培正、足球、民乐' : '例如：华附、执信、越秀';
  renderEligibilityPrompt();
  if(state.data)restoreFilters();
  renderSchools();
}

function renderEligibilityPrompt() {
  const result = $('#eligibilityResult');
  result.removeAttribute('data-level');
  result.innerHTML = state.mode === 'talent'
    ? '<strong>先选特长项目，再核对“学校＋项目”</strong><p>例如只知道自己踢足球，可以先选“足球”，系统会汇总所有相关学校；最终仍须通过对应学校、对应项目的专业测试。</p>'
    : '<strong>需要时再核对通用条件</strong><p>如果只是了解目标校，可以直接查看上方开放日和往年自招成绩；若准备进一步核对，再按所选学校查看报名、审核和考核状态。</p>';
}

function assessEligibility(event) {
  event.preventDefault();
  const graduate = $('#currentGraduate').value;
  const connection = $('#guangzhouConnection').value;
  const publicEligible = $('#publicEligible').value;
  const candidateType = $('#candidateType').value;
  const result = $('#eligibilityResult');
  let level = 'pass';
  let title = '可继续核查学校条件';
  let message = '';

  if (graduate === 'no' || (state.mode==='autonomous' && connection === 'no')) {
    level = 'stop';
    title = '当前不符合2026通用报考条件';
    message = state.mode==='autonomous'?'自主招生要求具有广州户籍或学籍的应届初中毕业生。':'特长生要求初中应届毕业生或返穗生。特殊情况请向招考部门核实。';
  } else if (graduate === 'unknown' || (state.mode==='autonomous' && connection === 'unknown') || candidateType === 'other') {
    level = 'pending';
    title = '基础身份条件需要先核实';
    message = '请确认毕业生身份，并在学校筛选区选择实际考生类别。';
  } else if (publicEligible !== 'yes') {
    level = 'pending';
    title = '公办学校报考条件待核实';
    message = '大多数项目为公办普通高中。若不符合公办高中报考条件，只能继续核查民办学校及其招生简章，不能据此填报公办学校。';
  } else if (state.mode === 'talent') {
    const project = $('#talentProject').value;
    const status = $('#talentStatus').value;
    if (!project) {
      level = 'pending';
      title = '请先选择孩子的特长项目';
      message = '选择“足球”等项目后，系统会汇总所有相关学校，再逐校核对招生范围和专业测试资格。';
    } else if (status !== 'passed') {
      level = status === 'none' ? 'stop' : 'pending';
      title = status === 'none' ? '当前不能填报对应特长生志愿' : '先完成对应项目专业测试';
      message = '专业测试必须对应到具体学校和具体项目。未参加、未通过或尚未确认时，不应把该项目填入第一批特长生志愿。';
    } else {
      message = '通用条件初筛通过。请在下方找到已通过测试的对应学校和项目，再核对招生范围、录取控制要求及官方公示。';
    }
  } else {
    title = '通用条件初筛完成，下一步选择学校';
    message = '请从上方自主招生学校中选择一所，再核对这所学校的报名、资格审核和综合能力考核状态。资格只对对应学校有效。';
  }
  result.dataset.level = level;
  result.innerHTML = `<strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p>`;
  if (level !== 'stop') {
    const needsProject = state.mode === 'talent' && !$('#talentProject').value;
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'eligibility-next';
    action.textContent = needsProject ? '先选择孩子的特长项目' : state.mode === 'autonomous' ? '继续选择自主招生学校' : '继续查看匹配学校';
    action.addEventListener('click', () => navigateTo(needsProject ? $('#talentProject') : $('#schoolTitle')));
    result.append(action);
  }
  navigateTo(result, { block: 'nearest' });
}

function uniqueDistricts() {
  const records = [...state.data.specialTalent, ...state.data.autonomous];
  return [...new Set(records.map((row) => row.district).filter((value) => value && !/未标明/.test(value)))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
}

function talentRecords() {
  return state.data.specialTalent.filter((row) => row.pathway === '普通高中特长生');
}

function projectMatches(keyword) {
  return talentRecords().filter((row) => currentProjects(row,keyword).length>0);
}

function projectSchoolCount(keyword) {
  return new Set(projectMatches(keyword).map((row) => row.schoolName.replace(/（足球人才培养改革试点）/g, ''))).size;
}

function populateTalentProjects() {
  const groups = PROJECT_GROUPS.map((group) => {
    const options = group.items
      .map((keyword) => ({ keyword, count: projectSchoolCount(keyword) }))
      .filter((item) => item.count > 0)
      .map((item) => `<option value="${escapeHtml(item.keyword)}">${escapeHtml(item.keyword)}（${item.count}所）</option>`)
      .join('');
    return options ? `<optgroup label="${escapeHtml(group.label)}">${options}</optgroup>` : '';
  }).join('');
  $('#talentProject').innerHTML = '<option value="">请先选择，例如：足球</option>' + groups;
}

function applyTalentProject(restoring=false) {
  if(restoring!==true) {
    $('#schoolSearch').value='';
    $('#talentStatus').value='unknown';
    renderEligibilityPrompt();
  }
  const keyword = $('#talentProject').value;
  $('#viewMatchedSchools').disabled = !keyword;
  if (!keyword) {
    $('#talentProjectInsight').innerHTML = '<strong>不知道学校也没关系</strong><span>先选择项目，系统会自动筛出所有相关学校。</span>';
  } else {
    const records = projectMatches(keyword);
    const schools = projectSchoolCount(keyword);
    const reformCount = records.filter((row) => row.schoolName.includes('足球人才培养改革试点')).length;
    const extra = keyword === '足球' && reformCount ? `，其中${reformCount}条为足球人才培养改革试点` : '';
    $('#talentProjectInsight').innerHTML = `<strong>${escapeHtml(keyword)}：找到${schools}所学校</strong><span>共${records.length}条学校／项目记录${escapeHtml(extra)}，可继续按区域和招生范围缩小。</span>`;
  }
  renderSchools();
}

function filteredRecords() {
  const filters={mode:state.mode,candidateType:$('#candidateType').value,area:$('#areaFilter').value,
    project:$('#talentProject').value,search:$('#schoolSearch').value,
    district:$('#districtFilter').value,scope:$('#scopeFilter').value};
  const records=state.mode==='talent'?talentRecords():state.data.autonomous;
  return records.filter(row=>specialMatch(row,filters));
}

function talentCard(row) {
  const keyword=$('#talentProject').value;
  const search=$('#schoolSearch').value.trim();
  const projects=currentProjects(row,keyword,search);
  const url=state.data.sources.find(source=>source.id===row.sourceId)?.url;
  const name=escapeHtml(row.schoolName.replace('（足球人才培养改革试点）',''));
  const title=row.campusId?'<a href="/schools/detail/?id='+escapeHtml(row.campusId)+'">'+name+'</a>':name;
  const cap=row.migrantPlanCap===null?'不限':row.migrantPlanCap+'人';
  const total=row.footballPilot?'试点计划':'本校普通特长计划';
  return `<article class="school-card">
    <div class="school-card-head"><div><h3>${title}</h3><p>${escapeHtml(row.district)} · ${escapeHtml(row.ownership)}</p></div><span class="school-badge">${row.footballPilot?'足球试点':'普通特长'}</span></div>
    <div class="school-card-body">
      <div class="fact-grid">
        <div class="fact"><span>户籍生范围</span><strong>${escapeHtml(row.scope)}</strong></div>
        <div class="fact"><span>随迁子女范围</span><strong>${escapeHtml(row.migrantScope)}</strong></div>
        <div class="fact"><span>${total}</span><strong>${row.totalPlan}人</strong></div>
      </div>
      ${projects.length>1?'<p>'+escapeHtml(projects.map(p=>p.name).join('、'))+'</p>':''}
      ${projectDetails(row,state.data,projects,!!keyword||projects.length<row.projects.length)}
      <div class="school-links"><a class="school-link" href="${escapeHtml(url)}#page=${row.sourcePage}" target="_blank" rel="noreferrer">2026 招生计划原表 ↗</a><button class="ghost-button" type="button" data-past-talent="${escapeHtml(row.schoolName)}">查该校往年计划</button><small>该计划随迁子女上限：${cap}</small></div>
    </div>
  </article>`;
}

function autonomousResultReference(row) {
  if(!state.results) return '<p class="note">历史结果加载失败，请刷新重试。</p>';
  return autonomousHistory(state.results.records.filter(r=>r.schoolId===row.schoolId),state.autoPlans?.records?.filter(r=>r.schoolId===row.schoolId));
}

function autonomousCard(row) {
  const selected = row.schoolId === state.selectedAutonomousSchoolId;
  const eventRecords = state.events?.events?.filter((event) => event.schoolId === row.schoolId) || [];
  const eventSources = new Map((state.events?.sources || []).map((source) => [source.id, source]));
  const eventContent = eventRecords.length
    ? eventRecords.map((event) => {
      const source = eventSources.get(event.sourceId);
      const sourceLink = source ? `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">查看活动来源 →</a>` : '';
      return `<div class="school-event-item"><strong>${escapeHtml(event.type)} · ${escapeHtml(event.status)}</strong><span>${escapeHtml(event.dateDisplay)}${event.location ? ` · ${escapeHtml(event.location)}` : ''}</span><small>${escapeHtml(event.note)}</small>${sourceLink}</div>`;
    }).join('')
    : '<div class="school-event-item is-pending"><strong>暂未收录已核验的2026公开活动</strong><span>不代表学校没有开放日或校庆日；请留意学校官网、官微及2027年自主招生简章。</span></div>';
  return `<article class="school-card">
    <div class="school-card-head"><div><h3><a href="/schools/detail/?id=${escapeHtml(row.schoolId)}">${escapeHtml(row.schoolName)}</a></h3><p>${escapeHtml(row.district)} · ${escapeHtml(row.affiliation)} · ${escapeHtml(row.ownership)}</p></div><span class="school-badge">自主招生</span></div>
    <div class="school-card-body">
      <div class="fact-grid"><div class="fact"><span>招生范围</span><strong>${escapeHtml(row.scope)}</strong></div><div class="fact"><span>招生计划</span><strong>${escapeHtml(row.plan)}人</strong></div><div class="fact"><span>随迁子女上限</span><strong>${escapeHtml(row.migrantPlanCap ?? '不限')}</strong></div></div>
      ${autonomousResultReference(row)}
      <div class="requirement-box"><span>录取门槛</span><p>${escapeHtml(row.cutoff)}（${row.control}分）；参考科目等级最低要求 ${escapeHtml(row.referenceGrade || '以简章为准')}。</p></div>
      <div class="project-box"><span>学校个性化资格</span><p>学科特长、创新潜质、材料要求和综合能力考核办法因校而异，必须查看该校2026官方简章。</p></div>
      <div class="school-event-box"><span>学校公开活动（仅作了解与咨询）</span>${eventContent}</div>
      <p class="admission-route-note">自主招生不在开放日办理。2026年考生报名为5月12日9:00—5月15日18:00，须通过中考服务平台完成；活动日不能替代报名、资格审核或综合能力考核。</p>
      <div class="autonomous-card-actions"><button class="select-autonomous-school" data-select-autonomous="${escapeHtml(row.schoolId)}" type="button" ${selected ? 'disabled' : ''}>${selected ? '正在核查这所学校' : '选择这所学校核查资格'}</button><a class="school-link" href="${escapeHtml(row.prospectusUrl)}" target="_blank" rel="noreferrer">查看2026官方简章 →</a></div>
    </div>
  </article>`;
}

function selectAutonomousSchool(schoolId) {
  const school = state.data.autonomous.find((row) => row.schoolId === schoolId);
  if (!school) return;
  state.selectedAutonomousSchoolId = schoolId;
  $('#autonomousCheckerTitle').textContent = school.schoolName;
  $('#autonomousCheckerMeta').textContent = `${school.district} · ${school.ownership} · 招生范围${school.scope}。请按这所学校的实际审核结果选择状态。`;
  $('#autonomousStatus').value = 'unknown';
  $('#autonomousSchoolChecker').hidden = false;
  $('#autonomousCheckerForm').hidden = false;
  $('#autonomousSchoolResult').hidden = true;
  renderSchools();
  navigateTo($('#autonomousSchoolChecker'));
}

function checkAutonomousSchoolStatus() {
  const school = state.data.autonomous.find((row) => row.schoolId === state.selectedAutonomousSchoolId);
  if (!school) return;
  const status = $('#autonomousStatus').value;
  const outcomes = {
    unknown: ['pending', '先向该校确认资格状态', '查看该校官方简章、资格审核名单或中考服务平台；不能用其他学校的审核结果代替。'],
    'not-registered': ['stop', '尚未报名该校，当前不能填报', '自主招生须先完成该校报名和资格审核。请核对当年报名时间；逾期后不能以其他学校资格替代。'],
    pending: ['pending', '等待该校资格审核结果', '审核通过并取得该校综合能力考核资格后，才能进入下一阶段。现阶段不要把“已报名”理解为“可填志愿”。'],
    assessment: ['pending', '先核对条件、填报志愿，再参加考核', '你已进入该校考核名单。若选它，在第一批填报 1 个自招志愿，中考笔试结束后参加该校考核。还须符合录取参考科目和学校简章要求。'],
    qualified: ['pending', '核对成绩并等待正式录取结果', `仍须同时达到${school.cutoff || '学校录取控制线'}及参考科目等级要求；第一批自主招生只能填1所学校。`],
    failed: ['stop', '当前不能填报这所学校的自主招生志愿', '未进入该校考核名单时，不能使用其他学校的资格填报本校。可返回学校列表核对另一所已取得资格的学校。']
  };
  const blocked=$('#currentGraduate').value==='no' || $('#guangzhouConnection').value==='no' ||
    (school.ownership==='公办' && $('#publicEligible').value==='no');
  const [level, title, message] = blocked && ['assessment','qualified'].includes(status)
    ? ['pending','所选状态与通用条件不一致','请核对资格名单、考生身份及公办报考条件，再向学校确认。'] : outcomes[status];
  const result = $('#autonomousSchoolResult');
  result.dataset.level = level;
  result.innerHTML = `<strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p><a href="${escapeHtml(school.prospectusUrl)}" target="_blank" rel="noreferrer">查看${escapeHtml(school.schoolName)}2026官方简章 →</a>`;
  result.hidden = false;
}

function renderSchools() {
  if (!state.data) return;
  const records = filteredRecords();
  const type=$('#candidateType').value;
  $('#areaFilterLabel').textContent=type==='migrant'?'考生学籍区':'考生升学区';
  $('#areaHint').textContent=state.mode==='talent'
    ? (type==='other'?'当前合并显示不同考生类别，可选类别缩小范围。':'按该项目公布的招生范围筛选。')+'校址所在区只看学校位置。'
    : '区属公办自招按本区筛选，越秀、荔湾、海珠各自独立。报名最多 2 所，入围后只填 1 所。';
  if(state.selectedAutonomousSchoolId && !records.some(r=>r.schoolId===state.selectedAutonomousSchoolId)){
    state.selectedAutonomousSchoolId=null;
    $('#autonomousSchoolChecker').hidden=true;
    $('#autonomousSchoolResult').hidden=true;
  }
  saveFilters();
  $('#schoolSummary').textContent = state.mode === 'talent'
    ? `${$('#talentProject').value||'全部项目'} · ${records.length} 条计划。招生范围按${type==='migrant'?'随迁子女':type==='other'?'全部类别':'户籍生'}筛选，文化分只看门槛。`
    : `显示${records.length}所目标学校；每所卡片提供公开活动、2022—2026年同名校区自招记录和官方简章入口。`;
  $('#schoolGrid').innerHTML = records.map((row) => state.mode === 'talent' ? talentCard(row) : autonomousCard(row)).join('');
  $('#emptyState').hidden = records.length > 0;
  simplifyVisibleCopy($('#schoolGrid'));
  document.querySelectorAll('[data-select-autonomous]').forEach((button) => button.addEventListener('click', () => selectAutonomousSchool(button.dataset.selectAutonomous)));
}

function renderSources() {
  const sources = [...new Map([...state.data.sources, ...(state.events?.sources || []), ...(state.results?.sources || [])].map((source) => [source.id || source.url, source])).values()];
  $('#sourceList').innerHTML = sources.map((source) => `<a href="${escapeHtml(source.url)}" target="_blank" rel="noreferrer">${escapeHtml(source.title)} →</a>`).join('');
}

async function initialize() {
  try {
    const [response, eventResponse, resultResponse, autoPlans] = await Promise.all([
      fetch(DATA_URL,{cache:'no-cache'}),
      fetch(EVENTS_URL,{cache:'no-cache'}).catch(() => null),
      fetch(RESULTS_URL,{cache:'no-cache'}).catch(() => null),
      fetch('../data/autonomous-plan-history.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null)
    ]);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
    state.events = eventResponse?.ok ? await eventResponse.json() : null;
    state.autoPlans=autoPlans;
    state.results = resultResponse?.ok ? await resultResponse.json() : null;
    $('#dataVersion').textContent = `2026官方资料 · 自主招生结果2022—2026 · ${state.data.version}`;
    $('#talentCount').textContent = `${state.data.counts.generalHighSchoolTalentEntries}条学校／项目记录`;
    $('#autonomousCount').textContent = `${state.data.counts.autonomousSchools}所学校`;
    const districtFilter = $('#districtFilter');
    districtFilter.insertAdjacentHTML('beforeend', uniqueDistricts().map((district) => `<option value="${escapeHtml(district)}">${escapeHtml(district)}</option>`).join(''));
    populateTalentProjects();
    setupProjectArchive(state.data);
    $('#areaFilter').insertAdjacentHTML('beforeend',DISTRICTS.map(d=>'<option>'+d+'</option>').join(''));
    restoreFilters();
    renderSources();
    renderSchools();
  } catch (error) {
    $('#dataVersion').textContent = '数据加载失败';
    $('#schoolGrid').innerHTML = `<div class="empty-state"><strong>暂时无法读取资料</strong><p>${escapeHtml(error.message)}。请稍后刷新页面。</p></div>`;
  }
}

// Store only the school query and public filters in this tab. Never persist
// the child's qualification, category, area or chosen school's exam status.
function saveFilters(){
  try {
    const filters={};
    for(const k of ['districtFilter','scopeFilter','talentProject'])filters[k]=$('#'+k).value;
    sessionStorage.setItem('gz-special-filters-'+state.mode,JSON.stringify(filters));
  } catch {}
}
function restoreFilters(){
  try {
    const saved=JSON.parse(sessionStorage.getItem('gz-special-filters-'+state.mode)||'{}');
    for (const k of ['districtFilter','scopeFilter','talentProject']){
      const el=$('#'+k);
      if((k!=='talentProject'||state.mode==='talent') && [...el.options].some(o=>o.value===saved[k]))el.value=saved[k];
    }
  } catch {}
  if(state.mode==='talent' && $('#talentProject').value)applyTalentProject(true);
}

$('#talentTab').addEventListener('click', () => setMode('talent'));
$('#autonomousTab').addEventListener('click', () => setMode('autonomous'));
$('#qualificationForm').addEventListener('submit', assessEligibility);
$('#checkAutonomousStatus').addEventListener('click', checkAutonomousSchoolStatus);
$('#changeAutonomousSchool').addEventListener('click', () => {
  state.selectedAutonomousSchoolId = null;
  $('#autonomousSchoolChecker').hidden = true;
  $('#autonomousCheckerForm').hidden = true;
  $('#autonomousSchoolResult').hidden = true;
  renderSchools();
  navigateTo($('#schoolTitle'));
});
for (const id of ['schoolSearch', 'districtFilter', 'scopeFilter']) $(id.startsWith('#') ? id : `#${id}`).addEventListener('input', renderSchools);
$('#talentProject').addEventListener('change', applyTalentProject);
$('#viewMatchedSchools').addEventListener('click', () => navigateTo($('#schoolTitle')));
for(const id of ['candidateType','areaFilter'])$('#'+id).addEventListener('change',()=>{
  if(id==='candidateType')$('#areaFilter').value='';
  renderEligibilityPrompt();
  $('#autonomousSchoolResult').hidden=true;
  renderSchools();
});
$('#qualificationForm').addEventListener('change',()=>{renderEligibilityPrompt();$('#autonomousSchoolResult').hidden=true;});
$('#autonomousStatus').addEventListener('change',()=>{$('#autonomousSchoolResult').hidden=true;});
$('#clearFilters').addEventListener('click', () => { $('#candidateType').value='other';$('#areaFilter').value='';$('#talentStatus').value='unknown';$('#autonomousSchoolResult').hidden=true;renderEligibilityPrompt(); $('#schoolSearch').value = ''; $('#districtFilter').value = ''; $('#scopeFilter').value = ''; $('#talentProject').value = ''; $('#viewMatchedSchools').disabled = true; $('#talentProjectInsight').innerHTML = '<strong>不知道学校也没关系</strong><span>先选择项目，系统会自动筛出所有相关学校。</span>'; renderSchools(); });
// 支持从首页次要入口直达对应标签：?mode=autonomous 打开自主招生，默认特长生
const initialMode = new URLSearchParams(location.search).get('mode');
setMode(initialMode === 'autonomous' ? 'autonomous' : 'talent');
installFirstOther();
initialize();
