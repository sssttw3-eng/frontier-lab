// fl-analytics.js — FRONTIER LAB 共通計測（GA4）ハードニング版・実装準備（2026-12-19 第2波 担当D）
//
// 目的:
//   申込みファネルの最小計測だけを行い、個人情報（メールアドレス・氏名・
//   ニックネーム・質問内容・トークン・セッションID）を解析へ絶対に送らない。
//
// 設計原則（既存 attribution.js の許可リスト方式を全ページへ広げる）:
//   1. イベント名とパラメータは許可リストにあるものだけ送る。未知のものは捨てる。
//   2. パラメータ値は列挙値（enum）か短い識別子パターンに一致するものだけ通す。
//      自由文（link_text 等）・URL全体・クエリ文字列は送らない。
//   3. page_location は origin + pathname のみ。クエリ・ハッシュは付けない。
//   4. トークン等を含むURL（token / session_id / code 等）では GA 自体を読み込まない。
//   5. 値にメールアドレス形式・長いトークン様文字列が混ざったら、そのパラメータを捨てる。
//
// 使い方（サイト反映時。push は別途承認）:
//   <script src="../join/fl-analytics.js" data-fl-page="join" defer></script>
//   クリック計測は data-event / data-event-location 属性（許可リスト内の値のみ有効）。
//   明示計測は window.flTrack('apply_error', { error_code: 'email_mismatch' }) のように呼ぶ。
//
// 注意: コンバージョン（契約成立）の正は Stripe / Worker であり、GA のイベントは
//       ファネルの目安にすぎない。thanks ページ表示だけで成約と数えないこと。
(function (global) {
  'use strict';

  var MEASUREMENT_ID = 'G-2F0RM27PMP';

  // ページ識別子（許可リスト）。新しいページを足すときはここへ追加する。
  var PAGE_IDS = [
    'top', 'join', 'apply', 'confirm', 'thanks', 'free', 'free_welcome',
    'mypage', 'guide', 'legal', 'corporate', 'themes_archive', 'theme',
    'company_index', 'company', 'vault', 'search', 'view', 'deck',
  ];

  var LOCATIONS = ['header', 'hero', 'pricing', 'final', 'lock_card', 'footer', 'mypage', 'thanks'];
  var ERROR_CODES = [
    'nickname_empty', 'email_invalid', 'email_mismatch', 'agree_unchecked',
    'checkout_unavailable', 'checkout_failed', 'register_failed', 'login_failed',
    'not_open', 'paused', 'network', 'unknown',
  ];
  var PLANS = ['guest', 'free', 'paid'];
  var SOURCES = [
    'youtube', 'x', 'threads', 'instagram', 'facebook', 'note',
    'newsletter', 'search', 'friend', 'other',
  ];

  // イベント → 許可パラメータ（キー → 許可値リスト。null は識別子パターン検査のみ）
  var EVENTS = {
    page_view: { page_id: PAGE_IDS },
    join_cta_click: { page_id: PAGE_IDS, location: LOCATIONS },
    free_cta_click: { page_id: PAGE_IDS, location: LOCATIONS },
    apply_start: { page_id: PAGE_IDS },
    apply_submit: { page_id: PAGE_IDS },
    apply_error: { page_id: PAGE_IDS, error_code: ERROR_CODES },
    confirm_view: { page_id: PAGE_IDS },
    stripe_click: { page_id: PAGE_IDS },
    checkout_redirect: { page_id: PAGE_IDS },
    checkout_error: { page_id: PAGE_IDS, error_code: ERROR_CODES },
    checkout_canceled: { page_id: PAGE_IDS },
    free_register_submit: { page_id: PAGE_IDS },
    free_register_error: { page_id: PAGE_IDS, error_code: ERROR_CODES },
    login_link_request: { page_id: PAGE_IDS },
    thanks_verified: { page_id: PAGE_IDS },
    thanks_unconfirmed: { page_id: PAGE_IDS },
    portal_click: { page_id: PAGE_IDS, location: LOCATIONS },
    corporate_apply_submit: { page_id: PAGE_IDS },
    lock_card_click: { page_id: PAGE_IDS, location: LOCATIONS },
    plan_state: { page_id: PAGE_IDS, plan: PLANS },
    source_survey: { page_id: PAGE_IDS, source: SOURCES },
  };

  // URLに含まれていたら GA を読み込まないクエリキー（トークン・セッション類）
  var SENSITIVE_QUERY_KEYS = [
    'token', 'session_id', 'code', 'verify', 'unsubscribe', 'auth',
    'password', 'email', 'nickname', 'name',
  ];
  // 広告クリックIDは保持も送信もしない（attribution.js と同じ方針）
  var CLICK_ID_KEYS = ['fbclid', 'gclid', 'gbraid', 'wbraid', 'dclid', 'msclkid', 'ttclid', 'twclid', 'li_fat_id'];

  var EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
  var IDENT_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/; // 短い識別子のみ（自由文・URL・日本語文を弾く）

  function valueLooksSensitive(v) {
    if (typeof v !== 'string') return true;
    if (EMAIL_RE.test(v)) return true;
    if (v.length > 64) return true;
    if (/[?#=&\s]/.test(v)) return true; // クエリ・URL・空白入り自由文
    if (/^[A-Za-z0-9_-]{24,}$/.test(v) && /[0-9]/.test(v) && /[A-Za-z]/.test(v)) return true; // トークン様
    return false;
  }

  // イベントとパラメータを検査し、送ってよい形に整える。送ってはいけない場合は null。
  function sanitize(eventName, params) {
    var spec = EVENTS[eventName];
    if (!spec) return null;
    var out = {};
    params = params || {};
    for (var key in spec) {
      if (!Object.prototype.hasOwnProperty.call(params, key)) continue;
      var v = params[key];
      if (typeof v !== 'string') continue;
      if (valueLooksSensitive(v)) continue;
      var allowed = spec[key];
      if (allowed && allowed.indexOf(v) === -1) continue;
      if (!allowed && !IDENT_RE.test(v)) continue;
      out[key] = v;
    }
    return out;
  }

  // このURLで GA を読み込んでよいか。トークン類・想定外クエリがあれば読み込まない。
  // src / utm_* は attribution.js が検証済みの形のときだけ許す（ここでは形だけ見る）。
  function isSafeUrl(search, hash) {
    var q;
    try { q = new URLSearchParams(search || ''); } catch (e) { return false; }
    var keys = [];
    q.forEach(function (_, k) { keys.push(k); });
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i].toLowerCase();
      if (SENSITIVE_QUERY_KEYS.indexOf(k) !== -1) return false;
      if (CLICK_ID_KEYS.indexOf(k) !== -1) return false; // attribution.js が除去済みのURLでのみ計測する
      if (['src', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'canceled'].indexOf(k) === -1) return false;
      if (q.getAll(keys[i]).length !== 1) return false;
      var v = q.get(keys[i]) || '';
      if (valueLooksSensitive(v) && k !== 'canceled') return false;
    }
    if (hash && !/^#[a-z0-9_-]{1,32}$/i.test(hash)) return false;
    return true;
  }

  function safePageLocation(origin, pathname) {
    // クエリ・ハッシュを含めない。pathname 自体にトークンが入る設計にはしない前提。
    return String(origin || '') + String(pathname || '/');
  }

  var api = {
    MEASUREMENT_ID: MEASUREMENT_ID,
    EVENTS: EVENTS,
    PAGE_IDS: PAGE_IDS,
    sanitize: sanitize,
    isSafeUrl: isSafeUrl,
    safePageLocation: safePageLocation,
    valueLooksSensitive: valueLooksSensitive,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    return;
  }
  global.FLAnalytics = api;

  // ---- ブラウザ側ブートストラップ（Node テストでは実行されない） ----
  if (typeof document === 'undefined' || typeof location === 'undefined') return;
  if (!isSafeUrl(location.search, location.hash)) return; // トークン付きURLでは計測しない

  var script = document.currentScript;
  var pageId = script && script.getAttribute('data-fl-page');
  if (!pageId || PAGE_IDS.indexOf(pageId) === -1) return;

  global.dataLayer = global.dataLayer || [];
  function gtag() { global.dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', MEASUREMENT_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: safePageLocation(location.origin, location.pathname),
    page_path: location.pathname,
    page_referrer: '', // 参照元URLのクエリ漏れを防ぐ。流入元は src/utm の検証済み値で見る
  });

  global.flTrack = function (eventName, params) {
    var clean = sanitize(eventName, Object.assign({ page_id: pageId }, params || {}));
    if (!clean) return false;
    clean.page_location = safePageLocation(location.origin, location.pathname);
    clean.page_path = location.pathname;
    try { gtag('event', eventName, clean); } catch (e) { return false; }
    return true;
  };

  global.flTrack('page_view', {});

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-event]') : null;
    if (!el) return;
    var name = el.getAttribute('data-event');
    var loc = el.getAttribute('data-event-location');
    // href・リンク文言は送らない。位置は許可リスト内の値だけ通る。
    global.flTrack(name, loc ? { location: loc } : {});
  }, true);

  var tag = document.createElement('script');
  tag.async = true;
  tag.referrerPolicy = 'no-referrer';
  tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
  document.head.appendChild(tag);
})(typeof window !== 'undefined' ? window : globalThis);
