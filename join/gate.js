// gate.js：会員以外には最初の画面だけ見せ、下はぼかして参加ボタンを出す
//   ・Workerの後ろでは <html data-fl-state="guest|free|member"> をWorkerが付ける（こちらが本番の守り）
//   ・GitHub Pagesだけのとき、この中で判定する（見た目のロック。12〜1月の無料期間用）
//   ・記事ページは <meta name="fl-article" content="pltr"> を付ける。ゲストが最初に開いた1本だけ全文で読める
// 使い方：各ページの <head> に
//   <script src="/frontier-lab/join/config.js"></script><link rel="stylesheet" href="/frontier-lab/join/gate.css"><script src="/frontier-lab/join/gate.js" defer></script>
//   ・ロックカードの文言はページ側の <meta name="fl-lock-title|fl-lock-body|fl-lock-btn|fl-lock-note"> で差し替えできる
(function () {
  var C = window.FL_JOIN || {}, root = document.documentElement;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  // 運営用：URLの ?flswitch=member / ?flswitch=guest で表示状態を切り替え、パラメータは履歴に残さない（画面には何も出さない）
  (function () {
    try {
      var q = new URLSearchParams(window.location.search), sw = q.get('flswitch');
      if (sw !== 'member' && sw !== 'guest') return;
      if (sw === 'member') ls('fl_member', 'flswitch');
      else try { localStorage.removeItem('fl_member'); } catch (e) {}
      q.delete('flswitch');
      var rest = q.toString();
      window.history.replaceState(null, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash);
    } catch (e) {}
  })();

  function decide(cb) {
    var s = root.getAttribute('data-fl-state');
    if (s) return cb(s);
    var tok = ls('fl_member');
    if (tok && C.WORKER_URL) {
      fetch(C.WORKER_URL.replace(/\/$/, '') + '/me?token=' + encodeURIComponent(tok)).then(function (r) { return r.json(); })
        .then(function (d) { cb(d.member ? 'member' : guestOrFree()); }).catch(function () { cb('member'); });
      return;
    }
    cb(tok ? 'member' : guestOrFree());
  }
  function guestOrFree() {
    var m = document.querySelector('meta[name="fl-article"]');
    if (!m) return 'guest';
    var id = m.getAttribute('content'), first = ls('fl_free_article');
    if (!first) { ls('fl_free_article', id); return 'free'; }
    return first === id ? 'free' : 'guest';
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
    c.append(a, s); return c;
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
    v.appendChild(cta(lockMeta('fl-lock-title') || 'この先は会員の方だけが読めます', lockMeta('fl-lock-body') || undefined, opt));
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

  function freeNote() {
    var n = document.createElement('div'); n.className = 'fl-free-note';
    n.textContent = 'この記事は会員でなくても最後まで読めます（1本だけ）';
    var a = document.createElement('a'); a.href = C.JOIN_URL || '#'; a.textContent = '参加する'; n.appendChild(a);
    document.body.appendChild(n);
  }

  function apply(state) {
    root.setAttribute('data-fl-state', state);
    if (state === 'member') return;
    // 判定専用ページ（企業一覧など）：結果を data-fl-state に出すだけで、ロック表示はページ側が行う
    if (document.querySelector('meta[name="fl-gate-mode"][content="state"]')) return;
    lockLinks();
    new MutationObserver(lockLinks).observe(document.body, { childList: true, subtree: true });
    if (state === 'free') freeNote(); else lockPage();
  }
  function start() { decide(apply); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
