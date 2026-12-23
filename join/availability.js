// Public offer and the two form steps use the same gate. Existing members can still sign in.
(async function(C){
  const offer=await C.offer();
  document.querySelectorAll('[data-fl-sales]').forEach(function(el){
    el.textContent=offer.ready?'申込みを受け付けています。':offer.message;
    if(offer.retry)C.offerRetry(el);
  });
  if(offer.ready)return;
  document.querySelectorAll('a[data-event="join_cta_click"]').forEach(function(el){
    el.textContent=offer.retry?'受付状況を確認':'申込条件を確認';
    el.removeAttribute('data-event');
  });
  document.querySelectorAll('[data-fl-registration]').forEach(function(el){el.hidden=true});
})(window.FL_JOIN);
