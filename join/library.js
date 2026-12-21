// Only the requested video receives a short-lived playback URL.
(function () {
  var root = document.getElementById('fl-replays');
  var C = window.FL_JOIN;
  if (!root || !C || !C.WORKER_URL) return;
  var token;
  try { token = localStorage.getItem('fl_member'); } catch (_) {}
  if (!token) return;
  function message(text) { root.textContent = text; }
  function button(parent, text, action) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = text;
    b.style.cssText = 'font:inherit;color:#124c80;padding:12px;margin:4px;cursor:pointer;background:white;border:1px solid #b3c5d6;border-radius:8px';
    b.addEventListener('click', action);
    parent.appendChild(b);
  }
  var selected = 0;
  function list(data) {
    if (data.plan !== 'paid' || !data.member || !data.videos || !data.videos.length) return;
    root.replaceChildren();
    var player = document.createElement('div');
    root.appendChild(player);
    data.videos.forEach(function (video) {
      button(root, video.title, function () {
        var request = ++selected;
        player.textContent = '再生を準備しています。';
        C.request('play', {token:token, id:video.id}).then(function (d) {
          if (selected !== request) return;
          if (!d.playback || !/^[a-zA-Z0-9]{12,128}$/.test(d.playbackId)) throw Error();
          var url = new URL('https://player.mux.com/' + d.playbackId);
          ['playback','thumbnail','storyboard'].forEach(function (k) {
            if (d[k]) url.searchParams.set(k + '-token', d[k]);
          });
          var frame = document.createElement('iframe');
          frame.title = video.title;
          frame.allow = 'fullscreen; picture-in-picture';
          frame.referrerPolicy = 'no-referrer';
          frame.style.cssText = 'width:100%;aspect-ratio:16/9;border:0';
          frame.src = url.href;
          player.replaceChildren(frame);
          (d.chapters || []).forEach(function (chapter) {
            button(player, chapter.title, function () {
              url.searchParams.set('start-time', chapter.sec);
              frame.src = url.href;
            });
          });
        }).catch(function () {
          if (selected === request) player.textContent = '動画を開けませんでした。ログインと契約状況をご確認ください。';
        });
      });
    });
  }
  C.request('me', {token:token}).then(list).catch(function () {
    message('動画一覧を取得できませんでした。時間をおいて再度お試しください。');
  });
})();
