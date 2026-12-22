/* UI only. The membership gate is the sole loader of protected fragments. */
(() => {
  'use strict';
  const deck = document.body.classList.contains('reader-deck');
  const target = deck ? document.body : document.getElementById('app');
  if(!target)return;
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
    if(!card)return;
    card.querySelector('h2').textContent=deck?'この資料は有料会員限定です':'ここからは有料会員限定です';
    const cta=card.querySelector('.fl-btn');
    if(!cta)return;
    cta.textContent='会員特典と料金を見る';
    if(!deck && !card.querySelector('p')){
      const copy=document.createElement('p');
      copy.textContent='売上の推移や決算のポイント、経営者の発言から、この企業の動きを読み解きます。';
      cta.before(copy);
    }
  }
  function deckNavigation(slides){
    const nav=document.createElement('nav');
    nav.className='reader-deck-controls';
    nav.setAttribute('aria-label','スライドの移動');
    const btn = (glyph,label) => {
      const b=document.createElement('button');
      b.type='button';b.textContent=glyph;b.setAttribute('aria-label',label);
      return b;
    };
    const prev=btn('↑','前のスライド'),next=btn('↓','次のスライド'),count=document.createElement('output');
    const back=target.querySelector('.reader-back');
    if(back){back.textContent='← 企業ページへ';nav.append(back);}
    nav.append(prev,count,next);
    target.insertBefore(nav,slides[0]);
    const bar=document.createElement('div');
    bar.className='progress';bar.setAttribute('aria-hidden','true');target.append(bar);
    let current=-1;
    function update(){
      let index=0;
      for(let i=1;i<slides.length;i++){
        if(slides[i].getBoundingClientRect().top>innerHeight*.4)break;
        index=i;
      }
      if(index===current)return;
      current=index;
      count.textContent=(current+1)+' / '+slides.length;
      prev.disabled=!current;
      next.disabled=current===slides.length-1;
      bar.style.width=((current+1)*100/slides.length)+'%';
    }
    function move(offset){
      const nextSlide=slides[current+offset];
      if(!nextSlide)return;
      window.scrollTo({top:nextSlide.getBoundingClientRect().top+scrollY-nav.offsetHeight,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    }
    prev.onclick=()=>move(-1);
    next.onclick=()=>move(1);
    window.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,button,a,[contenteditable]'))return;
      if(!['ArrowUp','ArrowDown',' '].includes(e.key))return;
      const offset=e.key==='ArrowUp'||(e.key===' '&&e.shiftKey)?-1:1;
      // Let the browser scroll through long slides before moving to the next one.
      const bounds=slides[current].getBoundingClientRect();
      const tabs=target.querySelector('.fl-tabbar');
      const limit=innerHeight-(tabs?tabs.offsetHeight:0);
      if(offset===1?bounds.bottom>limit+6:bounds.top<nav.offsetHeight-6)return;
      if(!slides[current+offset])return;
      e.preventDefault();
      move(offset);
    });
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    update();
  }
  const observer = new MutationObserver(refresh);
  function refresh(){
    if(slot && slot.isConnected){prompt();return;}
    if(deck){
      const slides=Array.from(target.querySelectorAll(':scope > section.slide'));
      if(!slides.length)return;
      target.querySelector('.reader-deck-heading')?.remove();
      target.querySelectorAll('.pubchip').forEach(el=>el.remove());
      slides.forEach(slide=>slide.classList.add('in'));
      for(const el of target.querySelectorAll('[data-fl-print]'))el.onclick=()=>window.print();
      for(const a of target.querySelectorAll('.slide a[href^="company/"]')){
        if(a.textContent.includes('企業見解'))a.textContent='企業ページで読む →';
      }
      deckNavigation(slides);
    }else if(target.querySelector(':scope > h2')){
      target.querySelector('.company-preview')?.remove();
    }else return;
    observer.disconnect();
  }
  if(slot)new MutationObserver(prompt).observe(slot,{childList:true});
  observer.observe(target,{childList:true});
  refresh();
})();
