// Build-time and browser share the same codec. No student identifier, score or
// exact school selection is sent to the server; a static shard covers many schools.
export const bucketKeys = '0123456789abcdef'.split('');
export function bucketFor(junior) {
  if(!/^gz-[a-f0-9]{12}$/.test(junior))throw new Error('所在初中编号无效，请重新选择');
  return junior[3];
}
export function feederRows(shard,junior,data) {
  const sourceSchool=data.sourceSchools.find(s=>s.id===junior);
  const key=bucketFor(junior);
  const items=shard?.groups?.[junior];
  if(!sourceSchool || shard?.schema!==1 || shard?.version!==data.manifest.version ||
      shard?.bucket!==key || !Array.isArray(items) || shard.count!==Object.values(shard.groups).reduce((n,rows)=>n+rows.length,0)){
    throw new Error('本初中名额资料与当前版本不符，请刷新后重试');
  }
  const schools=new Map(data.schools.map(s=>[s.id,s.name]));
  return items.map(item=>{
    const [year,schoolId,cutoffScore,cutoffTieRank,lastCandidateScore,lastVolunteerNo,lastCandidateTieRank,sourcePage,quota,planPage,gradientIndex,designation,controlMinimum]=item;
    const schoolName=schools.get(schoolId);
    if(!schoolName||item.length!==13||!data.manifest.years.includes(year)||
       !Number.isFinite(cutoffScore)||!Number.isInteger(quota)||quota<1)throw new Error('名额数据不完整，请刷新后重试');
    return {year,batch:2,schoolId,schoolName,sourceSchoolId:junior,sourceSchoolName:sourceSchool.name,
      candidateType:'户籍生',cutoffScore,cutoffTieRank,lastCandidateScore,lastVolunteerNo,lastCandidateTieRank,
      admittedCount:null,sourceId:'official-'+year+'-batch-2-pdf',sourcePage,quota,planPage,
      planSourceId:'official-'+year+'-school-directory-pdf',category:'名额分配',ownership:'公办',
      scope:'送生初中',district:'未标明',gradientIndex,designation,controlMinimum};
  });
}
