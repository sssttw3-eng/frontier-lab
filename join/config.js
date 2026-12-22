// 入会導線とゲートの設定。数字・日付・行き先はここだけで直す
window.FL_JOIN = {
  WORKER_URL: '', // 公開直前に会員管理GASの /exec URLを設定（旧設定名を維持）
  JOIN_URL: '/frontier-lab/mock-design/join.html',   // ゲートの「参加する」ボタンの行き先
  FREE_URL: '/frontier-lab/mock-design/free.html',   // 無料登録ページ
  LOGIN_URL: '/frontier-lab/mock-design/free.html#login', // ログイン用リンクの入口
  FREE_SIGNUP_URL: '', // Kitを利用する場合だけ公開フォームのHTTPS URLを設定
  FREE_GAS_ENABLED: false, // register / confirmFree 追加後に有効化
  PAYMENT_LINK: '',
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
    var timer = setTimeout(function () { controller.abort(); }, route==='logout'?9000:route==='me'?14000:45000);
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
  const oldKeys=['fl-later','fl-likes','fl-follow','fl-survey','fl-read','fl-action-log','fl_free_article','fl_admin_preview'];
  function clearHistory(){
    try{
      for(const key of Object.keys(localStorage)){
        if(key.startsWith(guestPrefix)||oldKeys.includes(key))localStorage.removeItem(key);
      }
    }catch(_){}
  }
  function reset(){
    memo=null;
    window.dispatchEvent(new Event('fl-session-change'));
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
    if(!token())clearHistory();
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
