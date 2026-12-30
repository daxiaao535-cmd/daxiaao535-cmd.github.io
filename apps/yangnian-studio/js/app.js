(function (global) {
  'use strict';

  var Preset = global.YNPreset;
  var Renderer = global.YNRenderer;

  var STORAGE_KEY = 'yangnian_studio_v1';
  var clientVersion = 0;
  var currentPhotoObjectUrl = '';
  var toastTimer = null;

  var state = {
    mode: 'avatar',
    themeIdx: 0,
    theme: Preset.THEMES[0],
    name: '林',
    blessing: Preset.BLESSINGS[0],
    blessingIdx: 0,
    stamp: Preset.STAMPS[0],
    sign: '2027 除夕贺岁',
    photoImg: null
  };

  var canvas = document.getElementById('previewCanvas');
  var canvasFrame = document.getElementById('canvasFrame');
  var staticPlaceholder = document.getElementById('staticPlaceholder');
  var modeTabs = document.getElementById('modeTabs');
  var themeRow = document.getElementById('themeRow');
  var stampRow = document.getElementById('stampRow');
  var inputName = document.getElementById('inputName');
  var inputBlessing = document.getElementById('inputBlessing');
  var inputSign = document.getElementById('inputSign');
  var blessingBlock = document.getElementById('blessingBlock');
  var signBlock = document.getElementById('signBlock');
  var photoInput = document.getElementById('photoInput');
  var uploadLabel = document.getElementById('uploadLabel');
  var btnClearPhoto = document.getElementById('btnClearPhoto');
  var btnSaveAlbum = document.getElementById('btnSaveAlbum');
  var btnShareCard = document.getElementById('btnShareCard');
  var modalPreview = document.getElementById('modalPreview');
  var modalImg = document.getElementById('modalImg');
  var elToast = document.getElementById('toast');

  function getMiniTool() {
    return global.xhs && global.xhs.miniTool ? global.xhs.miniTool : null;
  }

  function parseClientVersion(launchOptions) {
    var env = launchOptions && launchOptions.miniToolEnv;
    var bv = Number(env && env.buildVersion) || 0;
    return Math.floor(bv / 1000);
  }

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.remove('is-hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      elToast.classList.add('is-hidden');
    }, 2300);
  }

  function vibrateLight() {
    var mt = getMiniTool();
    if (mt && clientVersion >= 9500 && typeof mt.vibrateShort === 'function') {
      try { mt.vibrateShort({ type: 'light' }).catch(function () {}); } catch (e) {}
    }
  }

  async function persistPrefs() {
    var mt = getMiniTool();
    if (!mt || clientVersion < 9460 || typeof mt.setStorage !== 'function') return;
    try {
      await mt.setStorage({
        key: STORAGE_KEY,
        data: JSON.stringify({
          mode: state.mode,
          themeIdx: state.themeIdx,
          name: state.name,
          blessing: state.blessing,
          stamp: state.stamp,
          sign: state.sign
        })
      });
    } catch (e) {}
  }

  function openFallbackModal(dataUrl) {
    if (modalImg) modalImg.src = dataUrl;
    if (modalPreview) modalPreview.classList.remove('is-hidden');
  }

  function redraw() {
    state.theme = Preset.THEMES[state.themeIdx] || Preset.THEMES[0];
    canvasFrame.className = 'canvas-frame mode-' + state.mode;
    Renderer.renderDesign(canvas, state);
    if (staticPlaceholder) staticPlaceholder.classList.add('is-hidden');

    // 根据模式自动显隐次要字段，界面更清爽
    if (state.mode === 'avatar') {
      blessingBlock.classList.add('is-hidden');
      signBlock.classList.add('is-hidden');
    } else {
      blessingBlock.classList.remove('is-hidden');
      signBlock.classList.remove('is-hidden');
    }
  }

  function buildThemePills() {
    themeRow.textContent = '';
    var frag = document.createDocumentFragment();
    var i, t, btn, dot, txt;
    for (i = 0; i < Preset.THEMES.length; i += 1) {
      t = Preset.THEMES[i];
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-pill touchable' + (i === state.themeIdx ? ' is-active' : '');
      btn.setAttribute('data-theme-idx', String(i));
      dot = document.createElement('span');
      dot.className = 'theme-dot';
      dot.style.background = t.swatch;
      txt = document.createElement('span');
      txt.textContent = t.name;
      btn.appendChild(dot);
      btn.appendChild(txt);
      frag.appendChild(btn);
    }
    themeRow.appendChild(frag);
  }

  function buildStampChips() {
    stampRow.textContent = '';
    var frag = document.createDocumentFragment();
    var i, st, btn;
    for (i = 0; i < Preset.STAMPS.length; i += 1) {
      st = Preset.STAMPS[i];
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'stamp-chip touchable' + (st === state.stamp ? ' is-active' : '');
      btn.setAttribute('data-stamp', st);
      btn.textContent = st;
      frag.appendChild(btn);
    }
    stampRow.appendChild(frag);
  }

  function updateModeTabsUI() {
    var tabs = modeTabs.querySelectorAll('.mode-tab');
    var i, tab, active;
    for (i = 0; i < tabs.length; i += 1) {
      tab = tabs[i];
      active = tab.getAttribute('data-mode') === state.mode;
      if (active) tab.classList.add('is-active');
      else tab.classList.remove('is-active');
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    }
  }

  async function initContainer() {
    var syncVer = parseClientVersion(global.xhs && global.xhs.launchOptions);
    if (syncVer > 0) {
      clientVersion = syncVer;
    } else {
      var mt = getMiniTool();
      if (mt && typeof mt.getLaunchOptions === 'function') {
        try {
          clientVersion = parseClientVersion(await mt.getLaunchOptions());
        } catch (e) {}
      }
    }

    var mt2 = getMiniTool();
    // 顶部胶囊避让
    if (mt2 && clientVersion >= 9490 && typeof mt2.getWindowInfo === 'function') {
      try {
        var info = await mt2.getWindowInfo();
        if (info) {
          var safeTop = (info.safeArea && typeof info.safeArea.top === 'number') ? info.safeArea.top : 0;
          var mb = info.menuButtons || {};
          var btnBottom = 0;
          if (mb.capsule && typeof mb.capsule.bottom === 'number' && mb.capsule.bottom > 0) {
            btnBottom = mb.capsule.bottom;
          } else {
            var ks = ['back', 'me', 'share'];
            var k, rc;
            for (k = 0; k < ks.length; k += 1) {
              rc = mb[ks[k]];
              if (rc && typeof rc.bottom === 'number' && rc.bottom > btnBottom) btnBottom = rc.bottom;
            }
          }
          var topPx = Math.max(safeTop, btnBottom);
          if (topPx > 0) {
            document.documentElement.style.setProperty('--content-top', (topPx + 6) + 'px');
          }
        }
      } catch (e2) {}
    }

    // 恢复上次定制偏好
    if (mt2 && clientVersion >= 9460 && typeof mt2.getStorage === 'function') {
      try {
        var res = await mt2.getStorage({ key: STORAGE_KEY });
        if (res && typeof res.data === 'string' && res.data) {
          var saved = JSON.parse(res.data);
          if (saved.mode && Preset.MODES[saved.mode]) state.mode = saved.mode;
          if (typeof saved.themeIdx === 'number' && Preset.THEMES[saved.themeIdx]) state.themeIdx = saved.themeIdx;
          if (typeof saved.name === 'string') { state.name = saved.name; inputName.value = saved.name; }
          if (typeof saved.blessing === 'string') { state.blessing = saved.blessing; inputBlessing.value = saved.blessing; }
          if (typeof saved.stamp === 'string') state.stamp = saved.stamp;
          if (typeof saved.sign === 'string') { state.sign = saved.sign; inputSign.value = saved.sign; }
          updateModeTabsUI();
          buildThemePills();
          buildStampChips();
          redraw();
        }
      } catch (e3) {}
    }
  }

  function bindEvents() {
    modeTabs.addEventListener('click', function (evt) {
      var btn = evt.target;
      while (btn && btn !== modeTabs && !btn.getAttribute('data-mode')) btn = btn.parentNode;
      if (!btn || btn === modeTabs) return;
      var m = btn.getAttribute('data-mode');
      if (m && Preset.MODES[m]) {
        state.mode = m;
        vibrateLight();
        updateModeTabsUI();
        redraw();
        persistPrefs();
      }
    });

    themeRow.addEventListener('click', function (evt) {
      var btn = evt.target;
      while (btn && btn !== themeRow && !btn.getAttribute('data-theme-idx')) btn = btn.parentNode;
      if (!btn || btn === themeRow) return;
      var idx = parseInt(btn.getAttribute('data-theme-idx'), 10);
      if (!isNaN(idx) && Preset.THEMES[idx]) {
        state.themeIdx = idx;
        vibrateLight();
        buildThemePills();
        redraw();
        persistPrefs();
      }
    });

    stampRow.addEventListener('click', function (evt) {
      var btn = evt.target;
      while (btn && btn !== stampRow && !btn.getAttribute('data-stamp')) btn = btn.parentNode;
      if (!btn || btn === stampRow) return;
      state.stamp = btn.getAttribute('data-stamp');
      vibrateLight();
      buildStampChips();
      redraw();
      persistPrefs();
    });

    inputName.addEventListener('input', function () {
      state.name = inputName.value;
      redraw();
      persistPrefs();
    });

    inputBlessing.addEventListener('input', function () {
      state.blessing = inputBlessing.value;
      redraw();
      persistPrefs();
    });

    inputSign.addEventListener('input', function () {
      state.sign = inputSign.value;
      redraw();
      persistPrefs();
    });

    document.getElementById('btnQuickName').addEventListener('click', function () {
      var idx = Math.floor(Math.random() * Preset.QUICK_NAMES.length);
      state.name = Preset.QUICK_NAMES[idx];
      inputName.value = state.name;
      vibrateLight();
      redraw();
      persistPrefs();
    });

    document.getElementById('btnNextBlessing').addEventListener('click', function () {
      state.blessingIdx = (state.blessingIdx + 1) % Preset.BLESSINGS.length;
      state.blessing = Preset.BLESSINGS[state.blessingIdx];
      inputBlessing.value = state.blessing;
      vibrateLight();
      redraw();
      persistPrefs();
    });

    document.getElementById('btnRandom').addEventListener('click', function () {
      state.themeIdx = Math.floor(Math.random() * Preset.THEMES.length);
      state.stamp = Preset.STAMPS[Math.floor(Math.random() * Preset.STAMPS.length)];
      state.blessingIdx = Math.floor(Math.random() * Preset.BLESSINGS.length);
      state.blessing = Preset.BLESSINGS[state.blessingIdx];
      inputBlessing.value = state.blessing;
      vibrateLight();
      buildThemePills();
      buildStampChips();
      redraw();
      persistPrefs();
      showToast('已随机搭配「' + state.theme.name + ' · ' + state.stamp + '」');
    });

    photoInput.addEventListener('change', function () {
      var files = photoInput.files;
      if (!files || !files[0]) return;
      if (currentPhotoObjectUrl && global.URL && global.URL.revokeObjectURL) {
        global.URL.revokeObjectURL(currentPhotoObjectUrl);
        currentPhotoObjectUrl = '';
      }
      var file = files[0];
      var img = new Image();
      img.onload = function () {
        state.photoImg = img;
        uploadLabel.textContent = '📷 更换照片';
        btnClearPhoto.classList.remove('is-hidden');
        redraw();
        showToast('已嵌入本人照片！');
      };
      img.onerror = function () {
        showToast('图片读取失败，请换一张清晰图片');
      };
      if (global.URL && global.URL.createObjectURL) {
        currentPhotoObjectUrl = global.URL.createObjectURL(file);
        img.src = currentPhotoObjectUrl;
      } else {
        var reader = new FileReader();
        reader.onload = function (e) { img.src = e.target.result; };
        reader.readAsDataURL(file);
      }
    });

    btnClearPhoto.addEventListener('click', function () {
      if (currentPhotoObjectUrl && global.URL && global.URL.revokeObjectURL) {
        global.URL.revokeObjectURL(currentPhotoObjectUrl);
        currentPhotoObjectUrl = '';
      }
      state.photoImg = null;
      photoInput.value = '';
      uploadLabel.textContent = '📷 嵌本人照片';
      btnClearPhoto.classList.add('is-hidden');
      redraw();
      showToast('已切回 2027 招财金羊形象');
    });

    // 关键合规：相册写入调用直接位于 click 用户手势回调内（通过 JS-MEDIA-001 静态检测）
    btnSaveAlbum.addEventListener('click', async function () {
      vibrateLight();
      var dataUrl = canvas.toDataURL('image/png');
      var mt = getMiniTool();
      if (!mt) {
        try {
          var dl = document.createElement('a');
          dl.href = dataUrl;
          dl.download = '2027羊年招财工坊-' + state.mode + '.png';
          document.body.appendChild(dl);
          dl.click();
          document.body.removeChild(dl);
          showToast('高清无水印原图已下载！手机端也可长按下方预览图保存');
        } catch (eDl) {}
        openFallbackModal(dataUrl);
        return;
      }
      var filePath = dataUrl;
      if (typeof mt.writeTempFile === 'function') {
        try {
          var tmp = await mt.writeTempFile({ data: dataUrl });
          if (tmp && tmp.filePath) filePath = tmp.filePath;
        } catch (e) {}
      }
      if (typeof mt.saveMediaToPhotosAlbum === 'function') {
        try {
          var mRes = await mt.saveMediaToPhotosAlbum({
            items: [{ type: 'image', filePath: filePath }]
          });
          if (mRes && mRes.results && mRes.results[0] && mRes.results[0].errCode === 0) {
            showToast('高清原图已保存到系统相册！');
            return;
          }
        } catch (e2) {}
      }
      if (typeof mt.saveImageToPhotosAlbum === 'function') {
        try {
          await mt.saveImageToPhotosAlbum({ filePath: filePath });
          showToast('高清原图已保存到系统相册！');
          return;
        } catch (e3) {}
      }
      openFallbackModal(dataUrl);
    });

    btnShareCard.addEventListener('click', async function () {
      vibrateLight();
      var dataUrl = canvas.toDataURL('image/png');
      var mt = getMiniTool();
      if (!mt) {
        openFallbackModal(dataUrl);
        return;
      }
      var filePath = dataUrl;
      if (typeof mt.writeTempFile === 'function') {
        try {
          var tmp = await mt.writeTempFile({ data: dataUrl });
          if (tmp && tmp.filePath) filePath = tmp.filePath;
        } catch (e) {}
      }
      if (clientVersion >= 9530 && typeof mt.share === 'function') {
        try {
          await mt.share({ type: 'image', image_resource: filePath });
          showToast('已拉起高清图分享');
          return;
        } catch (e2) {}
      }
      if (typeof mt.postNote === 'function') {
        try {
          await mt.postNote({
            title: '我的2027丁未羊年专属开运图',
            content: '刚定制了一张2027羊年招财头像/拜年海报，新的一年喜气羊羊、顺遂发财！',
            pageType: 'photo_publish',
            mediaInfo: { image_resources: [{ url: filePath }] }
          });
          showToast('已带入高清图进入发布页');
          return;
        } catch (e3) {}
      }
      openFallbackModal(dataUrl);
    });

    document.getElementById('btnCloseModal').addEventListener('click', function () {
      modalPreview.classList.add('is-hidden');
    });
  }

  buildThemePills();
  buildStampChips();
  updateModeTabsUI();
  bindEvents();
  redraw();
  initContainer();

  global.YNStudio = {
    getState: function () {
      return {
        mode: state.mode,
        width: canvas.width,
        height: canvas.height,
        theme: state.theme.id,
        name: state.name,
        stamp: state.stamp
      };
    }
  };
}(window));
