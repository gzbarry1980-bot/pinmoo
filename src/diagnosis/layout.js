import { icon } from './icons.js';

export const safe = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const root = '/diagnosis/';
export function resources(t,site) {
  return '<div class="links">'+[['story','cases','相关案例'],['service','services','顾问服务'],['article','insights','专业文章']].map(([key,path,label]) =>
    '<a href="'+site.origin+'/'+path+'/'+t[key][1]+'/" target="_blank" rel="noreferrer" data-event="'+key+'"><small>'+label+'</small><b>'+t[key][0]+icon('ArrowUpRight',16)+'</b></a>').join('')+'</div>';
}
export function consult(site) {
  return `<div class="contacts"><button type="button" class="primary" data-contact data-event="wechat_open">${icon('MessageCircle',18)}添加顾问微信</button>
    <button type="button" class="secondary" data-copy="phone">${icon('Copy',17)}复制微信号</button>
    <a href="tel:${site.phone}" data-event="phone">${icon('Phone',17)}${site.phone}</a></div>
    <a data-event="contact_open" href="${site.origin}/contact/" target="_blank" rel="noreferrer" class="text-link">前往官网了解咨询方式 ${icon('ArrowUpRight',15)}</a>`;
}
