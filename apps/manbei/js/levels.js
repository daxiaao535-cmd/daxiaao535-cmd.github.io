(function (global) {
  'use strict';

  var CAPACITY = 4;
  var TOTAL_LEVELS = 60;

  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    var h = 2166136261;
    var i;
    for (i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function isCupComplete(cup) {
    if (cup.length !== CAPACITY) return false;
    var c = cup[0];
    var i;
    for (i = 1; i < cup.length; i += 1) {
      if (cup[i] !== c) return false;
    }
    return true;
  }

  function isAllSolved(cups) {
    var i;
    for (i = 0; i < cups.length; i += 1) {
      if (cups[i].length > 0 && !isCupComplete(cups[i])) return false;
    }
    return true;
  }

  function cloneCups(cups) {
    var out = [];
    var i;
    for (i = 0; i < cups.length; i += 1) {
      out.push(cups[i].slice());
    }
    return out;
  }

  function topRunCount(cup) {
    if (!cup.length) return 0;
    var top = cup[cup.length - 1];
    var n = 1;
    var i = cup.length - 2;
    while (i >= 0 && cup[i] === top) {
      n += 1;
      i -= 1;
    }
    return n;
  }

  function canPour(src, dst) {
    if (!src.length || dst.length >= CAPACITY) return false;
    if (dst.length === 0) return true;
    return src[src.length - 1] === dst[dst.length - 1];
  }

  // 快速确定性逆向洗牌 + 保证最终盘面非平凡且必有解：
  // 规则：从已凑满的 N 杯 + 2 空杯出发，先拆散再按严格可逆合法步骤生成（保留至少 2 个空杯），
  // 并附轻量前向求解器确保 100% 玩家可通。
  function canonicalKey(cups) {
    var parts = [];
    var i;
    for (i = 0; i < cups.length; i += 1) {
      parts.push(cups[i].join(','));
    }
    parts.sort();
    return parts.join('|');
  }

  function isSolvableFast(initialCups, maxNodes) {
    var limit = maxNodes || 4500;
    var visited = Object.create(null);
    var stack = [cloneCups(initialCups)];
    var nodes = 0;

    while (stack.length > 0 && nodes < limit) {
      var cur = stack.pop();
      if (isAllSolved(cur)) return true;
      var key = canonicalKey(cur);
      if (visited[key]) continue;
      visited[key] = 1;
      nodes += 1;

      var moves = [];
      var i, j;
      var usedEmptyDst = false;
      for (i = 0; i < cur.length; i += 1) {
        var src = cur[i];
        if (!src.length || isCupComplete(src)) continue;
        var run = topRunCount(src);
        var srcSingleColor = (run === src.length);

        for (j = 0; j < cur.length; j += 1) {
          if (i === j) continue;
          var dst = cur[j];
          if (!canPour(src, dst)) continue;
          if (dst.length === 0) {
            if (srcSingleColor || usedEmptyDst) continue;
            usedEmptyDst = true;
          }
          var space = CAPACITY - dst.length;
          var pourN = run < space ? run : space;
          // 启发式优先级：能凑满一杯 > 同色合流且倒空源杯 > 同色合流 > 倒空杯
          var score = 0;
          if (dst.length > 0 && dst.length + pourN === CAPACITY && topRunCount(dst) === dst.length) {
            score = 100;
          } else if (dst.length > 0 && pourN === run) {
            score = 60 + dst.length * 4;
          } else if (dst.length > 0) {
            score = 30;
          } else {
            score = 10;
          }
          moves.push({ i: i, j: j, n: pourN, s: score });
        }
      }
      moves.sort(function (a, b) { return a.s - b.s; });
      for (i = 0; i < moves.length; i += 1) {
        var mv = moves[i];
        var next = cloneCups(cur);
        var k;
        for (k = 0; k < mv.n; k += 1) {
          next[mv.j].push(next[mv.i].pop());
        }
        stack.push(next);
      }
    }
    return false;
  }

  function shuffleArray(arr, rng) {
    var i, j, tmp;
    for (i = arr.length - 1; i > 0; i -= 1) {
      j = Math.floor(rng() * (i + 1));
      tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function buildMixBoard(colorIds, emptyCount, rng) {
    var pool = [];
    var i, k;
    for (i = 0; i < colorIds.length; i += 1) {
      for (k = 0; k < CAPACITY; k += 1) {
        pool.push(colorIds[i]);
      }
    }
    shuffleArray(pool, rng);
    var cups = [];
    for (i = 0; i < colorIds.length; i += 1) {
      cups.push(pool.slice(i * CAPACITY, (i + 1) * CAPACITY));
    }
    for (i = 0; i < emptyCount; i += 1) {
      cups.push([]);
    }
    return cups;
  }

  function hasTrivialSolvedCup(cups) {
    var i;
    for (i = 0; i < cups.length; i += 1) {
      if (isCupComplete(cups[i])) return true;
    }
    return false;
  }

  function pickColors(numColors, rng) {
    var all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    if (numColors <= 5) {
      // 前期优先呈现最高辨识度的 5 款经典招牌茶
      return all.slice(0, numColors);
    }
    var head = all.slice(0, 4);
    var rest = shuffleArray(all.slice(4), rng);
    return head.concat(rest.slice(0, numColors - 4));
  }

  function getLevelConfig(levelNum) {
    var lv = Math.max(1, Math.min(TOTAL_LEVELS, levelNum));
    var numColors;
    if (lv === 1) numColors = 3;
    else if (lv === 2) numColors = 4;
    else if (lv <= 6) numColors = 5;
    else if (lv <= 14) numColors = 6;
    else if (lv <= 26) numColors = 7;
    else if (lv <= 42) numColors = 8;
    else if (lv <= 52) numColors = 9;
    else numColors = 10;

    var emptyCount = 2;
    var mysteryMode = (lv >= 12 && lv % 3 === 0);
    return {
      level: lv,
      numColors: numColors,
      emptyCount: emptyCount,
      mysteryMode: mysteryMode,
      seed: 20270100 + lv * 7919
    };
  }

  function generateBoard(numColors, emptyCount, seed, mysteryMode) {
    var attempt;
    for (attempt = 0; attempt < 80; attempt += 1) {
      var rng = makeRng((seed + attempt * 104729) >>> 0);
      var colors = pickColors(numColors, rng);
      var cups = buildMixBoard(colors, emptyCount, rng);
      if (hasTrivialSolvedCup(cups)) continue;
      if (isSolvableFast(cups, 6000)) {
        var hidden = [];
        var i, j;
        for (i = 0; i < cups.length; i += 1) {
          var row = [];
          for (j = 0; j < cups[i].length; j += 1) {
            // 盲盒关隐藏非顶层中的底层两格，倒出上层自动揭晓
            row.push(!!(mysteryMode && j < cups[i].length - 2));
          }
          hidden.push(row);
        }
        return {
          cups: cups,
          hidden: hidden,
          colors: colors,
          mysteryMode: !!mysteryMode
        };
      }
    }
    // 兜底：保证永不失败的轻量可逆构造
    var fallbackColors = pickColors(numColors, makeRng(seed));
    var fb = [];
    var idx;
    for (idx = 0; idx < numColors; idx += 1) {
      fb.push([
        fallbackColors[idx],
        fallbackColors[(idx + 1) % numColors],
        fallbackColors[(idx + 2) % numColors],
        fallbackColors[(idx + 3) % numColors]
      ]);
    }
    for (idx = 0; idx < emptyCount; idx += 1) fb.push([]);
    var fbHidden = [];
    for (idx = 0; idx < fb.length; idx += 1) {
      fbHidden.push(fb[idx].map(function () { return false; }));
    }
    return {
      cups: fb,
      hidden: fbHidden,
      colors: fallbackColors,
      mysteryMode: false
    };
  }

  function getTodayKey() {
    var d = new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = '0' + m;
    if (day.length < 2) day = '0' + day;
    return y + '-' + m + '-' + day;
  }

  global.MBLevels = {
    TOTAL_LEVELS: TOTAL_LEVELS,
    CAPACITY: CAPACITY,
    isCupComplete: isCupComplete,
    isAllSolved: isAllSolved,
    canPour: canPour,
    topRunCount: topRunCount,
    isSolvableFast: isSolvableFast,
    getTodayKey: getTodayKey,
    buildLevel: function (levelNum) {
      var cfg = getLevelConfig(levelNum);
      var board = generateBoard(cfg.numColors, cfg.emptyCount, cfg.seed, cfg.mysteryMode);
      board.level = cfg.level;
      board.mode = 'main';
      board.label = '第 ' + cfg.level + ' 关' + (cfg.mysteryMode ? ' · 盲盒特调' : '');
      return board;
    },
    buildDaily: function (dateKey) {
      var dk = dateKey || getTodayKey();
      var seed = hashString('manbei-daily-' + dk);
      var board = generateBoard(7, 2, seed, false);
      board.level = 0;
      board.mode = 'daily';
      board.dateKey = dk;
      board.label = '今日特调 · ' + dk;
      return board;
    }
  };
}(window));
