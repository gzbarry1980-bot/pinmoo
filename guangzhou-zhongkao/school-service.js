// Shared, read-only school index. Missing data is never converted to zero.
import {previousProgramNames,comparableRecords} from './program-history.js';
import {latestAdmissionYear} from './policy-context.js';
import {selectRecord} from './engine.js?v=20261025-flow-r2';
export const DISTRICTS = ['荔湾区','越秀区','海珠区','天河区','白云区','黄埔区','番禺区','花都区','南沙区','从化区','增城区'];
export const POPULATIONS = { '户籍生':'户籍生', '随迁子女':'随迁子女', '外区生':'外区生' };
export const normalize = value => String(value || '').replace(/[\s（）()·]/g,'').toLowerCase();
const aliases = [
  ['华附','华南师范大学附属中学'], ['省实','广东实验中学'],
  ['铁一','广州市铁一中学'], ['广雅','广东广雅中学'], ['广附','广州大学附属中学'], ['广大附中','广州大学附属中学'], ['广外','广州外国语学校'],
  ['执信','广州市执信中学'], ['培正','广州市培正中学'],
  ['清华附中','清华大学附属中学'], ['北师大','北京师范大学']
];
// Use complete ordinal tokens: “6中” must not match “16中”, and a campus
// suffix must not turn a search into a school-to-school identity merge.
function numberValue(digits) {
  if(/^\d+$/.test(digits))return Number(digits);
  const values='零一二三四五六七八九';
  const read=s=>Number([...s].map(n=>values.indexOf(n==='〇'?'零':n)).join(''));
  if(!digits.includes('十'))return read(digits);
  const [tens,units]=digits.split('十');
  return (tens?read(tens):1)*10+read(units);
}
function numberSearch(name,query) {
  const number=/^第?([0-9零〇一二三四五六七八九十]+)(?:中学|中)(.*)$/;
  const q=query.replace(/^广州市?/,'').match(number);
  if(!q)return null;
  const match=name.match(/第([0-9零〇一二三四五六七八九十]+)中学(.*)$/);
  if(!match||numberValue(match[1])!==numberValue(q[1]))return false;
  if(/^(本部|校本部)(校区)?$/.test(q[2]))return !match[2]||/^(校?本部)(校区)?$/.test(match[2]);
  return match[2].includes(q[2]);
}
export function matchesSchool(school, query) {
  const q = normalize(query).normalize('NFKC');
  if (!q) return true;
  const name = normalize(school.name);
  if(previousProgramNames(school.name).some(previous=>normalize(previous).includes(q)))return true;
  const numbered=numberSearch(name,q);
  if(numbered!==null)return numbered;
  if (name.includes(q)) return true;
  return aliases.some(([short, full]) => q.startsWith(short) && name.includes(normalize(full)) && name.includes(q.slice(short.length)));
}
// Only use the extended edition view on school detail. Saved IDs, replay
// results, and table lookups keep their year-specific identity.
export function editionRows(data,id) {
  const school=data.schools.find(s=>s.id===id);
  if(!school||!previousProgramNames(school.name).length)return data.admissions.filter(r=>r.schoolId===id);
  return [3,4].flatMap(batch=>comparableRecords(data.admissions,{schoolId:id,batch}));
}
export function currentEdition(data,school) {
  if(!school||!data.manifest?.latestAdmissionYear)return null;
  const latest=data.manifest.latestAdmissionYear;
  const successor=data.schools.find(s=>previousProgramNames(s.name).includes(school.name)&&
    data.admissions.some(r=>r.schoolId===s.id&&r.year===latest));
  return successor||null;
}
export function historyFor(data, id, filters = {}) {
  const raw=filters.includeFormer?editionRows(data,id):data.admissions;
  return raw.filter(r => r.schoolId === id &&
    (!filters.year || r.year === Number(filters.year)) &&
    (!filters.batch || r.batch === Number(filters.batch)) &&
    (filters.candidateType==='仅民办' ? r.ownership==='民办' && (r.unifiedThreshold || r.candidateType==='随迁子女') :
      !filters.candidateType || r.candidateType === filters.candidateType || r.unifiedThreshold && filters.candidateType==='随迁子女'))
    .sort((a,b) => b.year-a.year || a.batch-b.batch || a.candidateType.localeCompare(b.candidateType,'zh'));
}
export function latestRecord(data, id, filters = {}) {
  return historyFor(data,id,filters)[0] || null;
}
// Reuse the simulation's category/scope selection for a saved candidate. An
// explicit comparison category is a reference view, not a qualification claim.
export function schoolReferenceRows(data,id,filters={},profile=null) {
  const {candidateType,...rest}=filters;
  if(candidateType&&candidateType!=='auto')return historyFor(data,id,filters);
  if(!profile)return historyFor(data,id,{...rest,candidateType:'户籍生'});
  const rows=historyFor(data,id,rest),groups=new Map();
  for(const row of rows){const key=`${row.year}|${row.batch}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
  return [...groups.values()].map(possible=>selectRecord(possible,profile,{batch:possible[0].batch})).filter(Boolean);
}
export function schoolReferenceRecord(data,id,filters={},profile=null){return schoolReferenceRows(data,id,filters,profile)[0]||null;}
export function schoolDistrict(school) {
  const district = school.campusDistrict || school.district;
  return district && !['未核准', '未标明', '全市', '老三区'].includes(district)
    ? district : '校区区域暂未收录';
}
export function schoolLocation(school){
  const raw=school.campusAddress||'';
  const start=raw.search(/广州市|广东省|(?:越秀|荔湾|海珠|天河|白云|黄埔|番禺|花都|南沙|从化|增城)区/);
  const contactPart=start>0?raw.slice(0,start):'';
  const phones=[...new Set(contactPart.match(/(?<!\d)(?:0\d{2,3}-?\d{7,8}|1[3-9]\d{9}|\d{8})(?!\d)/g)||[])];
  return {address:school.planGuide?.address || (start>0?raw.slice(start):raw),phones};
}
export const FEE_RULE_URL='https://fgw.gz.gov.cn/gkmlpt/content/10/10497/post_10497500.html';
// Do not overwrite the directory's original fee fields. Only reference the
// city's published rate for a documented city/district ordinary programme.
export function cityTuition(school) {
  const guide=school?.planGuide;
  if(!guide || guide.year!==2026 || Number.isFinite(school.annualFee) ||
     school.ownership!=='公办' || guide.ownership!=='公办' ||
     !/^(市属|.+区属)$/.test(school.administrativeAffiliation||'') ||
     !/^(?:国家级示范性|广州市示范性|省一级)普通高中$/.test(guide.designation||'') ||
     guide.requiresSpecialStatus || guide.englishMinimum ||
     /中外合作|国际课程|综合高中|国际部|港澳台?班/.test(school.name||''))return null;
  return 1175*2;
}
export function feeLabel(school) {
  const guide=school.planGuide;
  const standard=cityTuition(school);
  if(standard)return '学费约 '+standard.toLocaleString('zh-CN')+' 元/年（市定标准，按两学期）';
  if(!Number.isFinite(school.annualFee))return guide?.feeBasis||'费用待核实';
  const amount=school.annualFee.toLocaleString('zh-CN')+(guide?.annualFeeMax?'–'+guide.annualFeeMax.toLocaleString('zh-CN'):'');
  return amount+' 元/年'+(guide?.feeBasis?'（'+guide.feeBasis+'）':'');
}
export function bedLabel(school) {
  if(school.planGuide)return school.planGuide.beds?'总宿位 '+school.planGuide.beds+' 个':'当年无宿位';
  return school.boarding==null?'宿位待核实':school.boarding?'有宿位，资格待核实':'无宿位';
}
export function programScope(school) {
  const g=school.planGuide;
  if(!g)return (school.admissionScopes||[]).filter(scope=>scope!=='送生初中').join('、')||'依招生简章核对';
  return g.householdScope===g.migrantScope ? g.householdScope : '户籍生：'+g.householdScope+'；随迁子女：'+g.migrantScope;
}
export function filterSchools(data, filters = {}) {
  const rows = data.schools.filter(s => matchesSchool(s,filters.query) &&
    (!filters.district || schoolDistrict(s) === filters.district) &&
    (!filters.boarding||s.planGuide?.year===2026&&s.planGuide.beds>0) &&
    (!filters.ownership || s.ownership === filters.ownership) &&
    (!filters.batch || historyFor(data,s.id,{batch:filters.batch}).length) &&
    (!filters.autonomous || data.special?.autonomous?.some(r=>r.schoolId===s.id)) &&
    (!filters.talent || data.special?.specialTalent?.some(r=>(r.campusId??r.schoolId)===s.id && (r.projectSummary||'').includes(filters.talent))) &&
    (!filters.favorites || filters.favorites.includes(s.id)));
  const currentIds=new Set(data.admissions.filter(r=>r.year===data.manifest?.latestAdmissionYear).map(r=>r.schoolId));
  return rows.sort((a,b)=> {
    if(filters.query&&!filters.favorites){
      const active=Number(currentIds.has(b.id))-Number(currentIds.has(a.id));
      if(active)return active;
    }
    if (filters.sort === 'district' && filters.homeDistrict) {
      const diff = Number(schoolDistrict(b)===filters.homeDistrict)-Number(schoolDistrict(a)===filters.homeDistrict);
      if(diff) return diff;
    }
    if(filters.sort === 'cutoff') {
      const av=schoolReferenceRecord(data,a.id,{year:latestAdmissionYear(data.manifest),batch:filters.batch,candidateType:filters.candidateType},filters.profile)?.cutoffScore;
      const bv=schoolReferenceRecord(data,b.id,{year:latestAdmissionYear(data.manifest),batch:filters.batch,candidateType:filters.candidateType},filters.profile)?.cutoffScore;
      if(av!=null || bv!=null) return (bv??-1)-(av??-1);
    }
    return a.name.localeCompare(b.name,'zh');
  });
}
let cached;
export async function loadSchoolData() {
  if (cached) return cached;
  const read = async path => {
    const r=await fetch(`/data/${path}`,{cache:'no-cache'});
    if(!r.ok) throw new Error(`学校资料暂时读取失败（${r.status}）`);
    return r.json();
  };
  cached=Promise.all([...['schools.json','admissions.json','sources.json','manifest.json','first-batch-2026.json','autonomous-school-events-2026.json','autonomous-results.json'].map(read),read('evidence-summary.json').catch(()=>null),read('school-outcomes.json').catch(()=>({records:[],sources:[]})),read('school-references.json').catch(()=>({records:[],sources:[]})),read('quota-controls-2026.json').catch(()=>null),read('autonomous-plan-history.json').catch(()=>({records:[]}))])
    .then(([schools,admissions,sources,manifest,special,events,autonomous,evidence,outcomes,references,controls,autoPlans])=>({autoPlans,schools,admissions,sources:[...sources,...(special.sources||[]),...(events.sources||[]),...(autonomous.sources||[]),...(outcomes.sources||[]),...(references.sources||[])],manifest,special,events,autonomous,evidence:controls?{...evidence,quotaControls:controls.records}:evidence,outcomes,references}))
    .catch(error=>{cached=null;throw error;});
  return cached;
}
export function sourceURL(data,id) { return data.sources.find(s=>s.id===id)?.url || null; }
export const schoolURL = id => `/schools/detail/?id=${encodeURIComponent(id)}`;
