// gate.js：会員判定はWorkerの /me だけを正とする（表示上のロック。本文自体の保護ではない）
//   ・状態は guest（未登録）/ free（無料会員）/ member（有料会員）。/me の plan: free|paid に対応
//   ・WORKER_URL未設定・トークンなし・/me失敗・plan不明はすべて guest へ倒す（任意トークンで会員表示にしない）
//   ・論点ページは <meta name="fl-theme" content="1〜4">。論点1〜4は全員読める（2026-12-21開放）。会員限定動画リンクだけロックする
//   ・記事ページ <meta name="fl-article"> の試し読み1本は trial として扱い、無料会員とは混ぜない
// 使い方：各ページの <head> に
//   <script src="/frontier-lab/join/config.js"></script><link rel="stylesheet" href="/frontier-lab/join/gate.css"><script src="/frontier-lab/join/gate.js" defer></script>
//   ・ロックカードの文言はページ側の <meta name="fl-lock-title|fl-lock-body|fl-lock-btn|fl-lock-note"> で差し替えできる
(function () {
  var C = window.FL_JOIN || {}, root = document.documentElement;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  // 旧・運営用 ?flswitch= は無効化済み。パラメータは消すだけで、表示状態は変えない
  (function () {
    try {
      var q = new URLSearchParams(window.location.search);
      if (ls('fl_member') === 'flswitch') { try { localStorage.removeItem('fl_member'); } catch (e) {} }
      if (!q.has('flswitch')) return;
      q.delete('flswitch');
      var rest = q.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash);
    } catch (e) {}
  })();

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
    var tok = ls('fl_member');
    if (!tok || !C.WORKER_URL) return cb(guestOrTrial());
    fetch(C.WORKER_URL.replace(/\/$/, '') + '/me?token=' + encodeURIComponent(tok))
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (d) {
        if (d && d.member && d.plan === 'paid') return cb('member');
        if (d && d.member && d.plan === 'free') return cb('free');
        try { localStorage.removeItem('fl_member'); } catch (e) {}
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
      f.textContent = '無料登録で論点1を読む'; f.style.display = 'block'; f.style.marginTop = '10px';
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
    v.appendChild(cta(lockMeta('fl-lock-title') || 'この先は会員の方だけが読めます',
      lockMeta('fl-lock-body') || undefined, opt));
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

  function apply(state) {
    root.setAttribute('data-fl-state', state);
    if (document.querySelector('meta[name="fl-gate-mode"][content="state"]')) return;
    var th = themeNo();
    if (th >= 1) {
      // 論点1〜4は本文を全員に開放。ページ内の会員限定動画リンクだけ従来どおりロックする
      if (state !== 'member') {
        lockLinks();
        new MutationObserver(lockLinks).observe(document.body, { childList: true, subtree: true });
      }
      return;
    }
    if (state === 'member') return;
    lockLinks();
    new MutationObserver(lockLinks).observe(document.body, { childList: true, subtree: true });
    if (state === 'trial') freeNote(); else lockPage();
  }
  function start() { decide(apply); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
