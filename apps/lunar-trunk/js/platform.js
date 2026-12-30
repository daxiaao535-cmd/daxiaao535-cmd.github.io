(function (global) {
  'use strict';

  var STORAGE_KEY = 'lunar_trunk_itch_v1';

  var NHPlatform = {
    name: 'itchio',
    adsEnabled: false,

    init: async function () {},
    onWin: function () {},
    onLevelStart: function () {},

    loadState: async function () {
      try {
        var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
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

    vibrate: function () {},
    setKeepScreenOn: function () {},
    setCloseRetention: function () {},
    canRewardAuthor: function () { return false; },
    rewardAuthor: function (cb) { if (cb) cb(false); },

    savePoster: function (dataUrl, cb) {
      try {
        var a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'lunar-trunk-2027-card.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (cb) cb(true, 'Downloaded 3:4 souvenir card!');
      } catch (e) {
        if (cb) cb(false);
      }
    },

    sharePoster: function (dataUrl, title, levelName, cb) {
      if (cb) cb(false);
    },

    requestRewarded: function (placement, cb) {
      if (cb) cb(true);
    }
  };

  global.NHPlatform = NHPlatform;
}(window));
