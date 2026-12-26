import {sourceURL} from './school-service.js';

const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function roomCost(data,school) {
  const source=data.capacity?.roomFees, g=school.planGuide;
  const fee=source?.records?.[school.id];
  if(!g || !fee || source.year!==g.year || source.sourceId!==g.sourceId ||
    fee.batch!==g.batch||fee.page!==g.pdfPage||fee.row!==g.guideRow)return null;
  const unknown={
    'actual':'按实际标准收取，金额需询校',
    'separate-unknown':'不含在学费中，金额需询校',
    'public-unknown':'按公办标准，金额需询校',
    'included':'所列费用已含住宿，不另作加总'
  };
  if(fee.type!=='separate')return unknown[fee.type]?{label:unknown[fee.type],subtotal:''}:null;
  const yuan=n=>n.toLocaleString('zh-CN')+' 元';
  const byTerm=fee.period==='term';
  const label=fee.options.map(o=>(o.label?o.label+' ':'')+yuan(o.value)+(byTerm?'/学期':'/学年')).join('；')+(fee.note?'（'+fee.note+'）':'');
  // The guide can publish tuition alone, a combined fee, or different
  // programmes. Never add food/transport or project a three-year bill.
  let subtotal='';
  if(!fee.noSum&&Number.isFinite(g.annualFee)&&g.feeBasis!=='按项目不同'){
    const amounts=fee.options.map(o=>g.annualFee+o.value*(byTerm?2:1));
    subtotal='高一学费与住宿小计约 '+(amounts.length===1?yuan(amounts[0]):amounts.map(v=>v.toLocaleString('zh-CN')).join('–')+' 元')+' / 学年';
  }
  return {label,subtotal};
}

export function capacityNote(school) {
  const g=school.planGuide;
  if(!Number.isInteger(g?.beds)||!Number.isInteger(g.schoolPlan))return '当前校区没有可比宿位资料，请向学校确认。';
  if(!g.beds)return g.year+' 年指南列为 0 个宿位，必须住校的家庭请先考虑其他学校。';
  if(g.beds<g.schoolPlan)return g.year+' 年总宿位比总计划少 '+(g.schoolPlan-g.beds)+' 个，请先问学校分配条件和申请时间。';
  return '宿位数不等于住宿资格，请向学校确认住宿安排。';
}
export function displayContact(phone){
  if(typeof phone!=='string'||phone.split(' 转 ').length>2)return '';
  const [number,ext]=phone.split(' 转 ');
  if(!/^(?:020-[2-9]\d{7}|0757-\d{8}|0758-\d{7})$/.test(number)||ext&&!/^\d{1,5}$/.test(ext))return '';
  return '<a class="compact-link" href="tel:'+number.replaceAll('-','')+'">'+number+'</a>'+(ext?' 接通后转 '+ext:'');
}
export async function loadCampusFacts() {
  const load=async name=>{
    try{
      const response=await fetch(name,{cache:'no-cache'});
      return response.ok?await response.json():null;
    }catch{return null;}
  };
  const local=['localhost','127.0.0.1'].includes(location.hostname);
  const [official,roomFees,review,themes]=await Promise.all([load('/data/campus-capacity.json'),load('/data/room-fees-2026.json'),local?load('/local-review/room-facts.json'):null,local?load('/local-review/topics.json'):null]);
  return {official,roomFees,review,topics:themes?.topics};
}
export function campusView(data,school){
  const {official,review}=data.capacity||{};
  const record=official?.campuses?.[school.id];
  if(!record?.history?.length)return null;
  const recent=record.history.at(-1);
  const current=recent.year===2026 && school.planGuide?.year===2026;
  const previous=record.history.find(x=>x.year===2025);
  const rooms=previous&&review?.year===2025?review.rooms?.[school.id]:null;
  const local=rooms?'<p><b>本机历史参考 · 2025 年</b> 每间人数：'+esc(rooms)+' 人。区属高中宿舍汇总（2025-11-06），非学校现行承诺。不同年级和楼栋可能不同，需核实。</p>':'';
  const phones=current?(record.phones||[]).map(displayContact).filter(Boolean):[];
  const summary=current?capacityNote(school):'只有旧校名或往年记录，请先核对当前校区。';
  const change=current&&previous&&previous.beds!==recent.beds?'2025 年 '+previous.beds+' 个 → 2026 年 '+recent.beds+' 个。':'';
  const rows=[...record.history].reverse().map(r=>{
    const url=sourceURL(data,official.sourceIds[r.year]);
    const ref=url?'<a href="'+esc(url)+'#page='+r.page+'" target="_blank" rel="noreferrer">第 '+r.page+' 页</a>':'待核';
    return '<tr><th scope="row">'+r.year+'</th><td>'+r.total+'</td><td>'+r.beds+'</td><td>'+ref+'</td></tr>';
  }).join('');
  const cost=roomCost(data,school);
  const message='<p>'+esc(change+summary)+'</p>'+(cost?'<p><b>2026 年住宿费：</b>'+esc(cost.label)+(cost.subtotal?'<br>'+esc(cost.subtotal)+'。学期价按两学期折算，不含另收的餐费、校服等费用。':'')+'</p>':'');
  const seats='<div class="comparison-wrap"><table class="data-table"><thead><tr><th>年度</th><th>总计划</th><th>总宿位</th><th>指南文件</th></tr></thead><tbody>'+rows+'</tbody></table></div>';
  const details='<details class="workflow-disclosure" id="campusCapacity"><summary>孩子能住校吗？查看宿位变化与咨询方式</summary>'+message+local+
    (phones.length?'<p><b>2026 年指南咨询座机：</b>'+phones.join('、')+'</p>':'<p>当前没有可核对的咨询座机，请看相应年度学校简章。</p>')+
    '<p>咨询时可以问：新高一按什么条件安排？哪些同学优先？什么时候申请、每学期多少钱？</p>'+seats+
    '<p class="note">总计划、总宿位按学校或校区口径列示，不是某一批可用的床位。没有当年记录不代表无宿位，不跨更名、拆分项目拼接。住宿安排以学校为准。</p></details>';
  return {details,phones,summary,change,rooms};
}
