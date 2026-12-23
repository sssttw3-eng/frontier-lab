/* Account state lives only in memory. Guest records are independent keys, never a shared list of positions. */
(function(){
  'use strict';
  if(window.FLSaved)return;
  const C=window.FL_JOIN, auth=C.identity, catalog=window.FL_SAVED_CATALOG;
  const localMode=()=>null;
  const valid=id=>typeof id==='string' && /^(?:theme-\d{4}-\d\d-\d\d[a-z]?-0[1-4]|company-[a-z0-9-]{1,70})$/.test(id);
  const keyOk=k=>k.startsWith('like:')?k.startsWith('like:theme-')&&valid(k.slice(5)):valid(k);
  const prefix=auth.guestPrefix;
  const signal='fl-sync-notify';
  const token=auth.token;
  let generation=0,session='',state='loading',profile=null,remote=false,records={},revision=-1;
  let syncing=false,syncError=false,refreshing=false,again=false,refreshTimer,expiryTimer,toastTimer;
  const pending=new Set();
  function notice(text,error=false){
    clearTimeout(toastTimer);
    let el=document.getElementById('fl-saved-message');
    if(!el){
      el=document.createElement('div');el.id='fl-saved-message';
      el.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(82px + env(safe-area-inset-bottom));padding:12px 18px;border-radius:9px;background:#0f2942;color:white;max-width:430px;width:max-content;max-width:min(430px,92vw);font-size:14px;font-weight:600;line-height:1.65;z-index:10001;box-shadow:0 4px 16px #0002';
    }
    const parent=document.querySelector('dialog[open]')||document.body;
    if(el.parentNode!==parent)parent.appendChild(el);
    el.setAttribute('role',error?'alert':'status');el.textContent=text;
    toastTimer=setTimeout(()=>el.remove(),error?8500:3500);
  }
  function row(k){
    const id=k.replace(/^like:/,'');
    // Never trust a title, HTML, or destination from local storage or the service.
    if(catalog)return catalog[id]?{...catalog[id],id}:null;
    return {id};
  }
  function snapshot(){
    const saved=[],likes=[];
    if(session===token()&&state!=='error'&&state!=='loading'){
      for(const k of Object.keys(records).sort((a,b)=>records[b].version-records[a].version)){
        if(!records[k].saved)continue;
        const item=row(k);if(item)(k.startsWith('like:')?likes:saved).push(item);
      }
    }
    return {state,profile:profile&&{...profile},remote,syncing,syncError,saved,likes};
  }
  function changed(){
    document.documentElement.dataset.flState=state;
    window.dispatchEvent(new Event('fl-saved-change'));
  }
  function localPrefix(){return prefix+(localMode()||'guest')+':'}
  function localRead(){
    if(session||token())return;
    const start=localPrefix(), next={};
    try{
      for(const name of Object.keys(localStorage)){
        if(!name.startsWith(start))continue;
        const k=name.slice(start.length),v=Number(localStorage.getItem(name));
        if(keyOk(k)&&Number.isSafeInteger(v)&&v>0)next[k]={saved:true,version:v};
      }
      records=next;syncError=false;
    }catch(_){syncError=true}
  }
  function migrate(){
    if(session||token()||localMode())return;
    for(const [name,tag] of [['fl-later',''],['fl-likes','like:']]){
      try{
        const old=JSON.parse(localStorage.getItem(name)||'[]');
        if(!Array.isArray(old))continue;
        old.forEach((item,i)=>{
          const key=tag+item?.id;
          if(keyOk(key)&&!localStorage.getItem(localPrefix()+key))
            localStorage.setItem(localPrefix()+key,String(i+1));
        });
        localStorage.removeItem(name);
      }catch(_){}
    }
  }
  function accept(d){
    if(d?.ok!==true||!Number.isSafeInteger(d.revision)||d.revision<0||!d.items||Array.isArray(d.items)||typeof d.items!=='object')throw Error('bad_sync');
    if(d.revision<revision)return;
    const next={};
    for(const [key,v] of Object.entries(d.items)){
      if(!keyOk(key)||!v||typeof v.saved!=='boolean'||!Number.isSafeInteger(v.version)||v.version<=0||v.version>d.revision)throw Error('bad_sync');
      next[key]={saved:v.saved,version:v.version};
    }
    records=next;revision=d.revision;syncError=false;
  }
  function active(g){return g===generation&&session===token()}
  function reject(e,g){
    if(!active(g))return;
    if(auth.ended(e)){auth.end(session);return}
    syncError=true;
    if(!catalog)notice('保存情報を同期できませんでした。MyPageで再試行してください。',true);
  }
  async function refresh(){
    if(!remote||!session||session!==token()||!profile)return;
    if(refreshing){again=true;return}
    const g=generation;refreshing=true;
    try{
      const data=await C.request('bookmarks',{token:session,action:'list'});
      if(active(g))accept(data);
    }catch(e){reject(e,g)}
    finally{
      if(active(g)){
        refreshing=false;syncing=false;changed();
        if(again){again=false;schedule()}
      }
    }
  }
  function schedule(){
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>{if(remote)refresh();else if(!session){localRead();changed()}},80);
  }
  function reset(){
    generation++;session=token();pending.clear();records={};revision=-1;
    state='loading';profile=null;remote=false;syncing=syncError=again=refreshing=false;
    clearTimeout(refreshTimer);clearTimeout(expiryTimer);
  }
  async function start(){
    reset();
    if(!session){
      state=localMode()||'guest';
      migrate();localRead();changed();return;
    }
    const g=generation;
    syncing=true;changed();
    try{
      const me=await C.request('me',{token:session});
      if(!active(g))return;
      if(!me.member){auth.end(session);return}
      state=me.plan==='paid'?'member':'free';
      // Deliberately do not forward tokens or the list of signed videos to the UI.
      profile={member:true,plan:me.plan};
      for(const key of ['plan_name','plan_label','plan_amount_yen','price_yen','amount_yen','monthly_amount_yen','monthly_amount','founding_member','is_founding','next_billing_at','next_renewal'])
        if(['string','number','boolean'].includes(typeof me[key]))profile[key]=me[key];
      const until=Number(me.sessionUntil);
      function checkExpiry(){
        if(!active(g))return;
        const ms=until*1000-Date.now();
        if(ms<=0){auth.end(session);return}
        expiryTimer=setTimeout(checkExpiry,Math.min(ms,2147483647));
      }
      if(Number.isSafeInteger(until)&&until>0)checkExpiry();
      if(!active(g))return;
      remote=true;changed();
      await refresh();
    }catch(e){
      if(!active(g))return;
      if(auth.ended(e)){auth.end(session);return}
      state='error';syncing=false;profile=null;records={};changed();
    }
  }
  async function set(kind,id,saved){
    if(!valid(id)||!['like','save'].includes(kind)||typeof saved!=='boolean')return false;
    const key=(kind==='like'?'like:':'')+id,g=generation;
    if(!keyOk(key)||!active(g)||pending.has(key)||syncing||state==='loading'||state==='error')return false;
    if(!remote){
      if(session||token())return false;
      try{
        if(saved)localStorage.setItem(localPrefix()+key,String(Date.now()));
        else localStorage.removeItem(localPrefix()+key);
        localRead();changed();
        if(saved && state==='guest' && !syncError)notice('このブラウザにだけ保存しました。ログインすると、この保存情報は消えます。');
        return !syncError;
      }catch(_){notice('保存できませんでした。このブラウザのサイトデータ設定をご確認ください。',true);return false}
    }
    if(syncError||revision<0){notice('同期できませんでした。MyPageで再試行してください。',true);return false}
    pending.add(key);
    const ver=records[key]?.version||0;
    try{
      const result=await C.request('bookmarks',{token:session,action:'set',id:key,saved,version:ver});
      if(!active(g))return false;
      accept(result);
      if(result.conflict||Boolean(records[key]?.saved)!==saved){notice('別の端末で変更がありました。最新の内容を表示しました。');return false}
      try{localStorage.setItem(signal,Date.now()+'-'+Math.random())}catch(_){}
      return true;
    }catch(e){reject(e,g);return false}
    finally{if(active(g)){pending.delete(key);changed()}}
  }
  async function logout(){
    const old=session;
    if(old!==token()){start();return false}
    if(!old){
      auth.clearHistory();
      start();return true;
    }
    if(!auth.end(old)){notice('ログアウトできませんでした。ブラウザのサイトデータを消去してください。',true);return false}
    const g=generation;
    try{
      const reply=await C.request('logout',{token:old});
      if(reply?.ok!==true)throw Error('logout');
      if(active(g))notice('ログアウトしました。');
    }catch(_){
      if(active(g))notice('このブラウザからログアウトしました。サーバー側のログアウトは確認できませんでした。',true);
    }
    return true;
  }
  function retry(){
    if(syncing)return;
    if(syncError&&remote){syncing=true;changed();return refresh()}
    auth.forget();return start();
  }
  window.FLSaved=Object.freeze({snapshot,set,logout,retry});
  addEventListener('fl-session-change',start);
  addEventListener('storage',e=>{
    if(e.key===signal&&remote)schedule();
    if(!session&&e.key?.startsWith(localPrefix())){localRead();changed()}
  });
  addEventListener('pageshow',e=>{if(e.persisted)start()});
  addEventListener('pagehide',e=>{if(e.persisted){reset();changed()}});
  addEventListener('focus',schedule);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
  start();
})();
