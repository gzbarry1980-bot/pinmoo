import { version, policy, profiles, unknown, contextual } from './model.js';
import { tools } from './catalog.js';

export function validAnswer(q, value) {
  if (value === unknown) return true;
  if (q.options) return q.options.some(o => o.value === value);
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= q.max &&
    Math.round(value * 100) / 100 === value;
}

export function applicable(tool, profile, input) {
  const answers = {}, questions = [];
  for (const q of tool.questions) {
    if (q.when && !q.when(answers, profile)) continue;
    questions.push(q);
    const val = input[q.id];
    if (val !== undefined && !validAnswer(q, val)) throw new RangeError(q.id);
    if (val !== undefined && val !== unknown) answers[q.id] = val;
  }
  return { answers, questions };
}
export function answerText(q, val) {
  if (val == null || val === unknown) return '暂未提供';
  return q.options ? q.options.find(o => o.value === val).text : val.toLocaleString('zh-CN') + q.unit;
}
export function rulesFor(tool) {
  return [...tool.questions.map(q => q.rule).filter(Boolean), ...tool.rules];
}

export function evaluate(slug, profile, input, requestedVersion = version) {
  if (requestedVersion !== version) throw new RangeError('不支持此版本的规则');
  const tool = tools.find(t => t.slug === slug);
  if (!tool || !Object.entries(profiles).every(([k, list]) => list.includes(profile?.[k]))) throw new RangeError('请核对经营背景');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RangeError('请核对答案');
  const { answers, questions } = applicable(tool, profile, input);
  const labels = Object.fromEntries(questions.map(q => [q.id, q.label]));
  const missing = questions.filter(q => answers[q.id] == null);
  const known = questions.length - missing.length;
  const coverage = known / questions.length;
  const context = contextual(profile);
  const findings = [];
  for (const r of rulesFor(tool)) {
    if (!Object.entries(r.scope).every(([k,v]) => v === '*' || v.includes(profile[k]))) continue;
    if (!r.fields.every(f => f in labels)) continue;
    const fields = r.fields.filter(f => answers[f] != null);
    if (fields.length / r.fields.length < r.minCoverage || !r.condition(answers, profile)) continue;
    const read = key => typeof r[key] === 'function' ? r[key](answers, profile, context) : r[key];
    const severity = read('severity');
    findings.push({
      id:r.id, fields, severity, priority:severity * r.weight, dimension:r.dimension, basis:r.basis,
      facts: fields.map(f => labels[f] + ' · ' + answerText(questions.find(q => q.id === f), answers[f])),
      ...Object.fromEntries(['finding','cause','exception','proof','action','metric','owner','deadline'].map(k => [k,read(k)]))
    });
  }
  findings.sort((a,b) => b.priority - a.priority);
  const peak = Math.max(0,...findings.map(f => f.severity));
  const limits = tool.limits(answers, profile);
  const insufficient = coverage < policy.coverage || limits.length > 0;
  const status = known === 0 ? '资料不足' : peak >= policy.priority ? '优先排查' :
    insufficient ? '待核实' : peak >= policy.concern ? '重点改善' : peak >= policy.watch ? '局部待完善' :
    missing.length ? '待核实' : '已答项较稳健';
  const confidence = known === 0 ? '无法判断' : insufficient ? '有限' : coverage >= policy.fuller ? '自报信息较充分' : '初步参考';
  const dimensions = questions.map(q => ({
    id:q.id, label:q.label, value:answerText(q, answers[q.id]),
    severity: answers[q.id] == null ? null : Math.max(0,...findings.filter(f => f.fields.includes(q.id)).map(f => f.severity))
  }));
  const actions = [...new Set([
    ...findings.map(f => f.action),
    ...missing.map(q => q.collect || (q.rule?.proof ? '查阅' + q.rule.proof + '，补充“' + q.label + '”的判断依据。' : '补充“' + q.label + '”的记录，再核对该项。')),
    ...(typeof tool.followUp === 'function' ? tool.followUp(answers) : tool.followUp)
  ])].slice(0,3);
  return { version, slug, known, total:questions.length, confidence, status, peak, limits, dimensions, actions, findings,
    missing:missing.map(q=>q.label), measures:known ? tool.measures(answers) : [], context,
    plan:tool.plan?.(answers, profile, context) || [],
    next:tool.next?.(answers,profile,findings) || tool.slug };
}

