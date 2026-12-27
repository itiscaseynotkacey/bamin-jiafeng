/* 八闽家风录 · 匿名游玩计数
 * 只向 Abacus 公共计数 API 发送 +1 请求，不发送姓名、进度、设备标识或 UID。
 * 本地 file://、localhost 与自动化浏览器不计数；?analytics=1 可强制启用做验证。
 */
(function () {
  'use strict';

  var BASE = 'https://abacus.jasoncameron.dev';
  var NAMESPACE = 'itiscaseynotkacey.github.io';
  var KEYS = {
    pageviews: 'baminjiafenglu-pageviews',
    players: 'baminjiafenglu-players',
    plays: 'baminjiafenglu-plays',
    endings: 'baminjiafenglu-family-endings'
  };
  var PLAYER_FLAG = 'bamin_jiafeng_player_counted_v1';
  var force = /[?&]analytics=1(?:&|$)/.test(window.location.search);
  var localHost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
  var enabled = force || (window.location.protocol !== 'file:' && !localHost && !navigator.webdriver);

  function url(kind, key) {
    return BASE + '/' + kind + '/' + encodeURIComponent(NAMESPACE) + '/' + encodeURIComponent(key) + '?t=' + Date.now();
  }

  function track(key) {
    if (!key) return Promise.resolve(null);
    return fetch(url('hit', key), {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    }).then(function (r) {
      return r.ok ? r.json() : null;
    }).catch(function () { return null; });
  }

  function read(key) {
    return fetch(url('get', key), {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    }).then(function (r) {
      if (r.status === 404) return 0;
      if (!r.ok) throw new Error('counter request failed: ' + r.status);
      return r.json();
    }).then(function (j) {
      return j && typeof j.value === 'number' ? j.value : 0;
    });
  }

  window.BaminAnalytics = { keys: KEYS, enabled: enabled, track: track, read: read };

  if (!enabled) return;

  // 页面打开：每次加载计一次，刷新也会增加。
  track(KEYS.pageviews);

  // 点“入堂寻风”：每点一次计一次游玩；同一浏览器只把“玩过的人”计一次。
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('#enterBtn') : null;
    if (!btn) return;
    track(KEYS.plays);
    var already = false;
    try { already = !!window.localStorage.getItem(PLAYER_FLAG); } catch (err) {}
    if (!already) {
      try { window.localStorage.setItem(PLAYER_FLAG, '1'); } catch (err) {}
      track(KEYS.players);
    }
  }, true);

  // 家族结局只计“走到结局”的次数，不记哪一户、谁玩了。
  window.addEventListener('bamin:family-ended', function () { track(KEYS.endings); });
})();
