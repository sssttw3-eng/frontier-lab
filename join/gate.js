// gate.js：会員判定はGASの me だけを正とする（表示上のロック。本文自体の保護ではない）
//   ・状態は guest（未登録）/ free（無料会員）/ member（有料会員）。/me の plan: free|paid に対応
//   ・WORKER_URL未設定・トークンなし・/me失敗・plan不明はすべて guest へ倒す（任意トークンで会員表示にしない）
//   ・論点ページは <meta name="fl-theme" content="1〜4">。論点1は全員、論点2〜4は有料会員だけ
//   ・管理者プレビュー：?fladmin=<管理者トークン> で開くと、SHA-256照合が通った場合だけ
//     この端末に保存し、有料会員（member）状態で確認できる。?fladmin=off で解除。
//     ここに置くのはトークンのハッシュだけで、トークンそのものは書かない
//   ・記事ページ <meta name="fl-article"> の試し読み1本は trial として扱い、無料会員とは混ぜない
// 使い方：各ページの <head> に
//   <script src="/frontier-lab/join/config.js"></script><link rel="stylesheet" href="/frontier-lab/join/gate.css"><script src="/frontier-lab/join/gate.js" defer></script>
//   ・ロックカードの文言はページ側の <meta name="fl-lock-title|fl-lock-body|fl-lock-btn|fl-lock-note"> で差し替えできる
(function () {
  var C = window.FL_JOIN || {}, root = document.documentElement;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  // 旧・運営用 ?flswitch= は無効化済み。パラメータは消すだけで、表示状態は変えない
  function stripParams(names) {
    try {
      var q = new URLSearchParams(window.location.search), hit = false;
      names.forEach(function (n) { if (q.has(n)) { q.delete(n); hit = true; } });
      if (!hit) return;
      var rest = q.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash);
    } catch (e) {}
  }
  (function () {
    if (ls('fl_member') === 'flswitch') { try { localStorage.removeItem('fl_member'); } catch (e) {} }
    stripParams(['flswitch']);
  })();

  // 管理者プレビュー（運営が有料会員画面をテスト確認するための入口）
  //   ・?fladmin=<トークン>：ハッシュ照合が通った場合だけこの端末に保存し、URLからは消す
  //   ・?fladmin=off：解除する
  //   ・保存後も毎回ハッシュを照合するので、localStorageに適当な値を入れても会員表示にはならない
  var ADMIN_HASH = 'd2bd6e11d63c6f4c9863720a47d7c137a23535504fe6e16ebd9fce4c351ae365';
  var ADMIN_KEY = 'fl_admin_preview';
  var adminPreview = false;
  function sha256Hex(text) {
    if (!window.crypto || !window.crypto.subtle || typeof TextEncoder === 'undefined') return Promise.resolve(null);
    return window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    }).catch(function () { return null; });
  }
  function checkAdminToken(tok) {
    if (!tok) return Promise.resolve(false);
    return sha256Hex(tok).then(function (h) { return !!h && h === ADMIN_HASH; });
  }
  // URLパラメータの処理と、保存済みトークンの照合。終わったら cb()
  function initAdmin(cb) {
    var param = null;
    try { param = new URLSearchParams(window.location.search).get('fladmin'); } catch (e) {}
    if (param === 'off') {
      try { localStorage.removeItem(ADMIN_KEY); } catch (e) {}
      stripParams(['fladmin']);
      return cb();
    }
    if (param) {
      stripParams(['fladmin']); // 照合結果にかかわらず履歴・URLには残さない
      return checkAdminToken(param).then(function (ok) {
        if (ok) { ls(ADMIN_KEY, param); adminPreview = true; return cb(); }
        // 照合が通らなければ保存しない（保存済みの正しいプレビューはそのまま照合する）
        return checkAdminToken(ls(ADMIN_KEY)).then(function (saved) { adminPreview = saved; cb(); });
      });
    }
    return checkAdminToken(ls(ADMIN_KEY)).then(function (saved) { adminPreview = saved; cb(); });
  }

  function themeNo() {
    var m = document.querySelector('meta[name="fl-theme"]');
    var n = m ? parseInt(m.getAttribute('content'), 10) : 0;
    return (n >= 1 && n <= 4) ? n : 0;
  }
  function guestOrTrial() {
    if (themeNo()) return 'guest';
    var m = document.querySelector('meta[name="fl-article"]');
    if (!m) return 'guest';
    var id = m.getAttribute('content'), first = ls('fl_free_article');
    if (!first) { ls('fl_free_article', id); return 'trial'; }
    return first === id ? 'trial' : 'guest';
  }
  function decide(cb) {
    if (adminPreview) return cb('member'); // 管理者プレビューは有料会員状態で確認する
    var tok = ls('fl_member');
    if (!tok || !C.WORKER_URL) return cb(guestOrTrial());
    window.FL_JOIN.request('me', {token:tok})
      .then(function (d) {
        if (d && d.member === true && d.plan === 'paid') return cb('member');
        if (d && d.member === true && d.plan === 'free') return cb('free');
        if (d.member === false && ls('fl_member') === tok) { try { localStorage.removeItem('fl_member'); } catch (e) {} }
        cb(guestOrTrial());
      })
      .catch(function () { cb(guestOrTrial()); });
  }

  function lockMeta(name) { var m = document.querySelector('meta[name="' + name + '"]'); return m ? m.getAttribute('content') : null; }

  function cta(title, body, opt) {
    opt = opt || {};
    var c = document.createElement('div'); c.className = 'fl-card';
    var h = document.createElement('h2'); h.textContent = title;
    c.appendChild(h);
    if (body) { var p = document.createElement('p'); p.textContent = body; c.appendChild(p); }
    var a = document.createElement('a'); a.className = 'fl-btn'; a.href = C.JOIN_URL || '#'; a.textContent = opt.btn || 'フロンティアラボに参加する';
    var s = document.createElement('span'); s.className = 'fl-sub';
    s.textContent = (opt.note !== undefined) ? opt.note : ((C.FREE_NOTE && (!C.FREE_DEADLINE || Date.now() < Date.parse(C.FREE_DEADLINE))) ? C.FREE_NOTE : '');
    c.append(a, s);
    if (opt.free && C.FREE_URL) {
      var f = document.createElement('a'); f.className = 'fl-sub'; f.href = C.FREE_URL;
      f.href = location.pathname.replace(/-0[234]\.html$/, '-01.html');
      if (f.href === location.origin + location.pathname) f.href = C.FREE_URL;
      f.textContent = f.getAttribute('href') === C.FREE_URL ? '無料版の案内を見る' : '同じ週の論点1を無料で読む'; f.style.display = 'block'; f.style.marginTop = '10px';
      c.appendChild(f);
    }
    return c;
  }

  function lockPage() {
    if (document.querySelector('.fl-veil')) return; // ロックカードは1枚だけ（再実行・再描画で増殖させない）
    root.classList.add('fl-guest');
    var v = document.createElement('div'); v.className = 'fl-veil';
    var fv = Math.round(window.innerHeight * 0.92);            // ここまでが「最初の画面」
    var RAMP = 160;                                            // ぼかしの入り際の長さ。ベールはこの分だけ上から被せ、帯の中の操作要素もベールで受ける
    document.body.style.setProperty('height', (fv + 520) + 'px', 'important');
    document.body.style.setProperty('max-height', (fv + 520) + 'px', 'important');
    v.style.top = Math.max(0, fv - RAMP) + 'px'; v.style.bottom = '0';
    var opt = {}, lbtn = lockMeta('fl-lock-btn'), lnote = lockMeta('fl-lock-note');
    if (lbtn) opt.btn = lbtn;
    if (lnote !== null) opt.note = lnote;
    var th = themeNo();
    if (th >= 2) opt.free = true;
    v.appendChild(cta(lockMeta('fl-lock-title') || (th >= 2 ? '論点' + th + 'は有料会員の方だけが読めます' : 'この先は会員の方だけが読めます'),
      lockMeta('fl-lock-body') || (th >= 2 ? '論点1は登録なしで読めます。論点2〜4は有料会員向けです。' : undefined), opt));
    document.body.appendChild(v);
  }

  function lockLinks() {
    document.querySelectorAll(C.LOCK_LINKS || '[data-fl-lock]').forEach(function (el) {
      if (el.closest('.fl-card') || el.hasAttribute('data-fl-done')) return;
      el.setAttribute('data-fl-done', '');
      el.setAttribute('href', C.JOIN_URL || '#');
      el.removeAttribute('target');
      var img = el.querySelector('img');
      if (img) {
        img.classList.add('fl-locked');
        el.style.position = 'relative'; if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block';
        var b = document.createElement('span'); b.className = 'fl-badge'; b.textContent = '会員限定の動画'; el.appendChild(b);
      }
      el.setAttribute('aria-label', '会員限定。参加ページへ移動します');
    });
  }

  function freeNote(msg) {
    var n = document.createElement('div'); n.className = 'fl-free-note';
    n.textContent = msg || 'この記事は会員でなくても最後まで読めます（1本だけ）';
    var a = document.createElement('a'); a.href = C.JOIN_URL || '#'; a.textContent = '参加する'; n.appendChild(a);
    document.body.appendChild(n);
  }

  function privateArticle(slot, state) {
    function notice(text) {
      var num = themeNo();
      slot.replaceChildren(cta(text, num ? '論点1は登録なしで読めます。' : '', {free:num > 1}));
      var login = document.createElement('a');
      login.href = C.LOGIN_URL; login.textContent = '会員の方はログイン';
      slot.appendChild(login);
    }
    if (state !== 'member' || !ls('fl_member')) {
      notice('この先は有料会員限定です');
      return;
    }
    slot.textContent = '会員向けの内容を読み込んでいます。';
    C.request('content', {id:slot.dataset.flPrivate, token:ls('fl_member')}).then(function (result) {
      if (typeof result.html !== 'string' || !result.html.trim()) throw Error();
      // Only server-owned editorial fragments are allowed. Drop embedded scripts.
      var template = document.createElement('template');
      template.innerHTML = result.html;
      template.content.querySelectorAll('script,object,embed,base,meta,form').forEach(function (el) { el.remove(); });
      template.content.querySelectorAll('*').forEach(function (el) {
        Array.from(el.attributes).forEach(function (a) {
          if (/^on|^srcdoc$/i.test(a.name) || /^javascript:/i.test(a.value.trim())) el.removeAttribute(a.name);
        });
      });
      template.content.querySelectorAll('.slide').forEach(function (el) { el.classList.add('in'); });
      template.content.querySelectorAll('.flacc-head,.rtoggle').forEach(function (button) {
        button.addEventListener('click', function () {
          var box = button.closest('.rivalacc,.flacc');
          if (!box) return;
          var open = box.classList.toggle('open');
          button.setAttribute('aria-expanded', String(open));
          var body = box.querySelector('.flacc-body');
          if (body) body.style.maxHeight = open ? 'none' : '0px';
        });
      });
      slot.replaceWith(template.content);
    }).catch(function () {
      slot.textContent = '会員向けの内容を取得できませんでした。';
      var retry = document.createElement('button');
      retry.type = 'button'; retry.textContent = '再読み込み';
      retry.onclick = function () { location.reload(); };
      slot.appendChild(retry);
    });
  }

  function apply(state) {
    root.setAttribute('data-fl-state', state);
    if (adminPreview) root.setAttribute('data-fl-admin', 'preview');
    else root.removeAttribute('data-fl-admin');
    if (document.querySelector('meta[name="fl-gate-mode"][content="state"]')) return;
    var slot = document.querySelector('[data-fl-private]');
    if (slot) return privateArticle(slot, state);
    var th = themeNo();
    if (th === 1) {
      // 論点1は全員読める。ページ内の会員限定動画リンクだけロックする
      if (state !== 'member') {
        lockLinks();
        new MutationObserver(lockLinks).observe(document.body, { childList: true, subtree: true });
        freeNote('論点1は無料で最後まで読めます。論点2〜4は有料会員向けです。');
      }
      return;
    }
    if (state === 'member') return;
    lockLinks();
    new MutationObserver(lockLinks).observe(document.body, { childList: true, subtree: true });
    if (state === 'trial') freeNote(); else lockPage();
  }
  function start() { initAdmin(function () { decide(apply); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
