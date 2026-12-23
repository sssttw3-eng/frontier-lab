/* UI only. The membership gate is the sole loader of protected fragments. */
(() => {
  'use strict';
  const target = document.getElementById('app');
  if(!target)return;
// Editorial dates are calendar days. Change the display at midnight in Japan.
const earningsDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
function onEarningsDayChange(callback) {
  let current = earningsDay(), alarm;
  function check() {
    clearTimeout(alarm);
    const today = earningsDay();
    if (current !== today) {
      current = today;
      callback(today);
    }
    const midnight = Date.parse(today + 'T00:00:00+09:00') + 86400000;
    alarm = setTimeout(check, Math.max(100,midnight - Date.now() + 50));
  }
  document.addEventListener('visibilitychange', () => {if (!document.hidden) check()});
  window.addEventListener('pageshow', check);
  window.addEventListener('pagehide', () => clearTimeout(alarm));
  check();
}

// Only explicit earnings dates expire. Preserve undated notes, listings and unknown formats.
function earningsLabel(published, today=earningsDay()) {
  const match = /^(\d{4})年(\d{1,2})月(\d{1,2}日|[上中下]旬)(?:[〜～](?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2}日|[上中下]旬))?(?:（確定）|（見込み）)?$/.exec(published);
  if (!match) return published;
  const [,year,month,day,endYear,endMonth,endDay] = match;
  const m = Number(endMonth || month);
  const y = endYear ? Number(endYear) : Number(year) + (m < Number(month) ? 1 : 0);
  const last = new Date(Date.UTC(y,m,0)).getUTCDate();
  const part = endDay || day;
  const d = ({'上旬':10,'中旬':20,'下旬':last})[part] || parseInt(part,10);
  if (m<1 || m>12 || d<1 || d>last) return published;
  const end = new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
  return end < today ? '日程確認中' : published;
}

  const announcement = target.querySelector('.reader-schedule');
  if (announcement && announcement.textContent.startsWith('次回決算　')) {
    const original = announcement.textContent.slice('次回決算　'.length);
    const show = today => {announcement.textContent = '次回決算　' + earningsLabel(original, today)};
    show();
    onEarningsDayChange(show);
  }
  const slot = target.querySelector('[data-fl-private]');
  const save = target.querySelector('[data-reader="company"] button[data-fl-later]');
  if(save){
    const render = () => {
      const on = save.classList.contains('on');
      save.setAttribute('aria-pressed',String(on));
      save.setAttribute('aria-label',on?'保存を解除':'保存');
      const label = save.querySelector('.fl-btn-label');
      if(label)label.textContent=on?'保存済み':'保存';
    };
    new MutationObserver(render).observe(save,{attributes:true,attributeFilter:['class']});
    render();
  }
  function prompt(){
    if(!slot)return;
    const card=slot.querySelector('.fl-card');
    if(!card?.querySelector('h2'))return;
    card.querySelector('h2').textContent='ここからは有料会員限定です';
    const cta=card.querySelector('.fl-btn');
    if(!cta)return;
    cta.textContent='会員特典と料金を見る';
    if(!card.querySelector('p')){
      const copy=document.createElement('p');
      for (const text of ['売上の推移と経営者の発言から、','決算のポイントを読み解きます。']) {
        const phrase=document.createElement('span');
        phrase.textContent=text;copy.append(phrase);
      }
      cta.before(copy);
    }
  }
  // The authorized fragment contains its own source values. Format them only
  // after it has loaded. Keep the original chart for unrecognized formats.
  function sales(){
    const heading=Array.from(target.querySelectorAll(':scope > h2')).find(
      el=>/^売上の(変遷|推移)$/.test(el.textContent.trim())
    );
    const description=heading?.nextElementSibling;
    const chart=description?.nextElementSibling;
    const svg=chart?.querySelector('svg');
    if(!svg || chart.tagName!=='DIV')return;
    const text=Array.from(svg.querySelectorAll('text'),el=>el.textContent.trim());
    const unit=text[5];
    if(!unit || text.length<8 || text.length%2)return;
    const points=[];
    for(let i=6;i<text.length;i+=2){
      const label=text[i+1], raw=text[i];
      if(!/^[\d,]+(?:\.\d+)?$/.test(raw))return;
      const value=Number(raw.replaceAll(',',''));
      const quarter=/^'(\d{2})\/(\d{1,2})-(\d{1,2})月$/.exec(label);
      const half=/^'(\d{2})([上下]半期)$/.exec(label);
      if(!Number.isFinite(value) || !(quarter||half))return;
      const period=quarter
        ? '20'+quarter[1]+'年 '+quarter[2]+'–'+(+quarter[3]<+quarter[2]?'翌':'')+quarter[3]+'月'
        : '20'+half[1]+'年'+half[2];
      points.push({period,raw,value});
    }
    const max=Math.max(...points.map(p=>p.value));
    if(!max)return;
    const el=(parent,tag,label)=>{
      const node=document.createElement(tag);
      if(label)node.textContent=label;
      parent.append(node);
      return node;
    };
    const figure=document.createElement('figure');
    figure.className='sales';
    figure.id='sales';
    el(el(figure,'figcaption','売上高'),'span','単位　'+unit);
    const table=el(figure,'table');
    table.setAttribute('aria-label','期間別の売上高（'+unit+'）');
    const body=el(table,'tbody');
    for(const {period,raw,value} of points){
      const row=el(body,'tr');
      el(row,'th',period).scope='row';
      const cell=el(row,'td');
      cell.setAttribute('aria-hidden','true');
      el(cell,'i').style.width=(value*100/max)+'%';
      el(row,'td',raw);
    }
    heading.textContent='売上の推移';
    chart.replaceWith(figure);
  }
  const observer = new MutationObserver(refresh);
  function refresh(){
    if(slot && slot.isConnected){prompt();return;}
    if(target.querySelector(':scope > h2')){
      target.querySelector('.company-preview')?.remove();
      // Old Drive fragments can contain a retired link during deployment.
      target.querySelectorAll('a[href*="deck-"]').forEach(a=>a.remove());
      const back=target.querySelector('.reader-back');
      if(target.querySelector(':scope > p > a[href="index.html"]'))back?.remove();
      for(const h of target.querySelectorAll(':scope > h2')){
        const body=h.nextElementSibling;
        if(h.textContent.trim()==='主要数字' && body?.tagName==='DIV' &&
           body.textContent.trim()==='見解と主要数字は準備中です。掲載の準備ができたら、ここに表示します。' &&
           !body.querySelector('img,svg,a,table,figure,video')){
          h.remove();body.remove();
        }
      }
      sales();
    }else return;
    observer.disconnect();
  }
  if(slot)new MutationObserver(prompt).observe(slot,{childList:true});
  observer.observe(target,{childList:true});
  refresh();
})();
