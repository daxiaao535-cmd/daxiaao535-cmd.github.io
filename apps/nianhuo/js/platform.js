(function (global) {
  'use strict';

  var STORAGE_KEY = 'nianhuo_trunk_web_v1';

  var NHPlatform = {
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
        try {
          global.navigator.vibrate(level === 'medium' ? 24 : 12);
        } catch (e) {}
      }
    },

    setKeepScreenOn: function () {},
    setCloseRetention: function () {},
    canRewardAuthor: function () { return false; },
    rewardAuthor: function (cb) { if (cb) cb(false); },

    savePoster: function (dataUrl, cb) {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = '除夕后备箱-2027战绩海报.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (cb) cb(true, '高清 3:4 战绩海报已下载！');
      } catch (e) {
        if (cb) cb(false);
      }
    },

    sharePoster: function (dataUrl, rankTitle, levelName, cb) {
      NHPlatform.savePoster(dataUrl, cb);
    },

    requestRewarded: function (placement, cb) {
      if (cb) cb(true);
    }
  };

  global.NHPlatform = NHPlatform;
}(window));
