// Server-side /me lists published videos for this account, /play verifies each request.
(() => {
  'use strict';
  const api=window.FL_JOIN;
  const session=()=>{try{return localStorage.getItem('fl_member')}catch(_){return null}};
  const selected=new Map();
  let entries=[], owner=null, generation=0, status='', refresh;
  const readable=v=>typeof v==='string' && v.trim().length>0;
  const visible=v=>v && readable(v.id) && readable(v.title) &&
    v.published!==false && (!v.status || v.status==='published') &&
    (!v.publishedAt || Date.parse(v.publishedAt)<=Date.now());
  function reset(message=''){
    generation++;
    owner=null;
    entries=[];
    selected.clear();
    status=message;
    refresh();
  }
  async function load(){
    const token=session();
    if(!token){reset();return}
    reset('解説動画を確認しています…');
    const ticket=generation;
    try {
      const account=await api.request('me',{token});
      if(ticket!==generation || token!==session())return;
      const paid=account?.member===true && account.plan==='paid' &&
        account.active!==false && !account.expired && !account.revoked;
      if(!paid || !Array.isArray(account.videos)){reset();return}
      owner=token;
      entries=account.videos.filter(visible);
      status='';
      refresh();
    }catch(_){
      if(ticket===generation)reset('解説動画を取得できませんでした。ページを再読み込みしてください。');
    }
  }
  function start(renderField){
    refresh=renderField;
    if(!api?.WORKER_URL)return;
    window.addEventListener('storage',e=>{if(!e.key || e.key==='fl_member')load()});
    window.addEventListener('pagehide',()=>reset());
    window.addEventListener('pageshow',e=>{if(e.persisted)load()});
    if(session())load();
  }
  function current(area){
    if(status)return {render({copy,make}){make(copy,'div','lesson-status',status).setAttribute('role','status')}};
    if(!owner||owner!==session())return null;
    const videos=entries.filter(v=>v.area===area || (Array.isArray(v.areas) && v.areas.includes(area)));
    if(!videos.length)return null;
    const item=videos.find(v=>v.id===selected.get(area))||videos[0];
    return {
      title:item.title,
      summary:readable(item.summary)?item.summary:null,
      render({box,copy,make}){
        if(videos.length>1){
          const picker=make(copy,'select','lesson-choice');
          picker.setAttribute('aria-label','この領域の動画を選ぶ');
          for(const v of videos)make(picker,'option',null,v.title).value=v.id;
          picker.value=item.id;
          picker.onchange=()=>{
            selected.set(area,picker.value);
            refresh();
            document.querySelector('.lesson-choice')?.focus({preventScroll:true});
          };
        }
        const play=make(copy,'button','lesson-link','解説動画を再生');
        play.type='button';
        const note=make(copy,'div','lesson-feedback');
        note.setAttribute('role','status');
        play.onclick=async()=>{
          if(!owner || session()!==owner || !visible(item)){load();return}
          const ticket=generation;
          const active=()=>ticket===generation && owner===session() && box.isConnected;
          play.disabled=true;note.textContent='動画を準備しています…';
          try{
            const d=await api.request('play',{token:owner,id:item.id});
            if(!active())return;
            if(!d || d.ok===false || d.error || d.expired || d.revoked || !readable(d.playback) ||
               typeof d.playbackId!=='string' || !/^[a-zA-Z0-9]{12,128}$/.test(d.playbackId))throw Error();
            const url=new URL('https://player.mux.com/'+d.playbackId);
            for(const k of ['playback','thumbnail','storyboard']){
              if(readable(d[k]))url.searchParams.set(k+'-token',d[k]);
            }
            box.replaceChildren();
            const head=make(box,'div','lesson-now');
            make(head,'strong',null,item.title);
            const back=make(head,'button',null,'動画を閉じる');
            back.type='button';
            back.onclick=()=>{refresh();document.querySelector('.lesson-link')?.focus({preventScroll:true})};
            const frame=make(box,'iframe','lesson-player');
            frame.title=item.title;
            frame.allow='fullscreen; picture-in-picture';
            frame.referrerPolicy='no-referrer';
            frame.src=url.href;
            frame.focus({preventScroll:true});
            const chapters=Array.isArray(d.chapters)?d.chapters.filter(c=>readable(c?.title)&&Number.isFinite(c.sec)&&c.sec>=0):[];
            if(chapters.length){
              const nav=make(box,'div','lesson-chapters');
              for(const chapter of chapters){
                const marker=make(nav,'button',null,chapter.title);
                marker.type='button';
                marker.onclick=()=>{
                  if(!active()){load();return}
                  url.searchParams.set('start-time',String(chapter.sec));
                  frame.src=url.href;
                };
              }
            }
          }catch(_){
            if(!active())return;
            play.disabled=false;
            note.textContent='動画を開けませんでした。ログインと契約状況をご確認ください。';
          }
        };
      }
    };
  }
  window.FLLessons={start,current};
})();
