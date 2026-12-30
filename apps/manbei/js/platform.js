(function (global) {
  'use strict';

  var STORAGE_KEY = 'manbei_teashop_web_v1';

  var MBPlatform = {
    name: 'web',
    adsEnabled: false,

    init: async function () {},

    loadState: async function () {
      try {
        var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },

    saveState: async function (data) {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
          return true;
        }
      } catch (e) {}
      return false;
    },

    vibrate: function (level) {
      if (global.navigator && typeof global.navigator.vibrate === 'function') {
        try { global.navigator.vibrate(level === 'medium' ? 22 : 12); } catch (e) {}
      }
    },

    setCloseRetention: function () {},
    canRewardAuthor: function () { return false; },
    rewardAuthor: function (cb) { if (cb) cb(false); },

    requestRewarded: function (placement, cb) {
      if (cb) cb(true);
    },

    bindPosterButtons: function (btnSave, btnShare, getPosterDataUrl, showToast) {
      if (btnShare) btnShare.classList.add('is-hidden');
      if (btnSave) {
        btnSave.textContent = '下载 3:4 高清茶单 PNG';
        btnSave.addEventListener('click', function () {
          var dataUrl = getPosterDataUrl();
          if (!dataUrl) return;
          try {
            var a = document.createElement('a');
            a.href = dataUrl;
            a.download = '满杯特调铺-茶单战报.png';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            showToast('3:4 高清茶单战报已开始下载！');
          } catch (e) {
            showToast('请右键或长按上方图片保存');
          }
        });
      }
    }
  };

  global.MBPlatform = MBPlatform;
}(window));
