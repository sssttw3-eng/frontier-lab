(() => {
  'use strict';
  const {areas, videos, aliases} = window.FLFields;
  const $ = id => document.getElementById(id);
  const search = $('find-video'), selector = $('field-selector'), order = $('order');
  const list = $('video-list'), more = $('more-videos');
  const entries = Object.entries(videos);
  const initial = Object.keys(areas)[0];
  const pageSize = 8;
  const lessons=window.FLLessons;
  let field, limit, matching;
  const external = id => 'https://www.youtube.com/watch?v=' + id;
  function make(parent, tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className=cls;
    if (text) node.textContent=text;
    parent.append(node); return node;
  }
  function openYouTube(a,id) {
    a.href=external(id); a.target='_blank'; a.rel='noopener noreferrer';
  }
  function fieldFor(hash) {
    const anchor=hash.slice(1);
    if (Object.hasOwn(aliases,anchor)) return aliases[anchor];
    if (anchor==='areas') return 'all';
    const key=anchor.replace(/^area-/,'');
    return Object.hasOwn(areas,key) ? key : initial;
  }
  function renderField() {
    const root=$('lesson'), data=areas[field];
    root.replaceChildren();
    root.hidden=!data || !!search.value.trim();
    if(root.hidden)return;
    const course=lessons?.current(field);
    if(course?.before)course.before(root,make);
    const box=make(root,'div','field-cover');
    const art=make(box,'div','drawing');art.setAttribute('aria-hidden','true');
    if(field==='semiconductor'){
      const img=make(art,'img');img.src='../assets/field-chip.svg';img.alt='';
    }else{
      art.classList.add('orbit');
      // Only the static icons supplied with this site are used.
      art.innerHTML=data.icon;
    }
    const copy=make(box,'div','field-copy');
    const line=make(copy,'div','field-label','領域解説');
    make(line,'span',null,data.name);
    make(copy,'h2',null,course?.title || data.question);
    make(copy,'p',null,course?.summary || data.description);
    if(course?.render)course.render({root,box,copy,make,openYouTube});
    else {
      const jump=make(copy,'a','public-jump','関連するYouTube解説を見る ↓');
      jump.href='#collection';
      jump.onclick=e=>{
        e.preventDefault();
        const heading=$('list-heading');
        heading.setAttribute('tabindex','-1');
        heading.focus({preventScroll:true});
        $('collection').scrollIntoView({block:'start'});
      };
    }
    const links=make(root,'div','company-links');
    make(links,'span',null,'この分野の企業');
    for(const [slug,name] of data.companies) {
      const a=make(links,'a',null,name);a.href='company/'+slug+'.html';
    }
    const all=make(links,'a','sector-more','企業一覧へ →');
    all.href='company/index.html#area-'+field;
    all.setAttribute('aria-label',data.name+'の企業一覧へ');
  }
  const norm=s=>s.normalize('NFKC').toLowerCase().replace(/エヌビディア|エヌヴィディア|nvda/g,'nvidia').replace(/テスラ|tsla/g,'tesla').replace(/パランティア|pltr/g,'palantir').replace(/スペースx/g,'spacex');
  function results(key,query,sort) {
    const terms=norm(query.trim()).split(/\s+/).filter(Boolean);
    const pool=entries.filter(([id,v])=>{
      if(!terms.length)return key==='all'||v.areas.includes(key);
      const hay=norm(v.title+' '+v.tags+' '+v.areas.map(x=>areas[x].name).join(' '));
      return terms.every(t=>hay.includes(t));
    });
    const fav=!terms.length && sort==='pick' && areas[key]?.pick;
    return pool.sort(([a,x],[b,y])=>Number(b===fav)-Number(a===fav) ||
      (sort==='old'?1:-1)*x.date.localeCompare(y.date));
  }
  function videoCard([id,v],featured) {
    const a=make(list,'a','clip');
    openYouTube(a,id);
    const photo=make(a,'div','still');
    const image=make(photo,'img');
    image.loading='lazy';image.alt='';image.width=320;image.height=180;
    image.addEventListener('error',()=>{image.remove();photo.classList.add('unavailable')},{once:true});
    image.src=v.src;
    make(photo,'span','play').setAttribute('aria-hidden','true');
    const info=make(a,'div','clip-copy');
    const meta=make(info,'div','clip-meta');
    if(featured)make(meta,'span','editors-pick','おすすめ');
    make(meta,'time',null,v.date.replaceAll('-','.')).dateTime=v.date;
    make(info,'h3',null,v.title);
    make(info,'div','clip-tags',v.tags);
    make(a,'span','open-video','↗').setAttribute('aria-hidden','true');
    a.setAttribute('aria-label',v.title+'（YouTubeを新しいタブで開く）');
  }
  function showMore(moveFocus) {
    const old=limit;
    limit=Math.min(limit+pageSize,matching.length);
    for(let i=old;i<limit;i++){
      const row=matching[i];
      videoCard(row, i===0 && order.value==='pick' && !search.value.trim() && row[0]===areas[field]?.pick);
    }
    more.hidden=limit>=matching.length;
    if(!more.hidden)more.textContent='さらに'+Math.min(pageSize,matching.length-limit)+'本を見る';
    if(moveFocus && list.children[old])list.children[old].focus({preventScroll:true});
  }
  function renderList() {
    const q=search.value.trim();
    const isField=!q && field!=='all';
    order.options[0].hidden=!isField;
    if(!isField && order.value==='pick')order.value='recent';
    matching=results(field,q,order.value);
    const activeVideo=isField && lessons?.current(field)?.youtube;
    if(activeVideo)matching=matching.filter(([id])=>id!==activeVideo);
    $('list-heading').textContent=q?'動画の検索結果':isField?'YouTube解説':'すべての動画';
    $('matches').textContent=matching.length+'本';
    list.replaceChildren();limit=0;showMore(false);
    if(!matching.length){
      const blank=make(list,'div','no-results');
      make(blank,'p',null,'一致する動画がありません。企業名やキーワードを変えてみてください。');
      make(blank,'button',null,'検索を解除').onclick=()=>{search.value='';refresh();search.focus()};
    }
  }
  function refresh(){
    const active=search.value.trim()?'all':field;
    selector.value=active;
    const links=document.querySelectorAll('[data-field]');
    links.forEach(a=>{
      if(a.dataset.field===active)a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    });
    const current=document.querySelector('.fields [aria-current]');
    if(current){
      const strip=current.parentElement;
      const edge=current.getBoundingClientRect(), box=strip.getBoundingClientRect();
      if(strip.scrollWidth>strip.clientWidth && (edge.left<box.left || edge.right>box.right)){
        strip.scrollLeft+=edge.left-box.left-(box.width-edge.width)/2;
      }
      const pane=strip.parentElement, outer=pane.getBoundingClientRect();
      if(pane.scrollHeight>pane.clientHeight && (edge.top<outer.top||edge.bottom>outer.bottom)){
        pane.scrollTop+=edge.top-outer.top-(outer.height-edge.height)/2;
      }
    }
    renderField();renderList();
  }
  function change(key,update) {
    field=key;search.value='';order.value=key==='all'?'recent':'pick';
    if(update){
      const url=new URL(location.href);
      url.hash=key==='all'?'areas':'area-'+key;
      if(url.href!==location.href)history.pushState(null,'',url);
    }
    refresh();
    if(update)window.scrollTo({top:0,behavior:'instant'});
  }
  document.querySelectorAll('[data-field]').forEach(a=>{
    a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();change(a.dataset.field,true);
    });
  });
  selector.onchange=()=>change(selector.value,true);
  search.addEventListener('input',()=>{
    if(!search.value.trim() && field!=='all')order.value='pick';
    refresh();
  });
  order.onchange=renderList;
  more.onclick=()=>showMore(true);
  window.addEventListener('hashchange',()=>change(fieldFor(location.hash),false));
  change(fieldFor(location.hash),false);
  lessons?.start?.(renderField);
})();
