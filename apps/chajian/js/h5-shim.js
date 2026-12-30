(function (root) {
  'use strict';

  function create() {
    const mainCanvas = document.getElementById('stage') || document.createElement('canvas');
    let mainCanvasUsed = false;

    const touchStartListeners = [];
    const touchEndListeners = [];
    const touchCancelListeners = [];
    const hideListeners = [];
    const showListeners = [];
    const resizeListeners = [];

    let lastTouchTime = 0;
    let mouseDown = false;

    function fire(list, arg) {
      for (let i = 0; i < list.length; i++) {
        try { list[i](arg); } catch (e) {}
      }
    }

    function pointFromMouse(e) {
      const rect = mainCanvas.getBoundingClientRect();
      return { clientX: e.clientX - rect.left, clientY: e.clientY - rect.top };
    }

    function pointsFromTouch(touchList) {
      const rect = mainCanvas.getBoundingClientRect();
      const out = [];
      if (!touchList) return out;
      for (let i = 0; i < touchList.length; i++) {
        out.push({ clientX: touchList[i].clientX - rect.left, clientY: touchList[i].clientY - rect.top });
      }
      return out;
    }

    mainCanvas.addEventListener('touchstart', function (e) {
      lastTouchTime = Date.now();
      e.preventDefault();
      const pts = pointsFromTouch(e.touches);
      const changed = pointsFromTouch(e.changedTouches);
      fire(touchStartListeners, { touches: pts, changedTouches: changed });
    }, { passive: false });

    mainCanvas.addEventListener('touchend', function (e) {
      lastTouchTime = Date.now();
      e.preventDefault();
      const pts = pointsFromTouch(e.touches);
      const changed = pointsFromTouch(e.changedTouches);
      fire(touchEndListeners, { touches: pts, changedTouches: changed });
    }, { passive: false });

    mainCanvas.addEventListener('touchcancel', function (e) {
      lastTouchTime = Date.now();
      fire(touchCancelListeners, e);
    }, { passive: true });

    mainCanvas.addEventListener('mousedown', function (e) {
      if (Date.now() - lastTouchTime < 600) return;
      mouseDown = true;
      const pt = pointFromMouse(e);
      fire(touchStartListeners, { touches: [pt], changedTouches: [pt] });
    });

    window.addEventListener('mouseup', function (e) {
      if (!mouseDown) return;
      mouseDown = false;
      if (Date.now() - lastTouchTime < 600) return;
      const pt = pointFromMouse(e);
      fire(touchEndListeners, { touches: [], changedTouches: [pt] });
    });

    window.addEventListener('blur', function () {
      if (mouseDown) {
        mouseDown = false;
        fire(touchCancelListeners, {});
      }
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) fire(hideListeners, {});
      else fire(showListeners, { query: parseQuery() });
    });

    window.addEventListener('resize', function () {
      fire(resizeListeners, {});
    });

    if (root.tap) {
      try { if (typeof root.tap.onHide === 'function') root.tap.onHide(function () { fire(hideListeners, {}); }); } catch (e) {}
      try { if (typeof root.tap.onShow === 'function') root.tap.onShow(function (res) { fire(showListeners, res || { query: parseQuery() }); }); } catch (e) {}
    }

    function parseQuery() {
      const q = {};
      try {
        const params = new URLSearchParams(window.location.search || '');
        params.forEach(function (v, k) { q[k] = v; });
      } catch (e) {}
      return q;
    }

    // Toast overlay
    let toastTimer = null;
    function showToast(opts) {
      const msg = (opts && opts.title) ? String(opts.title) : '';
      if (!msg) return;
      if (root.tap && typeof root.tap.showToast === 'function') {
        try { root.tap.showToast({ title: msg, icon: 'none', duration: (opts && opts.duration) || 1800 }); return; } catch (e) {}
      }
      const el = document.getElementById('cj-toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { el.classList.remove('show'); }, (opts && opts.duration) || 1800);
    }

    // Confirm modal overlay
    function showModal(opts) {
      const title = (opts && opts.title) || '茶间三消';
      const content = (opts && opts.content) || '';
      const mask = document.getElementById('cj-modal-mask');
      const titleEl = document.getElementById('cj-modal-title');
      const bodyEl = document.getElementById('cj-modal-body');
      const okBtn = document.getElementById('cj-modal-ok');
      const cancelBtn = document.getElementById('cj-modal-cancel');
      if (!mask || !okBtn || !cancelBtn) {
        const ok = window.confirm(content);
        if (opts && typeof opts.success === 'function') opts.success({ confirm: ok, cancel: !ok });
        return;
      }
      titleEl.textContent = title;
      bodyEl.textContent = content;
      mask.classList.add('show');
      function close(confirmVal) {
        mask.classList.remove('show');
        okBtn.onclick = null;
        cancelBtn.onclick = null;
        if (opts && typeof opts.success === 'function') opts.success({ confirm: confirmVal, cancel: !confirmVal });
      }
      okBtn.onclick = function () { close(true); };
      cancelBtn.onclick = function () { close(false); };
    }

    function getWindowInfo() {
      const w = window.innerWidth || document.documentElement.clientWidth || 390;
      const h = window.innerHeight || document.documentElement.clientHeight || 844;
      const dpr = window.devicePixelRatio || 1;
      let safeArea = { top: 0, bottom: h, left: 0, right: w, width: w, height: h };
      if (root.tap && typeof root.tap.getSystemInfoSync === 'function') {
        try {
          const info = root.tap.getSystemInfoSync();
          if (info && info.safeArea) {
            safeArea = {
              top: Number(info.safeArea.top) || 0,
              bottom: Number(info.safeArea.bottom) || h,
              left: Number(info.safeArea.left) || 0,
              right: Number(info.safeArea.right) || w
            };
          }
        } catch (e) {}
      }
      return { windowWidth: w, windowHeight: h, pixelRatio: dpr, safeArea: safeArea };
    }

    function createInnerAudioContext() {
      const audio = new Audio();
      audio.preload = 'auto';
      const ctx = {
        _errCb: null,
        get src() { return audio.src; },
        set src(v) { audio.src = v; },
        get loop() { return audio.loop; },
        set loop(v) { audio.loop = !!v; },
        get volume() { return audio.volume; },
        set volume(v) { audio.volume = Math.max(0, Math.min(1, Number(v) || 0)); },
        play: function () {
          try {
            const p = audio.play();
            if (p && typeof p.catch === 'function') p.catch(function () {});
          } catch (e) {}
        },
        pause: function () {
          try { audio.pause(); } catch (e) {}
        },
        stop: function () {
          try { audio.pause(); audio.currentTime = 0; } catch (e) {}
        },
        onError: function (cb) {
          ctx._errCb = cb;
          audio.onerror = function (err) { if (typeof cb === 'function') cb(err); };
        }
      };
      return ctx;
    }

    const memStore = {};
    function getStorageSync(k) {
      try {
        const v = window.localStorage.getItem(k);
        return v === null ? '' : v;
      } catch (e) {
        return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : '';
      }
    }
    function setStorageSync(k, v) {
      const str = String(v);
      try { window.localStorage.setItem(k, str); } catch (e) { memStore[k] = str; }
    }

    return {
      createCanvas: function () {
        if (!mainCanvasUsed) {
          mainCanvasUsed = true;
          return mainCanvas;
        }
        return document.createElement('canvas');
      },
      createImage: function () { return new Image(); },
      createInnerAudioContext: createInnerAudioContext,
      getStorageSync: getStorageSync,
      setStorageSync: setStorageSync,
      getWindowInfo: getWindowInfo,
      getSystemInfoSync: getWindowInfo,
      getMenuButtonBoundingClientRect: function () { return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }; },
      getLaunchOptionsSync: function () { return { query: parseQuery() }; },
      onTouchStart: function (cb) { touchStartListeners.push(cb); },
      onTouchEnd: function (cb) { touchEndListeners.push(cb); },
      onTouchCancel: function (cb) { touchCancelListeners.push(cb); },
      onHide: function (cb) { hideListeners.push(cb); },
      onShow: function (cb) { showListeners.push(cb); },
      onWindowResize: function (cb) { resizeListeners.push(cb); },
      showToast: showToast,
      showModal: showModal,
      vibrateShort: function () {
        try {
          if (root.tap && typeof root.tap.vibrateShort === 'function') { root.tap.vibrateShort({ type: 'light' }); return; }
          if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(15);
        } catch (e) {}
      },
      setClipboardData: function (opts) {
        const text = (opts && opts.data) ? String(opts.data) : '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            if (opts && opts.success) opts.success();
          }).catch(function () {
            if (opts && opts.fail) opts.fail();
          });
        } else if (opts && opts.fail) {
          opts.fail();
        }
      },
      getClipboardData: function (opts) {
        if (navigator.clipboard && navigator.clipboard.readText) {
          navigator.clipboard.readText().then(function (data) {
            if (opts && opts.success) opts.success({ data: data });
          }).catch(function () {
            if (opts && opts.fail) opts.fail();
          });
        } else if (opts && opts.fail) {
          opts.fail();
        }
      },
      shareAppMessage: function () {
        if (root.tap && typeof root.tap.shareAppMessage === 'function') {
          try { root.tap.shareAppMessage({ title: '茶间三消 · 一桌好物，三张成组' }); return; } catch (e) {}
        }
        showToast({ title: '已邀请好友，欢迎在 TapTap 分享给伙伴' });
      }
    };
  }

  root.TeaH5Adapter = { create: create };
})(typeof globalThis !== 'undefined' ? globalThis : window);
