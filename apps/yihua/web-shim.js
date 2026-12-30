(function () {
  'use strict';
  if (window.xhs) return;
  window.xhs = {
    launchOptions: { miniToolEnv: { buildVersion: 9550000 } },
    miniTool: {
      getLaunchOptions: function () {
        return Promise.resolve({ miniToolEnv: { buildVersion: 9550000 } });
      },
      getStorage: function (opts) {
        try {
          var v = window.localStorage.getItem('yihua_web_' + opts.key);
          return Promise.resolve({ data: v === null ? '' : v, errMsg: 'getStorage:ok' });
        } catch (e) {
          return Promise.resolve({ data: '', errMsg: 'getStorage:fail' });
        }
      },
      setStorage: function (opts) {
        try {
          window.localStorage.setItem('yihua_web_' + opts.key, String(opts.data));
          return Promise.resolve({ errMsg: 'setStorage:ok' });
        } catch (e) {
          return Promise.resolve({ errMsg: 'setStorage:fail' });
        }
      }
    }
  };
}());
