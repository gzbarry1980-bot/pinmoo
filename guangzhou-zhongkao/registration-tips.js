// A prompt for families, not a qualification decision. Never request or store IDs.
export const registrationURL='https://gzzk.gz.gov.cn/gkmlpt/content/11/11062/post_11062930.html';
const reformURL='https://jyj.gz.gov.cn/gkmlpt/content/10/10296/post_10296980.html';
export function registrationTip(profile,topic){
  if(profile?.mode==='replay'||Number(profile?.targetYear)!==2027)return null;
  if(topic==='public'&&profile.candidateType==='随迁子女')return {
    title:'2027 年报公办：先核对学籍和居住证件',
    body:'非广州户籍应届生须有广州初中三年完整学籍，并核对以下证件之一：父母一方或其他监护人在广州办理的广东省居住证（仅登记不算）；或本人、父母一方、其他监护人在广州办理的港澳台居民居住证或外国人永久居留身份证。证件到 2027 年 4 月 30 日仍须有效。'
  };
  if(topic==='quota'&&profile.quotaEligible&&profile.candidateType==='户籍生')return {
    title:'2027 年第二批：先向初中确认资格',
    body:'须是广州户籍（含政策性照顾）应届生，并在广州同一初中有三年完整学籍且读到毕业，或从市外转入广州并在转入学校读到毕业。非广州户籍应届生如拟参加，户籍迁入或政策性照顾资格申报截止到 2027 年 4 月 30 日。'
  };
  return null;
}
export function showRegistrationTip(anchor,profile,topic){
  if(!anchor)return;
  const id=anchor.id+'Registration';
  const old=document.getElementById(id),tip=registrationTip(profile,topic);
  if(!tip){old?.remove();return;}
  if(old&&old.querySelector('summary')?.textContent===tip.title)return;
  const box=document.createElement('details');
  box.id=id;box.className='method-details registration-hint';
  const summary=document.createElement('summary');summary.textContent=tip.title;
  const note=document.createElement('p');note.textContent=tip.body;
  const link=(href,textContent)=>Object.assign(document.createElement('a'),{href,textContent,target:'_blank',rel:'noreferrer'});
  box.append(summary,note,link(registrationURL,'报名准备通知 ↗'));
  if(topic==='quota')box.append('　',link(reformURL,'名额分配政策 ↗'));
  if(old)old.replaceWith(box);
  else anchor.after(box);
}
