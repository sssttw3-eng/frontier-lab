(function(){
  'use strict';
  const page = location.pathname.split('/').pop().split('.')[0];
  const query = new URLSearchParams(location.search);
  const catalog = new Map(Object.entries({"v_cb6a197c48_desc":["youtube","organic_video","fl_regular"],"v_cb6a197c48_pin":["youtube","organic_video","fl_regular"],"v_a2da5b59f5_desc":["youtube","organic_video","fl_regular"],"v_a2da5b59f5_pin":["youtube","organic_video","fl_regular"],"v_5feaa2bac3_desc":["youtube","organic_video","fl_regular"],"v_5feaa2bac3_pin":["youtube","organic_video","fl_regular"],"v_16278ea779_desc":["youtube","organic_video","fl_regular"],"v_16278ea779_pin":["youtube","organic_video","fl_regular"],"v_8df93161aa_desc":["youtube","organic_video","fl_regular"],"v_8df93161aa_pin":["youtube","organic_video","fl_regular"],"v_661855cb69_desc":["youtube","organic_video","fl_regular"],"v_661855cb69_pin":["youtube","organic_video","fl_regular"],"v_774ce7bb34_desc":["youtube","organic_video","fl_regular"],"v_774ce7bb34_pin":["youtube","organic_video","fl_regular"],"v_80827ed7a7_desc":["youtube","organic_video","fl_regular"],"v_80827ed7a7_pin":["youtube","organic_video","fl_regular"],"v_3bce02dbb6_desc":["youtube","organic_video","fl_regular"],"v_3bce02dbb6_pin":["youtube","organic_video","fl_regular"],"v_09364ec0f8_desc":["youtube","organic_video","fl_regular"],"v_09364ec0f8_pin":["youtube","organic_video","fl_regular"],"v_61fe7cf85f_desc":["youtube","organic_video","fl_regular"],"v_61fe7cf85f_pin":["youtube","organic_video","fl_regular"],"v_01068d3478_desc":["youtube","organic_video","fl_regular"],"v_01068d3478_pin":["youtube","organic_video","fl_regular"],"v_d575145e9a_desc":["youtube","organic_video","fl_regular"],"v_d575145e9a_pin":["youtube","organic_video","fl_regular"],"v_959ddf7c85_desc":["youtube","organic_video","fl_regular"],"v_959ddf7c85_pin":["youtube","organic_video","fl_regular"],"v_575bbec5a3_desc":["youtube","organic_video","fl_regular"],"v_575bbec5a3_pin":["youtube","organic_video","fl_regular"],"v_50e1983d63_desc":["youtube","organic_video","fl_regular"],"v_50e1983d63_pin":["youtube","organic_video","fl_regular"],"v_58ce43a61d_desc":["youtube","organic_video","fl_regular"],"v_58ce43a61d_pin":["youtube","organic_video","fl_regular"],"v_463078c200_desc":["youtube","organic_video","fl_regular"],"v_463078c200_pin":["youtube","organic_video","fl_regular"],"v_c6fc50bbab_desc":["youtube","organic_video","fl_regular"],"v_c6fc50bbab_pin":["youtube","organic_video","fl_regular"],"v_1aa43fffe0_desc":["youtube","organic_video","fl_regular"],"v_1aa43fffe0_pin":["youtube","organic_video","fl_regular"],"meta_facebook_a":["facebook","paid_social","fl_meta_test"],"meta_facebook_b":["facebook","paid_social","fl_meta_test"],"meta_instagram_a":["instagram","paid_social","fl_meta_test"],"meta_instagram_b":["instagram","paid_social","fl_meta_test"],"yt_post":["youtube","organic_social","fl_launch"],"yt_profile":["youtube","organic_social","fl_launch"],"mail_open":["kit","email","fl_launch"],"x_post":["x","organic_social","fl_launch"],"ig_profile":["instagram","organic_social","fl_launch"],"wp_article":["wordpress","referral","fl_launch"]}));
  const video = value => catalog.has(value) || /^yt(?:1228|1230|1231|010[1-4])_(?:pin|desc|qr|email|article)$/.test(value || '') ? value : '';
  const survey = value => /^(?:yt_desc|yt_live|yt_channel|newsletter|x|threads|instagram|friend|other)$/.test(value || '') ? value : '';
  const campaign = query.getAll('src').length === 1 ? video(query.get('src')) : '';
  const simple = survey(query.get('src'));
  let id = campaign;
  if (page === 'confirm') {
    try { id = video(JSON.parse(sessionStorage.getItem('fl_apply') || '{}').ref); } catch (_) {}
  }
  window.labSource = Object.freeze({ video, survey, campaign });
  const encoded = id || simple;
  if (page === 'join' || page === 'confirm') {
    document.querySelectorAll('a[href="apply.html"]').forEach(a => {
      a.href = 'apply.html' + (encoded ? '?src=' + encoded : '');
    });
  }
  if (!['join','apply','confirm'].includes(page)) return;
  const mid = 'G-2F0RM27PMP';
  const loc = location.origin + location.pathname;
  const attrs = {page_id: page, page_path: location.pathname, page_location: loc, page_referrer: '', page_title: page};
  if (id) {
    const type = id.split('_')[1];
    const [src,medium,campaignName] = catalog.get(id) || (type === 'article' ? ['column','referral'] : type === 'email' ? ['kit','email'] : ['youtube','organic_video']);
    Object.assign(attrs, {video_source: id, campaign_content:id, campaign_source:src, campaign_medium:medium, campaign_name:campaignName || 'fl_live_2027'});
  }
  // Do not load the analytics library on token-bearing, test or unexpected URLs.
  const safe = new Set(['src', 'utm_source','utm_medium','utm_campaign','utm_content']);
  if (location.hash && !/^#(glance|gets|price|operator|faq|honest|diff)$/.test(location.hash)) return;
  // Strip advertising click IDs before the GA library is loaded. Never retain them.
  const clickKeys = ['fbclid','gclid','gbraid','wbraid','dclid','msclkid','ttclid','twclid','li_fat_id'];
  const hasClickId = clickKeys.some(k => query.has(k));
  clickKeys.forEach(k => query.delete(k));
  for (const [k,v] of query) {
    if (!safe.has(k) || query.getAll(k).length!==1 || !v ||
        v !== ({src:encoded,utm_content:id,utm_source:attrs.campaign_source,utm_medium:attrs.campaign_medium,utm_campaign:attrs.campaign_name})[k]) return;
  }
  if (hasClickId) {
    if (!id) return;
    const cleanQuery = new URLSearchParams();
    cleanQuery.set('src', id);
    if (page === 'join') {
      cleanQuery.set('utm_content', id);
      cleanQuery.set('utm_source', attrs.campaign_source);
      cleanQuery.set('utm_medium', attrs.campaign_medium);
      cleanQuery.set('utm_campaign', attrs.campaign_name);
    }
    try {
      history.replaceState(history.state, '', location.pathname + '?' + cleanQuery.toString() + location.hash);
      if (location.search !== '?' + cleanQuery.toString()) return;
    } catch (_) { return; }
  }
  window.dataLayer = window.dataLayer || [];
  function gtag(){window.dataLayer.push(arguments);}
  gtag('js',new Date());
  gtag('config',mid,{...attrs,send_page_view:false,allow_google_signals:false,allow_ad_personalization_signals:false});
  const track = (event, extra={}) => gtag('event',event,{...attrs,...extra});
  track('fl_page_attr');
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-event]');
    if (!a) return;
    const name = a.getAttribute('data-event');
    if (name!==({join:'join_cta_click',apply:'apply_submit',confirm:'stripe_click'})[page]) return;
    const pos=a.getAttribute('data-event-location');
    track(name,/^(header|hero|pricing|final)$/.test(pos) ? {location:pos} : {});
  },true);
  const tag=document.createElement('script');
  tag.async=true;
  tag.referrerPolicy='no-referrer';
  tag.src='https://www.googletagmanager.com/gtag/js?id='+mid;
  document.head.appendChild(tag);
})();
