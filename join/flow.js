// flow.js：ミューズが作る申込ページ・確認ページ・完了ページに付ける「動きだけ」の部品（見た目は持たない）
// 置き方：<script src="/join/config.js"></script><script src="/join/flow.js" defer></script>
//
// [入力ページ] <form data-fl-apply> の中に name="nickname" / name="email" / name="email2" / name="source"
//              送信すると確認ページ（data-fl-next の値、既定 confirm.html）へ。入力は sessionStorage に一時保存
// [確認ページ] [data-fl-show="nickname|email"] に入力内容を差し込む。
//              同意チェック input[data-fl-agree] が全部ONで button[data-fl-pay] が押せる → Stripeへ
//              エラーは [data-fl-error] に出る
// [完了ページ] [data-fl-invite] に決済確認の結果を出す。確認できるまでは完了と表示しない。[data-fl-hello] にニックネーム入りの一文
// [無料登録/ログイン] form[data-fl-free]→/register/free、form[data-fl-login]→/login。未接続・受付開始前は受付準備中
//              a[data-fl-portal] は解約・カード変更ページ（Stripe）へ。この端末を会員として記憶する
(function () {
  var C = window.FL_JOIN || {}, api = (C.WORKER_URL || '').replace(/\/$/, '');
  var q = new URLSearchParams(location.search);
  const draft=C.signupDraft, get=draft.get;
  function $(s) { return document.querySelector(s); }
  function err(m) { var e = $('[data-fl-error]'); if (e) e.textContent = m; }
  var beforeStart = !!(C.SALES_START && Date.now() < Date.parse(C.SALES_START));
  var startLabel = C.SALES_START_LABEL || '2026年12月25日';
  function prepNotice(form, msg) {
    var p = document.createElement('p');
    p.setAttribute('role', 'status');
    p.style.cssText = 'background:#e8f3fb;border-radius:9px;padding:10px 14px;font-size:13px;line-height:1.8;color:#33506b;margin:0 0 14px';
    p.textContent = msg;
    form.parentNode.insertBefore(p, form);
  }
  function disableForm(form, btnText) {
    form.querySelectorAll('input,select,textarea,button').forEach(function (el) { el.disabled = true; });
    var b = form.querySelector('button[type="submit"],button:not([type])');
    if (b && btnText) b.textContent = btnText;
  }

  async function paidSteps(){
    const offerPage=$('form[data-fl-apply],[data-fl-pay]');
    if(!offerPage)return;
    if(q.has('canceled')||q.has('cleared'))draft.discard();
    const explain=$('#en-opening');
    if(explain){
      $('#en-closed').hidden=false;explain.textContent='受付状況を確認しています。';
    }
    let offer=await C.offer();
    if(offer.ready&&explain)$('#en-closed').hidden=true;
    if(!draft.current())return;
  // 入力
  var f = $('form[data-fl-apply]');
  if (f && !offer.ready) {
    $('#en-title').textContent='有料会員のご案内';
    $('#en-opening').textContent=offer.message;
    if(offer.retry)C.offerRetry($('#en-opening'));
    $('#en-closed').hidden=false;$('#en-wait').hidden=false;
    $('.steps').hidden=true;
    disableForm(f, beforeStart ? '受付開始は' + startLabel + 'です' : '現在、入会受付の準備中です');
  }
  if (f && offer.ready) {
    if(q.has('canceled')||q.has('cleared')){
      draft.discard();
      prepNotice(f,q.has('canceled')?'決済画面から戻りました。入力情報を消去しました。再度お申し込みの前に、決済状況をご確認ください。':'入力情報を消去しました。必要な場合は入力し直してください。');
      history.replaceState(null,'',location.pathname);
    }
    var s = get(), ref = window.labSource ? (window.labSource.campaign || window.labSource.survey(q.get('src'))) : '';
    ['nickname', 'email', 'source'].forEach(function (k) { if (s[k] && f[k]) f[k].value = s[k]; });
    if (s.email && f.email2) f.email2.value = s.email;
    if (ref && window.labSource.survey(ref) && f.source && !f.source.value) f.source.value = ref;
    function invalid(input,msg){
      input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','en-error');
      err(msg);input.focus();
    }
    f.addEventListener('submit', function (e) {
      f.querySelectorAll('[aria-invalid]').forEach(function(input){
        input.removeAttribute('aria-invalid');
        var id={nickname:'en-name-hint',email:'en-mail-hint'}[input.name];
        if(id)input.setAttribute('aria-describedby',id);else input.removeAttribute('aria-describedby');
      });
      e.preventDefault();
      var n = f.nickname.value.trim(), m = f.email.value.trim();
      if (!n) return invalid(f.nickname,'ニックネームを入力してください。');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return invalid(f.email,'メールアドレスの形をご確認ください。');
      if (f.email2 && f.email2.value.trim() !== m) return invalid(f.email2,'確認用のメールアドレスが一致しません。');
      try { draft.set({ nickname:n, email:m, source:f.source ? f.source.value : '', ref:ref }); }
      catch (error) { return err('入力内容を一時保存できません。ブラウザのサイトデータ保存を許可してから再度お試しください。'); }
      location.href = f.getAttribute('data-fl-next') || 'confirm.html';
    });
    f.querySelector('button[type=submit]').disabled = false;
    f.hidden=false;$('#en-explain').hidden=false;
  }

  // 確認
  var pay = $('button[data-fl-pay]');
  if (pay) {
    if(q.has('canceled')){draft.discard();location.replace('apply.html?canceled=1');return}
    var a = get();
    if (!a.email) { location.replace(pay.getAttribute('data-fl-back') || 'apply.html'); return; }
    document.querySelectorAll('[data-fl-show]').forEach(function (el) { el.textContent = a[el.getAttribute('data-fl-show')] || ''; });
    var boxes = document.querySelectorAll('input[data-fl-agree]');
    if(!offer.ready){
      pay.disabled=true;pay.textContent='現在はお申し込みいただけません';
      boxes.forEach(b=>{b.checked=false;b.disabled=true});
      err(offer.message);if(offer.retry)C.offerRetry($('[data-fl-error]'));
      return;
    }
    boxes.forEach(b=>b.checked=false);
    var pending = false;
    var upd = function () { pay.disabled = pending || !api || beforeStart || boxes.length < 2 || [].some.call(boxes, function (b) { return !b.checked; }); };
    [].forEach.call(boxes, function (b) { b.addEventListener('change', upd); }); upd();
    if (beforeStart) {
      pay.textContent = '受付開始は' + startLabel + 'です';
      err('申込みの受付は' + startLabel + 'からです。開始までは決済へ進めません。');
    } else if (!api) {
      pay.textContent = '現在、入会受付の準備中です';
      err('決済の受付準備が整っていないため、まだお申し込みいただけません。受付を開始したら、このページでご案内します。');
    }
    if (q.get('canceled')) err('決済は完了していません。内容を確かめて、もう一度お進みください。');
    pay.addEventListener('click', function () {
      if (beforeStart || !api) { err(beforeStart ? '申込みの受付は' + startLabel + 'からです。' : '決済の受付準備が整っていないため、まだお申し込みいただけません。受付を開始したら、このページでご案内します。'); return; }
      if (pay.disabled || pending || !draft.current()) return;
      if(!get().email){location.replace('apply.html?cleared=1');return}
      pending = true;
      var label = pay.textContent; pay.disabled = true; pay.textContent = '決済画面を準備しています';
      C.request('checkout', { nickname: a.nickname, email: a.email, source: window.labSource ? (window.labSource.video(a.ref) || window.labSource.survey(a.source) || window.labSource.survey(a.ref)) : '', survey_source: window.labSource ? window.labSource.survey(a.source) : '', agreed: true, agreedPriceYen:offer.priceYen })
        .then(function (d) { if(draft.current()){draft.discard();location.href=d.url;} })
        .catch(function (e) {
          if(['price_changed','founding_pending','not_ready','not_started'].includes(e.message)){
            boxes.forEach(b=>{b.checked=false;b.disabled=true});
            pay.disabled=true;
            err('最新の料金を確認しています。');
            C.offer().then(next=>{
              if(!draft.current())return;
              if(!next.ready||e.message!=='price_changed'){
                err(next.ready?'受付状況が変わりました。もう一度ご確認ください。':next.message);
                C.offerRetry($('[data-fl-error]'));
                pay.textContent='受付状況を再確認してください';
                return;
              }
              offer=next;pending=false;pay.textContent=label;
              boxes.forEach(b=>{b.checked=false;b.disabled=false});upd();
              err('適用料金が変わりました。月額'+offer.priceYen.toLocaleString('ja-JP')+'円（税込）をご確認のうえ、改めて同意してください。');
              $('.en-alert').scrollIntoView({block:'center'});
            });
            return;
          }
          var messages = {
            already_member: '登録済みの方はログイン用リンクをお使いください。解決しない場合は窓口へご連絡ください。',
            not_started: 'まだ受付を開始していません。募集ページで最新情報をご確認ください。',
            checkout_pending: '手続き中の申込みがあります。再申込みはせず、決済の状況をご確認ください。',
            founding_pending: '創設メンバーのお申込みが、手続き中の方を含めて10名に達しました。時間をおいてから、もう一度お試しください。',
            price_changed: '申込状況が変わりました。もう一度お手続きのうえ、Stripeの決済画面で月額をご確認ください。',
            bad_request: 'ニックネームとメールアドレスをご確認ください。'
          };
          err(messages[e.message] || '決済画面を開けませんでした。時間をおいて再度お試しください。');
          if (e.message === 'already_member') {
            var login = document.createElement('a');
            login.href = C.LOGIN_URL; login.textContent = ' ログイン用リンクを受け取る';
            $('[data-fl-error]').appendChild(login);
          }
          pending = false; pay.textContent = label; upd();
        });
    });
  }

  }
  paidSteps().catch(()=>err('受付状況を確認できませんでした。ページを再読み込みしてください。'));
  // 完了：決済確認（ready）が取れたときだけ完了表示にする。直接アクセス・未確認では完了と断定しない
  var box = $('[data-fl-invite]');
  if (box) {
    draft.discard();
    var sid = q.get('session_id');
    var code = q.get('recover');
    if (code || sid) history.replaceState(null, '', location.pathname);
    function verified(isLogin) {
      document.body.classList.add('fl-verified');
      if(isLogin)document.body.classList.add('fl-recovery');
      const last=document.querySelector('.steps span:last-child');
      $('.steps span:nth-child(3)').classList.remove('waiting');
      last.classList.add('on'); last.setAttribute('aria-current','step');
      const title=isLogin?'ログインしました':'申込みが完了しました';
      document.title=title+' ─ FRONTIER LAB';
      $('[data-fl-done-title]').textContent=title;
      $('[data-fl-hello]').textContent='この端末で会員ページをご利用いただけます。';
      const link=document.createElement('a');
      link.href='mypage.html'; link.textContent='MyPageを開く';box.replaceChildren(link);
      if(isLogin){
        const back=document.createElement('a');C.resume(back);
        if(back.hasAttribute('href'))box.prepend(back,document.createElement('br'));
      }else C.resume($('.fl-after a.btn'));
      document.documentElement.setAttribute('data-fl-state','member');
    }
    function receiptScope(){try{return localStorage.getItem('fl-apply-scope')}catch(_){return null}}
    var show = function (d) {
      if(!draft.current())return;
      if (!d || typeof d.member_token !== 'string' || d.member_token.length < 64) return unconfirmed('ログイン情報を確認できません。');
      try {
        C.identity.login(d.member_token);
      } catch (e) {
        return unconfirmed('ログインを保存できません。サイトデータの保存を許可し、新しいリンクを取得してください。');
      }
      draft.discard();
      try{ history.replaceState({confirmedScope:receiptScope(),loginOnly:!!code},'',location.pathname) }catch(_){}
      verified(!!code);
    };
    var unconfirmed = function (msg) {
      $('[data-fl-done-title]').textContent=code?'ログインの確認':'申込みの確認';
      $('.steps').hidden=true;
      var h = $('[data-fl-hello]'); if (h) h.textContent = code ? 'ログインできませんでした。' : '申込みの確認がまだできていません。';
      box.textContent = '';
      var p = document.createElement('p'); p.textContent = msg;
      var a = document.createElement('a'); a.href = C.LOGIN_URL || 'free.html#login'; a.textContent = 'ログイン用リンクを受け取る';
      box.append(p, a);
    };
    if (code) {
      document.body.classList.add('fl-recovery');
      $('[data-fl-done-title]').textContent = 'ログインの確認';
      $('[data-fl-hello]').textContent = 'ログイン用リンクを確認しています。';
      C.request('redeem', {code:code}).then(show).catch(function (e) {
        unconfirmed(e.message === 'invalid' ? 'リンクが無効、使用済み、または期限切れです。新しいリンクを取得してください。' : 'ログイン情報を確認できませんでした。受信メールのリンクから再度お試しください。');
      });
    } else if (sid && api) {
      $('.steps span:nth-child(3)').classList.add('waiting');
      box.textContent='お支払いの確認中です。再度お申し込みをせず、このままお待ちください。';
      var tries = 0;
      (function poll() {
        if(!draft.current())return;
        C.request('invite', {session_id:sid}).then(function (d) {
          if (d.ready === true && d.member_token) show(d);
          else if (d.delivered) unconfirmed("ログイン情報の受け取り期限が過ぎました。ログイン用リンクをご利用ください。");
          else if (++tries < 15) setTimeout(poll, 2000);
          else unconfirmed('決済の確認に時間がかかっています。数分後に受信メールを確認するか、ログイン用リンクを受け取ってください。決済が終わっているのに確認できない場合は frontierlab.jp@gmail.com までご連絡ください。');
        }).catch(function () {
          if (++tries < 15) setTimeout(poll, 2000);
          else unconfirmed('決済の確認ができませんでした。通信状態を確かめてから、ログイン用リンクを受け取ってください。');
        });
      })();
    } else if(!sid && api && history.state?.confirmedScope && history.state.confirmedScope===receiptScope() && C.identity.token()){
      const saved=history.state, tok=C.identity.token();
      box.textContent='会員情報を確認しています。';
      C.request('me',{token:tok}).then(d=>{
        if(!draft.current()||receiptScope()!==saved.confirmedScope||C.identity.token()!==tok)return;
        if(d.member===true && (d.plan==='paid'||saved.loginOnly))verified(saved.loginOnly);
        else unconfirmed('登録の状態をMyPageからご確認ください。再度お申し込みいただく必要はありません。');
      }).catch(()=>unconfirmed('会員情報を取得できませんでした。再度申し込まず、受信メールをご確認ください。'));
    } else {
      unconfirmed('このページだけでは申込みの完了を確認できません。決済が終わっている場合は、ログイン用リンクを受け取ってください。お心当たりがない場合は frontierlab.jp@gmail.com までご連絡ください。');
    }
  }
  // 無料登録・ログイン用リンク
  [['form[data-fl-free]', 'register', '未登録の場合は確認メールが届きます。15分以内にリンクを開き、無料登録を確定してください。'],
   ['form[data-fl-login]', 'recover', '登録済みのメールアドレスであれば、ログイン用リンクを送りました。メール内のリンクを開いてください。']].forEach(function (spec) {
    var form = $(spec[0]); if (!form) return;
    var out = form.querySelector('[data-fl-result]') || $('[data-fl-result]');
    var say = function (m) { if (out) out.textContent = m; };
    if (spec[1] === 'register' && !beforeStart && !C.FREE_GAS_ENABLED) {
      disableForm(form, '無料版の受付準備中');
      if (/^https:\/\//.test(C.FREE_SIGNUP_URL || '')) {
        var link = document.createElement('a');
        link.className = 'btn'; link.href = C.FREE_SIGNUP_URL; link.textContent = '週刊AIニュースの無料登録へ';
        form.before(link); form.hidden = true;
      } else {
        prepNotice(form, '無料版の受付は準備中です。論点1は登録なしで読めます。');
      }
      return;
    }
    if (beforeStart || !api) {
      prepNotice(form, beforeStart
        ? '受付は' + startLabel + 'からです。開始までは登録・ログイン用リンクの送信はできません。'
        : '現在、受付準備中です。まだ登録・ログイン用リンクの送信はできません。');
      disableForm(form, beforeStart ? '受付開始は' + startLabel + 'です' : '現在、受付準備中です');
      return;
    }
    var submit = form.querySelector('button[type=submit]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (submit.disabled) return;
      var email = form.email ? form.email.value.trim() : '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { say('メールアドレスの形をご確認ください。'); return; }
      var agree = form.querySelector('input[data-fl-agree]');
      if (agree && !agree.checked) { say('利用規約とプライバシーポリシーへの同意にチェックしてください。'); return; }
      var b = form.querySelector('button[type="submit"]'); if (b) b.disabled = true;
      say('送信しています。');
      C.request(spec[1], {email:email})
        .then(function (d) { if (d.ok !== true) throw Error(); say(spec[2]); })
        .catch(function (e) { say(e.message === 'bad_request' ? '入力したメールアドレスをご確認ください。' : e.message === 'not_enabled' ? 'メール送信は準備中です。' : '送信できませんでした。時間をおいて再度お試しください。'); })
        .then(function () { if (b) b.disabled = false; });
    });
    submit.disabled = false;
  });
  document.querySelectorAll('a[data-fl-portal]').forEach(function (p) {
    p.addEventListener('click', function (e) {
      e.preventDefault(); if (!api) return;
      var tok = ''; try { tok = localStorage.getItem('fl_member') || ''; } catch (x) {}
      if (!tok) { location.href = C.LOGIN_URL; return; }
      C.request('portal', {token:tok})
        .then(function(d){if(C.identity.token()===tok)location.href=d.url;})
        .catch(function () {
          var msg = document.getElementById('fl-portal-error') || document.createElement('p');
          msg.id = 'fl-portal-error';
          msg.setAttribute('role', 'alert');
          msg.textContent = '契約の管理ページを開けませんでした。解約やお支払いのご相談は frontierlab.jp@gmail.com へご連絡ください。';
          p.parentNode.insertBefore(msg, p.nextSibling);
        });
    });
  });
})();
