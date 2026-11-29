/* fl-features.js — FRONTIER LAB 改善一括反映（2026-11-29）の共有スクリプト。
   静的サイトでできる範囲の機能をフロントエンドで実装する。
   状態はこのブラウザの localStorage にだけ保存する（会員基盤・配信基盤は持たない）。 */
(function () {
  'use strict';
  var script = document.currentScript || (function () {
    var s = document.getElementsByTagName('script');
    for (var i = s.length - 1; i >= 0; i--) if (s[i].src.indexOf('fl-features.js') !== -1) return s[i];
    return null;
  })();
  var BASE = '';
  if (script && script.src) {
    var m = script.src.match(/^(.*?)fl-features\.js(?:[?#].*)?$/);
    if (m) BASE = m[1];
  }
  // 絶対パス化（GitHub Pages の /frontier-lab/ 配下でも、ローカルでも動く）
  function abs(p) {
    if (/^https?:\/\//.test(BASE)) return BASE + p;
    // 相対BASE（../ など）はそのまま使う
    return BASE + p;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function read(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  var path = location.pathname;

  /* ============ 1. ヘッダーナビ統一 + 現在地 ============ */
  var NAV = [
    { label: 'トップ', href: 'index.html', key: 'top' },
    { label: '今週の論点', href: 'index.html#themes', key: 'themes' },
    { label: '企業一覧', href: 'mock-design/company/index.html', key: 'companies' },
    { label: '上場予定', href: 'ipo.html', key: 'ipo' },
    { label: '資料保管庫', href: 'mock-design/archive.html', key: 'archive' },
    { label: '活用ガイド', href: 'mock-design/guide.html', key: 'guide' },
    { label: 'My Page', href: 'mock-design/mypage.html', key: 'mypage' }
  ];
  function pageKey() {
    if (/\/$|index\.html$/.test(path) && path.indexOf('mock-design') === -1) return 'top';
    if (/company\/index\.html$/.test(path)) return 'companies';
    if (/ipo\.html$/.test(path)) return 'ipo';
    if (/archive\.html$/.test(path)) return 'archive';
    if (/guide\.html$/.test(path)) return 'guide';
    if (/mypage\.html$/.test(path)) return 'mypage';
    if (/search\.html$/.test(path)) return 'search';
    if (/lp\.html$/.test(path)) return 'lp';
    if (/join\.html$/.test(path)) return 'join';
    if (/apply\.html$|confirm\.html$|thanks\.html$/.test(path)) return 'apply';
    return '';
  }
  function navHref(item) {
    // BASE はこのスクリプトのある場所からの相対。ルート基準の href に変換する。
    var depth = (BASE.match(/\.\.\//g) || []).length;
    var prefix = '';
    for (var i = 0; i < depth; i++) prefix += '../';
    // BASE が絶対URLの場合はそのまま
    if (/^https?:\/\//.test(BASE)) return BASE + item.href;
    return prefix + item.href;
  }
  // href をこのページ基準の絶対パスに解決して比較する
  // （"../archive.html" と "mock-design/archive.html" を同一視する）
  function pageDir() {
    var p = location.pathname;
    return p.slice(0, p.lastIndexOf('/') + 1);
  }
  function resolveHref(href) {
    if (!href) return '';
    if (href.charAt(0) === '#') return href;
    try { return new URL(href, 'http://x' + pageDir()).pathname; } catch (e) { return href; }
  }
  function unifyNav() {
    var navs = $all('header.top nav, .hero header nav, header nav, .site-nav');
    if (!navs.length) return;
    var key = pageKey();
    navs.forEach(function (nav) {
      var existing = $all('a', nav).map(function (a) { return resolveHref(a.getAttribute('href') || ''); });
      NAV.forEach(function (item) {
        var href = navHref(item);
        // ページ内アンカー（#themes）が既にある場合は「index.html#themes」を追加しない
        var covered = existing.indexOf(resolveHref(href)) !== -1 ||
          (item.href === 'index.html#themes' && existing.indexOf('#themes') !== -1);
        if (!covered) {
          var a = document.createElement('a');
          a.href = href; a.textContent = item.label; a.className = 'nl fl-nav-add';
          nav.appendChild(a);
        }
      });
      // 現在地ハイライト（トップはサイト直下の index.html だけ。企業一覧の
      // mock-design/company/index.html は /index.html で終わるため区別する）
      var topHref = resolveHref(navHref({ href: 'index.html' }));
      var topDir = topHref.replace(/index\.html$/, '');
      $all('a', nav).forEach(function (a) {
        var h = resolveHref(a.getAttribute('href') || '');
        var match = false;
        if (key === 'top' && (h === topHref || h === topDir)) match = true;
        if (key === 'companies' && /company\/index\.html$/.test(h)) match = true;
        if (key === 'ipo' && /ipo\.html$/.test(h)) match = true;
        if (key === 'archive' && /archive\.html$/.test(h)) match = true;
        if (key === 'guide' && /guide\.html$/.test(h)) match = true;
        if (key === 'mypage' && /mypage\.html$/.test(h)) match = true;
        if (match) { a.classList.add('fl-current'); a.setAttribute('aria-current', 'page'); }
      });
      // 検索ボタン（申込みページは集中のため付けない）
      if (!nav.querySelector('.fl-search-btn') && key !== 'apply') {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'fl-search-btn'; b.textContent = '検索';
        b.setAttribute('aria-label', 'サイト内検索を開く');
        b.addEventListener('click', openSearch);
        nav.appendChild(b);
      }
    });
  }

  /* ============ 2. モバイル下部タブバー ============ */
  function tabbar() {
    if ($('.fl-tabbar')) return;
    var key = pageKey();
    var items = [
      { label: 'トップ', icon: '◇', href: 'index.html', k: 'top' },
      { label: '論点', icon: '◈', href: 'index.html#themes', k: 'themes' },
      { label: '企業', icon: '▦', href: 'mock-design/company/index.html', k: 'companies' },
      { label: '保管庫', icon: '▤', href: 'mock-design/archive.html', k: 'archive' },
      { label: 'My Page', icon: '○', href: 'mock-design/mypage.html', k: 'mypage' }
    ];
    var nav = document.createElement('nav');
    nav.className = 'fl-tabbar'; nav.setAttribute('aria-label', '下部ナビゲーション');
    items.forEach(function (it) {
      var a = document.createElement('a');
      a.href = navHref(it);
      a.innerHTML = '<span class="ti">' + it.icon + '</span>' + it.label;
      if (key === it.k || (key === 'themes' && it.k === 'themes')) a.classList.add('fl-current');
      nav.appendChild(a);
    });
    document.body.appendChild(nav);
  }

  /* ============ 3. 横断検索オーバーレイ ============ */
  var searchDataLoaded = false;
  function loadSearchData(cb) {
    if (window.FL_SEARCH) { cb(); return; }
    if (searchDataLoaded) { var t = setInterval(function () { if (window.FL_SEARCH) { clearInterval(t); cb(); } }, 100); return; }
    searchDataLoaded = true;
    var s = document.createElement('script');
    s.src = abs('fl-search-data.js');
    s.onload = cb; s.onerror = function () { cb(); };
    document.head.appendChild(s);
  }
  function doSearch(q) {
    q = (q || '').trim().toLowerCase();
    if (!q || !window.FL_SEARCH) return [];
    var hits = [];
    var D = window.FL_SEARCH;
    D.companies.forEach(function (c) {
      var hay = [c.name, c.ticker || '', c.sector, c.note, c.desc || '', c.slug].join(' ').toLowerCase();
      if (hay.indexOf(q) !== -1) hits.push({ kind: '企業', title: c.name + (c.ticker ? '（' + c.ticker + '）' : ''), desc: (c.desc || c.note || '') + (c.hasView ? ' ─ 見解あり' : ' ─ 見解ページはまだありません'), url: 'mock-design/company/' + c.slug + '.html' });
    });
    D.themes.forEach(function (t) {
      if (t.title.toLowerCase().indexOf(q) !== -1) hits.push({ kind: '論点', title: t.title, desc: '今週の論点・アーカイブ', url: t.url });
    });
    D.decks.forEach(function (d) {
      if ((d.name + ' デッキ 資料').toLowerCase().indexOf(q) !== -1) hits.push({ kind: '資料デッキ', title: d.name + 'の資料デッキ', desc: d.slides ? '全' + d.slides + 'スライド' : '', url: d.url });
    });
    var pages = [
      { kind: 'ページ', title: '紹介LP ─ 申込みの入口', desc: '料金・無料サンプル・よくある質問', url: 'mock-design/lp.html', keys: '申込み 入会 料金 無料 サンプル lp' },
      { kind: 'ページ', title: '会員募集 ─ 料金と申込み', desc: '料金・得られるもの・よくある質問', url: 'mock-design/join.html', keys: '申込み 入会 料金 募集' },
      { kind: 'ページ', title: '活用ガイド', desc: '入会後の5ステップ', url: 'mock-design/guide.html', keys: 'ガイド 使い方 初回' },
      { kind: 'ページ', title: '上場予定', desc: 'Anthropic / OpenAI の上場状況', url: 'ipo.html', keys: '上場 ipo anthropic openai アンソロピック' },
      { kind: 'ページ', title: '注目企業', desc: '6社を切り替えて読む企業理解コンテンツ', url: 'map.html', keys: 'マップ 注目企業 6社' },
      { kind: 'ページ', title: '資料保管庫', desc: '決算速報・講座動画', url: 'mock-design/archive.html', keys: '保管庫 動画 講座' },
      { kind: 'ページ', title: 'My Page', desc: 'プラン・追う企業・あとで読む・決算アラート', url: 'mock-design/mypage.html', keys: 'マイページ 設定 解約' },
      { kind: 'ページ', title: '法務情報', desc: '特商法・利用規約・プライバシー・免責', url: 'mock-design/legal.html', keys: '法務 特商法 規約 免責 解約 返金' }
    ];
    pages.forEach(function (p) {
      if ((p.title + ' ' + p.desc + ' ' + p.keys).toLowerCase().indexOf(q) !== -1) hits.push({ kind: p.kind, title: p.title, desc: p.desc, url: p.url });
    });
    return hits.slice(0, 20);
  }
  function openSearch() {
    var ov = $('.fl-search-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.className = 'fl-search-overlay';
      ov.innerHTML = '<div class="fl-search-box" role="dialog" aria-label="サイト内検索">' +
        '<input type="search" placeholder="企業・論点・資料を検索（例：Palantir、メモリ、決算）" aria-label="検索ワード">' +
        '<div class="fl-search-hits"></div>' +
        '<button type="button" class="fl-search-close">閉じる ×</button></div>';
      document.body.appendChild(ov);
      var input = ov.querySelector('input');
      var hits = ov.querySelector('.fl-search-hits');
      ov.querySelector('.fl-search-close').addEventListener('click', function () { ov.classList.remove('open'); });
      ov.addEventListener('click', function (e) { if (e.target === ov) ov.classList.remove('open'); });
      input.addEventListener('input', function () {
        loadSearchData(function () {
          var res = doSearch(input.value);
          if (!input.value.trim()) { hits.innerHTML = ''; return; }
          if (!res.length) {
            hits.innerHTML = '<div style="padding:12px 4px;font-size:14px;color:#5a7185">見つかりませんでした。検索結果ページで近い候補とリクエスト投票をご覧ください。 <a href="' + navHref({ href: 'mock-design/search.html' }) + '?q=' + encodeURIComponent(input.value) + '" style="color:#0a4d8c;font-weight:800">検索結果ページへ →</a></div>';
            return;
          }
          hits.innerHTML = res.map(function (r) {
            return '<a href="' + navHref({ href: r.url }) + '"><small>' + r.kind + '</small>' + escapeHtml(r.title) + '<small>' + escapeHtml(r.desc) + '</small></a>';
          }).join('');
        });
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') location.href = navHref({ href: 'mock-design/search.html' }) + '?q=' + encodeURIComponent(input.value);
        if (e.key === 'Escape') ov.classList.remove('open');
      });
    }
    ov.classList.add('open');
    var inp = ov.querySelector('input');
    if (inp) inp.focus();
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ============ 4. 鮮度表示・新着・既読 ============ */
  function freshness() {
    var now = new Date();
    $all('[data-fl-updated]').forEach(function (el) {
      var d = el.getAttribute('data-fl-updated');
      var dt = new Date(d + 'T00:00:00+09:00');
      if (isNaN(dt)) return;
      var badge = document.createElement('span');
      badge.className = 'fl-badge-fresh';
      badge.textContent = '更新 ' + d.replace(/-/g, '/');
      el.appendChild(badge);
      var ageDays = (now - dt) / 86400000;
      if (ageDays > 120) {
        var note = document.createElement('div');
        note.className = 'fl-stale-note';
        note.textContent = '※ ' + dt.getFullYear() + '年' + (dt.getMonth() + 1) + '月時点の見解です。決算が出たら更新します。';
        el.appendChild(note);
      }
    });
    $all('[data-fl-new]').forEach(function (el) {
      var d = el.getAttribute('data-fl-new');
      var dt = new Date(d + 'T00:00:00+09:00');
      if (isNaN(dt)) return;
      if ((now - dt) / 86400000 <= 21) {
        var b = document.createElement('span');
        b.className = 'fl-badge-new'; b.textContent = 'NEW';
        el.appendChild(b);
      }
    });
    // 既読
    var readIds = read('fl-read', {});
    $all('[data-fl-read]').forEach(function (el) {
      var id = el.getAttribute('data-fl-read');
      if (readIds[id]) el.classList.add('fl-is-read');
      el.addEventListener('click', function () {
        readIds[id] = Date.now(); store('fl-read', readIds);
        el.classList.add('fl-is-read');
      });
    });
  }

  /* ============ 5. 追う企業 / あとで読む ============ */
  function toggles() {
    $all('[data-fl-follow]').forEach(function (btn) {
      var slug = btn.getAttribute('data-fl-follow');
      var list = read('fl-follow', []);
      if (list.indexOf(slug) !== -1) { btn.classList.add('on'); btn.textContent = '追っている企業'; }
      btn.addEventListener('click', function () {
        var l = read('fl-follow', []);
        var i = l.indexOf(slug);
        if (i === -1) { l.push(slug); btn.classList.add('on'); btn.textContent = '追っている企業'; }
        else { l.splice(i, 1); btn.classList.remove('on'); btn.textContent = 'この企業を追う'; }
        store('fl-follow', l);
      });
    });
    $all('[data-fl-later]').forEach(function (btn) {
      var id = btn.getAttribute('data-fl-later');
      var list = read('fl-later', []);
      var has = list.some(function (x) { return x.id === id; });
      if (has) { btn.classList.add('on'); btn.textContent = 'あとで読む ✓'; }
      btn.addEventListener('click', function () {
        var l = read('fl-later', []);
        var i = -1;
        l.forEach(function (x, n) { if (x.id === id) i = n; });
        if (i === -1) {
          l.push({ id: id, title: btn.getAttribute('data-fl-title') || document.title, url: btn.getAttribute('data-fl-url') || location.href });
          btn.classList.add('on'); btn.textContent = 'あとで読む ✓';
        } else {
          l.splice(i, 1);
          btn.classList.remove('on'); btn.textContent = 'あとで読む';
        }
        store('fl-later', l);
      });
    });
    $all('[data-fl-print]').forEach(function (btn) {
      btn.addEventListener('click', function () { window.print(); });
    });
  }

  /* ============ 6. スポットライト：手動スワイプ式カルーセル（自動回転なし） ============ */
  function spotlight() {
    var sec = $('#themes');
    if (!sec) return;
    var grid = $('.themes', sec);
    if (!grid || grid.children.length < 2) return;
    sec.classList.add('fl-spot-on');
    var cards = $all('.theme', grid);
    cards[0].classList.add('fl-spot-hero');
    var vp = document.createElement('div');
    vp.className = 'fl-spot-viewport';
    grid.parentNode.insertBefore(vp, grid);
    vp.appendChild(grid);
    var ctl = document.createElement('div');
    ctl.className = 'fl-spot-ctl';
    ctl.innerHTML = '<button type="button" class="fl-spot-prev" aria-label="前のカード">‹</button>' +
      '<div class="fl-spot-dots" role="tablist" aria-label="スポットライトのカード"></div>' +
      '<button type="button" class="fl-spot-next" aria-label="次のカード">›</button>' +
      '<span class="fl-spot-note">自動では切り替わりません。矢印・ドット・スワイプでめくれます。</span>';
    vp.after(ctl);
    var dots = ctl.querySelector('.fl-spot-dots');
    cards.forEach(function (c, i) {
      var d = document.createElement('button');
      d.type = 'button'; d.setAttribute('aria-label', 'カード' + (i + 1) + 'へ');
      d.addEventListener('click', function () { go(i); });
      dots.appendChild(d);
    });
    function current() {
      var w = cards[0].offsetWidth + 16;
      return Math.min(cards.length - 1, Math.round(grid.scrollLeft / w));
    }
    function paint() {
      var i = current();
      $all('button', dots).forEach(function (d, n) { d.classList.toggle('on', n === i); });
    }
    function go(i) {
      i = Math.max(0, Math.min(cards.length - 1, i));
      grid.scrollTo({ left: i * (cards[0].offsetWidth + 16), behavior: 'smooth' });
      setTimeout(paint, 350);
    }
    ctl.querySelector('.fl-spot-prev').addEventListener('click', function () { go(current() - 1); });
    ctl.querySelector('.fl-spot-next').addEventListener('click', function () { go(current() + 1); });
    grid.addEventListener('scroll', paint, { passive: true });
    grid.setAttribute('tabindex', '0');
    grid.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); }
    });
    paint();
    // 特別コンテンツ枠（静かな時期の注記）
    if (!$('#fl-special')) {
      var sp = document.createElement('div');
      sp.className = 'fl-special'; sp.id = 'fl-special';
      sp.innerHTML = '<div class="lab">SPECIAL ─ 特別コンテンツ</div>' +
        '<b>上場予定・深く追う6社は、タイミングで現れる特別コンテンツです。</b><br>' +
        'いまは静かな時期のため、スポットライトには出していません。節目（上場の申請・価格決定・上場日）や、6社の決算・大きな材料のタイミングで、ここにカードとして現れます。<br>' +
        '<a href="' + navHref({ href: 'ipo.html' }) + '" style="color:#0a4d8c;font-weight:800">上場予定を見る →</a>　' +
        '<a href="' + navHref({ href: 'mock-design/company/index.html' }) + '" style="color:#0a4d8c;font-weight:800">深く追う6社の置き場（企業一覧） →</a>';
      ctl.after(sp);
    }
  }

  /* ============ 7. 初回バナー（会員トップ） ============ */
  function welcome() {
    if (pageKey() !== 'top') return;
    if (read('fl-welcomed', false)) return;
    var wrap = $('.wrap');
    if (!wrap) return;
    var b = document.createElement('div');
    b.className = 'fl-welcome';
    b.innerHTML = '<h3>まずは、ここから。</h3>' +
      '<ol><li><a href="#themes">今週の論点を読む</a> ─ 今週の市場の論点 4本</li>' +
      '<li><a href="' + navHref({ href: 'mock-design/company/index.html' }) + '">気になる企業を1社見る</a> ─ 深く追う6社・114社から</li>' +
      '<li><a href="' + navHref({ href: 'mock-design/guide.html' }) + '">活用ガイドを開く</a> ─ 毎週の流れ 5ステップ</li></ol>' +
      '<button type="button" class="fl-dismiss">閉じる（次回から表示しません）</button>';
    wrap.insertBefore(b, wrap.firstChild);
    b.querySelector('.fl-dismiss').addEventListener('click', function () {
      store('fl-welcomed', true); b.remove();
    });
  }

  /* ============ 8. ガイドの進捗チェック ============ */
  function guideProgress() {
    $all('[data-fl-guide-step]').forEach(function (cb) {
      var id = cb.getAttribute('data-fl-guide-step');
      var done = read('fl-guide', {});
      cb.checked = !!done[id];
      var host = cb.closest('.step') || cb.closest('li, div');
      if (host) host.classList.toggle('done', !!done[id]);
      cb.addEventListener('change', function () {
        var d = read('fl-guide', {});
        d[id] = cb.checked; store('fl-guide', d);
        if (host) host.classList.toggle('done', cb.checked);
      });
    });
  }

  /* ============ 9. 完了画面チェックリスト ============ */
  function thanksChecklist() {
    $all('[data-fl-thanks-step]').forEach(function (cb) {
      var id = cb.getAttribute('data-fl-thanks-step');
      var done = read('fl-thanks', {});
      cb.checked = !!done[id];
      cb.closest('li').classList.toggle('done', !!done[id]);
      cb.addEventListener('change', function () {
        var d = read('fl-thanks', {});
        d[id] = cb.checked; store('fl-thanks', d);
        cb.closest('li').classList.toggle('done', cb.checked);
      });
    });
  }

  /* ============ 10. IPO切替の明示 ============ */
  function ipo() {
    if (pageKey() !== 'ipo') return;
    var sw = $('.ipo-switch');
    if (!sw) return;
    var q = new URLSearchParams(location.search).get('company');
    var btns = $all('button', sw);
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        setTimeout(syncIpo, 50);
      });
    });
    function syncIpo() {
      var cur = null;
      btns.forEach(function (b) {
        if (b.getAttribute('aria-pressed') === 'true') cur = b.textContent.trim().split('\n')[0].trim();
      });
      var note = $('#fl-ipo-now');
      if (!note) {
        note = document.createElement('p');
        note.id = 'fl-ipo-now';
        note.className = 'fl-notebox';
        sw.after(note);
      }
      if (cur) {
        note.innerHTML = '<b>表示中：' + escapeHtml(cur) + '</b> ─ 上のボタンで切り替えられます。';
        note.style.display = '';
      } else {
        note.style.display = 'none';
      }
    }
    syncIpo();
  }

  /* ============ 11. リクエスト投票（企業一覧・My Page） ============ */
  function vote() {
    $all('[data-fl-vote]').forEach(function (box) {
      var voted = read('fl-vote', null);
      var btns = $all('button', box);
      function paint() {
        btns.forEach(function (b) {
          b.classList.toggle('on', voted === b.getAttribute('data-fl-vote-opt'));
        });
        var msg = box.querySelector('.fl-vote-msg');
        if (msg) msg.textContent = voted ? '投票しました：' + voted + '（このブラウザに保存しました）' : '';
      }
      btns.forEach(function (b) {
        b.addEventListener('click', function () {
          voted = b.getAttribute('data-fl-vote-opt');
          store('fl-vote', voted); paint();
        });
      });
      paint();
    });
  }

  function init() {
    unifyNav();
    tabbar();
    freshness();
    toggles();
    spotlight();
    welcome();
    guideProgress();
    thanksChecklist();
    ipo();
    vote();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
