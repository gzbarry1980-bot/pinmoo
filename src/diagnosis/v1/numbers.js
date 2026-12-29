export function ratio(a,b,percent=true) {
  if (a == null || !b) return '暂不可算';
  const n = a / b * (percent ? 100 : 1);
  if (n > 0 && n < 0.01) return percent ? '低于 0.01%' : '低于 0.01 倍';
  return n.toLocaleString('zh-CN',{maximumFractionDigits:2}) + (percent ? '%' : ' 倍');
}
