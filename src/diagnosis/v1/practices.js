import { choice, check } from './model.js';

// A verified practice, an occasional practice and a gap have different evidence requirements.
export function practice(id, label, ask, proof, action, metric, owner, extra = {}) {
  const {choices, when, gap, exception, cause, ...config} = extra;
  const q = choice(id,label,ask,choices||[
    ['yes','已落实，有近期记录可查'],['part','偶尔执行，记录不完整',1],['no','尚未建立',2]
  ],{when,hint:'可对照'+proof+'作答。'});
  return check(q,gap||label+'缺少稳定依据',cause||'可能缺少统一标准或定期维护人',
    exception||'已有记录时先核实覆盖范围及更新时间',proof,action,metric,{owner,...config});
}
