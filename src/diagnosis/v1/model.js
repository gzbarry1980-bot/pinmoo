export const version = '1.0.0';
export const policy = { coverage: 0.6, fuller: 0.85, priority: 3, concern: 2, watch: 1 };
export const profiles = {
  industry: ['服装鞋包', '食品茶饮', '美妆个护', '家居百货', '数码家电', '母婴用品', '其他行业'],
  platform: ['天猫', '淘宝', '京东', '抖音', '拼多多', '小红书', '视频号', '独立站', '其他平台'],
  stage: ['筹备起步', '增长拓展', '稳定经营', '调整转型']
};
export const profileLabels = { industry: '所属行业', platform: '主要平台', stage: '经营阶段' };
export const unknown = 'unknown';

export function choice(id, label, ask, choices, extra = {}) {
  return { id, label, ask, options: choices.map(([value, text, severity = 0]) => ({ value, text, severity })), ...extra };
}
export function amount(id, label, ask, hint, extra = {}) {
  return { id, label, ask, hint, unit: '元', max: 999999999999, ...extra };
}

// The question and its main evidence rule share a stable key.
export function rule(id, fields, dimension, condition, finding, cause, exception, proof, action, metric, extra = {}) {
  const { scope, ...overrides } = extra;
  return {
    id, fields, dimension, condition, finding, cause, exception, proof, action, metric,
    version, updated: '2026-12-20', review: 'pending', scope: { industry: '*', platform: '*', stage: '*', ...scope },
    weight: 1, minCoverage: 1, severity: 2, owner: '运营负责人', deadline: '7 天内',
    basis: '依据当前所选答案，按同一经营范围核对', ...overrides
  };
}
export function check(question, finding, cause, exception, proof, action, metric, extra = {}) {
  const level = a => question.options.find(o => o.value === a[question.id])?.severity || 0;
  question.rule = rule(question.id, [question.id], question.label, a => level(a) > 0,
    finding, cause, exception, proof, action, metric, {severity: level, ...extra});
  return question;
}

export function contextual(profile) {
  const category = {
    服装鞋包: '尺码表、版型与实穿差异', 食品茶饮: '口味、规格与保质期', 美妆个护: '适用肤质与功效说明',
    家居百货: '尺寸、材质与安装条件', 数码家电: '兼容性与使用条件', 母婴用品: '适用年龄与规格'
  }[profile.industry] || '商品规格与交付承诺';
  const channel = {
    天猫: '生意参谋商品明细与售后单', 淘宝: '生意参谋商品明细与售后单', 京东: '商智商品明细与售后单',
    抖音: '短视频、直播间与商品卡订单', 视频号: '直播回放与小店来源订单', 独立站: '落地页来源与订单号',
    小红书: '笔记、店铺及直播来源', 拼多多: '活动、推广及自然订单'
  }[profile.platform] || '平台导出的渠道及订单明细';
  const period = {筹备起步: '先建立首批订单基线', 增长拓展: '区分新客与存量客群', 稳定经营: '选取相邻可比周期', 调整转型: '将调整前后分段对照'}[profile.stage];
  return {category, channel, period};
}
