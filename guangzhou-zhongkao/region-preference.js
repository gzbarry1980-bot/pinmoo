import {DISTRICTS} from './school-service.js?v=20261025-flow-r2';
export const REGION_MODES=['household','custom','none'];
export function regionMode(profile={}){return REGION_MODES.includes(profile.regionPreference)?profile.regionPreference:(profile.preferredDistricts?.length?'custom':'household');}
const isNonLocal=p=>p?.candidateType==='随迁子女'||p?.candidateType==='仅民办';
function homeArea(profile) {
 return isNonLocal(profile)?(profile.schoolDistrict||profile.admissionDistrict):profile.householdDistrict;
}
export function syncRegionLabels(prefix=''){
 const household=document.getElementById(prefix?prefix+'HouseholdDistrict':'householdDistrict');
 const type=document.getElementById(prefix?prefix+'CandidateType':'candidateType');
 const area=document.getElementById(prefix==='direction'?'directionDistrict':prefix==='target'?'targetAdmissionDistrict':'admissionDistrict');
 const select=document.getElementById(prefix?prefix+'RegionPreference':'regionPreference');
 if(!household||!type||!area||!select)return;
 const nonlocal=isNonLocal({candidateType:type.value});
 household.closest('label').hidden=nonlocal;
 if(!nonlocal&&!household.value)household.value=area.value;
 const wrapper=area.closest('label');
 const label=wrapper?.querySelector('.field-title')||wrapper?.firstChild;
 const caption=nonlocal?'学籍所在区':'升学区域';
 if(label&&(label.nodeType===3||label.classList?.contains('field-title'))&&label.textContent.trim()!==caption)label.textContent=caption;
 area.setAttribute('aria-label',caption);
 const ownership=document.getElementById(prefix==='direction'?'directionOwnership':'ownershipPreference');
 if(ownership&&prefix!=='target')ownership.closest('label').hidden=type.value==='仅民办';
 const home=nonlocal?area.value:household.value;
 select.querySelector('option[value="household"]').textContent=nonlocal?'学籍同区优先':'户籍同区优先';
 const picker=document.querySelector('[data-region-prefix="'+prefix+'"]');
 if(picker)picker.hidden=select.value!=='custom';
 select.parentElement.querySelector('small').textContent=select.value==='household'?'条件相近时，优先'+(home||'所选区域')+'校址的学校；报考资格另行核查':select.value==='custom'?'优先所选区域的校址；不直接排除其他区域学校':'不因校址区域改变推荐先后';
}
export function preferredRegions(profile={}){const mode=regionMode(profile);return mode==='none'?[]:mode==='household'?(DISTRICTS.includes(homeArea(profile))?[homeArea(profile)]:[]):[...new Set((profile.preferredDistricts||[]).filter(d=>DISTRICTS.includes(d)))];}
export function matchesRegion(school,profile){return preferredRegions(profile).includes(school?.campusDistrict||school?.schoolDistrict||school?.district);}
export function regionSummary(profile){const regions=preferredRegions(profile);return regionMode(profile)==='none'?'不限区域':regionMode(profile)==='household'?`${isNonLocal(profile)?'学籍':'户籍'}同区优先（${regions.join('、')||'待填写'}）`:`指定区域优先（${regions.join('、')||'尚未选择'}）`;}
export function regionValidation(profile){return regionMode(profile)==='custom'&&!preferredRegions(profile).length?'请至少选择一个偏好区，或改为“不限区域”。':'';}
// Soft priority: never filter away other districts or change eligibility/chance.
export function prioritizeRegions(candidates,profile,{tolerance=10,comparable=()=>true}={}){const rest=[...candidates].sort((a,b)=>a.rank-b.rank),result=[];while(rest.length){const base=rest[0];const preferred=rest.find(c=>c.rank<=base.rank+tolerance&&matchesRegion(c.school||c,profile)&&comparable(c,base));const chosen=preferred||base;result.push(chosen);rest.splice(rest.indexOf(chosen),1);}return result;}
export function installRegionControls(prefix,profile={}){
 const householdId=prefix?`${prefix}HouseholdDistrict`:'householdDistrict',household=document.getElementById(householdId);if(!household)return;
 const modeId=prefix?`${prefix}RegionPreference`:'regionPreference';if(document.getElementById(modeId))return;
 const label=document.createElement('label');label.innerHTML=`区域偏好<select id="${modeId}" name="regionPreference"><option value="household">户籍同区优先</option><option value="custom">指定区域优先</option><option value="none">不限区域</option></select><small>优先推荐条件相近的学校，不限制报考区域</small>`;household.closest('label').after(label);
 const picker=document.createElement('fieldset');picker.className='region-picker';picker.dataset.regionPrefix=prefix;picker.innerHTML=`<legend>希望优先考虑哪些区域？（可多选）</legend><div class="region-options">${DISTRICTS.map((d,i)=>`<label><input type="checkbox" value="${d}" id="${modeId}-${i}">${d}</label>`).join('')}</div><small class="note">用于推荐与偏好匹配，不改变投档规则；没有合适学校时，仍会给出其他区域的选择。</small>`;label.after(picker);
 const select=label.querySelector('select');
 const sync=()=>syncRegionLabels(prefix);
 const type=document.getElementById(prefix?prefix+'CandidateType':'candidateType');
 const area=document.getElementById(prefix==='direction'?'directionDistrict':prefix==='target'?'targetAdmissionDistrict':'admissionDistrict');
 for(const el of [type,select,household,area])el?.addEventListener('change',sync);
 applyRegionControls(prefix,profile);sync();
 const legacy=document.getElementById('preferredDistricts');if(!prefix&&legacy)legacy.closest('label').classList.add('region-legacy-field');
}
export function applyRegionControls(prefix,profile){const select=document.getElementById(prefix?`${prefix}RegionPreference`:'regionPreference');if(!select)return;select.value=regionMode(profile);const picker=document.querySelector(`[data-region-prefix="${prefix}"]`);picker.querySelectorAll('input').forEach(c=>c.checked=(profile.preferredDistricts||[]).includes(c.value));syncRegionLabels(prefix);}
export function readRegionControls(prefix){const select=document.getElementById(prefix?`${prefix}RegionPreference`:'regionPreference');return {regionPreference:select?.value||'household',preferredDistricts:select?.value==='custom'?[...document.querySelectorAll(`[data-region-prefix="${prefix}"] input:checked`)].map(c=>c.value):[]};}
