// 入会導線とゲートの設定。数字・日付・行き先はここだけで直す
window.FL_JOIN = {
  WORKER_URL: '', // 公開直前に会員管理GASの /exec URLを設定（旧設定名を維持）
  JOIN_URL: '/frontier-lab/mock-design/join.html',   // ゲートの「参加する」ボタンの行き先
  FREE_URL: '/frontier-lab/mock-design/free.html',   // 無料登録ページ
  LOGIN_URL: '/frontier-lab/mock-design/free.html#login', // ログイン用リンクの入口
  FREE_SIGNUP_URL: '', // Kitを利用する場合だけ公開フォームのHTTPS URLを設定
  FREE_GAS_ENABLED: false, // register / confirmFree 追加後に有効化
  PAYMENT_LINK: '',
  CHECKOUT_READY: false,
  CONTACT_CONFIRMED: false,      // frontierlab.jp@gmail.com の受信を柏原が確かめたら true
  PORTAL_LOGIN_CONFIRMED: false, // Stripe契約管理のログインリンクを有効にしたら true
  FREE_NOTE: '',
  PRICE_YEN: 2980, FOUNDING_LIMIT: 10, NEXT_PRICE_YEN: 4980, FIRST_BILL: '申込み日',
  SALES_START: '2026-12-25T08:00:00+09:00',   // 受付開始。開始前は入力・決済・無料登録を止める
  SALES_START_LABEL: '2026年12月25日 午前8時（日本時間）',
  // 動画など、会員以外にはロック表示にするリンク
  LOCK_LINKS: 'a[href*="youtube.com/watch"],a[href*="youtu.be/"],[data-fl-lock]'
};

// GAS ContentService redirects to a single-use response URL. Use a simple
// text/plain POST with JSON contents, matching doPost(e). Never put a member
// token or recovery code in the request URL.
(function (C) {
  var root = typeof document !== 'undefined' && document.currentScript;
  if (root && root.src) {
    var base = new URL('../mock-design/', root.src);
    C.JOIN_URL = new URL('join.html', base).href;
    C.FREE_URL = new URL('free.html', base).href;
    C.LOGIN_URL = C.FREE_URL + '#login';
  }
  C.request = async function (route, body) {
    if (!C.WORKER_URL) throw new Error('not_enabled');
    var url = new URL(C.WORKER_URL);
    if (url.origin !== 'https://script.google.com' || !url.pathname.endsWith('/exec')) throw new Error('invalid_endpoint');
    url.searchParams.set('route', route);
    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, route==='logout'?9000:route==='me'?14000:route==='quote'?10000:45000);
    try {
      var options = {signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store'};
      if (route === 'invite') {
        url.searchParams.set('session_id', body.session_id);
      } else {
        options.method = 'POST';
        options.headers = {'Content-Type':'text/plain;charset=UTF-8'};
        options.body = JSON.stringify(body);
      }
      var response = await fetch(url.href, options);
      if (response.status===401) throw new Error('unauthorized');
      if (!response.ok) throw new Error('http_error');
      var data = await response.json();
      if (!data || data.error || data.ok === false) throw new Error(data && data.error || 'invalid_response');
      if (route==='me' && (data.expired || data.revoked || data.active===false)) throw Error('inactive');
      if (route === 'checkout' || route === 'portal') {
        var expected = route === 'checkout' ? 'https://checkout.stripe.com' : 'https://billing.stripe.com';
        if (new URL(data.url).origin !== expected) throw new Error('invalid_redirect');
      }
      return data;
    } finally { clearTimeout(timer); }
  };
})(window.FL_JOIN);

// Keep the identity response within this document. All page consumers share it.
(function(C){
  'use strict';
  const raw=C.request;
  let memo=null;
  const token=()=>{try{return localStorage.getItem('fl_member')||''}catch(_){return ''}};
  const guestPrefix='fl-guest-v2:';
  const oldKeys=['fl-thanks','fl-later','fl-likes','fl-follow','fl-survey','fl-read','fl-action-log','fl_free_article','fl_admin_preview'];
  // Keep the submitted form only until checkout, identity changes or expiry.
  // The shared scope is random. It contains neither a token nor personal data.
  const draftKey='fl_apply', scopeKey='fl-apply-scope', maxAge=30*60*1000;
  const scope=()=>{try{return localStorage.getItem(scopeKey)||'first'}catch(_){return null}};
  let initialScope=scope(), initialToken=token(), active=true, expiry;
  const current=()=>active&&initialToken===token()&&initialScope===scope();
  function discard(){
    clearTimeout(expiry);
    try{sessionStorage.removeItem(draftKey)}catch(_){}
  }
  function rotate(){
    discard();
    try{localStorage.setItem(scopeKey,crypto.randomUUID())}catch(_){
      try{localStorage.setItem(scopeKey,Date.now()+'-'+Math.random())}catch(_){}
    }
    initialScope=scope();
  }
  function readDraft(){
    try{
      const data=JSON.parse(sessionStorage.getItem(draftKey)||'null');
      if(!data)return {};
      const left=data.expires-Date.now();
      if(current()&&initialScope&&data.scope===initialScope&&data.signedIn===!!token()&&
          Number.isSafeInteger(data.expires)&&left>0&&left<=maxAge&&typeof data.email==='string'){
        clearTimeout(expiry);
        expiry=setTimeout(()=>invalidate(),left);
        return data;
      }
    }catch(_){}
    discard();return {};
  }
  function saveDraft(data){
    if(!current()||!initialScope)throw Error('invalid_session');
    sessionStorage.setItem(draftKey,JSON.stringify({...data,scope:initialScope,signedIn:!!token(),expires:Date.now()+maxAge}));
  }
  const signup=document.querySelector('form[data-fl-apply],[data-fl-pay],[data-fl-invite]');
  function blank(){
    if(!signup)return;
    document.querySelectorAll('form[data-fl-apply] input,form[data-fl-apply] select,#fl-question-form input,#fl-question-form textarea').forEach(x=>x.value='');
    document.querySelectorAll('[data-fl-show]').forEach(x=>x.textContent='');
    document.querySelectorAll('[data-fl-agree]').forEach(x=>x.checked=false);
    document.querySelectorAll('[data-fl-pay],form[data-fl-apply] button').forEach(x=>x.disabled=true);
  }
  function invalidate(){
    discard();
    if(!signup||!active)return;
    active=false;blank();
    document.documentElement.style.visibility='hidden';
    location.replace(document.querySelector('[data-fl-invite]')?'mypage.html':'apply.html?cleared=1');
  }
  C.signupDraft={get:readDraft,set:saveDraft,discard,current};
  readDraft();
  addEventListener('storage',e=>{
    if(e.key===null||e.key===scopeKey||e.key==='fl_member'){
      if(e.key===null||!current())invalidate();
    }
  });
  if(signup){
    addEventListener('fl-session-change',invalidate);
    addEventListener('pagehide',e=>{
      active=false;blank();clearTimeout(expiry);
      if(e.persisted)document.documentElement.style.visibility='hidden';
    });
    addEventListener('pageshow',e=>{
      if(e.persisted){location.reload();return}
      // Browser history restoration may run after pageshow.
      if(performance.getEntriesByType('navigation')[0]?.type==='back_forward'){
        setTimeout(()=>{
          if(!active)return;
          const data=readDraft();
          const form=document.querySelector('form[data-fl-apply]');
          if(form)for(const key of ['nickname','email','email2','source'])form.elements[key].value=data[key==='email2'?'email':key]||'';
          document.querySelectorAll('[data-fl-agree]').forEach(x=>x.checked=false);
          document.querySelectorAll('[data-fl-pay]').forEach(x=>x.disabled=true);
        },0);
      }
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active){if(!current())invalidate();else readDraft()}});
    document.addEventListener('click',e=>{
      const link=e.target.closest?.('a[href]');
      if(!link||e.defaultPrevented||link.target==='_blank'||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const url=new URL(link.href);
      if(url.origin===location.origin&&!/\/(?:apply|confirm|legal)(?:\.html)?$/.test(url.pathname))discard();
    });
  }
  function clearHistory(renew=true){
    if(renew){
      rotate();
      try{sessionStorage.removeItem('fl-reader-return')}catch(_){}
    }else discard();
    try{
      for(const key of Object.keys(localStorage)){
        if(key.startsWith(guestPrefix)||oldKeys.includes(key))localStorage.removeItem(key);
      }
    }catch(_){}
  }
  function reset(){
    memo=null;
    window.dispatchEvent(new Event('fl-session-change'));
    if(signup)return;
    if(!window.FLSaved || document.querySelector('meta[name="fl-theme"],[data-fl-private],.cohead[data-reader]')){
      // Discard any rendered private data, including a completed reader or player.
      if(!window.FLSaved && !document.documentElement.hasAttribute('data-fl-state'))return;
      if(document.querySelector('[data-fl-private],.cohead[data-reader],.art'))document.body?.replaceChildren();
      if(document.querySelector('.field-cover')){
        // Let the archive player tear itself down before a navigation.
        document.querySelectorAll('iframe.lesson-player').forEach(f=>f.remove());
        document.documentElement.dataset.flState=token()?'loading':'guest';
        if(!token())return;
      }
      location.reload();
    }
  }
  function end(expected){
    if(!expected||token()!==expected)return false;
    clearHistory();
    try{localStorage.removeItem('fl_member')}catch(_){}
    if(token()===expected)return false;
    reset();
    return true;
  }
  const ended=e=>['inactive','unauthorized','unauthenticated','expired','invalid_token','invalid_session','revoked','session_expired','session_revoked'].includes(e.message);
  C.identity={
    token, end, clearHistory, guestPrefix, ended,
    forget(){memo=null},
    login(t){
      if(!t||typeof t!=='string')throw Error('invalid_session');
      if(t!==token())clearHistory();
      memo=null;
      localStorage.setItem('fl_member',t);
      initialToken=t;
    }
  };
  C.request=function(route,body){
    if(route!=='me')return raw(route,body).catch(e=>{
      if(['portal','content','play'].includes(route)&&ended(e))end(body?.token);
      throw e;
    });
    const key=body?.token;
    if(memo&&key&&key===memo.key)return memo.request;
    const request=raw('me',body).then(d=>{
      if(!d||typeof d.member!=='boolean'||(d.member&&!['paid','free'].includes(d.plan)))throw Error('invalid_response');
      return d;
    });
    memo={key,request};
    return request;
  };
  addEventListener('storage',e=>{
    if(e.key!==null&&e.key!=='fl_member')return;
    if(e.key==='fl_member'&&e.newValue!==token()&&(e.newValue||token()))return;
    if(!token())clearHistory(false);
    reset();
  });
  addEventListener('pageshow',e=>{
    if(e.persisted){
      memo=null;
      if(!window.FLSaved&&document.documentElement.hasAttribute('data-fl-state')){
        document.documentElement.style.visibility='hidden';location.reload();
      }
    }
  });
})(window.FL_JOIN);

// One tab, one return destination. No URLs, credentials or reader data in requests.
(function(C){
  'use strict';
  const key='fl-reader-return', paths={"theme-2026-11-15b-02":"theme-2026-11-15b-02.html","theme-2026-12-21-02":"theme-2026-12-21-02.html","theme-2026-12-13-02":"theme-2026-12-13-02.html","theme-2026-12-13-04":"theme-2026-12-13-04.html","theme-2026-11-29-04":"theme-2026-11-29-04.html","theme-2026-12-13-03":"theme-2026-12-13-03.html","theme-2026-11-29-03":"theme-2026-11-29-03.html","theme-2026-11-15-03":"theme-2026-11-15-03.html","theme-2026-11-15-02":"theme-2026-11-15-02.html","theme-2026-12-21-04":"theme-2026-12-21-04.html","theme-2026-12-21-03":"theme-2026-12-21-03.html","theme-2026-11-15b-03":"theme-2026-11-15b-03.html","theme-2026-11-15b-04":"theme-2026-11-15b-04.html","theme-2026-11-29-02":"theme-2026-11-29-02.html","theme-2026-11-15-04":"theme-2026-11-15-04.html","company-samsung":"company/samsung.html","company-cognex":"company/cognex.html","company-autostore":"company/autostore.html","company-apple":"company/apple.html","company-corning":"company/corning.html","company-anthropic":"company/anthropic.html","company-furukawa":"company/furukawa.html","company-rocket-lab":"company/rocket-lab.html","company-alphabet":"company/alphabet.html","company-archer-aviation":"company/archer-aviation.html","company-centrus":"company/centrus.html","company-palo-alto":"company/palo-alto.html","company-arm":"company/arm.html","company-nu-holdings":"company/nu-holdings.html","company-yaskawa":"company/yaskawa.html","company-kratos":"company/kratos.html","company-stryker":"company/stryker.html","company-usa-rare-earth":"company/usa-rare-earth.html","company-cameco":"company/cameco.html","company-blackrock":"company/blackrock.html","company-nebius":"company/nebius.html","company-qualcomm":"company/qualcomm.html","company-fanuc":"company/fanuc.html","company-mp-materials":"company/mp-materials.html","company-coherent":"company/coherent.html","company-rigetti":"company/rigetti.html","company-microsoft":"company/microsoft.html","company-oracle":"company/oracle.html","company-circle":"company/circle.html","company-robinhood":"company/robinhood.html","company-ionq":"company/ionq.html","company-intuitive-machines":"company/intuitive-machines.html","company-ouster":"company/ouster.html","company-uranium-energy":"company/uranium-energy.html","company-lumentum":"company/lumentum.html","company-spacex":"company/spacex.html","company-sealsq":"company/sealsq.html","company-sk-hynix":"company/sk-hynix.html","company-intel":"company/intel.html","company-tsmc":"company/tsmc.html","company-tesla":"company/tesla.html","company-xpeng":"company/xpeng.html","company-nabtesco":"company/nabtesco.html","company-meta":"company/meta.html","company-hyundai":"company/hyundai.html","company-globalfoundries":"company/globalfoundries.html","company-nvidia":"company/nvidia.html","company-iren":"company/iren.html","company-vertiv":"company/vertiv.html","company-broadcom":"company/broadcom.html","company-tempus-ai":"company/tempus-ai.html","company-rockwell":"company/rockwell.html","company-eli-lilly":"company/eli-lilly.html","company-micron":"company/micron.html","company-c3ai":"company/c3ai.html","company-byd":"company/byd.html","company-trimble":"company/trimble.html","company-aerovironment":"company/aerovironment.html","company-marvell":"company/marvell.html","company-shopify":"company/shopify.html","company-applied-digital":"company/applied-digital.html","company-amd":"company/amd.html","company-ibm":"company/ibm.html","company-softbank-g":"company/softbank-g.html","company-honeywell":"company/honeywell.html","company-upstart":"company/upstart.html","company-john-deere":"company/john-deere.html","company-palantir":"company/palantir.html","company-kawasaki-hi":"company/kawasaki-hi.html","company-fabrinet":"company/fabrinet.html","company-uber":"company/uber.html","company-arista":"company/arista.html","company-asml":"company/asml.html","company-coreweave":"company/coreweave.html","company-sofi":"company/sofi.html","company-abb":"company/abb.html","company-galaxy-digital":"company/galaxy-digital.html","company-symbotic":"company/symbotic.html","company-serve-robotics":"company/serve-robotics.html","company-paypal":"company/paypal.html","company-mastercard":"company/mastercard.html","company-innoviz":"company/innoviz.html","company-crowdstrike":"company/crowdstrike.html","company-coinbase":"company/coinbase.html","company-ubtech":"company/ubtech.html","company-l3harris":"company/l3harris.html","company-astera-labs":"company/astera-labs.html","company-harmonic-drive":"company/harmonic-drive.html","company-amazon":"company/amazon.html","company-teradyne":"company/teradyne.html","company-oklo":"company/oklo.html","company-intuitive-surgical":"company/intuitive-surgical.html","company-ast-spacemobile":"company/ast-spacemobile.html","company-d-wave":"company/d-wave.html","company-medtronic":"company/medtronic.html","company-bigbear-ai":"company/bigbear-ai.html","company-aurora-innovation":"company/aurora-innovation.html","company-agco":"company/agco.html","company-caterpillar":"company/caterpillar.html","company-denso":"company/denso.html","company-gitai":"company/gitai.html","company-globus-medical":"company/globus-medical.html","company-infleqtion":"company/infleqtion.html","company-keyence":"company/keyence.html","company-kioxia":"company/kioxia.html","company-komatsu":"company/komatsu.html","company-kubota":"company/kubota.html","company-nscale":"company/nscale.html","company-ocado":"company/ocado.html","company-omron":"company/omron.html","company-openai":"company/openai.html","company-procept":"company/procept.html","company-quantinuum":"company/quantinuum.html","company-richtech":"company/richtech.html","company-siemens":"company/siemens.html","company-teledyne":"company/teledyne.html","company-zebra":"company/zebra.html"};
  function forget(){try{sessionStorage.removeItem(key)}catch(_){}}
  function scope(){return localStorage.getItem('fl-apply-scope')||'first'}
  document.addEventListener('click',function(e){
    const link=e.target.closest('[data-fl-private] a[href]');
    if(!link)return;
    const dest=new URL(link.href), id=link.closest('[data-fl-private]').dataset.flPrivate;
    if(!Object.hasOwn(paths,id)||dest.origin!==location.origin||
       ![C.JOIN_URL,C.LOGIN_URL].some(url=>new URL(url,location.href).pathname===dest.pathname))return;
    try{sessionStorage.setItem(key,JSON.stringify({id,scope:scope(),until:Date.now()+1800000}))}catch(_){}
  },true);
  let resume;
  try{
    const data=JSON.parse(sessionStorage.getItem(key));
    if(data&&data.scope===scope()&&Object.hasOwn(paths,data.id)&&Number.isSafeInteger(data.until)&&
       data.until>Date.now()&&data.until<=Date.now()+1800000)resume=data;
    else forget();
  }catch(_){forget()}
  C.resume=function(link){
    forget();
    if(!resume||!link||Date.now()>=resume.until)return;
    link.href=paths[resume.id];
    link.textContent=resume.id.startsWith('company-')?'読んでいた企業ページに戻る':'論点の続きを読む';
    resume=null;
  };
  const all=(q,fn)=>document.querySelectorAll(q).forEach(fn);
  const set=(q,text)=>all(q,node=>node.textContent=text);
  const pending='創設メンバーの最終枠は現在お手続き中です。少し時間をおいてから、もう一度ご確認ください。';
  const paused='現在、入会受付の準備中です。';
  const retry='受付状況を確認できませんでした。しばらくしてから、もう一度お試しください。';
  const format=offer=>'月額'+offer.priceYen.toLocaleString('ja-JP')+'円（税込）';
  function display(offer){
    if(!offer.ready){
      if(!offer.upcoming){
        set('.founder-entry,.en-rate .plan-scope,.en-price>h2:not([id])','個人プラン');
        set('.offer-price strong,.en-cost,.founding-cell',offer.retry?'受付確認中':'受付準備中');
        if(document.querySelector('[data-fl-pay]')){
          set('.en-alert','受付を再開してから、料金をご確認ください。');
          set('[data-fl-amount]','料金');
        }
        set('.founder-rule,.founder-standard,.en-price .en-standard,.en-price .en-terms','');
        set('#founder-explainer,#fl-founder-free,.en-last>p:first-of-type',offer.message);
        all('.fl-cmp td.is-lab',c=>{if(c.textContent.includes('2,980'))c.textContent=offer.retry?'確認中':'受付準備中'});
      }
      return;
    }
    const regular=offer.priceYen===4980;
    const label=regular?'個人プラン・通常料金':'創設メンバー　残り'+offer.remaining+'枠';
    const terms=regular?'創設メンバーの受付は終了しました。':'契約を継続する限り、この料金です。';
    const detail=regular?'個人プランは月額4,980円（税込）です。'+terms:
      '創設メンバーは残り'+offer.remaining+'枠。契約の継続中は月額2,980円（税込）です。11人目からは月額4,980円（税込）です。';
    set('.founder-entry,.en-rate .plan-scope,.en-price>h2:not([id])',label);
    set('.offer-price strong b,.en-cost strong',offer.priceYen.toLocaleString('ja-JP'));
    set('.founder-rule,.en-price .en-terms',terms);
    set('#founder-explainer,#fl-founder-free,.en-last>p:first-of-type',detail);
    if(regular){
      all('.founder-standard,.en-price .en-standard',el=>el.hidden=true);
      all('.fl-cmp td.is-lab',c=>{if(c.textContent.includes('2,980'))c.textContent='月額4,980円'});
    }
    const notice=document.querySelector('.en-alert');
    if(document.querySelector('[data-fl-pay]')&&notice){
      const amount=document.createElement('strong');
      amount.textContent='今回のお申込みは'+format(offer)+'です。';
      const hint=document.createElement('p');
      hint.textContent='料金が変わった場合は、改めて金額をご確認いただきます。';
      notice.replaceChildren(amount,hint);
      set('[data-fl-amount]',format(offer));
    }
  }
  async function check(){
    const start=Date.parse(C.SALES_START);
    if(Date.now()<start)return {upcoming:true,message:'受付開始予定\n'+C.SALES_START_LABEL};
    if(!Number.isFinite(start)||!C.WORKER_URL||C.CHECKOUT_READY!==true||
       C.CONTACT_CONFIRMED!==true||C.PORTAL_LOGIN_CONFIRMED!==true)return {message:paused};
    try{
      const d=await C.request('quote',{});
      if(!d||d.ok!==true||d.ready!==true||!Number.isInteger(d.remaining)||
        !(d.priceYen===2980&&d.remaining>=1&&d.remaining<=10||d.priceYen===4980&&d.remaining===0))throw Error('invalid');
      return {ready:true,priceYen:d.priceYen,remaining:d.remaining};
    }catch(e){
      return {retry:true,message:e.message==='founding_pending'?pending:retry};
    }
  }
  C.offer=async function(){
    const wait=Date.now()>=Date.parse(C.SALES_START)&&C.CHECKOUT_READY;
    const mask=document.createElement('style');
    if(wait){
      mask.textContent='.en-price>h2:not([id]),.en-price .en-terms,.en-price .en-standard,.en-rate .plan-scope,.en-cost,.offer-price>:not(a),#founder-explainer,#fl-founder-free,.en-last>p:first-of-type,.fl-cmp td.is-lab:has(.price-note){visibility:hidden}';
      document.head.append(mask);
      set('[data-fl-sales]','受付状況を確認しています。');
      if(document.querySelector('[data-fl-pay]'))set('.en-alert','適用料金を確認しています。');
    }
    try{
      const offer=await check();
      display(offer);
      return offer;
    }finally{mask.remove()}
  };
  // Never restore a past offer from a back/forward cache after checkout.
  addEventListener('pageshow',e=>{
    if(e.persisted&&C.CHECKOUT_READY===true&&document.querySelector('.en-rate,#fl-founder-free,.offer-price'))location.reload();
  });
  C.offerRetry=function(node){
    if(!node||node.querySelector('[data-retry]'))return;
    const link=document.createElement('a');
    link.href=location.href;link.dataset.retry='';link.textContent='受付状況を再確認';
    node.append(' ',link);
  };
})(window.FL_JOIN);
