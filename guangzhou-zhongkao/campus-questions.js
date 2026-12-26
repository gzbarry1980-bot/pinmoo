import {roomCost} from './campus-capacity.js';
import {matchesRegion} from './region-preference.js';
import {schoolReferenceRecord} from './school-service.js';

const topicQuestions=[
  ['rooms','住宿安排','高一能否从开学就住校？申请条件、分配时间和替代方案是什么？'],
  ['evening','晚修作息','走读生能否在校晚修，通常几点离校？孩子回家需要多长时间？'],
  ['subjects','选科分班','孩子想选的组合近两年都开班了吗？分班后是否还有调整机会？'],
  ['contact','家校联系','住校或晚修时如何联系孩子？紧急情况联系谁？'],
  ['meals','在校用餐','早、中、晚餐是否都能在校解决？特殊饮食需求如何安排？'],
  ['travel','到校交通','高一实际在哪个校区上课？按上下学时间实走一趟，末班车能赶上吗？'],
  ['clubs','兴趣发展','孩子想参加的课程、社团有年级或选拔要求吗？能否与必修课兼顾？'],
  ['cost','家庭预算','学费、住宿和代收项目分别多少？高二、高三有变化吗？']
];

export function visitQuestions(data,school,profile={}) {
  const g=school.planGuide;
  if(!g||g.year!==2026)return [];
  const cost=roomCost(data,school);
  const record=schoolReferenceRecord(data,school.id,{year:g.year,batch:g.batch},profile?.candidateType?profile:null);
  const list=new Map();
  const add=(key,title,text)=>{if(!list.has(key))list.set(key,{key,title,text});};
  function topic(i){
    if(!Number.isInteger(i)||!topicQuestions[i])return;
    if(i===0&&!g.beds)return;
    add(...topicQuestions[i]);
  }
  if(g.requiresSpecialStatus)add('identity','身份要求','这是单列项目，报名需要哪些身份证明？审核节点是什么时候？');
  else if(g.englishMinimum)add('english','英语要求','2026 年本项目要求英语至少 '+g.englishMinimum+' 分。新一年有无调整？能否转读其他班型？');
  else if(!record&&profile?.candidateType)add('admission','先确认能否报考','按已填条件未找到该校本批对应录取记录，请核对招生范围、身份和实际计划。');
  else if(record?.lastVolunteerNo===1)add('order','志愿位置','2026 年对应记录的末位志愿是第 1。先在模拟表比较放第一或第二的差别，不要只看最低分。');
  if(g.beds===0)add('travel','走读安排','2026 年本项目所在学校列出 0 个宿位。能否走读？晚修结束后怎样回家？');
  else if(g.beds<g.schoolPlan)add('rooms','住宿安排','2026 年总宿位比总计划少 '+(g.schoolPlan-g.beds)+' 个。哪些学生优先？何时申请，有没有候补？');
  else if(profile?.boardingPreference==='需要住宿')topic(0);
  if(profile?.maxAnnualFee!=null||cost||g.ownership==='民办'){
    const text=cost?'指南住宿费：'+cost.label+'。':'';
    add('cost','家庭预算',text+'高一需要另缴哪些费用？高二、高三收费会变吗？');
  }
  if(profile?.candidateType&&!matchesRegion(school,profile)&&profile?.regionPreference!=='none')topic(5);
  // Local optional index stores topic IDs only. No claims are drawn from it.
  for(const i of data.capacity?.topics?.[school.id]||[])topic(i);
  [2,1,5,6].forEach(topic);
  return [...list.values()].slice(0,5);
}

export function installVisitChecklist(data,school,profile,workspace,update,anchor) {
  const questions=visitQuestions(data,school,profile);
  if(!questions.length)return;
  const wrap=document.createElement('details');
  wrap.id='schoolVisit';
  wrap.className='workflow-disclosure campus-questions';
  const heading=document.createElement('summary');
  const intro=document.createElement('p');
  intro.className='note';
  intro.textContent='和孩子一起确认，核实一项勾一项。勾选只保存在这台设备的浏览器，不影响评分。';
  const list=document.createElement('div');
  const status=document.createElement('p');
  status.role='status';
  status.className='note';
  const records=workspace.visitChecks?.[school.id];
  const checked=new Set(Array.isArray(records)?records:[]);
  const year=data.manifest?.version||'2026';
  wrap.append(heading,intro,list,status);
  const count=()=>{heading.textContent='看校前，先问这几件事 · '+list.querySelectorAll('input:checked').length+'/'+questions.length;};
  for(const {key,title,text} of questions){
    const label=document.createElement('label');
    const input=document.createElement('input');
    input.type='checkbox';
    const code=year+':'+key+':'+text;
    input.checked=checked.has(code);
    const titleNode=document.createElement('strong');
    const body=document.createElement('span');
    titleNode.textContent=title;
    body.append(titleNode,document.createTextNode(text));
    label.append(input,body);
    input.addEventListener('change',()=>{
      try{
        update(state=>{
          const previous=state.visitChecks?.[school.id];
          const values=new Set((Array.isArray(previous)?previous:[]).filter(v=>typeof v==='string'&&v.startsWith(year+':')));
          if(input.checked)values.add(code);else values.delete(code);
          state.visitChecks={...state.visitChecks,[school.id]:[...values]};
        });
        count();status.textContent='本机已记录。';
      }catch{input.checked=!input.checked;status.textContent='保存失败，请检查浏览器存储。';}
    });
    list.append(label);
  }
  count();
  anchor.after(wrap);
}
