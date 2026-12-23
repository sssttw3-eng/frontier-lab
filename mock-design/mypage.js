/* Render the personal library from the shared session and bookmark store. */
(() => {
  'use strict';
  const $ = id => document.getElementById('mp-' + id);
  const api = window.FLSaved;
// Editorial dates are calendar days. Change the display at midnight in Japan.
const earningsDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
function onEarningsDayChange(callback) {
  let current = earningsDay(), alarm;
  function check() {
    clearTimeout(alarm);
    const today = earningsDay();
    if (current !== today) {
      current = today;
      callback(today);
    }
    const midnight = Date.parse(today + 'T00:00:00+09:00') + 86400000;
    alarm = setTimeout(check, Math.max(100,midnight - Date.now() + 50));
  }
  document.addEventListener('visibilitychange', () => {if (!document.hidden) check()});
  window.addEventListener('pageshow', check);
  window.addEventListener('pagehide', () => clearTimeout(alarm));
  check();
}

// Only explicit earnings dates expire. Preserve undated notes, listings and unknown formats.
function earningsLabel(published, today=earningsDay()) {
  const match = /^(\d{4})年(\d{1,2})月(\d{1,2}日|[上中下]旬)(?:[〜～](?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2}日|[上中下]旬))?(?:（確定）|（見込み）)?$/.exec(published);
  if (!match) return published;
  const [,year,month,day,endYear,endMonth,endDay] = match;
  const m = Number(endMonth || month);
  const y = endYear ? Number(endYear) : Number(year) + (m < Number(month) ? 1 : 0);
  const last = new Date(Date.UTC(y,m,0)).getUTCDate();
  const part = endDay || day;
  const d = ({'上旬':10,'中旬':20,'下旬':last})[part] || parseInt(part,10);
  if (m<1 || m>12 || d<1 || d>last) return published;
  const end = new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10);
  return end < today ? '日程確認中' : published;
}

  onEarningsDayChange(today => {
    for (const label of document.querySelectorAll('.mp-schedule[data-announcement]')) {
      label.textContent = earningsLabel(label.dataset.announcement, today);
    }
  });
  const sheet = $('sheet'), list = $('list'), tabs = [$('save-tab'), $('like-tab')];
  const filters = Array.from($('filters').querySelectorAll('[data-filter]'));
  let likes = false, filter = 'all', pending = false, undo = null, timer, session = 0;
  const element = (tag, name, text) => {
    const el = document.createElement(tag);
    if (name) el.className = 'mp-' + name;
    if (text) el.textContent = text;
    return el;
  };
  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
    svg.setAttribute('class', 'mp-icon');
    svg.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#mp-' + name);
    svg.append(use);
    return svg;
  }
  function clearToast() {
    clearTimeout(timer);
    undo = null;
    $('toast').hidden = true;
    $('message').textContent = '';
  }
  function toast(message, previous) {
    clearToast();
    undo = previous;
    $('toast').hidden = false;
    $('undo').hidden = !previous;
    $('message').textContent = message;
    timer = setTimeout(() => {
      if (!$('toast').contains(document.activeElement)) clearToast();
    }, previous ? 9000 : 4000);
  }
  function toggle(item, kind, on) {
    const button = element('button', 'toggle');
    button.type = 'button';
    button.dataset.action = kind;
    button.disabled = pending;
    const what = kind === 'like' ? 'いいね' : '保存';
    const label = on ? what + 'を解除' : what + 'する';
    button.title = label;
    button.setAttribute('aria-label', '「' + item.title + '」' + (on ? 'の' : 'を') + label);
    button.setAttribute('aria-pressed', String(on));
    button.append(icon(kind));
    return button;
  }
  function row(item, isSaved) {
    const company = item.type === 'company';
    const li = element('li', company ? 'company' : 'theme');
    li.dataset.id = item.id;
    const link = element('a', 'item'), art = element('span', 'art'), text = element('span', 'text');
    link.href = item.url;
    const fallback = () => art.replaceChildren(icon(company ? 'save' : 'like'));
    if (item.image) {
      const image = element('img');
      image.loading = 'lazy';
      image.alt = '';
      image.onerror = fallback;
      image.src = item.image;
      art.append(image);
    } else fallback();
    const meta = element('span', 'caption');
    if (company) {
      meta.textContent = item.sector || '企業';
    } else {
      const badge = element('span', 'tier', item.paid ? '有料会員限定' : '無料公開');
      if (item.paid) badge.classList.add('mp-paid');
      meta.append(badge);
      if (item.date) {
        const date = element('time', '', item.date.replaceAll('-', '/'));
        date.dateTime = item.date;
        meta.append(date);
      }
    }
    text.append(meta, element('strong', 'title', item.title));
    if (company && item.schedule) {
      const earnings = element('span', 'earnings');
      const schedule = item.schedule.replace(/^次回決算[\s　]+/, '');
      if (item.schedule !== schedule) earnings.append('次回決算 ');
      const label = element('span', 'schedule', schedule);
      if (item.schedule !== schedule) {
        label.dataset.announcement = schedule;
        label.textContent = earningsLabel(schedule);
      }
      earnings.append(label);
      text.append(earnings);
    }
    link.append(art, text);
    const actions = element('div', 'buttons');
    if (likes) actions.append(toggle(item, 'like', true));
    actions.append(toggle(item, 'save', isSaved));
    li.append(link, actions);
    return li;
  }
  function emptyState() {
    const states = {
      all: ['保存した項目はまだありません', '気になる論点や企業のしおりを押すと、ここからすぐに見返せます。'],
      theme: ['保存した論点はまだありません', 'あとで読みたい論点を見つけたら、記事のしおりを押してみましょう。'],
      company: ['保存した企業はまだありません', '企業ページのしおりを押すと、ここで次回の決算予定も確認できます。'],
      like: ['いいねした論点はまだありません', '記事のハートを押すと、いいねした論点がここに並びます。']
    };
    const key = likes ? 'like' : filter, empty = $('empty'), link = empty.querySelector('a');
    empty.querySelector('use').setAttribute('href', likes ? '#mp-like' : '#mp-save');
    empty.querySelector('h2').textContent = states[key][0];
    empty.querySelector('p').textContent = states[key][1];
    link.href = key === 'company' ? 'company/index.html' : 'themes-archive.html';
    link.textContent = key === 'company' ? '注目企業を見る' : '今週の論点を見る';
  }
  function planLabel(profile) {
    if (!profile) return '';
    const value = profile.plan_amount_yen || profile.amount_yen || profile.price_yen ||
      profile.monthly_amount_yen || profile.monthly_amount;
    const amount = typeof value === 'string' ? Number(value.replace(/[,円\s]/g, '')) : value;
    return Number.isSafeInteger(amount) && amount > 0 ? '月額' + amount.toLocaleString('ja-JP') + '円（税込）' : '';
  }
  function account(s) {
    const paid = s.state === 'member', guest = s.state === 'guest', free = s.state === 'free';
    const portal = paid && !!window.FL_JOIN?.WORKER_URL;
    const founding = paid && (s.profile?.founding_member || s.profile?.is_founding);
    $('plan').textContent = paid ? (founding ? '創設メンバー' : '有料会員') :
      free ? '無料会員' : guest ? 'ログインしていません' :
      s.state === 'error' ? '会員情報を取得できませんでした' : '会員情報を確認しています…';
    const amount = paid ? planLabel(s.profile) : '';
    $('amount').hidden = !amount;
    $('amount').textContent = amount && !s.remote ? '表示例　' + amount : amount;
    $('guest').hidden = !guest;
    $('offer').hidden = !guest && !free;
    $('billing').hidden = !paid;
    $('portal').hidden = !portal;
    $('preparing').hidden = portal;
    $('logout').hidden = !api || guest;
    $('storage').hidden = s.state === 'loading';
    $('storage').textContent = guest ? 'ログイン前の保存といいねは、このブラウザにのみ記録されます。共用端末での取り違えを防ぐため、ログイン時に削除されます。' :
      s.state === 'error' ? '通信環境を確認してから、もう一度お試しください。' :
      s.syncError ? '保存といいねを同期できませんでした。' :
      s.syncing ? '保存といいねを同期しています…' :
      s.remote ? '保存といいねは、同じアカウントでログインした端末間で同期されます。' :
      '保存といいねはこのブラウザにのみ記録されます。';
  }
  function render() {
    const s = api?.snapshot() || {state:'error', saved:[], likes:[]};
    const error = s.state === 'error';
    const active = document.activeElement, activeID = active?.closest('#mp-list > li')?.dataset.id;
    const waiting = s.state === 'loading' || (s.syncing && !s.saved.length && !s.likes.length);
    if (!s.saved.length && !waiting) filter = 'all';
    account(s);
    $('warning').hidden = !(error || s.syncError);
    $('warning-text').textContent = error ? '会員情報を取得できませんでした。通信環境をご確認ください。' : '保存といいねを同期できませんでした。';
    $('library').hidden = error;
    $('local').hidden = s.state !== 'guest';
    $('saved-count').textContent = waiting || error || s.syncError ? '' : s.saved.length;
    $('liked-count').textContent = waiting || error || s.syncError ? '' : s.likes.length;
    $('progress').hidden = !waiting || !!s.syncError;
    $('progress').textContent = s.state === 'loading' ? '会員情報を確認しています…' : '保存した項目を読み込んでいます…';
    $('filters').hidden = likes || waiting || !s.saved.length;
    $('panel').setAttribute('aria-labelledby', tabs[Number(likes)].id);
    tabs.forEach((tab, i) => {
      const selected = i === Number(likes);
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute('aria-selected', String(selected));
    });
    filters.forEach(f => f.setAttribute('aria-pressed', String(f.dataset.filter === filter)));
    const items = error || s.state === 'loading' ? [] : likes ? s.likes :
      s.saved.filter(item => filter === 'all' || item.type === filter);
    const saved = new Set(s.saved.map(item => item.id));
    list.setAttribute('aria-label', likes ? 'いいねした論点' : '保存した項目');
    list.replaceChildren(...items.map(item => row(item, saved.has(item.id))));
    $('empty').hidden = error || !!s.syncError || !!waiting || !!items.length;
    if (!$('empty').hidden) emptyState();
    if (error || s.state === 'loading') clearToast();
    if (activeID) {
      const replacement = Array.from(list.children).find(li => li.dataset.id === activeID);
      const match = replacement && (active.dataset.action ?
        Array.from(replacement.querySelectorAll('button')).find(b => b.dataset.action === active.dataset.action) :
        replacement.querySelector('a'));
      if (match && !match.disabled) match.focus({preventScroll:true});
    }
  }
  async function change(kind, id, on, restore = false) {
    if (pending || !api) return;
    const ticket = session;
    pending = true;
    clearToast();
    list.querySelectorAll('button').forEach(b => b.disabled = true);
    let ok = false;
    try { ok = await api.set(kind, id, on); } catch (_) {}
    if (ticket !== session) return;
    pending = false;
    render();
    if (!ok) return;
    const what = kind === 'like' ? 'いいね' : '保存';
    if (on && likes && kind === 'save') filter = 'all';
    if (!on) toast(what + 'を解除しました', {kind, id});
    else toast(restore ? '元に戻しました' : '保存しました');
  }
  $('undo').onclick = () => { if (undo) change(undo.kind, undo.id, true, true); };
  list.addEventListener('click', e => {
    const button = e.target.closest('button[data-action]');
    if (!button || !api) return;
    const {id} = button.closest('li').dataset;
    change(button.dataset.action, id, button.getAttribute('aria-pressed') !== 'true');
  });
  function select(index, focus) {
    likes = index === 1;
    render();
    if (focus) tabs[index].focus({preventScroll:true});
  }
  tabs.forEach((tab, i) => {
    tab.onclick = () => select(i, true);
    tab.onkeydown = e => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
      e.preventDefault();
      select(e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1-i, true);
    };
  });
  filters.forEach(f => { f.onclick = () => { filter = f.dataset.filter; render(); }; });
  let start;
  $('library').addEventListener('touchstart', e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  $('library').addEventListener('touchend', e => {
    if (!start || e.touches.length || start.clientX < 30 || start.clientX > innerWidth-30) return;
    const end = e.changedTouches[0], dx = end.clientX - start.clientX;
    if (Math.abs(dx) >= 70 && Math.abs(dx) > 2.5 * Math.abs(end.clientY - start.clientY)) {
      if (dx < 0 && !likes) select(1);
      if (dx > 0 && likes) select(0);
    }
    start = null;
  }, {passive:true});
  $('account').onclick = () => { sheet.showModal(); sheet.scrollTop = 0; };
  $('close').onclick = () => sheet.close();
  sheet.onclick = e => {
    if (e.target !== sheet) return;
    const r = sheet.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
  };
  $('retry').onclick = () => { if (api) api.retry(); else location.reload(); };
  $('logout').onclick = () => { sheet.close(); clearToast(); api.logout(); };
  function reset() {
    session++;
    pending = false;
    filter = 'all';
    likes = false;
    clearToast();
    if (sheet.open) sheet.close();
    document.getElementById('fl-portal-error')?.remove();
    document.getElementById('fl-saved-message')?.remove();
    $('amount').textContent = '';
    $('plan').textContent = '';
    list.replaceChildren();
  }
  // The store may publish a guest snapshot synchronously in its own listener.
  window.addEventListener('fl-session-change', () => { reset(); render(); });
  window.addEventListener('pagehide', reset);
  window.addEventListener('fl-saved-change', render);
  render();
})();
