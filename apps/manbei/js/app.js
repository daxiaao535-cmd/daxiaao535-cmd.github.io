(function (global) {
  'use strict';

  var Drinks = global.MBDrinks;
  var Audio = global.MBAudio;
  var Levels = global.MBLevels;
  var Renderer = global.MBRenderer;
  var Poster = global.MBPoster;
  var Platform = global.MBPlatform;

  // DOM 节点
  var canvas = document.getElementById('gameCanvas');
  var startupBanner = document.getElementById('startupBanner');
  var levelTitle = document.getElementById('levelTitle');
  var levelSub = document.getElementById('levelSub');
  var bookCount = document.getElementById('bookCount');
  var statMoves = document.getElementById('statMoves');
  var statDone = document.getElementById('statDone');
  var tabMain = document.getElementById('tabMain');
  var tabDaily = document.getElementById('tabDaily');
  var btnSound = document.getElementById('btnSound');
  var btnMenuBook = document.getElementById('btnMenuBook');
  var btnUndo = document.getElementById('btnUndo');
  var undoTag = document.getElementById('undoTag');
  var btnExtraCup = document.getElementById('btnExtraCup');
  var extraCupTxt = document.getElementById('extraCupTxt');
  var btnRestart = document.getElementById('btnRestart');
  var btnLevels = document.getElementById('btnLevels');

  var modalWin = document.getElementById('modalWin');
  var winBadge = document.getElementById('winBadge');
  var winTitle = document.getElementById('winTitle');
  var winSub = document.getElementById('winSub');
  var winTime = document.getElementById('winTime');
  var winMoves = document.getElementById('winMoves');
  var winUnlocked = document.getElementById('winUnlocked');
  var newDrinkBanner = document.getElementById('newDrinkBanner');
  var btnNextLevel = document.getElementById('btnNextLevel');
  var btnOpenPoster = document.getElementById('btnOpenPoster');
  var btnRewardAuthor = document.getElementById('btnRewardAuthor');

  var modalBook = document.getElementById('modalBook');
  var btnCloseBook = document.getElementById('btnCloseBook');
  var drinkGrid = document.getElementById('drinkGrid');
  var btnBookPoster = document.getElementById('btnBookPoster');

  var modalLevels = document.getElementById('modalLevels');
  var btnCloseLevels = document.getElementById('btnCloseLevels');
  var levelsGrid = document.getElementById('levelsGrid');

  var modalPoster = document.getElementById('modalPoster');
  var btnClosePoster = document.getElementById('btnClosePoster');
  var posterImg = document.getElementById('posterImg');
  var btnSavePoster = document.getElementById('btnSavePoster');
  var btnSharePoster = document.getElementById('btnSharePoster');
  var toastEl = document.getElementById('toast');

  var toastTimer = null;
  var renderer = Renderer.create(canvas);
  var rafId = 0;
  var lastFrameMs = 0;
  var currentPosterUrl = '';

  // 持久存档
  var saveData = {
    maxUnlockedLevel: 1,
    clearedLevels: {},
    dailyCleared: {},
    unlockedDrinks: {},
    totalCups: 0,
    soundOn: true
  };

  // 当前对局状态
  var game = {
    mode: 'main',
    level: 1,
    label: '第 1 关',
    mysteryMode: false,
    cups: [],
    hidden: [],
    baseCupCount: 0,
    extraCupUsed: false,
    selected: -1,
    moves: 0,
    undosLeft: 3,
    history: [],
    completedSet: {},
    newlyUnlockedDrinks: [],
    startTimeMs: 0,
    finished: false
  };

  var anim = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('is-hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.add('is-hidden');
    }, 2200);
  }

  function countKeys(obj) {
    return Object.keys(obj || {}).length;
  }

  function cloneStateSnapshot() {
    var cupsCopy = [];
    var hiddenCopy = [];
    var i;
    for (i = 0; i < game.cups.length; i += 1) {
      cupsCopy.push(game.cups[i].slice());
      hiddenCopy.push(game.hidden[i].slice());
    }
    return {
      cups: cupsCopy,
      hidden: hiddenCopy,
      completedSet: Object.assign({}, game.completedSet)
    };
  }

  function countCompletedCups() {
    var n = 0;
    var i;
    for (i = 0; i < game.cups.length; i += 1) {
      if (Levels.isCupComplete(game.cups[i])) n += 1;
    }
    return n;
  }

  function targetCupTotal() {
    var totalLayers = 0;
    var i;
    for (i = 0; i < game.cups.length; i += 1) {
      totalLayers += game.cups[i].length;
    }
    return Math.round(totalLayers / Levels.CAPACITY);
  }

  function updateHud() {
    var done = countCompletedCups();
    var total = targetCupTotal();
    levelTitle.textContent = '满杯特调铺 · ' + game.label;
    levelSub.textContent = game.mysteryMode
      ? '盲盒底层倒出上层自动揭晓 · 凑满 4 层即出杯'
      : '同色茶饮倒入同一杯，凑满 4 层即出杯';
    statMoves.textContent = String(game.moves);
    statDone.textContent = done + '/' + total;
    bookCount.textContent = countKeys(saveData.unlockedDrinks) + '/12';
    btnSound.textContent = saveData.soundOn ? '🔊' : '🔇';

    tabMain.classList.toggle('is-active', game.mode === 'main');
    tabDaily.classList.toggle('is-active', game.mode === 'daily');

    if (Platform && Platform.adsEnabled) {
      undoTag.textContent = game.undosLeft > 0 ? String(game.undosLeft) : '领3次';
      extraCupTxt.textContent = game.extraCupUsed ? '已加空杯' : '加一只空杯';
    } else {
      undoTag.textContent = game.undosLeft > 0 ? String(game.undosLeft) : '免费补';
      extraCupTxt.textContent = game.extraCupUsed ? '已加空杯' : '加一只空杯';
    }
    btnUndo.disabled = game.history.length === 0 || !!anim || game.finished;
    btnExtraCup.disabled = game.extraCupUsed || !!anim || game.finished;
  }

  function persistSave() {
    if (Platform && typeof Platform.saveState === 'function') {
      Platform.saveState(saveData);
    }
  }

  function startBoard(board) {
    anim = null;
    game.mode = board.mode;
    game.level = board.level;
    game.label = board.label;
    game.mysteryMode = !!board.mysteryMode;
    game.cups = board.cups.map(function (c) { return c.slice(); });
    game.hidden = board.hidden.map(function (h) { return h.slice(); });
    game.baseCupCount = game.cups.length;
    game.extraCupUsed = false;
    game.selected = -1;
    game.moves = 0;
    game.undosLeft = 3;
    game.history = [];
    game.completedSet = {};
    game.newlyUnlockedDrinks = [];
    game.startTimeMs = Date.now();
    game.finished = false;

    if (startupBanner) startupBanner.classList.add('is-hidden');
    if (Platform && typeof Platform.setCloseRetention === 'function') {
      Platform.setCloseRetention(true);
    }
    updateHud();
  }

  function loadMainLevel(lv) {
    var safeLv = Math.max(1, Math.min(Levels.TOTAL_LEVELS, lv || 1));
    startBoard(Levels.buildLevel(safeLv));
  }

  function loadDailyLevel() {
    startBoard(Levels.buildDaily());
  }

  function revealExposedTop(cupIndex) {
    var h = game.hidden[cupIndex];
    if (!h || !h.length) return;
    var topIdx = h.length - 1;
    if (h[topIdx]) {
      h[topIdx] = false;
      var pos = renderer.getCupCenter(cupIndex);
      renderer.spawnBurst(pos.x, pos.y + 30, '#FFE08A', 10);
    }
  }

  function handleCupTap(idx) {
    if (anim || game.finished || idx < 0 || idx >= game.cups.length) return;
    var clickedCup = game.cups[idx];

    if (game.selected === -1) {
      if (!clickedCup.length || Levels.isCupComplete(clickedCup)) {
        Audio.playInvalid();
        return;
      }
      game.selected = idx;
      Audio.playSelect();
      if (Platform && Platform.vibrate) Platform.vibrate('light');
      return;
    }

    if (game.selected === idx) {
      game.selected = -1;
      Audio.playCancel();
      return;
    }

    var srcIdx = game.selected;
    var srcCup = game.cups[srcIdx];
    var dstCup = game.cups[idx];

    if (!Levels.canPour(srcCup, dstCup)) {
      if (clickedCup.length && !Levels.isCupComplete(clickedCup)) {
        game.selected = idx;
        Audio.playSelect();
      } else {
        game.selected = -1;
        Audio.playInvalid();
        showToast('需倒入空杯或相同颜色的茶饮中');
      }
      return;
    }

    // 计算可连续倒入的同色层数（遇到盲盒隐藏层停止）
    var colorId = srcCup[srcCup.length - 1];
    var hiddenSrc = game.hidden[srcIdx];
    var run = 0;
    var k = srcCup.length - 1;
    while (k >= 0 && srcCup[k] === colorId && !(hiddenSrc && hiddenSrc[k])) {
      run += 1;
      k -= 1;
    }
    var space = Levels.CAPACITY - dstCup.length;
    var count = run < space ? run : space;
    if (count <= 0) {
      game.selected = -1;
      return;
    }

    game.history.push(cloneStateSnapshot());
    if (game.history.length > 40) game.history.shift();
    game.selected = -1;
    game.moves += 1;

    var srcBase = srcCup.slice();
    var dstBase = dstCup.slice();
    var srcAfter = srcCup.slice(0, srcCup.length - count);

    anim = {
      from: srcIdx,
      to: idx,
      colorId: colorId,
      count: count,
      srcBase: srcBase,
      dstBase: dstBase,
      srcAfter: srcAfter,
      phase: 'move',
      t: 0,
      pourProgress: 0
    };
    Audio.playPour(count);
    updateHud();
  }

  function finishPourAnimation() {
    var a = anim;
    anim = null;
    if (!a) return;

    var k;
    for (k = 0; k < a.count; k += 1) {
      game.cups[a.from].pop();
      game.hidden[a.from].pop();
      game.cups[a.to].push(a.colorId);
      game.hidden[a.to].push(false);
    }
    revealExposedTop(a.from);

    // 检查是否凑满一杯
    if (Levels.isCupComplete(game.cups[a.to]) && !game.completedSet[a.to]) {
      game.completedSet[a.to] = true;
      var drink = Drinks.getById(a.colorId);
      var pos = renderer.getCupCenter(a.to);
      renderer.spawnBurst(pos.x, pos.y, drink.c1, 22);
      Audio.playCupDone();
      if (Platform && Platform.vibrate) Platform.vibrate('medium');

      saveData.totalCups = (saveData.totalCups || 0) + 1;
      if (!saveData.unlockedDrinks[drink.key]) {
        saveData.unlockedDrinks[drink.key] = true;
        game.newlyUnlockedDrinks.push(drink.name);
        showToast('点亮招牌特调：「' + drink.name + '」');
      }
      persistSave();
    }

    updateHud();

    if (Levels.isAllSolved(game.cups)) {
      onLevelWin();
    }
  }

  function onLevelWin() {
    game.finished = true;
    Audio.playWin();
    if (Platform && Platform.vibrate) Platform.vibrate('medium');
    if (Platform && typeof Platform.setCloseRetention === 'function') {
      Platform.setCloseRetention(false);
    }

    var secs = Math.max(1, Math.round((Date.now() - game.startTimeMs) / 1000));
    if (game.mode === 'main') {
      saveData.clearedLevels[String(game.level)] = true;
      if (game.level >= saveData.maxUnlockedLevel && game.level < Levels.TOTAL_LEVELS) {
        saveData.maxUnlockedLevel = game.level + 1;
      }
      winBadge.textContent = '第 ' + game.level + ' 关 · 满杯大吉';
      winTitle.textContent = '本单全部出杯！';
      winSub.textContent = game.level < Levels.TOTAL_LEVELS
        ? '手感火热，继续挑战下一杯特调吧'
        : '恭喜通关全部 60 关！今日特调等你刷新纪录';
      btnNextLevel.textContent = game.level < Levels.TOTAL_LEVELS ? '进入第 ' + (game.level + 1) + ' 关' : '去玩今日特调';
    } else {
      saveData.dailyCleared[Levels.getTodayKey()] = true;
      winBadge.textContent = '今日特调达成';
      winTitle.textContent = '限定茶单完美出杯！';
      winSub.textContent = '明天还会上架全新随机配方，记得回来打卡';
      btnNextLevel.textContent = '回到主线第 ' + saveData.maxUnlockedLevel + ' 关';
    }
    persistSave();
    updateHud();

    winTime.textContent = secs + 's';
    winMoves.textContent = String(game.moves);
    winUnlocked.textContent = countKeys(saveData.unlockedDrinks) + '/12';

    if (game.newlyUnlockedDrinks.length > 0) {
      newDrinkBanner.textContent = '新解锁招牌茶饮：' + game.newlyUnlockedDrinks.join('、');
      newDrinkBanner.classList.remove('is-hidden');
    } else {
      newDrinkBanner.classList.add('is-hidden');
    }

    if (Platform && typeof Platform.canRewardAuthor === 'function' && Platform.canRewardAuthor()) {
      btnRewardAuthor.classList.remove('is-hidden');
    } else {
      btnRewardAuthor.classList.add('is-hidden');
    }

    modalWin.classList.remove('is-hidden');
  }

  function doUndo() {
    if (!game.history.length || anim || game.finished) return;
    if (game.undosLeft <= 0) {
      if (Platform && typeof Platform.requestRewarded === 'function') {
        Platform.requestRewarded('undo_refill', function (granted) {
          if (!granted) {
            showToast('未完成领取，无法补充撤回次数');
            return;
          }
          game.undosLeft += 3;
          showToast('已补充 3 次撤回！');
          applyUndoStep();
        });
        return;
      }
      game.undosLeft = 3;
    }
    applyUndoStep();
  }

  function applyUndoStep() {
    var snap = game.history.pop();
    if (!snap) return;
    game.cups = snap.cups;
    game.hidden = snap.hidden;
    game.completedSet = snap.completedSet;
    game.selected = -1;
    game.undosLeft = Math.max(0, game.undosLeft - 1);
    Audio.playCancel();
    updateHud();
  }

  function doExtraCup() {
    if (game.extraCupUsed || anim || game.finished) return;
    if (Platform && typeof Platform.requestRewarded === 'function') {
      Platform.requestRewarded('extra_cup', function (granted) {
        if (!granted) {
          showToast('未完成领取，暂未添加空杯');
          return;
        }
        grantExtraCup();
      });
      return;
    }
    grantExtraCup();
  }

  function grantExtraCup() {
    game.extraCupUsed = true;
    game.cups.push([]);
    game.hidden.push([]);
    Audio.playCupDone();
    showToast('已贴心为你加上一只备用空玻璃杯！');
    updateHud();
  }

  function openBookModal() {
    drinkGrid.textContent = '';
    var frag = document.createDocumentFragment();
    var i;
    for (i = 0; i < Drinks.LIST.length; i += 1) {
      var d = Drinks.LIST[i];
      var open = !!saveData.unlockedDrinks[d.key];
      var item = document.createElement('div');
      item.className = 'drink-item';
      var card = document.createElement('div');
      card.className = 'drink-card' + (open ? '' : ' is-locked');
      var head = document.createElement('div');
      head.className = 'drink-head';
      var dot = document.createElement('span');
      dot.className = 'drink-dot';
      dot.style.background = open ? ('linear-gradient(180deg,' + d.c1 + ',' + d.c2 + ')') : '#D8CBB8';
      var name = document.createElement('span');
      name.className = 'drink-name';
      name.textContent = open ? d.name : '未解锁特调 #' + (i + 1);
      head.appendChild(dot);
      head.appendChild(name);

      var note = document.createElement('p');
      note.className = 'drink-note';
      note.textContent = open ? d.note : '在游戏中凑满一杯对应茶饮即可点亮';

      card.appendChild(head);
      card.appendChild(note);
      item.appendChild(card);
      frag.appendChild(item);
    }
    drinkGrid.appendChild(frag);
    modalBook.classList.remove('is-hidden');
  }

  function openLevelsModal() {
    levelsGrid.textContent = '';
    var frag = document.createDocumentFragment();
    var lv;
    for (lv = 1; lv <= Levels.TOTAL_LEVELS; lv += 1) {
      var cell = document.createElement('div');
      cell.className = 'lv-cell';
      var btn = document.createElement('button');
      btn.type = 'button';
      var cleared = !!saveData.clearedLevels[String(lv)];
      var unlocked = lv <= saveData.maxUnlockedLevel;
      var current = game.mode === 'main' && game.level === lv;
      btn.className = 'lv-btn' + (current ? ' is-current' : (cleared ? ' is-cleared' : '')) + (unlocked ? '' : ' is-locked');
      btn.textContent = String(lv);
      btn.setAttribute('data-lv', String(lv));
      btn.disabled = !unlocked;
      cell.appendChild(btn);
      frag.appendChild(cell);
    }
    levelsGrid.appendChild(frag);
    modalLevels.classList.remove('is-hidden');
  }

  function openPosterModal() {
    currentPosterUrl = Poster.render({
      clearedCount: countKeys(saveData.clearedLevels),
      totalCups: saveData.totalCups || 0,
      unlockedCount: countKeys(saveData.unlockedDrinks),
      unlockedMap: saveData.unlockedDrinks,
      subtitle: '当前挑战：' + game.label + ' · 丝滑分色满杯出茶',
      dateText: Levels.getTodayKey() + ' · 满杯大吉'
    });
    posterImg.src = currentPosterUrl;
    modalPoster.classList.remove('is-hidden');
  }

  function tick(ts) {
    if (!lastFrameMs) lastFrameMs = ts;
    var dt = Math.min(0.05, (ts - lastFrameMs) / 1000);
    lastFrameMs = ts;

    if (anim) {
      if (anim.phase === 'move') {
        anim.t += dt / 0.14;
        if (anim.t >= 1) {
          anim.phase = 'pour';
          anim.t = 0;
          anim.pourProgress = 0;
        }
      } else if (anim.phase === 'pour') {
        anim.t += dt / (0.18 + anim.count * 0.06);
        anim.pourProgress = Math.min(1, anim.t);
        if (anim.t >= 1) {
          anim.phase = 'return';
          anim.t = 0;
        }
      } else if (anim.phase === 'return') {
        anim.t += dt / 0.13;
        if (anim.t >= 1) {
          finishPourAnimation();
        }
      }
    }

    renderer.render(game, anim, ts / 1000, dt);
    rafId = global.requestAnimationFrame(tick);
  }

  function bindEvents() {
    var lastTouchMs = 0;
    canvas.addEventListener('touchstart', function (e) {
      lastTouchMs = Date.now();
      if (!e.touches || !e.touches.length) return;
      e.preventDefault();
      var idx = renderer.hitTest(e.touches[0].clientX, e.touches[0].clientY);
      handleCupTap(idx);
    }, { passive: false });

    canvas.addEventListener('mousedown', function (e) {
      if (Date.now() - lastTouchMs < 500) return;
      var idx = renderer.hitTest(e.clientX, e.clientY);
      handleCupTap(idx);
    });

    global.addEventListener('resize', function () {
      renderer.resize();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (!rafId) {
        lastFrameMs = 0;
        rafId = global.requestAnimationFrame(tick);
      }
    });

    btnSound.addEventListener('click', function () {
      saveData.soundOn = !saveData.soundOn;
      Audio.setEnabled(saveData.soundOn);
      if (saveData.soundOn) Audio.playSelect();
      persistSave();
      updateHud();
    });

    tabMain.addEventListener('click', function () {
      if (game.mode === 'main') return;
      loadMainLevel(saveData.maxUnlockedLevel);
    });

    tabDaily.addEventListener('click', function () {
      if (game.mode === 'daily') return;
      loadDailyLevel();
    });

    btnUndo.addEventListener('click', doUndo);
    btnExtraCup.addEventListener('click', doExtraCup);
    btnRestart.addEventListener('click', function () {
      if (game.mode === 'main') loadMainLevel(game.level);
      else loadDailyLevel();
      showToast('已重置本关杯面');
    });

    btnMenuBook.addEventListener('click', openBookModal);
    btnCloseBook.addEventListener('click', function () { modalBook.classList.add('is-hidden'); });
    btnBookPoster.addEventListener('click', function () {
      modalBook.classList.add('is-hidden');
      openPosterModal();
    });

    btnLevels.addEventListener('click', openLevelsModal);
    btnCloseLevels.addEventListener('click', function () { modalLevels.classList.add('is-hidden'); });
    levelsGrid.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-lv]') : null;
      if (!btn || btn.disabled) return;
      var lv = Number(btn.getAttribute('data-lv')) || 1;
      modalLevels.classList.add('is-hidden');
      loadMainLevel(lv);
    });

    btnNextLevel.addEventListener('click', function () {
      modalWin.classList.add('is-hidden');
      if (game.mode === 'main' && game.level < Levels.TOTAL_LEVELS) {
        loadMainLevel(game.level + 1);
      } else if (game.mode === 'main') {
        loadDailyLevel();
      } else {
        loadMainLevel(saveData.maxUnlockedLevel);
      }
    });

    btnOpenPoster.addEventListener('click', function () {
      modalWin.classList.add('is-hidden');
      openPosterModal();
    });

    btnRewardAuthor.addEventListener('click', function () {
      if (Platform && typeof Platform.rewardAuthor === 'function') {
        Platform.rewardAuthor(function (ok) {
          if (ok) showToast('感谢客官请掌柜喝茶！');
        });
      }
    });

    btnClosePoster.addEventListener('click', function () {
      modalPoster.classList.add('is-hidden');
    });

    if (Platform && typeof Platform.bindPosterButtons === 'function') {
      Platform.bindPosterButtons(btnSavePoster, btnSharePoster, function () {
        return currentPosterUrl;
      }, showToast);
    }
  }

  async function boot() {
    renderer.resize();
    bindEvents();
    if (Platform && typeof Platform.init === 'function') {
      try { await Platform.init(); } catch (e) {}
    }
    if (Platform && typeof Platform.loadState === 'function') {
      try {
        var loaded = await Platform.loadState();
        if (loaded && typeof loaded === 'object') {
          saveData = Object.assign(saveData, loaded);
        }
      } catch (e2) {}
    }
    Audio.setEnabled(saveData.soundOn !== false);
    loadMainLevel(saveData.maxUnlockedLevel || 1);
    rafId = global.requestAnimationFrame(tick);
  }

  // 供自动化测试 / 录屏脚本读取与操控的纯净状态接口
  global.MBGame = {
    getState: function () {
      return {
        mode: game.mode,
        level: game.level,
        moves: game.moves,
        cups: game.cups.map(function (c) { return c.slice(); }),
        selected: game.selected,
        finished: game.finished,
        animating: !!anim
      };
    },
    tapCup: handleCupTap,
    loadLevel: loadMainLevel,
    openPoster: openPosterModal,
    openBook: openBookModal
  };

  boot();
}(window));
