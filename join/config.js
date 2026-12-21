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
    var timer = setTimeout(function () { controller.abort(); }, 45000);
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
      if (!response.ok) throw new Error('http_error');
      var data = await response.json();
      if (!data || data.error || data.ok === false) throw new Error(data && data.error || 'invalid_response');
      if (route === 'me' && data.member === true && !data.plan && Array.isArray(data.videos)) data.plan = 'paid';
      if (route === 'checkout' || route === 'portal') {
        var expected = route === 'checkout' ? 'https://checkout.stripe.com' : 'https://billing.stripe.com';
        if (new URL(data.url).origin !== expected) throw new Error('invalid_redirect');
      }
      return data;
    } finally { clearTimeout(timer); }
  };
})(window.FL_JOIN);
