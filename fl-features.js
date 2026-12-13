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
    { label: 'TOP', href: 'index.html', key: 'top' },
    { label: '今週の論点', href: 'mock-design/themes-archive.html', key: 'themes' },
    { label: '注目企業', href: 'mock-design/company/index.html', key: 'map' },
    { label: '資料保管庫', href: 'mock-design/archive.html', key: 'archive' },
    { label: 'My Page', href: 'mock-design/mypage.html', key: 'mypage' }
  ];
  function pageKey() {
    if (/\/$|index\.html$/.test(path) && path.indexOf('mock-design') === -1) return 'top';
    if (/company\/index\.html$/.test(path)) return 'companies';
    if (/ipo\.html$/.test(path)) return 'ipo';
    if (/theme-[^\/]+\.html$|themes-archive\.html$/.test(path)) return 'themes';
    if (/archive\.html$/.test(path)) return 'archive';
    if (/guide\.html$/.test(path)) return 'guide';
    if (/mypage\.html$/.test(path)) return 'mypage';
    if (/search\.html$/.test(path)) return 'search';
    if (/join\.html$/.test(path)) return 'join';
    if (/apply\.html$|confirm\.html$|thanks\.html$/.test(path)) return 'apply';
    if (/\/company\/[^\/]+\.html$/.test(path)) return 'company';
    if (/\/map\.html$/.test(path)) return 'map';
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
  // ナビ統一の対象外ページは現在なし。注目企業マップ（map.html）は、ページ固有の
  // ビュー切替ボタンがヘッダーの外（2段目のバー）へ移ったため、2026-12-08から
  // 他のページと同じく標準ヘッダーの対象に含める。
  function navFullSkip() { return false; }
  // 置き換えず、各ページ固有の静的ナビだけを使うページ：公開側の参加申込み
  // （非会員向けトップ。紹介LPは2026-11-30に廃止し、参加申込みへ一本化）。
  // 以前は会員向けナビの不足分を追加していたが、上部タブが多すぎるとの指摘
  // （2026-11-30）を受けて追加をやめた。スマホでヘッダーをブランドだけにする
  // 対象からも外す（申込みCTAをヘッダーに残すため）。
  function navAppendOnly() { return /join\.html$/.test(path); }
  // 置き換え方式での現在地ラベル
  function navCurrentLabel(key) {
    if (key === 'top') return 'TOP';
    if (key === 'mypage') return 'My Page';
    if (key === 'company' || key === 'companies' || key === 'map') return '注目企業';
    if (key === 'themes') return '今週の論点';
    if (key === 'archive') return '資料保管庫';
    return '';
  }
  function unifyNav() {
    if (navFullSkip()) return;
    var replace = !navAppendOnly();
    var navs = $all(replace
      ? 'header.top nav, .hero header nav, header nav, .site-nav, .topbar nav'
      : 'header.top nav, .hero header nav, header nav, .site-nav');
    if (!navs.length) return;
    var key = pageKey();
    navs.forEach(function (nav) {
      if (replace) {
        // 会員トップの6項目（リンク5＋検索）に静的ナビを置き換える。
        // 既に同じ並びのページ（トップ・My Page・ガイド等）はDOMを触らない。
        var labels = $all('a', nav).map(function (a) { return a.textContent.trim(); });
        var std = NAV.map(function (i) { return i.label; });
        var same = labels.length === std.length && labels.every(function (l, i) { return l === std[i]; });
        if (!same) {
          nav.innerHTML = '';
          NAV.forEach(function (item) {
            var a = document.createElement('a');
            a.href = navHref(item); a.textContent = item.label; a.className = 'fl-nav-std';
            nav.appendChild(a);
          });
        }
        var cur = navCurrentLabel(key);
        if (cur) $all('a', nav).forEach(function (a) {
          if (a.textContent.trim() === cur) { a.classList.add('fl-current'); a.setAttribute('aria-current', 'page'); }
        });
      } else {
      // 公開側（参加申込み＝非会員向けトップ）は静的ナビのみ。会員向けナビは追加しない
      // （2026-11-30：上部タブが多すぎるとの指摘）。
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
      }
      // 検索ボタン（申込みページと公開側ページには付けない）
      if (!nav.querySelector('.fl-search-btn') && key !== 'apply' && !navAppendOnly()) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'fl-search-btn'; b.textContent = '検索';
        b.setAttribute('aria-label', '検索ページへ');
        b.addEventListener('click', function () { location.href = navHref({ href: 'mock-design/search.html' }); });
        nav.appendChild(b);
      }
      // ログイン状態の小さな案内（参加ページ自体と申込みフローには付けない）
      if (key !== 'apply' && !navAppendOnly() && !nav.querySelector('.fl-login-status')) {
        var st = document.createElement('span');
        st.className = 'fl-login-status';
        st.setAttribute('aria-live', 'polite');
        nav.appendChild(st);
      }
    });
    paintLoginStatus();
  }

  /* ============ 1.5 ログイン状態の表示 ============ */
  // 判定は gate.js が <html data-fl-state="guest|free|member"> に出す。
  // ここでは判定せず、確定した状態だけを表示に変える（未確定の間は非表示）。
  var loginStatusObserver = null;
  function paintLoginStatus() {
    var state = document.documentElement.getAttribute('data-fl-state');
    $all('.fl-login-status').forEach(function (el) {
      if (state !== 'guest' && state !== 'free' && state !== 'member') {
        el.classList.remove('is-visible', 'is-member', 'is-guest');
        el.removeAttribute('data-state');
        el.textContent = '';
        return;
      }
      var guest = state === 'guest';
      if (el.tagName !== (guest ? 'A' : 'SPAN')) {
        var neo = document.createElement(guest ? 'a' : 'span');
        neo.className = el.className;
        neo.setAttribute('aria-live', 'polite');
        el.parentNode.replaceChild(neo, el);
        el = neo;
      }
      el.classList.add('is-visible');
      el.classList.toggle('is-member', !guest);
      el.classList.toggle('is-guest', guest);
      el.setAttribute('data-state', state);
      el.textContent = guest ? '未ログイン' : 'ログイン中';
      el.setAttribute('aria-label', guest ? 'ログイン状態：未ログイン' : 'ログイン状態：ログイン中');
      if (guest) {
        el.href = navHref({ href: 'mock-design/join.html' });
        el.title = '参加ページへ';
      } else {
        el.removeAttribute('href');
        el.removeAttribute('title');
      }
    });
  }
  // gate.js を読み込んでいないページ（資料保管庫・今週の論点・My Page・検索・
  // 活用ガイド等）では data-fl-state が確定せず、バッジが出なかった。
  // 判定専用モード（fl-gate-mode=state：ロック表示はしない）で gate.js を
  // 後から読み込み、全ページでログイン状態を表示できるようにする（2026-12-13）。
  var loginStateRequested = false;
  function ensureLoginState() {
    if (loginStateRequested) return;
    if (!document.querySelector('.fl-login-status')) return;
    if (document.documentElement.getAttribute('data-fl-state')) return;
    var hasGate = $all('script[src]').some(function (sc) { return /join\/gate\.js(?:[?#]|$)/.test(sc.getAttribute('src') || ''); });
    if (hasGate) return;
    loginStateRequested = true;
    if (!document.querySelector('meta[name="fl-gate-mode"]')) {
      var meta = document.createElement('meta');
      meta.name = 'fl-gate-mode'; meta.content = 'state';
      document.head.appendChild(meta);
    }
    var loadGate = function () {
      var g = document.createElement('script');
      g.src = abs('join/gate.js');
      g.onerror = function () {
        // 読み込めない場合は、gate.js が未接続時に行うのと同じ
        // localStorage のトークン有無だけで表示を確定させる
        var tok = null;
        try { tok = localStorage.getItem('fl_member'); } catch (e) {}
        document.documentElement.setAttribute('data-fl-state', tok ? 'member' : 'guest');
      };
      document.head.appendChild(g);
    };
    var hasConfig = $all('script[src]').some(function (sc) { return /join\/config\.js(?:[?#]|$)/.test(sc.getAttribute('src') || ''); }) || window.FL_JOIN;
    if (hasConfig) { loadGate(); return; }
    var c = document.createElement('script');
    c.src = abs('join/config.js');
    c.onload = loadGate; c.onerror = loadGate;
    document.head.appendChild(c);
  }
  function watchLoginStatus() {
    ensureLoginState();
    paintLoginStatus();
    if (loginStatusObserver || !window.MutationObserver) return;
    loginStatusObserver = new MutationObserver(function () { paintLoginStatus(); });
    loginStatusObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-fl-state'] });
  }

  // スマホでは移動を下部タブバーに一本化し、上部ヘッダーはブランド表示だけにする
  // （CSS側の @media(max-width:820px) と対になる目印を body に付ける）。
  // 対象外：参加申込み（ヘッダー内に申込みCTAボタンを含む公開側ページ）。
  // map.html はビュー切替ボタンがヘッダーの外へ移ったため対象に含める（2026-12-08）。
  function brandOnlyMobile() {
    if (navFullSkip() || navAppendOnly()) return;
    document.body.classList.add('fl-brandonly');
  }

  /* ============ 2. モバイル下部タブバー ============ */
  function tabbar() {
    if ($('.fl-tabbar')) return;
    var key = pageKey();
    // アイコンは文字グリフだと端末の絵文字フォントで描画される（iOSで「▶」が絵文字化した）ため、
    // 全項目をインラインSVGの線画に統一する（viewBox 24・線幅2・currentColor、2026-12-08）。
    var ic = function (inner) {
      return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
    };
    var items = [
      { label: 'TOP', icon: ic('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>'), href: 'index.html', k: 'top' },
      { label: '論点', icon: ic('<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>'), href: 'mock-design/themes-archive.html', k: 'themes' },
      { label: '注目企業', icon: ic('<path d="M3 21h18"/><path d="M6 21V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v17"/><path d="M14 9h5a1 1 0 0 1 1 1v11"/><path d="M8 7h2M8 11h2M8 15h2"/>'), href: 'mock-design/company/index.html', k: 'map' },
      { label: '保管庫', icon: ic('<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>'), href: 'mock-design/archive.html', k: 'archive' },
      { label: 'My Page', icon: ic('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'), href: 'mock-design/mypage.html', k: 'mypage' },
      { label: '検索', icon: ic('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'), href: 'mock-design/search.html', k: 'search' }
    ];
    var nav = document.createElement('nav');
    nav.className = 'fl-tabbar'; nav.setAttribute('aria-label', '下部ナビゲーション');
    items.forEach(function (it) {
      var a = document.createElement('a');
      a.href = navHref(it);
      a.innerHTML = '<span class="ti">' + it.icon + '</span>' + it.label;
      if (it.search) a.addEventListener('click', function (e) { e.preventDefault(); openSearch(); });
      var eff = (key === 'company' || key === 'companies') ? 'map' : key;
      if (eff === it.k) a.classList.add('fl-current');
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
      if (hay.indexOf(q) !== -1) hits.push({ kind: '企業', title: c.name + (c.ticker ? '（' + c.ticker + '）' : ''), name: c.name, sector: c.sector, sub: (c.note && c.note !== c.sector) ? c.note : '', desc: c.desc || '', logo: c.logo || '', prep: !c.slug, url: c.slug ? 'mock-design/company/' + c.slug + '.html' : '' });
    });
    D.themes.forEach(function (t) {
      if (t.title.toLowerCase().indexOf(q) !== -1) hits.push({ kind: '論点', title: t.title, desc: '今週の論点・アーカイブ', url: t.url });
    });
    D.decks.forEach(function (d) {
      if ((d.name + ' デッキ 資料').toLowerCase().indexOf(q) !== -1) hits.push({ kind: '資料デッキ', title: d.name + 'の資料デッキ', desc: '', url: d.url });
    });
    var pages = [
      { kind: 'ページ', title: '参加申込み ─ 非会員向けトップ', desc: '料金・無料サンプル・よくある質問', url: 'mock-design/join.html', keys: '申込み 入会 料金 無料 サンプル join 参加' },
      { kind: 'ページ', title: '会員募集 ─ 料金と申込み', desc: '料金・得られるもの・よくある質問', url: 'mock-design/join.html', keys: '申込み 入会 料金 募集' },
      { kind: 'ページ', title: '活用ガイド', desc: '入会後の5ステップ', url: 'mock-design/guide.html', keys: 'ガイド 使い方 初回' },
      { kind: 'ページ', title: '注目企業', desc: '6社を切り替えて読む企業理解コンテンツ', url: 'map.html', keys: 'マップ 注目企業 6社' },
      { kind: 'ページ', title: '資料保管庫', desc: '決算速報・講座動画', url: 'mock-design/archive.html', keys: '保管庫 動画 講座' },
      { kind: 'ページ', title: 'My Page', desc: 'プラン・深掘り企業・あとで読む', url: 'mock-design/mypage.html', keys: 'マイページ 設定 解約' },
      { kind: 'ページ', title: '法務情報', desc: '特商法・利用規約・プライバシー・免責', url: 'mock-design/legal.html', keys: '法務 特商法 規約 免責 解約 返金' }
    ];
    pages.forEach(function (p) {
      if ((p.title + ' ' + p.desc + ' ' + p.keys).toLowerCase().indexOf(q) !== -1) hits.push({ kind: p.kind, title: p.title, desc: p.desc, url: p.url });
    });
    hits.sort(function (a, b) {
      var pa = (a.name && a.name.toLowerCase().indexOf(q) === 0) ? 0 : 1;
      var pb = (b.name && b.name.toLowerCase().indexOf(q) === 0) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return (a.kind === '企業' ? 0 : 1) - (b.kind === '企業' ? 0 : 1);
    });
    return hits.slice(0, 20);
  }
  function hitHtml(r, q) {
    var logo = r.logo
      ? '<span class="fl-hit-logo"><img src="' + abs(r.logo) + '" alt="" loading="lazy" onerror="this.remove()"></span>'
      : '<span class="fl-hit-logo fl-hit-mono">' + escapeHtml((r.name || r.title || '?').charAt(0)) + '</span>';
    var title = escapeHtml(r.title);
    if (q) {
      var i = r.title.toLowerCase().indexOf(q.toLowerCase());
      if (i !== -1) title = escapeHtml(r.title.slice(0, i)) + '<mark>' + escapeHtml(r.title.slice(i, i + q.length)) + '</mark>' + escapeHtml(r.title.slice(i + q.length));
    }
    var chips = '';
    if (r.sector) chips += '<span class="fl-chip">' + escapeHtml(r.sector) + '</span>';
    if (r.sub) chips += '<span class="fl-hit-sub">' + escapeHtml(r.sub) + '</span>';
    if (!r.sector) chips += '<span class="fl-chip fl-chip-kind">' + escapeHtml(r.kind) + '</span>';
    var desc = r.desc ? '<span class="fl-hit-desc">' + escapeHtml(r.desc) + '</span>' : '';
    var inner = logo + '<span class="fl-hit-main"><span class="fl-hit-title">' + title + '</span>' +
      '<span class="fl-hit-meta">' + chips + '</span>' + desc + '</span>' +
      (r.prep ? '<span class="fl-badge-prep">準備中</span>' : '<span class="fl-hit-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></span>');
    if (r.prep || !r.url) return '<div class="fl-hit is-prep" aria-disabled="true">' + inner + '</div>';
    return '<a class="fl-hit" href="' + navHref({ href: r.url }) + '">' + inner + '</a>';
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
            hits.innerHTML = '<div style="padding:12px 4px;font-size:14px;color:#5a7185">見つかりませんでした。検索結果ページで近い候補をご覧ください。 <a href="' + navHref({ href: 'mock-design/search.html' }) + '?q=' + encodeURIComponent(input.value) + '" style="color:#0a4d8c;font-weight:800">検索結果ページへ →</a></div>';
            return;
          }
          hits.innerHTML = '<div class="fl-hits-count">' + res.length + '件見つかりました</div>' + res.map(function (r) { return hitHtml(r, input.value.trim()); }).join('');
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


  /* ============ お知らせ：YouTube（videos.json）・X（x-posts.json）・更新情報（updates.json：今週の論点／企業ページの論点更新）を日付順に統合し、最新3件を1行ずつ表示 ============ */
  function noticeList() {
    var list = $('[data-fl-news-list]');
    var track = $('.flab-track');
    var fmeta = $('.fmeta');
    if (!list && !track && !fmeta) return;
    function getJson(name) {
      return fetch(abs(name)).then(function (r) { if (!r.ok) throw new Error(name); return r.json(); }).catch(function () { return null; });
    }
    Promise.all([getJson('videos.json'), getJson('x-posts.json'), getJson('updates.json')]).then(function (res) {
      var vids = (res[0] && res[0].items) || [];
      var xposts = (res[1] && res[1].items) || [];
      var items = [];
      var seen = {}, uniq = [];
      vids.slice().sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); }).forEach(function (it) {
        if (!it || !it.id || !it.date || seen[it.id]) return;
        seen[it.id] = 1; uniq.push(it);
      });
      uniq.slice(0, 3).forEach(function (it) {
        items.push({ date: it.date, kind: 'YouTube', text: 'YouTubeに動画を投稿しました：' + (it.title || ''), href: it.source || ('https://www.youtube.com/watch?v=' + it.id), ext: true });
      });
      var account = (res[1] && res[1].account) || 'web700marketing';
      xposts.forEach(function (it) {
        if (!it || !it.date || !(it.id || it.url)) return;
        items.push({ date: it.date, kind: 'X', text: 'Xに投稿しました：' + (it.text || ''), href: it.url || ('https://x.com/' + account + '/status/' + it.id), ext: true });
      });
      var themeEl = $('[data-fl-new]');
      var themeDate = themeEl ? themeEl.getAttribute('data-fl-new') : '';
      // updates.json：1件追加すればお知らせに日付順で混ざる。
      //   今週の論点: {date, type:'theme', text?, href?}
      //   企業ページの論点更新: {date, type:'company', company:'NVIDIA', href:'mock-design/company/nvidia.html'}
      //   その他: {date, kind:'お知らせ', text:'…', href:'…'}
      var updates = (res[2] && res[2].items) || [];
      var hasThemeUpdate = false;
      updates.forEach(function (it) {
        if (!it || !it.date) return;
        if (it.type === 'company' && it.company) {
          items.push({ date: it.date, kind: '論点更新', text: it.text || (it.company + 'の論点を更新しました'), href: it.href || 'mock-design/company/', ext: false });
        } else if (it.type === 'theme') {
          hasThemeUpdate = true;
          items.push({ date: it.date, kind: '今週の論点', text: it.text || '今週の論点を更新しました', href: it.href || 'mock-design/themes-archive.html', ext: false });
        } else if (it.text) {
          items.push({ date: it.date, kind: it.kind || 'お知らせ', text: it.text, href: it.href || '#news', ext: !!it.ext });
        }
      });
      if (themeDate && !hasThemeUpdate) items.push({ date: themeDate, kind: '今週の論点', text: '今週の論点を更新しました', href: 'mock-design/themes-archive.html', ext: false });
      items.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
      if (list && items.length) {
        list.innerHTML = items.slice(0, 3).map(function (it) {
          var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(it.date);
          var d = m ? (+m[2]) + '/' + (+m[3]) : it.date;
          return '<li><a href="' + escapeHtml(it.href) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : '') + '><span class="fl-news-date">' + d + '</span><span class="fl-news-kind">' + escapeHtml(it.kind) + '</span><span class="fl-news-tx">' + escapeHtml(it.text) + '</span><span class="fl-news-arrow">→</span></a></li>';
        }).join('');
      }
      // 資料保管庫サムネイル帯も videos.json の新しい順に組み直す
      if (track && uniq.length) {
        var names = { p: 'Palantir', n: 'NVIDIA', i: 'IonQ', s: 'SoFi', a: 'AMD', t: 'Tesla' };
        var anchors = { p: 'v-palantir', n: 'v-nvidia', i: 'v-ionq', s: 'v-sofi', a: 'v-amd', t: 'v-tesla' };
        var cards = uniq.slice(0, 14).map(function (it) {
          var href = 'mock-design/archive.html' + (anchors[it.company] ? '#' + anchors[it.company] : '');
          return '<a class="flab-card" href="' + href + '"><img loading="lazy" src="https://i.ytimg.com/vi/' + encodeURIComponent(it.id) + '/hqdefault.jpg" alt="' + escapeHtml(it.title || '') + '"><span class="flab-t">' + escapeHtml(it.title || '') + '</span><span class="flab-m">' + escapeHtml(names[it.company] || '') + '／' + escapeHtml(it.date) + '</span></a>';
        }).join('');
        if (cards) track.innerHTML = cards + cards;
      }
      // フッターの最終更新は、論点の更新日と最新動画日の新しい方に合わせる
      if (fmeta && uniq.length) {
        var latest = uniq[0].date > themeDate ? uniq[0].date : themeDate;
        updates.forEach(function (it) { if (it && it.date && it.date > latest) latest = it.date; });
        var lm = /^(\d{4})-(\d{2})-(\d{2})/.exec(latest || '');
        if (lm) fmeta.textContent = fmeta.textContent.replace(/最終更新：\d{4}年\d{1,2}月\d{1,2}日/, '最終更新：' + lm[1] + '年' + (+lm[2]) + '月' + (+lm[3]) + '日');
      }
    });
  }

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
      // 見出しの月・最終更新と、お知らせ行の日付を data-fl-new から自動表示する
      var sub = el.querySelector('.bhsub');
      var dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(d); if (sub && dm) sub.textContent = dm[1] + '年' + (+dm[2]) + '月／最終更新 ' + (+dm[2]) + '月' + (+dm[3]) + '日';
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

  /* ============ 5. 深掘り企業 / あとで読む ============ */
  // アイコン付きボタンではラベル部分（.fl-btn-label）だけを書き換え、アイコンを消さない
  function setBtnLabel(btn, text) {
    var l = btn.querySelector('.fl-btn-label');
    if (l) l.textContent = text; else btn.textContent = text;
  }
  function laterOnText(btn) { return btn.querySelector('.fl-btn-label') ? 'あとで読む' : 'あとで読む ✓'; }
  function toggles() {
    $all('[data-fl-follow]').forEach(function (btn) {
      var slug = btn.getAttribute('data-fl-follow');
      var list = read('fl-follow', []);
      if (list.indexOf(slug) !== -1) { btn.classList.add('on'); setBtnLabel(btn, '深掘り中'); }
      btn.addEventListener('click', function () {
        var l = read('fl-follow', []);
        var i = l.indexOf(slug);
        if (i === -1) { l.push(slug); btn.classList.add('on'); setBtnLabel(btn, '深掘り中'); }
        else { l.splice(i, 1); btn.classList.remove('on'); setBtnLabel(btn, '深掘りに追加'); }
        store('fl-follow', l);
        logAction('follow', slug, i === -1);
      });
    });
    $all('[data-fl-later]').forEach(function (btn) {
      var id = btn.getAttribute('data-fl-later');
      var list = read('fl-later', []);
      var has = list.some(function (x) { return x.id === id; });
      if (has) { btn.classList.add('on'); setBtnLabel(btn, laterOnText(btn)); }
      btn.addEventListener('click', function () {
        var l = read('fl-later', []);
        var i = -1;
        l.forEach(function (x, n) { if (x.id === id) i = n; });
        if (i === -1) {
          l.push({ id: id, title: btn.getAttribute('data-fl-title') || document.title, url: btn.getAttribute('data-fl-url') || location.href });
          btn.classList.add('on'); setBtnLabel(btn, laterOnText(btn));
        } else {
          l.splice(i, 1);
          btn.classList.remove('on'); setBtnLabel(btn, 'あとで読む');
        }
        store('fl-later', l);
        logAction('save', id, i === -1);
      });
    });
    $all('[data-fl-print]').forEach(function (btn) {
      btn.addEventListener('click', function () { window.print(); });
    });
  }


  /* ============ 5.1 論点の「いいね」「保存（あとで読む）」 ============
     保存は既存の fl-later（My Page「あとで読む」）に、いいねは fl-likes に入れる。
     どちらも {id,title,url} 形式（id=記事ファイル名、url=My Page基準の相対パス）。
     現状はこのブラウザの localStorage のみで、管理者側の集計はできない。
     登録まわり（Cloudflare Worker）稼働後は、logAction の記録をアカウントに
     紐づけて送り、件数を集計できるようにする（設計メモ参照）。 */
  function logAction(type, id, on) {
    var log = read('fl-action-log', []);
    log.push({ type: type, id: id, on: !!on, ts: Date.now() });
    if (log.length > 500) log = log.slice(log.length - 500);
    store('fl-action-log', log);
  }
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9C1.3 7.9 3.4 4.5 6.8 4.5c2 0 3.9 1.1 5.2 2.9 1.3-1.8 3.2-2.9 5.2-2.9 3.4 0 5.5 3.4 4.1 7-1.8 4.4-9.3 9-9.3 9z"/></svg>';
  var BOOKMARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4h9a1 1 0 0 1 1 1v14.5l-5.5-4-5.5 4V5a1 1 0 0 1 1-1z"/></svg>';
  function themeActionBar(item) {
    var bar = document.createElement('div');
    bar.className = 'fl-theme-actions';
    function makeBtn(kind, icon, label, onLabel) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'fl-theme-btn fl-' + kind + '-btn';
      b.setAttribute('data-fl-theme-' + kind, item.id);
      b.innerHTML = '<span class="fl-ic" aria-hidden="true">' + icon + '</span><span class="fl-btn-label">' + label + '</span>';
      function paint() {
        var list = read(kind === 'like' ? 'fl-likes' : 'fl-later', []);
        var has = list.some(function (x) { return x.id === item.id; });
        b.classList.toggle('on', has);
        b.setAttribute('aria-pressed', has ? 'true' : 'false');
        setBtnLabel(b, has ? onLabel : label);
      }
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var key = kind === 'like' ? 'fl-likes' : 'fl-later';
        var l = read(key, []);
        var i = -1;
        l.forEach(function (x, n) { if (x.id === item.id) i = n; });
        if (i === -1) l.push({ id: item.id, title: item.title, url: item.url, ts: Date.now() });
        else l.splice(i, 1);
        store(key, l);
        logAction(kind === 'like' ? 'like' : 'save', item.id, i === -1);
        $all('[data-fl-theme-' + kind + '="' + item.id + '"]').forEach(function (other) {
          other.classList.toggle('on', i === -1);
          other.setAttribute('aria-pressed', i === -1 ? 'true' : 'false');
          setBtnLabel(other, i === -1 ? onLabel : label);
        });
      });
      paint();
      return b;
    }
    bar.appendChild(makeBtn('like', HEART, 'いいね', 'いいね済み'));
    bar.appendChild(makeBtn('save', BOOKMARK, '保存', '保存済み'));
    return bar;
  }
  function themeItemFromHref(href, title) {
    var file = String(href || '').split('/').pop().split(/[?#]/)[0];
    if (!/^theme-[^\/]+\.html$/.test(file)) return null;
    return { id: file.replace(/\.html$/, ''), title: title, url: file };
  }
  function themeActions() {
    // トップの論点カード
    $all('#themes .theme').forEach(function (card) {
      var go = card.querySelector('a.tgo[href]');
      var h = card.querySelector('h3');
      if (!go || !h || card.querySelector('.fl-theme-actions')) return;
      var item = themeItemFromHref(go.getAttribute('href'), h.textContent.trim());
      if (!item) return;
      go.after(themeActionBar(item));
    });
    // 論点記事ページ（タイトル下と本文末尾）
    var m = path.match(/\/(theme-[^\/]+)\.html$/);
    if (!m) return;
    var art = $('.art');
    var h1 = art && art.querySelector('h1');
    if (!art || !h1) return;
    var item = { id: m[1], title: h1.textContent.trim(), url: m[1] + '.html' };
    var meta = art.querySelector('.meta');
    var bar1 = themeActionBar(item);
    bar1.classList.add('fl-theme-actions-art');
    if (meta) meta.after(bar1); else h1.after(bar1);
    var back = art.querySelector('.backlinks');
    if (back) {
      var bar2 = themeActionBar(item);
      bar2.classList.add('fl-theme-actions-art', 'fl-theme-actions-end');
      back.before(bar2);
    }
  }

  /* ============ 5.5 企業ページ：上部の検索窓＋アクション行の統一 ============ */
  var ICON = {
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 4h9a1 1 0 0 1 1 1v14.5l-5.5-4-5.5 4V5a1 1 0 0 1 1-1z"/></svg>',
    deck: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M12 16.5v2.5M8.5 21h7"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.3 15.3L21 21"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>'
  };
  function iconSvg(name) { return '<span class="fl-ic" aria-hidden="true">' + ICON[name] + '</span>'; }
  function isCompanyPage() {
    if (/\/company\/[^\/]+\.html$/.test(path) && !/\/company\/index\.html$/.test(path)) return true;
    // 見解ページ（view.html）も同じヘッダー構造を持つため対象に含める
    return /\/view\.html$/.test(path);
  }
  function companyPage() {
    if (!isCompanyPage()) return;
    var wrap = $('.wrap');
    // 上部の検索窓（送信すると横断検索の結果ページへ。既存の検索オーバーレイ／検索ページと同線）
    if (wrap && !$('.fl-page-search', wrap)) {
      var form = document.createElement('form');
      form.className = 'fl-page-search';
      form.setAttribute('role', 'search');
      form.innerHTML = iconSvg('search') +
        '<input type="search" name="q" placeholder="企業・論点・資料を検索" aria-label="サイト内検索">';
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var q = form.querySelector('input').value.trim();
        location.href = navHref({ href: 'mock-design/search.html' }) + (q ? '?q=' + encodeURIComponent(q) : '');
      });
      wrap.insertBefore(form, wrap.firstChild);
    }
    // ヘッダーの配置（2026-11-30 ユーザー指定・第3版）：
    // ・右上（.fl-head-side）は横一列：決算発表（カレンダー風）／深掘りに追加／見解資料デッキ（一番右）
    // ・決算発表は小さなカレンダー型で出し、日付と残り日数（あと◯日）を添える。確定／見込みの区別は残す
    // ・ページ更新はピル型バッジをやめ、本文の末尾（フッター手前）に小さな文字で置く
    // ・「あとで読む」ボタンはヘッダーから削除済み（戻さない。保存データ・他ページの機能はそのまま）
    // ・ヘッダー下の注記2つ（見解／デッキの説明文・資料の公開区分）は置かない
    var cohead = $('.cohead');
    var h1 = cohead ? $('h1', cohead) : $('h1');
    var chip = cohead ? $('.dchip', cohead) : null;
    var fresh = h1 ? $('.fl-badge-fresh', h1) : null;
    var stale = h1 ? $('.fl-stale-note', h1) : null;
    // 決算発表チップをカレンダー風の表示に作り替える（日付データ自体は変えない）。
    // 残り日数は「次の同月日」までの日数として、表示日のブラウザ日付から計算する。
    function daysUntil(mo, dy) {
      var now = new Date();
      var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var t = new Date(today.getFullYear(), mo - 1, dy);
      var diff = Math.round((t.getTime() - today.getTime()) / 86400000);
      // 直近（60日以内）に過ぎた決算は翌年へ回さず「発表済み」と出す。
      // それより前に過ぎた月日は、次回（翌年）の決算として数える。
      if (diff < -60) diff = Math.round((new Date(today.getFullYear() + 1, mo - 1, dy).getTime() - today.getTime()) / 86400000);
      return diff;
    }
    var cal = null;
    if (chip) {
      var ctx = chip.textContent.replace(/\s+/g, '');
      var status = /（確定）/.test(ctx) ? '確定' : (/（見込み）/.test(ctx) ? '見込み' : '');
      var body = ctx.replace(/^発表：/, '').replace(/（(確定|見込み)）$/, '');
      var mon = '', dayTx = '', rest = '';
      var dm = body.match(/^(\d+)月(\d+)日$/);
      if (dm) {
        mon = dm[1]; dayTx = dm[2];
        var days = daysUntil(+dm[1], +dm[2]);
        rest = days === 0 ? '本日' : (days < 0 ? '発表済み' : 'あと' + days + '日');
      } else {
        // 日付が「◯月上旬」「◯月下旬〜◯月上旬」のような幅のある表記のときは、
        // 残り日数を出さず、元の期間表記をそのまま添える
        var mm = body.match(/^(\d+)月/);
        if (mm) mon = mm[1];
        var jm = body.match(/(上旬|中旬|下旬)/);
        dayTx = jm ? jm[1] : '';
        rest = body;
      }
      cal = document.createElement('span');
      cal.className = 'fl-cal';
      cal.setAttribute('aria-label', '決算発表 ' + body + (status ? '（' + status + '）' : '') + (dm ? ' ' + rest : ''));
      cal.innerHTML =
        '<span class="fl-cal-tile"><span class="fl-cal-mon">' + (mon ? escapeHtml(mon) + '月' : '決算') + '</span>' +
        '<span class="fl-cal-day' + (dayTx && !/^\d+$/.test(dayTx) ? ' is-jun' : '') + '">' + escapeHtml(dayTx) + '</span></span>' +
        '<span class="fl-cal-tx"><span class="fl-cal-label">決算発表</span>' +
        '<span class="fl-cal-rest">' + escapeHtml(rest) + (status ? '・' + status : '') + '</span></span>';
      chip.replaceWith(cal);
    }
    if (fresh && h1) {
      var upd = h1.getAttribute('data-fl-updated');
      fresh.textContent = 'ページ更新 ' + (upd ? upd.replace(/-/g, '/') : fresh.textContent.replace(/^更新\s*/, ''));
    }
    // 訂正履歴（.fl-correction）は .wrap の外に置かれていて左に寄って見えるため、
    // 他のブロックと同じ .wrap の末尾へ移して幅・寄せを揃える
    var corr = $('.fl-correction');
    if (corr && wrap && !wrap.contains(corr)) wrap.appendChild(corr);
    // タブから見解資料デッキのリンク情報を取る（デッキが無い会社は表示しない）
    var tabs = $('.fl-tabs');
    var deck = null;
    if (tabs) {
      var da = $all('a', tabs).filter(function (a) { return !a.classList.contains('on'); })[0];
      if (da) {
        var sm = da.querySelector('small');
        deck = { href: da.getAttribute('href'), sub: sm ? sm.textContent : '' };
      }
    }
    var followBtn = $('[data-fl-follow]');
    var laterBtn = $('[data-fl-later]');
    if (!followBtn && !laterBtn) return;
    // ボタンを移す前に、元の段落（差し込み位置）を確保する
    var anchor = (followBtn && followBtn.parentNode) || (laterBtn && laterBtn.parentNode);
    // 「あとで読む」は、深掘りボタンと同じ段落にあるヘッダーのボタンだけを削除する。
    // 保存済みデータ（fl-later）や他ページのボタンには触らない。
    if (laterBtn && followBtn && laterBtn.parentNode === followBtn.parentNode) laterBtn.remove();
    // 見解資料デッキの要素（企業名の下の列へ置く）
    var deckEl = null;
    if (deck) {
      var a = document.createElement('a');
      a.className = 'fl-act-btn fl-deck-btn';
      a.href = deck.href;
      a.innerHTML = iconSvg('deck') + '<span class="fl-act-tx"><span class="fl-act-label">見解資料デッキ</span>' +
        (deck.sub ? '<small>' + escapeHtml(deck.sub) + '</small>' : '') + '</span>';
      deckEl = a;
    }
    // ページ更新：ピル型バッジをやめ、本文の末尾（.wrap の最後＝フッター手前）へ
    // 小さなグレーの文字として置く（2026-11-30 ユーザー指定）
    if (fresh) {
      fresh.classList.remove('fl-badge-fresh');
      fresh.classList.add('fl-upd-note');
      if (wrap) wrap.appendChild(fresh);
      else if (cohead) cohead.after(fresh);
    }
    if (stale && cohead) cohead.after(stale);
    // 右上は横一列：決算発表（カレンダー風）／深掘りに追加／見解資料デッキ（一番右）。
    // ヘッダーが無いページでは従来どおり元の位置に置く。
    var box = null;
    if (followBtn) {
      box = document.createElement('div');
      box.className = 'fl-actions';
      followBtn.classList.add('fl-act-btn');
      followBtn.innerHTML = iconSvg('plus') + '<span class="fl-btn-label">深掘りに追加</span>';
      box.appendChild(followBtn);
      var inHead = false;
      if (cohead) {
        var side = document.createElement('div');
        side.className = 'fl-head-side';
        if (cal) side.appendChild(cal);
        side.appendChild(box);
        if (deckEl) side.appendChild(deckEl);
        cohead.classList.add('fl-head-on');
        cohead.appendChild(side);
        inHead = true;
      }
      if (!inHead && anchor && anchor.parentNode) {
        anchor.parentNode.insertBefore(box, anchor);
        if (deckEl) box.after(deckEl);
      }
    } else if (deckEl && anchor && anchor.parentNode) {
      anchor.parentNode.insertBefore(deckEl, anchor);
    }
    if (anchor && anchor.tagName === 'P' && !anchor.children.length && anchor.parentNode) anchor.remove();
    if (tabs) tabs.remove();
  }

  /* ============ 6. スポットライト：スワイプ式カルーセル（自動回転つき） ============ */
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
      '<button type="button" class="fl-spot-next" aria-label="次のカード">›</button>';
    vp.after(ctl);
    var dots = ctl.querySelector('.fl-spot-dots');
    cards.forEach(function (c, i) {
      var d = document.createElement('button');
      d.type = 'button'; d.setAttribute('aria-label', 'カード' + (i + 1) + 'へ');
      d.addEventListener('click', function () { go(i); pauseAuto(); });
      dots.appendChild(d);
    });
    function current() {
      var max = grid.scrollWidth - grid.clientWidth;
      if (max > 0 && grid.scrollLeft >= max - 2) return cards.length - 1;
      var w = cards[0].offsetWidth + 16;
      return Math.min(cards.length - 1, Math.round(grid.scrollLeft / w));
    }
    function paint() {
      var i = current();
      $all('button', dots).forEach(function (d, n) { d.classList.toggle('on', n === i); });
    }
    var selfScroll = false, selfTimer = null;
    var pos = 0;
    /* 表示領域に複数枚収まる場合（PCは2枚）は、スクロールできる位置までを
       1周とする。最後の位置では残りのカードがまとめて見える。 */
    function maxIndex() {
      var max = grid.scrollWidth - grid.clientWidth;
      if (max <= 0) return 0;
      var w = cards[0].offsetWidth + 16;
      return Math.max(0, Math.min(cards.length - 1, Math.round(max / w)));
    }
    function go(i) {
      i = Math.max(0, Math.min(cards.length - 1, i));
      pos = Math.min(i, maxIndex());
      selfScroll = true;
      grid.scrollTo({ left: i * (cards[0].offsetWidth + 16), behavior: 'smooth' });
      setTimeout(paint, 350);
      if (selfTimer) clearTimeout(selfTimer);
      selfTimer = setTimeout(function () { selfScroll = false; }, 1400);
    }
    /* ---- 自動回転：5秒ごとに次のカードへ進み、最後の次は先頭に戻る。
       マウスが乗っていても回し続ける（止まって見えないように）。
       タッチ・手動操作のあとは少し止まり、しばらくすると再開する。
       画面の外にある間、タブが裏の間と、
       prefers-reduced-motion のときは回さない。カードをクリックして
       本文を開いても止めない（開いたまま止まり続けるため、2026-12-13） ---- */
    var AUTO_MS = 3800, RESUME_MS = 2500;
    var autoTimer = null, resumeTimer = null;
    var touching = false, inView = true;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    function autoWanted() {
      return !reduced && inView && !touching && !document.hidden;
    }
    function stopAuto() {
      if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    }
    function startAuto() {
      stopAuto();
      if (!autoWanted()) return;
      autoTimer = setInterval(function () {
        if (!autoWanted()) return;
        go(pos >= maxIndex() ? 0 : pos + 1);
      }, AUTO_MS);
    }
    function pauseAuto() {
      stopAuto();
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(startAuto, RESUME_MS);
    }
    ctl.querySelector('.fl-spot-prev').addEventListener('click', function () { go(current() - 1); pauseAuto(); });
    ctl.querySelector('.fl-spot-next').addEventListener('click', function () { go(current() + 1); pauseAuto(); });
    grid.addEventListener('scroll', function () {
      paint();
      if (!selfScroll) { pos = Math.min(current(), maxIndex()); pauseAuto(); }
    }, { passive: true });
    grid.setAttribute('tabindex', '0');
    grid.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); go(current() + 1); pauseAuto(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(current() - 1); pauseAuto(); }
    });
    grid.addEventListener('touchstart', function () { touching = true; stopAuto(); }, { passive: true });
    grid.addEventListener('touchend', function () { touching = false; pauseAuto(); }, { passive: true });
    grid.addEventListener('touchcancel', function () { touching = false; pauseAuto(); }, { passive: true });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        es.forEach(function (x) {
          inView = x.isIntersecting;
          if (inView) startAuto(); else stopAuto();
        });
      }, { threshold: 0.05 }).observe(sec);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopAuto(); else startAuto();
    });
    paint();
    startAuto();
  }

  /* ============ 7. 初回バナー（会員トップ） ============ */
  function welcome() {
    if (pageKey() !== 'top') return;
    if (read('fl-welcomed', false)) return;
    var wrap = $('.wrap');
    if (!wrap) return;
    var b = document.createElement('div');
    b.className = 'fl-welcome';
    b.innerHTML = '<div class="fl-welcome-head"><h3>まずは、ここから。</h3>' +
      '<button type="button" class="fl-dismiss" aria-label="閉じる（次回から表示しません）">×</button></div>' +
      '<div class="fl-welcome-grid">' +
      '<a class="fl-wcard" href="#themes"><span class="fl-wcheck">1</span><span class="fl-wtx"><b>今週の論点を読む</b><small>今週の論点 4本</small></span></a>' +
      '<a class="fl-wcard" href="' + navHref({ href: 'mock-design/company/index.html' }) + '"><span class="fl-wcheck">2</span><span class="fl-wtx"><b>気になる企業を1社見る</b><small>FRONTIER LAB 6社特集・114社から</small></span></a>' +
      '<a class="fl-wcard" href="' + navHref({ href: 'mock-design/guide.html' }) + '"><span class="fl-wcheck">3</span><span class="fl-wtx"><b>活用ガイドを開く</b><small>毎週の流れ 5ステップ</small></span></a>' +
      '</div>';
    wrap.insertBefore(b, wrap.firstChild);
    b.querySelector('.fl-dismiss').addEventListener('click', function () {
      store('fl-welcomed', true); b.remove();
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

  /* ============ 5.6 企業ページ：スマホ用セクションアコーディオン ============ */
  // スマホ幅（820px以下）でのみ、長いセクションを見出しタップで開閉できるようにする。
  // PC幅ではCSS側でボタン・パネルとも display:contents になり従来表示のまま
  // （ボタンは disabled にしてフォーカス・操作の対象から外す）。
  // 対象ページは厳密に限定する：URLが /mock-design/company/ 配下で index.html でなく、
  // .cohead を持つ企業ページだけ（企業一覧・トップ・資料保管庫等では発動しない）。
  // 見出しは .wrap 直下の h2.sec のみを対象とし、本文は次の h2.sec（または
  // 訂正履歴・戻るリンク・ページ更新注記）の手前までの兄弟要素をパネルに包む。
  // script/style 要素は移動しない（X埋め込みの widgets.js 等を再実行・中断させない）。
  // 既存アコーディオン（.flacc / .rivalacc）はノードをそのまま移すだけなので、
  // クリックハンドラと開閉状態は保持される。
  var COACC_CLOSED = { '売上の変遷': 1, '連携企業': 1, '競合比較': 1, '参考動画・投稿': 1, '出典一覧': 1 };
  // 強み・弱点は短い囲みリストで中核情報のため、アコーディオン化はするが初期は開く
  var COACC_OPEN = { '強み': 1, '弱点': 1 };
  function companyAccordion() {
    if (!/\/mock-design\/company\/[^\/]+\.html$/.test(path)) return;
    if (/\/mock-design\/company\/index\.html$/.test(path)) return;
    var cohead = $('.cohead');
    if (!cohead) return;
    var wrap = cohead.closest ? cohead.closest('.wrap') : null;
    if (!wrap) return;
    if (document.body.classList.contains('fl-coacc-on')) return;
    var heads = $all('h2.sec', wrap).filter(function (h) { return h.parentNode === wrap; });
    var items = [];
    heads.forEach(function (h, idx) {
      var name = h.textContent.replace(/\s+/g, ' ').trim();
      var initiallyOpen;
      if (COACC_CLOSED[name]) initiallyOpen = false;
      else if (COACC_OPEN[name]) initiallyOpen = true;
      else return;
      if (h.querySelector('.fl-coacc-btn')) return;
      // 本文の兄弟要素を集める（境界：次の見出し／訂正履歴／戻るリンク／更新注記）
      var nodes = [];
      var n = h.nextSibling;
      while (n) {
        var next = n.nextSibling;
        if (n.nodeType === 1) {
          var tag = n.tagName;
          if (tag === 'H2' || tag === 'FOOTER') break;
          if (n.classList && (n.classList.contains('fl-correction') ||
              n.classList.contains('fl-upd-note'))) break;
          if (tag === 'P') {
            var back = n.querySelector ? n.querySelector('a') : null;
            if (back && /戻る/.test(back.textContent) &&
                n.textContent.replace(/\s+/g, '') === back.textContent.replace(/\s+/g, '')) break;
          }
          if (tag !== 'SCRIPT' && tag !== 'STYLE') nodes.push(n);
        } else if (n.nodeType === 3 && n.textContent.trim()) {
          nodes.push(n);
        }
        n = next;
      }
      if (!nodes.length) return;
      var panel = document.createElement('div');
      panel.className = 'fl-coacc-panel';
      panel.id = 'fl-coacc-panel-' + idx;
      panel.setAttribute('data-fl-coacc-section', name);
      h.after(panel);
      nodes.forEach(function (node) { panel.appendChild(node); });
      // 見出しの中身をボタンに包む（元の子ノードはそのままラベルへ移す）
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fl-coacc-btn';
      btn.setAttribute('aria-controls', panel.id);
      var label = document.createElement('span');
      label.className = 'fl-coacc-label';
      while (h.firstChild) label.appendChild(h.firstChild);
      var chev = document.createElement('span');
      chev.className = 'fl-coacc-chev';
      chev.setAttribute('aria-hidden', 'true');
      chev.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M6 9l6 6 6-6"/></svg>';
      btn.appendChild(label);
      btn.appendChild(chev);
      h.appendChild(btn);
      h.classList.add('fl-coacc-head');
      var item = { head: h, btn: btn, panel: panel, open: initiallyOpen };
      btn.addEventListener('click', function () { setCoaccOpen(item, !item.open); });
      items.push(item);
    });
    if (!items.length) return;
    document.body.classList.add('fl-coacc-on');
    var mq = window.matchMedia ? window.matchMedia('(max-width: 820px)') : null;
    function paint(item) {
      var mobile = !mq || mq.matches;
      item.panel.classList.toggle('is-closed', !item.open);
      item.head.classList.toggle('is-closed', !item.open);
      item.head.classList.toggle('is-open', item.open);
      // PC幅では本文が常時見えるため、aria-expanded は実表示に合わせて true にし、
      // ボタン自体は操作対象から外す。スマホに戻ると保存した開閉状態に復帰する。
      item.btn.setAttribute('aria-expanded', (!mobile || item.open) ? 'true' : 'false');
      item.btn.disabled = !mobile;
    }
    function setCoaccOpen(item, open) {
      item.open = open;
      paint(item);
      if (open) {
        // 閉じている間に初期化されたX埋め込みがあれば、開いた時点で描画し直す
        try {
          if (window.twttr && window.twttr.widgets && window.twttr.widgets.load &&
              item.panel.querySelector('.twitter-tweet, iframe')) {
            window.twttr.widgets.load(item.panel);
          }
        } catch (e) { /* 埋め込み側の失敗で開閉自体は止めない */ }
      }
    }
    items.forEach(paint);
    if (mq) {
      var onMq = function () { items.forEach(paint); };
      if (mq.addEventListener) mq.addEventListener('change', onMq);
      else if (mq.addListener) mq.addListener(onMq);
    }
    // ページ内リンク（#…）の飛び先が閉じたセクション内なら開いてから見せる
    function openForHash() {
      if (!location.hash || location.hash.length < 2) return;
      var target = null;
      try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
      if (!target) return;
      items.forEach(function (item) {
        if (item.panel === target || item.panel.contains(target)) setCoaccOpen(item, true);
      });
    }
    openForHash();
    window.addEventListener('hashchange', openForHash);
  }

  function init() {
    unifyNav();
    noticeList();
    watchLoginStatus();
    brandOnlyMobile();
    tabbar();
    freshness();
    companyPage();
    companyAccordion();
    toggles();
    themeActions();
    spotlight();
    welcome();
    thanksChecklist();
    ipo();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
