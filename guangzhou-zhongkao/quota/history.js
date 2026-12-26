// See six years without fetching six full allocation tables. Deliberately keep
// the lookup separate from the simulation: no-admit rows have no usable score.
import {bucketFor} from '../feeder-records.js';

export function historicalPair(pack,version,years,junior,schoolId){
  const key=bucketFor(junior.id);
  const yearly=pack?.schools?.[schoolId];
  const rows=pack?.byJunior?.[junior.id];
  if(pack?.schema!==1||pack.version!==version||pack.bucket!==key||!Array.isArray(rows)||!yearly)
    throw new Error('历史数据与学校目录不符，请刷新核对。');
  return [...years].sort((a,b)=>b-a).map(year=>{
    const plan=junior.quotaHistory?.[year];
    const available=Object.hasOwn(yearly,year);
    const min=available?yearly[year]:null;
    const subset=rows.filter(r=>r[0]===year);
    const outcomes=subset.filter(r=>r[1]===schoolId);
    if(outcomes.length>1 || (available&&!Number.isInteger(min)) ||
        (outcomes.length&&(!plan||!available)) || subset.reduce((sum,r)=>sum+r[2],0)!==(plan?.total??0))
      throw new Error('分配表不完整，不能据此断定有无名额。');
    const common={year,min,planPage:plan?.pdfPage||null};
    if(!plan)return {...common,state:'unknown-junior',label:'未找到同名初中'};
    if(!available)return {...common,state:'unknown-campus',label:'未列同一校区'};
    if(!outcomes.length)return {...common,state:'no-seat',quota:0,label:'未分到名额'};
    const [,,quota,cutoff,position,sourcePage]=outcomes[0];
    if(!Number.isInteger(quota)||quota<1||!Number.isInteger(sourcePage)||sourcePage<1||
        !(cutoff===null&&position===null||Number.isInteger(cutoff)&&cutoff>=min&&cutoff<=810&&[1,2,3].includes(position)))
      throw new Error('录取记录有缺项，请核对原表。');
    return {...common,quota,cutoff,position,sourcePage,
      state:cutoff===null?'empty':'admitted',
      label:cutoff===null?'有名额，无人录取':cutoff+' 分 · 末位志愿 '+position};
  });
}
