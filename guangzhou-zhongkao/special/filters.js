import {currentProjects} from '../talent-projects.js';
import {matchesSchool} from '../school-service.js';

const oldDistricts=['荔湾区','越秀区','海珠区'];

export function scopeMatches(mode,scope,area) {
  if(!area || scope==='全市')return true;
  // The area group only applies if explicitly printed on this programme.
  if(mode==='talent' && scope==='老三区')return oldDistricts.includes(area);
  return scope===area;
}

export function specialMatch(row,{mode,candidateType,area,district,scope,project,search=''}) {
  const talent=mode==='talent';
  if(district && row.district!==district)return false;
  const migrant=candidateType==='migrant';
  if(migrant && row.migrantPlanCap===0)return false;
  const ranges=(talent && candidateType==='other' && row.migrantPlanCap!==0)?
    [row.scope,row.migrantScope]:[talent && migrant ? row.migrantScope : row.scope];
  if(!ranges.some(range=>range && scopeMatches(mode,range,area) &&
    (!scope || (scope==='全市')===(range==='全市'))))return false;
  const query=search.trim().toLowerCase();
  const filtered=talent?currentProjects(row,project,query):[];
  if(talent&&!filtered.length)return false;
  return !query || matchesSchool({name:row.schoolName},query) ||
    [row.district,row.cutoff,...ranges,...filtered.map(p=>p.name)].some(v=>String(v??'').toLowerCase().includes(query)) ||
    (query==='后备' && filtered.some(p=>p.reserveLimit!=null));
}
