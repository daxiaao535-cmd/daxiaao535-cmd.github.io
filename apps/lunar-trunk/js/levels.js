(function (global) {
  'use strict';

  var ITEMS = {
    orange: {
      key: 'orange',
      name: 'Oranges',
      fullName: 'Tangerine Crate',
      base: '#F28A24',
      dark: '#C96310',
      light: '#FFD282',
      ribbon: '#C83422',
      quote: 'Sweet lucky tangerines for the road!'
    },
    bacon: {
      key: 'bacon',
      name: 'Bacon',
      fullName: 'Smoked Meat Box',
      base: '#B84A32',
      dark: '#822C1B',
      light: '#E68B70',
      ribbon: '#E9B949',
      quote: 'Grandma smoked pork — pure comfort!'
    },
    liquor: {
      key: 'liquor',
      name: 'Spirits',
      fullName: 'Vintage Gift Spirits',
      base: '#C43124',
      dark: '#8C1A12',
      light: '#F27D6D',
      ribbon: '#F2C95A',
      quote: 'Festive toast gift box!'
    },
    chicken: {
      key: 'chicken',
      name: 'Hen',
      fullName: 'Bamboo Hen Basket',
      base: '#D9A75A',
      dark: '#A67531',
      light: '#F7DAA0',
      ribbon: '#C93826',
      quote: 'Mom: Keep the cozy hen upright!'
    },
    mahjong: {
      key: 'mahjong',
      name: 'Mahjong',
      fullName: 'Folding Mahjong Table',
      base: '#2D8A62',
      dark: '#1B5E41',
      light: '#6EC29C',
      ribbon: '#D8A243',
      quote: 'Lunar Eve game night essential!'
    },
    firework: {
      key: 'firework',
      name: 'Firework',
      fullName: 'Festive Fireworks',
      base: '#D93B2B',
      dark: '#961E14',
      light: '#FF8673',
      ribbon: '#F6CD55',
      quote: 'Ready for midnight celebrations!'
    },
    nuts: {
      key: 'nuts',
      name: 'Nuts',
      fullName: 'Golden Snack Tin',
      base: '#D9942A',
      dark: '#A16514',
      light: '#FCE09B',
      ribbon: '#C23322',
      quote: 'Roasted nuts for cozy family chats!'
    },
    ham: {
      key: 'ham',
      name: 'Ham',
      fullName: 'Cured Festive Ham',
      base: '#C76546',
      dark: '#8D3D26',
      light: '#F0A289',
      ribbon: '#F2D082',
      quote: 'The centerpiece of New Year soup!'
    },
    oil: {
      key: 'oil',
      name: 'Oil',
      fullName: 'Golden Peanut Oil',
      base: '#E3A932',
      dark: '#AE7614',
      light: '#FFE28C',
      ribbon: '#C43124',
      quote: 'Freshly pressed hometown cooking oil!'
    },
    tea: {
      key: 'tea',
      name: 'Tea',
      fullName: 'Spring Tea Caddy',
      base: '#4C9378',
      dark: '#2F6550',
      light: '#8AC9B1',
      ribbon: '#E3B652',
      quote: 'Fragrant tea after the big feast!'
    },
    seafood: {
      key: 'seafood',
      name: 'Seafood',
      fullName: 'Coastal Seafood Box',
      base: '#337D96',
      dark: '#1E5266',
      light: '#76B9D1',
      ribbon: '#E04D36',
      quote: 'Fresh seafood chilled to perfection!'
    },
    dumpling: {
      key: 'dumpling',
      name: 'Dumpling',
      fullName: 'Handmade Dumplings',
      base: '#E8D5B3',
      dark: '#BC9F74',
      light: '#FFF6E4',
      ribbon: '#C73826',
      quote: 'Plump golden-ingot dumplings!'
    },
    sheep: {
      key: 'sheep',
      name: 'Sheep',
      fullName: '2027 Lucky Sheep',
      base: '#F5C445',
      dark: '#C48814',
      light: '#FFF3BD',
      ribbon: '#C83121',
      quote: '2027 Year of the Sheep lucky mascot!'
    },
    redbag: {
      key: 'redbag',
      name: 'Red Bag',
      fullName: 'Lucky Red Envelopes',
      base: '#D63226',
      dark: '#911A13',
      light: '#FF7D70',
      ribbon: '#F5CE5E',
      quote: 'Lucky envelopes packed safe and sound!'
    }
  };

  function normalizeCells(cells) {
    var minR = 999;
    var minC = 999;
    var i;
    for (i = 0; i < cells.length; i += 1) {
      if (cells[i][0] < minR) minR = cells[i][0];
      if (cells[i][1] < minC) minC = cells[i][1];
    }
    var out = [];
    for (i = 0; i < cells.length; i += 1) {
      out.push([cells[i][0] - minR, cells[i][1] - minC]);
    }
    out.sort(function (a, b) {
      return a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1];
    });
    return out;
  }

  function rotateCellsCW(cells, times) {
    var t = ((times % 4) + 4) % 4;
    var cur = normalizeCells(cells);
    var k, i, next;
    for (k = 0; k < t; k += 1) {
      next = [];
      for (i = 0; i < cur.length; i += 1) {
        next.push([cur[i][1], -cur[i][0]]);
      }
      cur = normalizeCells(next);
    }
    return cur;
  }

  function getBounds(cells) {
    var maxR = 0;
    var maxC = 0;
    var i;
    for (i = 0; i < cells.length; i += 1) {
      if (cells[i][0] > maxR) maxR = cells[i][0];
      if (cells[i][1] > maxC) maxC = cells[i][1];
    }
    return { rows: maxR + 1, cols: maxC + 1 };
  }

  // 把二维棋盘编码转为标准关卡对象（同时保存 100% 精确解）
  function buildLevelFromMatrix(cfg) {
    var rows = cfg.grid.length;
    var cols = cfg.grid[0].length;
    var blocked = [];
    var groups = {};
    var order = [];
    var r, c, ch;
    for (r = 0; r < rows; r += 1) {
      for (c = 0; c < cols; c += 1) {
        ch = cfg.grid[r][c];
        if (ch === 'X') {
          blocked.push([r, c]);
        } else {
          if (!groups[ch]) {
            groups[ch] = [];
            order.push(ch);
          }
          groups[ch].push([r, c]);
        }
      }
    }

    var pieces = [];
    var i, id, rawCells, minR, minC, j, solCells, initRot, initCells, meta;
    for (i = 0; i < order.length; i += 1) {
      id = order[i];
      rawCells = groups[id];
      minR = 999;
      minC = 999;
      for (j = 0; j < rawCells.length; j += 1) {
        if (rawCells[j][0] < minR) minR = rawCells[j][0];
        if (rawCells[j][1] < minC) minC = rawCells[j][1];
      }
      solCells = normalizeCells(rawCells);
      meta = cfg.pieces[id] || { item: 'nuts', rot: 0 };
      initRot = meta.rot || 0;
      initCells = rotateCellsCW(solCells, initRot);
      pieces.push({
        id: 'p_' + id,
        itemKey: meta.item,
        item: ITEMS[meta.item] || ITEMS.nuts,
        solCells: solCells,
        solR: minR,
        solC: minC,
        startCells: initCells,
        initRot: initRot
      });
    }

    return {
      id: cfg.id,
      index: cfg.index,
      name: cfg.name,
      subtitle: cfg.subtitle,
      momQuote: cfg.momQuote,
      carTag: cfg.carTag,
      reward: cfg.reward,
      rows: rows,
      cols: cols,
      blocked: blocked,
      totalCells: rows * cols - blocked.length,
      pieces: pieces,
      isDaily: !!cfg.isDaily
    };
  }

  var HANDCRAFTED = [
    // 第1关 4x4 = 16格，6件，零阻力15秒爽赢；仅1件旋转90度引导旋转手感
    buildLevelFromMatrix({
      id: 'lv1',
      index: 0,
      name: 'Lv.1 · Cozy Sedan',
      subtitle: 'Warm up with 6 festive essentials',
      momQuote: 'Mom: Start with the tangerines, zero gaps!',
      carTag: 'COZY SEDAN',
      reward: 60,
      grid: [
        ['0', '0', '1', '1'],
        ['0', '0', '2', '1'],
        ['3', '3', '2', '4'],
        ['3', '5', '2', '4']
      ],
      pieces: {
        '0': { item: 'orange', rot: 0 },
        '1': { item: 'chicken', rot: 1 },
        '2': { item: 'bacon', rot: 0 },
        '3': { item: 'oil', rot: 0 },
        '4': { item: 'liquor', rot: 0 },
        '5': { item: 'sheep', rot: 0 }
      }
    }),
    // 第2关 5x4 = 20格，7件，引入 T 型折叠麻将机
    buildLevelFromMatrix({
      id: 'lv2',
      index: 1,
      name: 'Lv.2 · Family SUV',
      subtitle: 'Fit the folding Mahjong table inside!',
      momQuote: 'Dad: Rotate the Mahjong set — it snaps right in!',
      carTag: 'FAMILY SUV',
      reward: 70,
      grid: [
        ['0', '0', '1', '1', '1'],
        ['0', '0', '2', '1', '3'],
        ['4', '2', '2', '5', '3'],
        ['4', '4', '6', '5', '3']
      ],
      pieces: {
        '0': { item: 'orange', rot: 0 },
        '1': { item: 'mahjong', rot: 1 },
        '2': { item: 'chicken', rot: 2 },
        '3': { item: 'firework', rot: 1 },
        '4': { item: 'oil', rot: 0 },
        '5': { item: 'liquor', rot: 1 },
        '6': { item: 'sheep', rot: 0 }
      }
    }),
    // 第3关 5x5 含2个轮拱凸起 = 23格，引入 Z 型金华火腿，“就差一格”微虐上头！
    buildLevelFromMatrix({
      id: 'lv3',
      index: 2,
      name: 'Lv.3 · Wheel Arch Squeeze',
      subtitle: 'Tight corners around the SUV wheel arches',
      momQuote: 'Mom: Just two wheel arches — squeeze the ham in!',
      carTag: 'OFFROAD SUV',
      reward: 80,
      grid: [
        ['X', '0', '0', '1', 'X'],
        ['2', '2', '0', '1', '1'],
        ['2', '3', '3', '4', '1'],
        ['5', '5', '3', '4', '6'],
        ['5', '5', '3', '4', '6']
      ],
      pieces: {
        '0': { item: 'chicken', rot: 1 },
        '1': { item: 'ham', rot: 1 },
        '2': { item: 'oil', rot: 2 },
        '3': { item: 'nuts', rot: 3 },
        '4': { item: 'bacon', rot: 1 },
        '5': { item: 'orange', rot: 0 },
        '6': { item: 'liquor', rot: 1 }
      }
    }),
    // 第4关 6x5 含2个轮拱 = 28格，双 T 型礼盒咬合
    buildLevelFromMatrix({
      id: 'lv4',
      index: 3,
      name: 'Lv.4 · Grand Gift Haul',
      subtitle: 'Gifts for every aunt, uncle, and cousin!',
      momQuote: 'Auntie: Interlock the T-shapes for a perfect fit!',
      carTag: 'FAMILY MPV',
      reward: 90,
      grid: [
        ['X', '0', '0', '1', '1', 'X'],
        ['2', '0', '3', '1', '1', '4'],
        ['2', '3', '3', '5', '4', '4'],
        ['2', '6', '3', '5', '7', '4'],
        ['6', '6', '8', '5', '7', '7']
      ],
      pieces: {
        '0': { item: 'chicken', rot: 2 },
        '1': { item: 'orange', rot: 0 },
        '2': { item: 'firework', rot: 1 },
        '3': { item: 'mahjong', rot: 2 },
        '4': { item: 'seafood', rot: 3 },
        '5': { item: 'bacon', rot: 1 },
        '6': { item: 'oil', rot: 1 },
        '7': { item: 'tea', rot: 3 },
        '8': { item: 'sheep', rot: 0 }
      }
    }),
    // 第5关 6x6 含4角轮拱 = 32格，双 Z 型对称咬合
    buildLevelFromMatrix({
      id: 'lv5',
      index: 4,
      name: 'Lv.5 · Grandma Harvest',
      subtitle: 'Four wheel arches & 10 cozy treats',
      momQuote: 'Grandma: Take dumplings, tea & oil back home!',
      carTag: 'GRAND TOURER',
      reward: 100,
      grid: [
        ['X', '0', '0', '1', '1', 'X'],
        ['2', '2', '0', '1', '3', '3'],
        ['2', '4', '0', '5', '5', '3'],
        ['4', '4', '6', '6', '5', '7'],
        ['4', '8', '6', '6', '7', '7'],
        ['X', '8', '8', '9', '7', 'X']
      ],
      pieces: {
        '0': { item: 'nuts', rot: 2 },
        '1': { item: 'chicken', rot: 1 },
        '2': { item: 'oil', rot: 3 },
        '3': { item: 'tea', rot: 2 },
        '4': { item: 'ham', rot: 1 },
        '5': { item: 'dumpling', rot: 2 },
        '6': { item: 'orange', rot: 0 },
        '7': { item: 'seafood', rot: 3 },
        '8': { item: 'liquor', rot: 1 },
        '9': { item: 'sheep', rot: 0 }
      }
    }),
    // 第6关 6x6 含2轮拱 = 34格，除夕终极满载（含1x4巨无霸烟花炮筒）
    buildLevelFromMatrix({
      id: 'lv6',
      index: 5,
      name: 'Lv.6 · Lunar Eve Finale',
      subtitle: '10 treats + mega fireworks, 100% full!',
      momQuote: 'Everyone: Tuck in the 2027 Sheep and roll out!',
      carTag: '2027 SHEEP',
      reward: 120,
      grid: [
        ['X', '0', '0', '0', '0', 'X'],
        ['1', '1', '2', '2', '3', '3'],
        ['1', '1', '4', '2', '5', '3'],
        ['6', '4', '4', '2', '5', '3'],
        ['6', '7', '4', '8', '5', '9'],
        ['6', '7', '7', '7', '9', '9']
      ],
      pieces: {
        '0': { item: 'firework', rot: 1 },
        '1': { item: 'orange', rot: 0 },
        '2': { item: 'nuts', rot: 1 },
        '3': { item: 'seafood', rot: 2 },
        '4': { item: 'mahjong', rot: 3 },
        '5': { item: 'bacon', rot: 1 },
        '6': { item: 'liquor', rot: 1 },
        '7': { item: 'ham', rot: 2 },
        '8': { item: 'sheep', rot: 0 },
        '9': { item: 'chicken', rot: 1 }
      }
    })
  ];

  // 确定性种子 PRNG（Mulberry32）
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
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

  function hashString(str) {
    var h = 2166136261;
    var i;
    for (i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // 每日春运装车：从完整棋盘切割出 100% 精确可解的连通多格年货块
  function generateDailyLevel(dateKey) {
    var key = dateKey || getTodayKey();
    var rng = makeRng(hashString('nianhuo-2027-' + key));
    var rows = 5;
    var cols = 5;
    var grid = [];
    var r, c;
    for (r = 0; r < rows; r += 1) {
      var row = [];
      for (c = 0; c < cols; c += 1) {
        row.push(null);
      }
      grid.push(row);
    }
    // 两角轮拱
    grid[0][0] = 'X';
    grid[0][cols - 1] = 'X';

    var dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    var pieceChars = '0123456789abcdefghijklmnopqrstuvwxyz';
    var count = 0;
    var singlesCount = 0;

    function findNextEmpty() {
      // 优先从空邻格最少的格子开始，减少碎片单格
      var best = null;
      var bestDeg = 99;
      var rr, cc, d, nr, nc, deg;
      for (rr = 0; rr < rows; rr += 1) {
        for (cc = 0; cc < cols; cc += 1) {
          if (grid[rr][cc] !== null) continue;
          deg = 0;
          for (d = 0; d < 4; d += 1) {
            nr = rr + dirs[d][0];
            nc = cc + dirs[d][1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === null) {
              deg += 1;
            }
          }
          if (deg < bestDeg) {
            bestDeg = deg;
            best = [rr, cc];
          }
        }
      }
      return best;
    }

    var pieceGroups = {};
    while (true) {
      var start = findNextEmpty();
      if (!start) break;
      var ch = pieceChars.charAt(count);
      count += 1;
      var targetSize = rng() < 0.55 ? 4 : 3;
      var cells = [start];
      grid[start[0]][start[1]] = ch;

      while (cells.length < targetSize) {
        var frontier = [];
        var ci, d, nr, nc, exists, fi;
        for (ci = 0; ci < cells.length; ci += 1) {
          for (d = 0; d < 4; d += 1) {
            nr = cells[ci][0] + dirs[d][0];
            nc = cells[ci][1] + dirs[d][1];
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === null) {
              exists = false;
              for (fi = 0; fi < frontier.length; fi += 1) {
                if (frontier[fi][0] === nr && frontier[fi][1] === nc) {
                  exists = true;
                  break;
                }
              }
              if (!exists) frontier.push([nr, nc]);
            }
          }
        }
        if (frontier.length === 0) break;
        var pick = frontier[Math.floor(rng() * frontier.length)];
        grid[pick[0]][pick[1]] = ch;
        cells.push(pick);
      }

      // 若形成孤立单格，尽量并入相邻 <=3 格的块（保留最多 1 块 1x1 作为招财金羊）
      if (cells.length === 1 && singlesCount >= 1) {
        var merged = false;
        var dd, nrr, ncc, neighborCh;
        for (dd = 0; dd < 4; dd += 1) {
          nrr = start[0] + dirs[dd][0];
          ncc = start[1] + dirs[dd][1];
          if (nrr >= 0 && nrr < rows && ncc >= 0 && ncc < cols) {
            neighborCh = grid[nrr][ncc];
            if (neighborCh && neighborCh !== 'X' && neighborCh !== ch && pieceGroups[neighborCh].length <= 3) {
              grid[start[0]][start[1]] = neighborCh;
              pieceGroups[neighborCh].push(start);
              merged = true;
              break;
            }
          }
        }
        if (!merged) {
          pieceGroups[ch] = cells;
          singlesCount += 1;
        }
      } else {
        pieceGroups[ch] = cells;
        if (cells.length === 1) singlesCount += 1;
      }
    }

    var pool4 = ['orange', 'mahjong', 'nuts', 'ham', 'seafood', 'firework'];
    var pool3 = ['chicken', 'bacon', 'oil', 'tea', 'dumpling'];
    var pool2 = ['liquor', 'redbag', 'dumpling', 'tea'];
    var piecesMeta = {};
    var usedKeys = {};
    var keys = Object.keys(pieceGroups);
    var ki, gid, sz, list, chosen, pIdx;
    for (ki = 0; ki < keys.length; ki += 1) {
      gid = keys[ki];
      sz = pieceGroups[gid].length;
      if (sz === 1) {
        chosen = 'sheep';
      } else {
        list = sz >= 4 ? pool4 : (sz === 3 ? pool3 : pool2);
        chosen = list[Math.floor(rng() * list.length)];
        for (pIdx = 0; pIdx < list.length; pIdx += 1) {
          if (!usedKeys[list[pIdx]]) {
            chosen = list[pIdx];
            break;
          }
        }
      }
      usedKeys[chosen] = true;
      piecesMeta[gid] = {
        item: chosen,
        rot: Math.floor(rng() * 4)
      };
    }

    return buildLevelFromMatrix({
      id: 'daily-' + key,
      index: -1,
      name: 'Daily Trunk · ' + key.slice(5),
      subtitle: 'Today\'s 100% exact-fit puzzle',
      momQuote: 'Daily Spring Rush trunk — pack every cell!',
      carTag: 'DAILY RUSH',
      reward: 100,
      grid: grid,
      pieces: piecesMeta,
      isDaily: true
    });
  }

  var SKINS = [
    {
      id: 'crimson',
      name: 'Festive Crimson',
      desc: 'Classic Lunar New Year vermilion lacquer',
      cost: 0,
      bodyTop: '#C73826',
      bodyMid: '#A62417',
      bodyDark: '#78150C',
      trim: '#E8BC66',
      carpet: '#4B3228',
      carpetAlt: '#573B2F',
      slotBg: '#3D271E',
      slotBorder: '#6E4B3C',
      swatch: 'linear-gradient(135deg, #D94530, #971E12)'
    },
    {
      id: 'walnut',
      name: 'Warm Walnut',
      desc: 'Cozy wooden trim for ultimate calm',
      cost: 120,
      bodyTop: '#8F5B3C',
      bodyMid: '#6E4229',
      bodyDark: '#4D2B19',
      trim: '#E5C486',
      carpet: '#3E332B',
      carpetAlt: '#4A3D34',
      slotBg: '#322922',
      slotBorder: '#6A584A',
      swatch: 'linear-gradient(135deg, #A36C49, #5E3620)'
    },
    {
      id: 'goldcloud',
      name: 'Imperial Gold',
      desc: '2027 Year of the Sheep golden edition',
      cost: 240,
      bodyTop: '#D49A34',
      bodyMid: '#AC731B',
      bodyDark: '#7C4F0F',
      trim: '#FFF0B8',
      carpet: '#422521',
      carpetAlt: '#522F29',
      slotBg: '#341C18',
      slotBorder: '#82533D',
      swatch: 'linear-gradient(135deg, #F0C254, #9E6514)'
    }
  ];

  global.NHLevels = {
    ITEMS: ITEMS,
    LEVELS: HANDCRAFTED,
    SKINS: SKINS,
    normalizeCells: normalizeCells,
    rotateCellsCW: rotateCellsCW,
    getBounds: getBounds,
    getTodayKey: getTodayKey,
    generateDailyLevel: generateDailyLevel
  };
}(window));
