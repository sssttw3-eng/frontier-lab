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

  stripParams(['fladmin']);
  try { localStorage.removeItem('fl_admin_preview'); } catch(e){}
  var adminPreview=false;
  function initAdmin(done){done()}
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
    const tok=ls('fl_member');
    if(!tok)return cb(guestOrTrial());
    const auth=C.identity;
    C.request('me',{token:tok}).then(d=>{
      if(tok!==ls('fl_member'))return;
      if(!d.member){auth.end(tok);return}
      cb(d.plan==='paid'?'member':'free');
    }).catch(e=>{
      if(tok!==ls('fl_member'))return;
      if(auth.ended(e))auth.end(tok);else cb('error');
    });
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
      if (slot.querySelector('.fl-card'))return;
      notice('この先は有料会員限定です');
      return;
    }
    slot.textContent = '会員向けの内容を読み込んでいます。';
    const current=ls('fl_member');
    C.request('content', {id:slot.dataset.flPrivate, token:current}).then(function (result) {
      if(current!==ls('fl_member') || !result || result.ok!==true) throw Error();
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
if (typeof result.reference === 'string' && /^FL-[A-F0-9]{16}$/.test(result.reference)) {
        var imprint = document.createElement('p');
        imprint.className = 'fl-print-reference';
        imprint.textContent = 'FRONTIER LAB　ご本人用　照合番号 ' + result.reference;
        imprint.hidden = true;
        var printCSS = document.createElement('style');
        printCSS.textContent = '@media print{.fl-print-reference[hidden]{display:block!important;font:10pt/1.6 sans-serif;color:#27384a;border-bottom:1px solid #acbfd0;padding:6pt 0;break-after:avoid}}';
        document.head.appendChild(printCSS);
        template.content.prepend(imprint);
      }
      slot.replaceWith(template.content);
    }).catch(function (err) {
      if (current!==ls('fl_member')) return;
      slot.textContent = err && err.message==='rate_limited'
        ? '短時間に閲覧が集中しました。少し時間をおいてから、もう一度お試しください。'
        : '会員向けの内容を取得できませんでした。';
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
    if (slot && state==='error'){
      const retry=document.createElement('button');
      retry.type='button';retry.className='fl-btn';retry.textContent='再試行';
      retry.onclick=()=>location.reload();
      slot.replaceChildren('会員情報を確認できませんでした。通信環境をご確認ください。',retry);
      return;
    }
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
  function start() {
    // The saved-item client owns identity on MyPage and can retry without reloading.
    if(document.getElementById('mp-account')&&window.FLSaved)return;
    initAdmin(function () { decide(apply); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
