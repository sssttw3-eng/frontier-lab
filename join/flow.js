// flow.js：ミューズが作る申込ページ・確認ページ・完了ページに付ける「動きだけ」の部品（見た目は持たない）
// 置き方：<script src="/frontier-lab/join/config.js"></script><script src="/frontier-lab/join/flow.js" defer></script>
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
  function get() { try { return JSON.parse(sessionStorage.getItem('fl_apply') || '{}'); } catch (e) { return {}; } }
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

  // 入力
  var f = $('form[data-fl-apply]');
  if (f && (beforeStart || !api)) {
    prepNotice(f, beforeStart
      ? '申込みの受付は' + startLabel + 'からです。開始までは入力できません。初回請求は申込み日です。適用料金は決済画面でご確認ください。'
      : '現在、入会受付の準備中です。まだお申し込みいただけません。');
    disableForm(f, beforeStart ? '受付開始は' + startLabel + 'です' : '現在、入会受付の準備中です');
  }
  if (f && api && !beforeStart) {
    var s = get(), ref = window.labSource ? (window.labSource.campaign || window.labSource.survey(q.get('src'))) : '';
    ['nickname', 'email', 'source'].forEach(function (k) { if (s[k] && f[k]) f[k].value = s[k]; });
    if (s.email && f.email2) f.email2.value = s.email;
    if (ref && window.labSource.survey(ref) && f.source && !f.source.value) f.source.value = ref;
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var n = f.nickname.value.trim(), m = f.email.value.trim();
      if (!n) return err('ニックネームを入力してください。');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) return err('メールアドレスの形をご確認ください。');
      if (f.email2 && f.email2.value.trim() !== m) return err('確認用のメールアドレスが一致しません。');
      try { sessionStorage.setItem('fl_apply', JSON.stringify({ nickname: n, email: m, source: f.source ? f.source.value : '', ref: ref })); }
      catch (error) { return err('入力内容を一時保存できません。ブラウザのサイトデータ保存を許可してから再度お試しください。'); }
      location.href = f.getAttribute('data-fl-next') || 'confirm.html';
    });
    f.querySelector('button[type=submit]').disabled = false;
  }

  // 確認
  var pay = $('button[data-fl-pay]');
  if (pay) {
    var a = get();
    if (!a.email) { location.replace(pay.getAttribute('data-fl-back') || 'apply.html'); return; }
    document.querySelectorAll('[data-fl-show]').forEach(function (el) { el.textContent = a[el.getAttribute('data-fl-show')] || ''; });
    var boxes = document.querySelectorAll('input[data-fl-agree]');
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
      if (pay.disabled || pending) return;
      pending = true;
      var label = pay.textContent; pay.disabled = true; pay.textContent = '決済画面を準備しています';
      fetch(api + '/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: a.nickname, email: a.email, source: window.labSource ? (window.labSource.video(a.ref) || window.labSource.survey(a.source) || window.labSource.survey(a.ref)) : '', survey_source: window.labSource ? window.labSource.survey(a.source) : '', agreed: true }) })
        .then(function (r) { if (!r.ok) throw Error(); return r.json(); })
        .then(function (d) { if (!d.url) throw 0; location.href = d.url; })
        .catch(function () { err('決済画面を開けませんでした。少し時間をおいて、もう一度お試しください。'); pending = false; pay.textContent = label; upd(); });
    });
  }

  // 完了：決済確認（ready）が取れたときだけ完了表示にする。直接アクセス・未確認では完了と断定しない
  var box = $('[data-fl-invite]');
  if (box) {
    var sid = q.get('session_id');
    var show = function (d) {
      document.body.classList.add('fl-verified');
      document.title = '申込みが完了しました ─ FRONTIER LAB';
      var h1 = $('[data-fl-done-title]'); if (h1) h1.textContent = 'フロンティアラボへようこそ';
      var h = $('[data-fl-hello]');
      if (h) h.textContent = d.nickname ? d.nickname + 'さん、申込みが完了しました。' : '申込みが完了しました。';
      if (d.member_token) { try { localStorage.setItem('fl_member', d.member_token); } catch (e) {} }
      box.textContent = '';
      var p = document.createElement('p');
      p.textContent = d.member_token
        ? 'この端末では有料会員としてログイン済みです。別の端末では、ログイン用リンクから入ってください。'
        : '申込みを確認しました。ログイン用リンクをメールでお送りします。';
      var a = document.createElement('a'); a.href = C.LOGIN_URL || 'free.html#login'; a.textContent = 'ログイン用リンクの入口';
      box.append(p, a);
      sessionStorage.removeItem('fl_apply');
    };
    var unconfirmed = function (msg) {
      var h = $('[data-fl-hello]'); if (h) h.textContent = '申込みの確認がまだできていません。';
      box.textContent = '';
      var p = document.createElement('p'); p.textContent = msg;
      var a = document.createElement('a'); a.href = C.LOGIN_URL || 'free.html#login'; a.textContent = 'ログイン用リンクを受け取る';
      box.append(p, a);
    };
    if (sid && api) {
      box.textContent = '決済の確認をしています。このままお待ちください。';
      var tries = 0;
      (function poll() {
        fetch(api + '/invite?session_id=' + encodeURIComponent(sid)).then(function (r) { return r.json(); }).then(function (d) {
          if (d && d.ready) show(d);
          else if (++tries < 15) setTimeout(poll, 2000);
          else unconfirmed('決済の確認に時間がかかっています。数分後にこのページを再読み込みするか、ログイン用リンクを受け取ってください。決済が終わっているのに確認できない場合は frontierlab.jp@gmail.com までご連絡ください。');
        }).catch(function () {
          if (++tries < 15) setTimeout(poll, 2000);
          else unconfirmed('決済の確認ができませんでした。通信状態を確かめて再読み込みするか、ログイン用リンクを受け取ってください。');
        });
      })();
    } else {
      unconfirmed('このページだけでは申込みの完了を確認できません。決済が終わっている場合は、ログイン用リンクを受け取ってください。お心当たりがない場合は frontierlab.jp@gmail.com までご連絡ください。');
    }
  }
  // 無料登録・ログイン用リンク
  [['form[data-fl-free]', '/register/free', '確認メールを送りました。メール内のリンクを開くと無料登録が完了します。届かない場合は、迷惑メールを確認するか、少し時間をおいてもう一度お試しください。'],
   ['form[data-fl-login]', '/login', '登録済みのメールアドレスであれば、ログイン用リンクを送りました。メール内のリンクを開いてください。']].forEach(function (spec) {
    var form = $(spec[0]); if (!form) return;
    var out = form.querySelector('[data-fl-result]') || $('[data-fl-result]');
    var say = function (m) { if (out) out.textContent = m; };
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
      fetch(api + spec[1], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email }) })
        .then(function (r) { if (!r.ok) throw 0; return r.json().catch(function () { return {}; }); })
        .then(function () { say(spec[2]); })
        .catch(function () { say('送信できませんでした。少し時間をおいて、もう一度お試しください。'); })
        .then(function () { if (b) b.disabled = false; });
    });
    submit.disabled = false;
  });
  document.querySelectorAll('a[data-fl-portal]').forEach(function (p) {
    p.addEventListener('click', function (e) {
      e.preventDefault(); if (!api) return;
      var tok = ''; try { tok = localStorage.getItem('fl_member') || ''; } catch (x) {}
      var qs = q.get('session_id') ? 'session_id=' + encodeURIComponent(q.get('session_id')) : 'token=' + encodeURIComponent(tok);
      fetch(api + '/portal?' + qs)
        .then(function (r) { if (!r.ok) throw Error(); return r.json(); })
        .then(function (d) { if (!d.url) throw Error(); location.href = d.url; })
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
