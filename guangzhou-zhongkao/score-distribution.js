// Linear estimates within published score bands, not observed one-point ranks.
function rows(bands){return (bands||[]).filter(r=>Number.isFinite(r.score)&&Number.isFinite(r.cumulativeRatio)).sort((a,b)=>b.score-a.score);}
function percentileFrom(score,ordered){
 if(!ordered.length||!Number.isFinite(score))return null;
 if(score>=ordered[0].score)return ordered[0].cumulativeRatio;
 for(let i=1;i<ordered.length;i++){const upper=ordered[i-1],lower=ordered[i];if(score>=lower.score){const fraction=(upper.score-score)/(upper.score-lower.score);return upper.cumulativeRatio+fraction*(lower.cumulativeRatio-upper.cumulativeRatio);}}
 return ordered.at(-1).cumulativeRatio;
}
function scoreFrom(percentile,ordered){
 if(!ordered.length||!Number.isFinite(percentile))return null;
 if(percentile<=ordered[0].cumulativeRatio)return ordered[0].score;
 for(let i=1;i<ordered.length;i++){const upper=ordered[i-1],lower=ordered[i];if(percentile<=lower.cumulativeRatio){const span=lower.cumulativeRatio-upper.cumulativeRatio;if(span<=0)return lower.score;return upper.score-(percentile-upper.cumulativeRatio)/span*(upper.score-lower.score);}}
 return ordered.at(-1).score;
}

export function compileDistribution(bands) {
 const ordered=rows(bands);
 return {min:ordered.at(-1)?.score,max:ordered[0]?.score,
   firstRatio:ordered[0]?.cumulativeRatio,lastRatio:ordered.at(-1)?.cumulativeRatio,
   percentile:score=>percentileFrom(score,ordered),
   score:percentile=>scoreFrom(percentile,ordered)};
}
// Outside published bands, join the converted boundary to the exam's
// endpoint. This is a continuity assumption, never a claim about actual rank.
export function convertScore(raw,from,to) {
 if(!Number.isFinite(raw)||!Number.isFinite(from?.min)||!Number.isFinite(to?.min))return null;
 if(from===to)return raw;
 if(raw<from.min && from.min>0)return raw/from.min*to.score(from.lastRatio);
 if(raw>from.max && from.max<810){
   const edge=to.score(from.firstRatio);
   return edge+(raw-from.max)/(810-from.max)*(810-edge);
 }
 return to.score(from.percentile(raw));
}
export function outsideBands(raw,from,to) {
 if(!Number.isFinite(raw)||!Number.isFinite(from?.min)||!Number.isFinite(to?.min))return true;
 if(raw<from.min||raw>from.max)return true;
 const ratio=from.percentile(raw);
 return ratio<to.firstRatio || ratio>to.lastRatio;
}
export function estimatePercentile(score,bands){return percentileFrom(score,rows(bands));}
export function estimateScore(percentile,bands){return scoreFrom(percentile,rows(bands));}
