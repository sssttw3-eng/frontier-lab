// Keep public notices and calls to action consistent with the forms in flow.js.
(function () {
  var config = window.FL_JOIN || {};
  var start = Date.parse(config.SALES_START);
  var upcoming = Date.now() < start;
  if (!upcoming && Number.isFinite(start) && config.WORKER_URL) {
    document.querySelectorAll('[data-fl-sales]').forEach(function (el) {
      el.textContent = '申込みを受け付けています。';
    });
    return;
  }
  var notice = upcoming ? config.SALES_START_LABEL + 'に受付開始予定です。' : '現在、受付準備中です。';
  document.querySelectorAll('[data-fl-sales]').forEach(function (el) {
    el.textContent = upcoming && el.closest('.en-start') ? '受付開始予定\n'+config.SALES_START_LABEL : notice;
  });
  document.querySelectorAll('a[data-event="join_cta_click"]').forEach(function (el) {
    el.textContent = '申込条件を確認';
    el.removeAttribute('data-event');
  });
  document.querySelectorAll('[data-fl-registration]').forEach(function (el) {
    el.hidden = true;
  });
})();
