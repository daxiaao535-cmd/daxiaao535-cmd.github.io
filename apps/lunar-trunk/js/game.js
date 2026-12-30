(function (global) {
  'use strict';

  var Levels = global.NHLevels;
  var Art = global.NHArt;
  var Audio = global.NHAudio;
  var Poster = global.NHPoster;
  var Platform = global.NHPlatform;

  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas ? canvas.getContext('2d') : null;
  var stageWrap = document.getElementById('stageWrap');
  var startupFallback = document.getElementById('startupFallback');
  var startupStatus = document.getElementById('startupStatus');

  // UI DOM
  var elLevelLabel = document.getElementById('levelLabel');
  var elCoinCount = document.getElementById('coinCount');
  var elSoundBtn = document.getElementById('btnSound');
  var elSoundGlyph = document.getElementById('soundGlyph');
  var elTrunkQuote = document.getElementById('trunkQuote');
  var elFillPercent = document.getElementById('fillPercent');
  var elProgressFill = document.getElementById('progressFill');
  var elDailyQuick = document.getElementById('btnDailyQuick');
  var elHintBtnText = document.getElementById('hintBtnText');
  var elToast = document.getElementById('toast');

  // Modals
  var modalWin = document.getElementById('modalWin');
  var elWinTitle = document.getElementById('winTitle');
  var elWinSubtitle = document.getElementById('winSubtitle');
  var elPosterImg = document.getElementById('posterImg');
  var elStatTime = document.getElementById('statTime');
  var elStatMoves = document.getElementById('statMoves');
  var elStatReward = document.getElementById('statReward');
  var btnTripleCoins = document.getElementById('btnTripleCoins');
  var btnNextLevel = document.getElementById('btnNextLevel');
  var btnRewardAuthor = document.getElementById('btnRewardAuthor');

  var modalLevels = document.getElementById('modalLevels');
  var elLevelList = document.getElementById('levelList');
  var elDailyBannerTitle = document.getElementById('dailyBannerTitle');
  var elDailyBannerStatus = document.getElementById('dailyBannerStatus');

  var modalSkins = document.getElementById('modalSkins');
  var elSkinList = document.getElementById('skinList');

  var modalPosterFallback = document.getElementById('modalPosterFallback');
  var elPosterFallbackImg = document.getElementById('posterFallbackImg');

  var progress = {
    coins: 0,
    cleared: {},
    dailyCleared: {},
    unlockedSkins: { crimson: true },
    skinId: 'crimson',
    muted: false,
    lastLevelIdx: 0
  };

  var currentLevel = null;
  var pieces = [];
  var blockedMap = {};
  var undoStack = [];
  var selectedId = null;
  var dragging = null;
  var hoverGrid = null;
  var moves = 0;
  var startMs = 0;
  var levelWon = false;
  var lastRewardEarned = 0;
  var tripleClaimed = false;
  var lastPosterDataUrl = '';
  var hasInteracted = false;
  var toastTimer = null;

  // 动画状态
  var particles = [];
  var trunkAnim = { shakeX: 0, shakeY: 0, shakeUntil: 0 };
  var layout = {
    width: 360,
    height: 540,
    dpr: 1,
    gridX: 40,
    gridY: 20,
    cellSize: 56,
    trayY: 320,
    trayH: 200,
    traySlots: []
  };

  var rafId = 0;
  var isPageHidden = false;

  function showToast(msg) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.remove('is-hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      elToast.classList.add('is-hidden');
    }, 2200);
  }

  function getActiveSkin() {
    var i;
    for (i = 0; i < Levels.SKINS.length; i += 1) {
      if (Levels.SKINS[i].id === progress.skinId) {
        return Levels.SKINS[i];
      }
    }
    return Levels.SKINS[0];
  }

  function saveProgress() {
    if (Platform && typeof Platform.saveState === 'function') {
      Platform.saveState(progress);
    }
  }

  function updateAppViewportHeight() {
    var h = global.innerHeight || document.documentElement.clientHeight || 0;
    if (h > 0) {
      document.documentElement.style.setProperty('--app-height', h + 'px');
    }
  }

  function computeLayout() {
    if (!stageWrap || !canvas || !currentLevel) return;
    var rect = stageWrap.getBoundingClientRect();
    var w = Math.max(260, Math.floor(rect.width || global.innerWidth || 360));
    var h = Math.max(320, Math.floor(rect.height || 500));
    var dpr = Math.min(global.devicePixelRatio || 1, 2);

    layout.width = w;
    layout.height = h;
    layout.dpr = dpr;

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';

    // 上部 ~58% 放汽车后备箱，下部 ~42% 放待装年货托盘
    var trunkAreaTop = 10;
    var trunkAreaH = Math.floor(h * 0.56);
    var padX = 56;
    var padY = 66;
    var maxCellW = Math.floor((w - padX) / currentLevel.cols);
    var maxCellH = Math.floor((trunkAreaH - padY) / currentLevel.rows);
    var cs = Math.max(30, Math.min(64, maxCellW, maxCellH));

    var gw = currentLevel.cols * cs;
    var gh = currentLevel.rows * cs;
    layout.cellSize = cs;
    layout.gridX = Math.floor((w - gw) * 0.5);
    layout.gridY = Math.floor(trunkAreaTop + Math.max(26, (trunkAreaH - gh) * 0.5));

    var trunkBottom = layout.gridY + gh + Math.max(30, cs * 0.55);
    layout.trayY = Math.min(h - 110, trunkBottom + 10);
    layout.trayH = Math.max(104, h - layout.trayY - 6);

    computeTraySlots();
  }

  function computeTraySlots() {
    var unplaced = [];
    var i;
    for (i = 0; i < pieces.length; i += 1) {
      if (!pieces[i].placed) {
        unplaced.push(pieces[i]);
      }
    }
    var count = unplaced.length;
    layout.traySlots = [];
    if (count === 0) return;

    var rowsCount = count <= 4 ? 1 : 2;
    var topRowCount = rowsCount === 1 ? count : Math.ceil(count / 2);
    var botRowCount = count - topRowCount;
    var marginX = 12;
    var innerW = layout.width - marginX * 2;
    var tutPad = (!hasInteracted && currentLevel && currentLevel.id === 'lv1') ? 22 : 4;
    var rowH = (layout.trayH - tutPad) / rowsCount;

    for (i = 0; i < count; i += 1) {
      var p = unplaced[i];
      var rowIdx = rowsCount === 1 ? 0 : (i < topRowCount ? 0 : 1);
      var colIdx = rowIdx === 0 ? i : (i - topRowCount);
      var colsInRow = rowIdx === 0 ? topRowCount : botRowCount;
      var slotW = innerW / Math.max(1, colsInRow);
      var slotX = marginX + colIdx * slotW;
      var slotY = layout.trayY + tutPad + rowIdx * rowH;

      var b = Levels.getBounds(p.cells);
      var maxMiniW = (slotW - 14) / b.cols;
      var maxMiniH = (rowH - 14) / b.rows;
      var miniCell = Math.max(18, Math.min(34, layout.cellSize * 0.62, maxMiniW, maxMiniH));
      var drawW = b.cols * miniCell;
      var drawH = b.rows * miniCell;
      var drawX = slotX + (slotW - drawW) * 0.5;
      var drawY = slotY + (rowH - drawH) * 0.5;

      layout.traySlots.push({
        piece: p,
        x: slotX,
        y: slotY,
        w: slotW,
        h: rowH,
        cx: slotX + slotW * 0.5,
        cy: slotY + rowH * 0.5,
        drawX: drawX,
        drawY: drawY,
        miniCell: miniCell
      });
    }
  }

  function loadLevel(levelObj) {
    currentLevel = levelObj;
    blockedMap = {};
    var i;
    for (i = 0; i < levelObj.blocked.length; i += 1) {
      blockedMap[levelObj.blocked[i][0] + ',' + levelObj.blocked[i][1]] = true;
    }

    pieces = [];
    for (i = 0; i < levelObj.pieces.length; i += 1) {
      var def = levelObj.pieces[i];
      pieces.push({
        id: def.id,
        itemKey: def.itemKey,
        item: def.item,
        solCells: def.solCells,
        solR: def.solR,
        solC: def.solC,
        cells: def.startCells.slice(),
        placed: false,
        gridR: 0,
        gridC: 0,
        popScale: 1,
        popVel: 0
      });
    }

    undoStack = [];
    selectedId = null;
    dragging = null;
    hoverGrid = null;
    moves = 0;
    startMs = Date.now();
    levelWon = false;
    tripleClaimed = false;
    particles = [];

    if (elLevelLabel) elLevelLabel.textContent = levelObj.name;
    if (elTrunkQuote) elTrunkQuote.textContent = levelObj.momQuote;
    if (elDailyQuick) {
      if (levelObj.isDaily) elDailyQuick.classList.add('is-active');
      else elDailyQuick.classList.remove('is-active');
    }

    if (Platform && typeof Platform.onLevelStart === 'function') { Platform.onLevelStart(); }
    if (Platform && typeof Platform.setKeepScreenOn === 'function') {
      Platform.setKeepScreenOn(true);
    }

    computeLayout();
    updateHudProgress();
  }

  function buildOccupiedMap(excludeId) {
    var occ = {};
    var i, j, p, r, c;
    for (i = 0; i < pieces.length; i += 1) {
      p = pieces[i];
      if (!p.placed || p.id === excludeId) continue;
      for (j = 0; j < p.cells.length; j += 1) {
        r = p.gridR + p.cells[j][0];
        c = p.gridC + p.cells[j][1];
        occ[r + ',' + c] = p.id;
      }
    }
    return occ;
  }

  function canPlaceAt(cells, gridR, gridC, excludeId) {
    var occ = buildOccupiedMap(excludeId);
    var i, r, c, key;
    for (i = 0; i < cells.length; i += 1) {
      r = gridR + cells[i][0];
      c = gridC + cells[i][1];
      if (r < 0 || r >= currentLevel.rows || c < 0 || c >= currentLevel.cols) {
        return false;
      }
      key = r + ',' + c;
      if (blockedMap[key] || occ[key]) {
        return false;
      }
    }
    return true;
  }

  function getFilledCellCount() {
    var count = 0;
    var i;
    for (i = 0; i < pieces.length; i += 1) {
      if (pieces[i].placed) count += pieces[i].cells.length;
    }
    return count;
  }

  function updateHudProgress() {
    var filled = getFilledCellCount();
    var total = currentLevel ? currentLevel.totalCells : 1;
    var pct = Math.round((filled / total) * 100);
    if (elFillPercent) elFillPercent.textContent = pct + '%';
    if (elProgressFill) elProgressFill.style.width = pct + '%';
    if (elCoinCount) elCoinCount.textContent = String(progress.coins);
    if (elSoundBtn && elSoundGlyph) {
      if (progress.muted) {
        elSoundBtn.classList.add('is-muted');
        elSoundGlyph.textContent = '✕';
      } else {
        elSoundBtn.classList.remove('is-muted');
        elSoundGlyph.textContent = '♪';
      }
    }
    if (elHintBtnText && Platform) {
      elHintBtnText.textContent = Platform.adsEnabled ? 'Ad Hint' : 'Hint';
    }
  }

  function pushUndo() {
    var snap = [];
    var i, p;
    for (i = 0; i < pieces.length; i += 1) {
      p = pieces[i];
      snap.push({
        id: p.id,
        placed: p.placed,
        gridR: p.gridR,
        gridC: p.gridC,
        cells: p.cells.slice()
      });
    }
    undoStack.push(snap);
    if (undoStack.length > 30) undoStack.shift();
  }

  function doUndo() {
    if (levelWon || undoStack.length === 0) {
      showToast('Nothing to undo yet');
      return;
    }
    var snap = undoStack.pop();
    var map = {};
    var i;
    for (i = 0; i < snap.length; i += 1) {
      map[snap[i].id] = snap[i];
    }
    for (i = 0; i < pieces.length; i += 1) {
      var s = map[pieces[i].id];
      if (s) {
        pieces[i].placed = s.placed;
        pieces[i].gridR = s.gridR;
        pieces[i].gridC = s.gridC;
        pieces[i].cells = s.cells.slice();
      }
    }
    Audio.remove();
    computeTraySlots();
    updateHudProgress();
  }

  function spawnSnapParticles(cells, gridR, gridC, burstBig) {
    var colors = ['#FFD54F', '#FF6E4A', '#FFF6D6', '#F49D2A', '#56D696'];
    var i, k, cx, cy, cnt = burstBig ? 12 : 4;
    for (i = 0; i < cells.length; i += 1) {
      cx = layout.gridX + (gridC + cells[i][1] + 0.5) * layout.cellSize;
      cy = layout.gridY + (gridR + cells[i][0] + 0.5) * layout.cellSize;
      for (k = 0; k < cnt; k += 1) {
        var ang = Math.random() * Math.PI * 2;
        var spd = (burstBig ? 2.4 : 1.1) + Math.random() * (burstBig ? 4.4 : 2.3);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (burstBig ? 2.6 : 0.9),
          size: (burstBig ? 5 : 3.5) + Math.random() * 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: k % 2 === 0 ? 'star' : 'rect',
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 0.25,
          life: burstBig ? 58 : 28,
          maxLife: burstBig ? 58 : 28
        });
      }
    }
  }

  function placePiece(piece, gridR, gridC, skipUndo) {
    if (!skipUndo) pushUndo();
    piece.placed = true;
    piece.gridR = gridR;
    piece.gridC = gridC;
    piece.popScale = 1.16;
    moves += 1;
    hasInteracted = true;
    if (selectedId === piece.id) selectedId = null;

    var placedCount = 0;
    var i;
    for (i = 0; i < pieces.length; i += 1) {
      if (pieces[i].placed) placedCount += 1;
    }

    Audio.snap(placedCount);
    if (Platform && typeof Platform.vibrate === 'function') {
      Platform.vibrate('light');
    }
    spawnSnapParticles(piece.cells, gridR, gridC, false);
    computeTraySlots();
    updateHudProgress();

    // 更新底部幽默评语
    if (elTrunkQuote && piece.item && piece.item.quote) {
      elTrunkQuote.textContent = piece.item.quote;
    }

    if (getFilledCellCount() === currentLevel.totalCells) {
      onLevelWin();
    }
  }

  function rotatePieceObj(piece) {
    if (!piece) return;
    hasInteracted = true;
    var rotated = Levels.rotateCellsCW(piece.cells, 1);
    if (piece.placed) {
      if (canPlaceAt(rotated, piece.gridR, piece.gridC, piece.id)) {
        pushUndo();
        piece.cells = rotated;
        piece.popScale = 1.1;
        Audio.rotate();
        if (Platform && typeof Platform.vibrate === 'function') Platform.vibrate('light');
      } else {
        // 原地转不下则弹出回托盘并旋转，方便玩家顺手重放
        pushUndo();
        piece.placed = false;
        piece.cells = rotated;
        selectedId = piece.id;
        Audio.rotate();
        computeTraySlots();
        updateHudProgress();
        showToast('Rotated and returned to tray');
      }
    } else {
      piece.cells = rotated;
      selectedId = piece.id;
      Audio.rotate();
      if (Platform && typeof Platform.vibrate === 'function') Platform.vibrate('light');
      computeTraySlots();
    }
  }

  function applyHintSolution() {
    if (levelWon) return;
    // 找一件尚未归位到精确解位置的年货
    var target = null;
    var i;
    for (i = 0; i < pieces.length; i += 1) {
      var p = pieces[i];
      if (!p.placed || p.gridR !== p.solR || p.gridC !== p.solC || !cellsMatch(p.cells, p.solCells)) {
        target = p;
        break;
      }
    }
    if (!target) return;

    pushUndo();
    // 如有其他错位件占据目标解格，先温柔弹回托盘
    var solOcc = {};
    for (i = 0; i < target.solCells.length; i += 1) {
      solOcc[(target.solR + target.solCells[i][0]) + ',' + (target.solC + target.solCells[i][1])] = true;
    }
    var clearedOther = false;
    var j;
    for (i = 0; i < pieces.length; i += 1) {
      var other = pieces[i];
      if (other.id === target.id || !other.placed) continue;
      for (j = 0; j < other.cells.length; j += 1) {
        if (solOcc[(other.gridR + other.cells[j][0]) + ',' + (other.gridC + other.cells[j][1])]) {
          other.placed = false;
          clearedOther = true;
          break;
        }
      }
    }

    target.cells = target.solCells.slice();
    Audio.hint();
    placePiece(target, target.solR, target.solC, true);
    showToast('Placed ' + target.item.fullName + '!');
  }

  function cellsMatch(a, b) {
    if (a.length !== b.length) return false;
    var i;
    for (i = 0; i < a.length; i += 1) {
      if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false;
    }
    return true;
  }

  function onLevelWin() {
    levelWon = true;
    trunkAnim.shakeUntil = Date.now() + 340;
    Audio.win();
    if (Platform && typeof Platform.vibrate === 'function') {
      Platform.vibrate('medium');
    }
    if (Platform && typeof Platform.onWin === 'function') { Platform.onWin(); }

    var i;
    for (i = 0; i < pieces.length; i += 1) {
      spawnSnapParticles(pieces[i].cells, pieces[i].gridR, pieces[i].gridC, true);
    }

    var elapsedSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
    var firstClear = currentLevel.isDaily
      ? !progress.dailyCleared[currentLevel.id]
      : !progress.cleared[currentLevel.id];
    var reward = firstClear ? currentLevel.reward : Math.max(25, Math.round(currentLevel.reward * 0.4));
    lastRewardEarned = reward;
    progress.coins += reward;

    if (currentLevel.isDaily) {
      progress.dailyCleared[currentLevel.id] = { time: elapsedSec, moves: moves };
    } else {
      progress.cleared[currentLevel.id] = { time: elapsedSec, moves: moves };
      if (currentLevel.index + 1 < Levels.LEVELS.length) {
        progress.lastLevelIdx = Math.max(progress.lastLevelIdx, currentLevel.index + 1);
      }
    }
    saveProgress();
    updateHudProgress();

    // 生成 3:4 战绩海报并展示通关弹层
    var posterRes = Poster.renderPoster({
      level: currentLevel,
      pieces: pieces,
      skin: getActiveSkin(),
      elapsedSec: elapsedSec,
      moves: moves
    });
    lastPosterDataUrl = posterRes.dataUrl;

    setTimeout(function () {
      if (elWinTitle) elWinTitle.textContent = posterRes.title;
      if (elWinSubtitle) elWinSubtitle.textContent = currentLevel.name + ' · 100% Packed!';
      if (elPosterImg) elPosterImg.src = lastPosterDataUrl;
      if (elStatTime) elStatTime.textContent = Poster.formatTime(elapsedSec);
      if (elStatMoves) elStatMoves.textContent = String(moves);
      if (elStatReward) elStatReward.textContent = '+' + reward;

      if (btnNextLevel) {
        if (currentLevel.isDaily) {
          btnNextLevel.textContent = 'Back to Main Trunks';
        } else if (currentLevel.index + 1 < Levels.LEVELS.length) {
          btnNextLevel.textContent = 'Next Trunk';
        } else {
          btnNextLevel.textContent = 'Try Daily Rush';
        }
      }

      if (btnTripleCoins && Platform) {
        if (Platform.adsEnabled && !tripleClaimed) btnTripleCoins.classList.remove('is-hidden');
        else btnTripleCoins.classList.add('is-hidden');
      }

      if (btnRewardAuthor && Platform) {
        if (Platform.canRewardAuthor && Platform.canRewardAuthor()) {
          btnRewardAuthor.classList.remove('is-hidden');
        } else {
          btnRewardAuthor.classList.add('is-hidden');
        }
      }

      if (modalWin) modalWin.classList.remove('is-hidden');
    }, 520);
  }

  // ===== 指针交互（拖拽 + 单手点按放置/旋转双通） =====

  function getCanvasPoint(evt) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top
    };
  }

  function hitTestTray(px, py) {
    var i, s;
    for (i = 0; i < layout.traySlots.length; i += 1) {
      s = layout.traySlots[i];
      if (px >= s.x && px <= s.x + s.w && py >= s.y && py <= s.y + s.h) {
        return s;
      }
    }
    return null;
  }

  function hitTestPlaced(px, py) {
    var col = Math.floor((px - layout.gridX) / layout.cellSize);
    var row = Math.floor((py - layout.gridY) / layout.cellSize);
    if (row < 0 || row >= currentLevel.rows || col < 0 || col >= currentLevel.cols) {
      return null;
    }
    var i, j, p;
    for (i = pieces.length - 1; i >= 0; i -= 1) {
      p = pieces[i];
      if (!p.placed) continue;
      for (j = 0; j < p.cells.length; j += 1) {
        if (p.gridR + p.cells[j][0] === row && p.gridC + p.cells[j][1] === col) {
          return { piece: p, row: row, col: col };
        }
      }
    }
    return { piece: null, row: row, col: col };
  }

  function getSelectedPiece() {
    if (!selectedId) return null;
    var i;
    for (i = 0; i < pieces.length; i += 1) {
      if (pieces[i].id === selectedId) return pieces[i];
    }
    return null;
  }

  function updateHoverForDrag(dragObj) {
    var b = Levels.getBounds(dragObj.piece.cells);
    var topLeftX = dragObj.curX - (b.cols * layout.cellSize) * 0.5;
    var topLeftY = dragObj.curY - (b.rows * layout.cellSize) * 0.5;
    var gridC = Math.round((topLeftX - layout.gridX) / layout.cellSize);
    var gridR = Math.round((topLeftY - layout.gridY) / layout.cellSize);

    // 只要块有一部分靠近后备箱区域，就给出明确绿色/红色吸附反馈
    if (
      gridC > -b.cols &&
      gridC < currentLevel.cols + 1 &&
      gridR > -b.rows &&
      gridR < currentLevel.rows + 1
    ) {
      hoverGrid = {
        r: gridR,
        c: gridC,
        valid: canPlaceAt(dragObj.piece.cells, gridR, gridC, dragObj.piece.id)
      };
    } else {
      hoverGrid = null;
    }
  }

  function onPointerDown(evt) {
    if (levelWon || !currentLevel) return;
    Audio.unlock();
    var pt = getCanvasPoint(evt);
    var isTouch = evt.pointerType === 'touch';
    var liftOffsetY = isTouch ? -54 : -10;

    // 1. 先检查是否点在底部托盘件上
    var slot = hitTestTray(pt.x, pt.y);
    if (slot) {
      hasInteracted = true;
      Audio.pickup();
      dragging = {
        piece: slot.piece,
        pointerId: evt.pointerId,
        fromPlaced: false,
        origR: 0,
        origC: 0,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y + liftOffsetY,
        liftOffsetY: liftOffsetY,
        moved: false
      };
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(evt.pointerId); } catch (e) {}
      }
      return;
    }

    // 2. 再检查是否点在后备箱区域
    var hit = hitTestPlaced(pt.x, pt.y);
    if (hit && hit.piece) {
      hasInteracted = true;
      Audio.pickup();
      var p = hit.piece;
      dragging = {
        piece: p,
        pointerId: evt.pointerId,
        fromPlaced: true,
        origR: p.gridR,
        origC: p.gridC,
        startX: pt.x,
        startY: pt.y,
        curX: pt.x,
        curY: pt.y + liftOffsetY,
        liftOffsetY: liftOffsetY,
        moved: false
      };
      p.placed = false;
      computeTraySlots();
      updateHudProgress();
      updateHoverForDrag(dragging);
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(evt.pointerId); } catch (e) {}
      }
      return;
    }

    // 3. 单手点按放置：若当前已选中托盘某件，点中后备箱空格则尝试直接落位！
    if (hit && !hit.piece && selectedId) {
      var sel = getSelectedPiece();
      if (sel && !sel.placed) {
        var b = Levels.getBounds(sel.cells);
        var tryR = hit.row - Math.floor(b.rows * 0.5);
        var tryC = hit.col - Math.floor(b.cols * 0.5);
        // 优先居中落位，不行则微调周围 1 格找最近合法位
        var offsets = [[0, 0], [0, -1], [-1, 0], [0, 1], [1, 0], [-1, -1]];
        var oi, rr, cc;
        for (oi = 0; oi < offsets.length; oi += 1) {
          rr = tryR + offsets[oi][0];
          cc = tryC + offsets[oi][1];
          if (canPlaceAt(sel.cells, rr, cc, sel.id)) {
            placePiece(sel, rr, cc, false);
            return;
          }
        }
        Audio.invalid();
        showToast('Won\'t fit here — tap Rotate!');
      }
    }
  }

  function onPointerMove(evt) {
    if (!dragging || evt.pointerId !== dragging.pointerId) return;
    var pt = getCanvasPoint(evt);
    var dist = Math.hypot
      ? Math.hypot(pt.x - dragging.startX, pt.y - dragging.startY)
      : Math.sqrt(Math.pow(pt.x - dragging.startX, 2) + Math.pow(pt.y - dragging.startY, 2));
    if (dist > 8) {
      dragging.moved = true;
    }
    dragging.curX = pt.x;
    dragging.curY = pt.y + dragging.liftOffsetY;
    if (dragging.moved) {
      updateHoverForDrag(dragging);
    }
  }

  function onPointerUp(evt) {
    if (!dragging || evt.pointerId !== dragging.pointerId) return;
    var d = dragging;
    dragging = null;
    var targetHover = hoverGrid;
    hoverGrid = null;

    if (!d.moved) {
      // 轻点逻辑：
      if (d.fromPlaced) {
        // 恢复原位并尝试旋转
        d.piece.placed = true;
        d.piece.gridR = d.origR;
        d.piece.gridC = d.origC;
        rotatePieceObj(d.piece);
      } else {
        // 托盘轻点：未选中则选中；已选中则顺时针旋转90°！
        if (selectedId === d.piece.id) {
          rotatePieceObj(d.piece);
        } else {
          selectedId = d.piece.id;
          Audio.pickup();
          showToast('Selected ' + d.piece.item.fullName + ' · Tap again to rotate');
        }
      }
      computeTraySlots();
      updateHudProgress();
      return;
    }

    // 拖拽释放逻辑：
    if (targetHover && targetHover.valid) {
      placePiece(d.piece, targetHover.r, targetHover.c, false);
    } else if (d.fromPlaced) {
      // 拖到后备箱外面 → 顺利撤回托盘
      if (d.curY > layout.trayY - 24) {
        pushUndo();
        d.piece.placed = false;
        Audio.remove();
        computeTraySlots();
        updateHudProgress();
      } else {
        // 放不进去则弹回原位
        d.piece.placed = true;
        d.piece.gridR = d.origR;
        d.piece.gridC = d.origC;
        Audio.invalid();
        computeTraySlots();
        updateHudProgress();
      }
    } else {
      // 从托盘拖到非法区 → 弹回托盘
      if (targetHover) {
        Audio.invalid();
        showToast('Blocked! Tap Rotate to adjust');
      }
      computeTraySlots();
    }
  }

  // ===== 渲染主循环 =====

  function renderFrame(nowMs) {
    if (!ctx || !currentLevel) return;
    var dpr = layout.dpr;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, layout.width, layout.height);

    // 震动衰减
    if (trunkAnim.shakeUntil > Date.now()) {
      var rem = (trunkAnim.shakeUntil - Date.now()) / 340;
      trunkAnim.shakeX = Math.sin(nowMs * 0.08) * 5 * rem;
      trunkAnim.shakeY = Math.cos(nowMs * 0.09) * 3 * rem;
    } else {
      trunkAnim.shakeX = 0;
      trunkAnim.shakeY = 0;
    }

    // 1. 绘制后备箱底盘与网格
    Art.drawTrunk(ctx, layout, currentLevel, getActiveSkin(), trunkAnim);

    // 2. 拖拽悬浮吸附虚影
    if (dragging && dragging.moved && hoverGrid) {
      Art.drawGhost(ctx, layout, dragging.piece.cells, hoverGrid.r, hoverGrid.c, hoverGrid.valid);
    }

    // 3. 绘制已放入后备箱的年货（带弹性落位动效）
    var i, p;
    for (i = 0; i < pieces.length; i += 1) {
      p = pieces[i];
      if (!p.placed) continue;
      if (p.popScale > 1.002) {
        p.popScale += (1 - p.popScale) * 0.24;
      } else {
        p.popScale = 1;
      }
      Art.drawPiece(
        ctx,
        p,
        p.cells,
        layout.gridX + p.gridC * layout.cellSize,
        layout.gridY + p.gridR * layout.cellSize,
        layout.cellSize,
        { scale: p.popScale, showLabel: true }
      );
    }

    // 4. 托盘暖木托板底框
    drawTrayBoard(ctx);

    // 5. 绘制托盘内待装年货
    var s;
    for (i = 0; i < layout.traySlots.length; i += 1) {
      s = layout.traySlots[i];
      if (dragging && dragging.piece.id === s.piece.id && dragging.moved) {
        continue;
      }
      Art.drawPiece(
        ctx,
        s.piece,
        s.piece.cells,
        s.drawX,
        s.drawY,
        s.miniCell,
        {
          selected: selectedId === s.piece.id,
          showLabel: s.miniCell >= 24
        }
      );
    }

    // 6. 第1关首次零弹窗引导手势
    if (!hasInteracted && currentLevel.id === 'lv1' && layout.traySlots.length > 0) {
      Art.drawTutorialGuide(ctx, layout, layout.traySlots[0], nowMs);
    }

    // 7. 绘制正在拖拽抬起的年货（使用真实格子大小，所见即所得）
    if (dragging && dragging.moved) {
      var db = Levels.getBounds(dragging.piece.cells);
      var dx = dragging.curX - db.cols * layout.cellSize * 0.5;
      var dy = dragging.curY - db.rows * layout.cellSize * 0.5;
      Art.drawPiece(ctx, dragging.piece, dragging.piece.cells, dx, dy, layout.cellSize, {
        lifted: true,
        scale: 1.04,
        showLabel: true
      });
    }

    // 8. 更新与绘制烟花/星光粒子
    updateParticles();
    if (particles.length > 0) {
      Art.drawParticles(ctx, particles);
    }

    ctx.restore();
  }

  function drawTrayBoard(ctx) {
    var x = 10;
    var y = layout.trayY - 4;
    var w = layout.width - 20;
    var h = layout.trayH + 4;
    ctx.save();
    ctx.fillStyle = 'rgba(255, 250, 238, 0.85)';
    Art.roundRectPath(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = '#E6CA98';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (layout.traySlots.length === 0) {
      ctx.fillStyle = '#B82E1D';
      ctx.font = '800 15px -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('100% Packed! Ready to roll out!', layout.width * 0.5, y + h * 0.5);
    }
    ctx.restore();
  }

  function updateParticles() {
    var i, p;
    for (i = particles.length - 1; i >= 0; i -= 1) {
      p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.rot += p.vrot;
      p.life -= 1;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function loop(nowMs) {
    if (isPageHidden) {
      rafId = 0;
      return;
    }
    renderFrame(nowMs);
    rafId = global.requestAnimationFrame(loop);
  }

  function startLoop() {
    if (!rafId && !isPageHidden) {
      rafId = global.requestAnimationFrame(loop);
    }
  }

  // ===== 弹层列表构建 =====

  function renderLevelsSheet() {
    if (!elLevelList) return;
    var todayKey = Levels.getTodayKey();
    var dailyId = 'daily-' + todayKey;
    if (elDailyBannerTitle) elDailyBannerTitle.textContent = 'Daily Rush · ' + todayKey.slice(5);
    if (elDailyBannerStatus) {
      elDailyBannerStatus.textContent = progress.dailyCleared[dailyId] ? 'Cleared ✓' : 'Play ›';
    }

    elLevelList.textContent = '';
    var frag = document.createDocumentFragment();
    var i, lv, btn, info, tEl, mEl, stEl, isDone, isNow;
    for (i = 0; i < Levels.LEVELS.length; i += 1) {
      lv = Levels.LEVELS[i];
      isDone = !!progress.cleared[lv.id];
      isNow = currentLevel && currentLevel.id === lv.id;

      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'level-item touchable' + (isNow ? ' is-current' : '');
      btn.setAttribute('data-level-idx', String(i));

      info = document.createElement('div');
      info.className = 'level-item-info';
      tEl = document.createElement('span');
      tEl.className = 'level-item-title';
      tEl.textContent = lv.name;
      mEl = document.createElement('span');
      mEl.className = 'level-item-meta';
      mEl.textContent = lv.cols + '×' + lv.rows + ' · ' + lv.pieces.length + ' items · ' + lv.subtitle;
      info.appendChild(tEl);
      info.appendChild(mEl);

      stEl = document.createElement('span');
      stEl.className = 'level-status' + (isNow ? ' is-now' : (isDone ? ' is-done' : ''));
      stEl.textContent = isNow ? 'Active' : (isDone ? 'Done ✓' : 'Play');

      btn.appendChild(info);
      btn.appendChild(stEl);
      frag.appendChild(btn);
    }
    elLevelList.appendChild(frag);
  }

  function renderSkinsSheet() {
    if (!elSkinList) return;
    elSkinList.textContent = '';
    var frag = document.createDocumentFragment();
    var i, sk, btn, left, sw, info, tEl, mEl, stEl, owned, active;
    for (i = 0; i < Levels.SKINS.length; i += 1) {
      sk = Levels.SKINS[i];
      owned = !!progress.unlockedSkins[sk.id] || sk.cost === 0;
      active = progress.skinId === sk.id;

      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-item touchable' + (active ? ' is-current' : '');
      btn.setAttribute('data-skin-id', sk.id);

      left = document.createElement('div');
      left.className = 'skin-left';
      sw = document.createElement('span');
      sw.className = 'skin-swatch';
      sw.style.background = sk.swatch;
      info = document.createElement('div');
      info.className = 'skin-item-info';
      tEl = document.createElement('span');
      tEl.className = 'skin-item-title';
      tEl.textContent = sk.name;
      mEl = document.createElement('span');
      mEl.className = 'skin-item-meta';
      mEl.textContent = sk.desc;
      info.appendChild(tEl);
      info.appendChild(mEl);
      left.appendChild(sw);
      left.appendChild(info);

      stEl = document.createElement('span');
      stEl.className = 'level-status' + (active ? ' is-now' : (owned ? ' is-done' : ''));
      stEl.textContent = active ? 'Equipped' : (owned ? 'Use' : sk.cost + ' ★');

      btn.appendChild(left);
      btn.appendChild(stEl);
      frag.appendChild(btn);
    }
    elSkinList.appendChild(frag);
  }

  // ===== 按钮事件绑定 =====

  function bindEvents() {
    if (canvas) {
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);
    }

    document.getElementById('btnRotate').addEventListener('click', function () {
      Audio.unlock();
      if (levelWon) return;
      var target = getSelectedPiece();
      if (!target) {
        // 未选中时自动选中托盘第一件旋转，顺手零门槛
        if (layout.traySlots.length > 0) {
          target = layout.traySlots[0].piece;
          selectedId = target.id;
        }
      }
      if (target) rotatePieceObj(target);
      else showToast('All items are packed!');
    });

    document.getElementById('btnUndo').addEventListener('click', function () {
      Audio.unlock();
      doUndo();
    });

    document.getElementById('btnHint').addEventListener('click', function () {
      Audio.unlock();
      if (levelWon) return;
      if (Platform && typeof Platform.requestRewarded === 'function') {
        Platform.requestRewarded('hint', function (granted) {
          if (granted) applyHintSolution();
          else showToast('Finish the ad to receive a hint');
        });
      } else {
        applyHintSolution();
      }
    });

    document.getElementById('btnReset').addEventListener('click', function () {
      Audio.unlock();
      if (!currentLevel) return;
      loadLevel(currentLevel);
      showToast('Trunk cleared!');
    });

    document.getElementById('btnSkins').addEventListener('click', function () {
      Audio.unlock();
      renderSkinsSheet();
      modalSkins.classList.remove('is-hidden');
    });

    document.getElementById('btnCoins').addEventListener('click', function () {
      Audio.unlock();
      renderSkinsSheet();
      modalSkins.classList.remove('is-hidden');
    });

    document.getElementById('btnSound').addEventListener('click', function () {
      progress.muted = !progress.muted;
      Audio.setMuted(progress.muted);
      saveProgress();
      updateHudProgress();
      showToast(progress.muted ? 'Sound muted' : 'Sound on');
    });

    document.getElementById('btnLevels').addEventListener('click', function () {
      Audio.unlock();
      renderLevelsSheet();
      modalLevels.classList.remove('is-hidden');
    });

    document.getElementById('btnDailyQuick').addEventListener('click', function () {
      Audio.unlock();
      if (currentLevel && currentLevel.isDaily) {
        loadLevel(Levels.LEVELS[progress.lastLevelIdx || 0]);
      } else {
        loadLevel(Levels.generateDailyLevel(Levels.getTodayKey()));
      }
    });

    document.getElementById('dailyBanner').addEventListener('click', function () {
      modalLevels.classList.add('is-hidden');
      loadLevel(Levels.generateDailyLevel(Levels.getTodayKey()));
    });

    document.getElementById('btnCloseLevels').addEventListener('click', function () {
      modalLevels.classList.add('is-hidden');
    });

    document.getElementById('btnCloseSkins').addEventListener('click', function () {
      modalSkins.classList.add('is-hidden');
    });

    document.getElementById('btnClosePosterFallback').addEventListener('click', function () {
      modalPosterFallback.classList.add('is-hidden');
    });

    elLevelList.addEventListener('click', function (evt) {
      var el = evt.target;
      while (el && el !== elLevelList && !el.getAttribute('data-level-idx')) {
        el = el.parentNode;
      }
      if (!el || el === elLevelList) return;
      var idx = parseInt(el.getAttribute('data-level-idx'), 10);
      if (!isNaN(idx) && Levels.LEVELS[idx]) {
        modalLevels.classList.add('is-hidden');
        loadLevel(Levels.LEVELS[idx]);
      }
    });

    elSkinList.addEventListener('click', function (evt) {
      var el = evt.target;
      while (el && el !== elSkinList && !el.getAttribute('data-skin-id')) {
        el = el.parentNode;
      }
      if (!el || el === elSkinList) return;
      var sid = el.getAttribute('data-skin-id');
      var i, targetSkin = null;
      for (i = 0; i < Levels.SKINS.length; i += 1) {
        if (Levels.SKINS[i].id === sid) {
          targetSkin = Levels.SKINS[i];
          break;
        }
      }
      if (!targetSkin) return;
      if (progress.unlockedSkins[sid] || targetSkin.cost === 0) {
        progress.skinId = sid;
        saveProgress();
        renderSkinsSheet();
        showToast('Equipped ' + targetSkin.name);
      } else if (progress.coins >= targetSkin.cost) {
        progress.coins -= targetSkin.cost;
        progress.unlockedSkins[sid] = true;
        progress.skinId = sid;
        saveProgress();
        updateHudProgress();
        renderSkinsSheet();
        Audio.hint();
        showToast('Unlocked ' + targetSkin.name + '!');
      } else {
        showToast('Need ' + (targetSkin.cost - progress.coins) + ' more coins');
      }
    });

    document.getElementById('btnSavePoster').addEventListener('click', function () {
      if (!lastPosterDataUrl) return;
      if (Platform && Platform.handlesSaveClick) {
        return;
      }
      if (Platform && typeof Platform.savePoster === 'function') {
        Platform.savePoster(lastPosterDataUrl, function (ok, msg) {
          if (ok) {
            showToast(msg || 'Saved 3:4 souvenir card!');
          } else {
            openPosterFallback();
          }
        });
      } else {
        openPosterFallback();
      }
    });

    document.getElementById('btnSharePoster').addEventListener('click', function () {
      if (!lastPosterDataUrl) return;
      var title = elWinTitle ? elWinTitle.textContent : '2027羊年满载回家';
      if (Platform && typeof Platform.sharePoster === 'function') {
        Platform.sharePoster(lastPosterDataUrl, title, currentLevel.name, function (ok, msg) {
          if (ok) {
            showToast(msg || 'Card ready!');
          } else {
            openPosterFallback();
          }
        });
      } else {
        openPosterFallback();
      }
    });

    btnTripleCoins.addEventListener('click', function () {
      if (tripleClaimed) return;
      if (Platform && typeof Platform.requestRewarded === 'function') {
        Platform.requestRewarded('triple_coins', function (granted) {
          if (granted) {
            var extra = lastRewardEarned * 2;
            progress.coins += extra;
            tripleClaimed = true;
            saveProgress();
            updateHudProgress();
            btnTripleCoins.classList.add('is-hidden');
            if (elStatReward) elStatReward.textContent = '+' + (lastRewardEarned * 3);
            Audio.hint();
            showToast('3x Coins claimed!');
          }
        });
      }
    });

    btnNextLevel.addEventListener('click', function () {
      modalWin.classList.add('is-hidden');
      if (currentLevel.isDaily) {
        loadLevel(Levels.LEVELS[progress.lastLevelIdx || 0]);
      } else if (currentLevel.index + 1 < Levels.LEVELS.length) {
        loadLevel(Levels.LEVELS[currentLevel.index + 1]);
      } else {
        loadLevel(Levels.generateDailyLevel(Levels.getTodayKey()));
      }
    });

    btnRewardAuthor.addEventListener('click', function () {
      if (Platform && typeof Platform.rewardAuthor === 'function') {
        Platform.rewardAuthor(function (ok, msg) {
          if (msg) showToast(msg);
        });
      }
    });

    global.addEventListener('resize', function () {
      updateAppViewportHeight();
      computeLayout();
    });

    document.addEventListener('visibilitychange', function () {
      isPageHidden = !!document.hidden;
      if (isPageHidden) {
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (Platform && typeof Platform.setKeepScreenOn === 'function') {
          Platform.setKeepScreenOn(false);
        }
      } else {
        if (Platform && typeof Platform.setKeepScreenOn === 'function' && !levelWon) {
          Platform.setKeepScreenOn(true);
        }
        startLoop();
      }
    });
  }

  function openPosterFallback() {
    if (elPosterFallbackImg) elPosterFallbackImg.src = lastPosterDataUrl;
    if (modalPosterFallback) modalPosterFallback.classList.remove('is-hidden');
  }

  // ===== 启动流程（1秒内立即可玩，异步恢复存档不阻塞首屏） =====

  async function boot() {
    updateAppViewportHeight();
    bindEvents();

    // 立即进入第 1 关首屏渲染（零等待、零阻塞弹窗）
    loadLevel(Levels.LEVELS[0]);
    if (startupFallback) startupFallback.classList.add('is-hidden');
    if (stageWrap) stageWrap.setAttribute('aria-busy', 'false');
    startLoop();

    // 异步初始化平台安全区与持久化进度
    if (Platform && typeof Platform.init === 'function') {
      try {
        await Platform.init();
        var saved = await Platform.loadState();
        if (saved && typeof saved === 'object') {
          if (typeof saved.coins === 'number') progress.coins = saved.coins;
          if (saved.cleared && typeof saved.cleared === 'object') progress.cleared = saved.cleared;
          if (saved.dailyCleared && typeof saved.dailyCleared === 'object') progress.dailyCleared = saved.dailyCleared;
          if (saved.unlockedSkins && typeof saved.unlockedSkins === 'object') progress.unlockedSkins = saved.unlockedSkins;
          if (typeof saved.skinId === 'string') progress.skinId = saved.skinId;
          if (typeof saved.muted === 'boolean') progress.muted = saved.muted;
          if (typeof saved.lastLevelIdx === 'number') progress.lastLevelIdx = saved.lastLevelIdx;
          Audio.setMuted(progress.muted);
          updateHudProgress();
        }
        computeLayout();
      } catch (e) {
        // 静默降级，确保核心游玩不受影响
      }
    }
  }

  // 对外暴露只读诊断/试玩钩子（便于本地自动化验证，不影响业务）
  global.NHGame = {
    getState: function () {
      return {
        levelId: currentLevel ? currentLevel.id : null,
        filled: getFilledCellCount(),
        total: currentLevel ? currentLevel.totalCells : 0,
        moves: moves,
        won: levelWon,
        coins: progress.coins,
        platform: Platform ? Platform.name : 'unknown',
        adsEnabled: Platform ? !!Platform.adsEnabled : false
      };
    },
    loadLevelByIndex: function (idx) {
      if (Levels.LEVELS[idx]) loadLevel(Levels.LEVELS[idx]);
    },
    hintOne: function () {
      applyHintSolution();
    },
    getLastPoster: function () {
      return lastPosterDataUrl;
    },
    notify: function (msg) {
      showToast(msg);
    },
    openPosterFallback: function () {
      openPosterFallback();
    }
  };

  if (canvas && ctx) {
    boot();
  } else if (startupStatus) {
    startupStatus.textContent = '当前环境暂不支持画布渲染，请更新客户端后重试。';
  }
}(window));
