'use strict';
/* =====================================================================
 * 一划收干净 · HTML5 试玩版
 * 模块边界（便于以后迁移到微信小游戏）：
 *   Core      玩法规则 / 计分 / 随机数 / 盘面 / 单局状态（纯逻辑，无 DOM，可在 Node 运行）
 *   Store     本机存储（不可用时退回内存）
 *   Log       本机操作记录与导出
 *   Sound     WebAudio 合成音效
 *   Renderer  Canvas 绘制与动画（只读逻辑状态）
 *   Input     指针输入 → 格子序列
 *   App       界面流程控制
 * ===================================================================== */

/*CORE-START*/
const Core = (() => {
  'use strict';

  // ---- 所有计分与规则参数集中在这里 ----
  const CONFIG = Object.freeze({
    version: '0.3.0',        // 程序版本
    rulesVersion: 1,         // 规则版本：计分、盘面或生成方式改变时 +1
    cols: 6,
    rows: 7,
    kinds: 4,
    minPath: 3,              // 至少连接几个才能收走
    pointsPerItem: 10,       // 每收走一个（含顺带收走）得分
    sweepMinPath: 6,         // 手动路径达到几个触发“顺带收走”
    bonusTiers: Object.freeze([          // 长连奖励：只取满足条件的最高一档
      Object.freeze({ minLen: 6, bonus: 30 }),
      Object.freeze({ minLen: 9, bonus: 90 }),
    ]),
    roundMs: 90000,          // 限时模式：每局时长
    stepMoves: 25,           // 步数模式（主玩法、每日挑战）：每局可以成功连接几次
    shuffleFreezeMs: 1200,   // 自动重排时冻结计时与输入的时长
    firstBoardLongPath: 6,   // 首盘保证至少存在这么长的可连路径
  });

  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  // ---- 随机数：固定种子，可复现 ----
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashString(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function makeStream(seed, salt) {
    const next = mulberry32(hashString(String(seed) + '#' + salt));
    return { next, int: (n) => Math.floor(next() * n) };
  }
  // 局的结束条件：限时（默认，与 0.2 版相同）或步数
  const LIMIT_TIME = Object.freeze({ type: 'time' });
  function stepLimit(cfg) { return { type: 'moves', n: (cfg || CONFIG).stepMoves }; }
  // 规则指纹：用于判断一条记录能否用当前规则复盘。限时模式的指纹与 0.2 版完全相同
  function rulesHash(cfg, limit) {
    const c = cfg || CONFIG;
    const lim = limit && limit.type === 'moves' ? 'moves:' + limit.n : c.roundMs;
    const rules = [c.rulesVersion, c.cols, c.rows, c.kinds, c.minPath, c.pointsPerItem, c.sweepMinPath,
      c.bonusTiers.map((t) => t.minLen + ':' + t.bonus).join('|'), lim, c.firstBoardLongPath, 'mulberry32/fnv1a'];
    return hashString(rules.join(',')).toString(16).padStart(8, '0');
  }
  function dateKey(d) {
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dailySeed(d) { return 'daily-' + dateKey(d); }

  // ---- 盘面 ----
  function createBoard(cfg) {
    return { cols: cfg.cols, rows: cfg.rows, grid: new Array(cfg.cols * cfg.rows).fill(null), nextId: 1 };
  }
  const inB = (b, r, c) => r >= 0 && r < b.rows && c >= 0 && c < b.cols;
  const keyOf = (b, r, c) => r * b.cols + c;
  function at(b, r, c) { return inB(b, r, c) ? b.grid[r * b.cols + c] : null; }
  function adjacent(a, b) { return Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1; }

  function fillRandom(board, cfg, stream) {
    for (let i = 0; i < board.grid.length; i++) board.grid[i] = { id: board.nextId++, kind: stream.int(cfg.kinds) };
  }

  function pathIsWellFormed(board, path) {
    if (!Array.isArray(path) || path.length === 0) return false;
    const first = at(board, path[0].r, path[0].c);
    if (!first) return false;
    const seen = new Set();
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (!inB(board, p.r, p.c)) return false;
      const cell = board.grid[keyOf(board, p.r, p.c)];
      if (!cell || cell.kind !== first.kind) return false;
      const k = keyOf(board, p.r, p.c);
      if (seen.has(k)) return false;
      seen.add(k);
      if (i > 0 && !adjacent(path[i - 1], p)) return false;
    }
    return true;
  }

  // ---- 计分：预览和结算共用同一个函数 ----
  function bonusFor(len, cfg) {
    let best = 0;
    for (const t of cfg.bonusTiers) if (len >= t.minLen && t.bonus > best) best = t.bonus;
    return best;
  }
  function evaluateMove(board, path, cfg) {
    const len = Array.isArray(path) ? path.length : 0;
    const res = {
      valid: false, wellFormed: false, pathLen: len, kind: -1,
      pathCells: len ? path.map((p) => ({ r: p.r, c: p.c })) : [],
      sweepCells: [], sweepTriggered: false,
      count: 0, base: 0, bonus: 0, total: 0,
      needMore: Math.max(0, cfg.minPath - len),
    };
    if (!pathIsWellFormed(board, path)) return res;
    res.wellFormed = true;
    res.kind = at(board, path[0].r, path[0].c).kind;
    if (len < cfg.minPath) return res;
    if (len >= cfg.sweepMinPath) {
      res.sweepTriggered = true;
      const inPath = new Set(path.map((p) => keyOf(board, p.r, p.c)));
      const seen = new Set();
      for (const p of path) {
        for (const [dr, dc] of DIRS) {          // 只看上下左右，不含斜角，不递归
          const r = p.r + dr, c = p.c + dc;
          if (!inB(board, r, c)) continue;
          const k = keyOf(board, r, c);
          if (inPath.has(k) || seen.has(k)) continue;   // 路径内与重复相邻只算一次
          const cell = board.grid[k];
          if (cell && cell.kind === res.kind) { seen.add(k); res.sweepCells.push({ r, c }); }
        }
      }
    }
    res.count = len + res.sweepCells.length;
    res.base = res.count * cfg.pointsPerItem;
    res.bonus = bonusFor(len, cfg);          // 奖励只看手动路径长度，额外收走不会再次触发
    res.total = res.base + res.bonus;
    res.valid = true;
    return res;
  }

  // ---- 下落与补充 ----
  function gravityRefill(board, cfg, stream, refillLog) {
    const falls = [], spawns = [];
    for (let c = 0; c < board.cols; c++) {
      let write = board.rows - 1;
      for (let r = board.rows - 1; r >= 0; r--) {
        const it = board.grid[keyOf(board, r, c)];
        if (!it) continue;
        if (write !== r) {
          board.grid[keyOf(board, write, c)] = it;
          board.grid[keyOf(board, r, c)] = null;
          falls.push({ id: it.id, c, fromR: r, toR: write });
        }
        write--;
      }
      const missing = write + 1;
      for (let r = 0; r < missing; r++) {
        const kind = stream.int(cfg.kinds);
        refillLog.push(kind);
        const it = { id: board.nextId++, kind };
        board.grid[keyOf(board, r, c)] = it;
        spawns.push({ id: it.id, c, fromR: r - missing, toR: r, kind });
      }
    }
    return { falls, spawns };
  }

  // ---- 合法操作检测 ----
  // 网格中任意 >=3 个连通的同类一定包含一条长度 3 的简单路径（3 点连通树必为路径）
  function hasLegalMove(board, cfg) {
    const n = board.grid.length, seen = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (seen[i] || !board.grid[i]) continue;
      const kind = board.grid[i].kind;
      let count = 0;
      const stack = [i];
      seen[i] = 1;
      while (stack.length) {
        const k = stack.pop();
        count++;
        if (count >= cfg.minPath) return true;
        const r = Math.floor(k / board.cols), c = k % board.cols;
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (!inB(board, nr, nc)) continue;
          const nk = keyOf(board, nr, nc);
          if (!seen[nk] && board.grid[nk] && board.grid[nk].kind === kind) { seen[nk] = 1; stack.push(nk); }
        }
      }
    }
    return false;
  }

  function findPath(board, len) {
    const used = new Uint8Array(board.grid.length);
    const path = [];
    function dfs(r, c, kind) {
      const k = keyOf(board, r, c);
      path.push({ r, c }); used[k] = 1;
      if (path.length >= len) return true;
      for (const [dr, dc] of DIRS) {
        const nr = r + dr, nc = c + dc;
        if (!inB(board, nr, nc)) continue;
        const nk = keyOf(board, nr, nc);
        if (used[nk]) continue;
        const cell = board.grid[nk];
        if (cell && cell.kind === kind && dfs(nr, nc, kind)) return true;
      }
      path.pop(); used[k] = 0;
      return false;
    }
    for (let r = 0; r < board.rows; r++) for (let c = 0; c < board.cols; c++) {
      const cell = at(board, r, c);
      if (cell && dfs(r, c, cell.kind)) return path.slice();
    }
    return null;
  }

  function plantLongPath(board, cfg, stream, len) {
    for (let tries = 0; tries < 500; tries++) {
      const r0 = stream.int(board.rows), c0 = stream.int(board.cols);
      const path = [{ r: r0, c: c0 }];
      const used = new Set([keyOf(board, r0, c0)]);
      let ok = true;
      while (path.length < len) {
        const last = path[path.length - 1];
        const opts = [];
        for (const [dr, dc] of DIRS) {
          const r = last.r + dr, c = last.c + dc;
          if (inB(board, r, c) && !used.has(keyOf(board, r, c))) opts.push({ r, c });
        }
        if (!opts.length) { ok = false; break; }
        const nx = opts[stream.int(opts.length)];
        path.push(nx); used.add(keyOf(board, nx.r, nx.c));
      }
      if (!ok) continue;
      const kind = stream.int(cfg.kinds);
      for (const p of path) board.grid[keyOf(board, p.r, p.c)].kind = kind;
      return path;
    }
    return null;
  }

  // 重排：只交换位置，种类数量不变；直到存在合法操作
  function shuffleBoard(board, cfg, stream) {
    const before = board.grid.map((it) => (it ? it.id : 0)).join(',');
    const items = board.grid.slice();
    if (items.some((x) => !x)) throw new Error('shuffle expects a full board');
    let tries = 0, ok = false;
    while (tries++ < 60) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = stream.int(i + 1);
        const t = items[i]; items[i] = items[j]; items[j] = t;
      }
      for (let i = 0; i < items.length; i++) board.grid[i] = items[i];
      if (hasLegalMove(board, cfg) && board.grid.map((it) => it.id).join(',') !== before) { ok = true; break; }
    }
    if (!ok) {
      // 兜底：把数量最多的一类中的三个换到左上角一行
      const counts = new Array(cfg.kinds).fill(0);
      board.grid.forEach((it) => counts[it.kind]++);
      const kind = counts.indexOf(Math.max(...counts));
      for (let c = 0; c < cfg.minPath; c++) {
        const target = keyOf(board, 0, c);
        if (board.grid[target].kind === kind) continue;
        let src = -1;
        for (let i = 0; i < board.grid.length; i++) {
          const r = Math.floor(i / board.cols);
          if (board.grid[i].kind === kind && !(r === 0 && i % board.cols < cfg.minPath)) { src = i; break; }
        }
        const t = board.grid[target]; board.grid[target] = board.grid[src]; board.grid[src] = t;
      }
    }
    const moves = board.grid.map((it, i) => ({ id: it.id, r: Math.floor(i / board.cols), c: i % board.cols }));
    return { moves };
  }

  // ---- 单局状态（计时用外部传入的时间，便于测试与复现） ----
  class Round {
    constructor(opts) {
      const cfg = this.cfg = (opts && opts.config) || CONFIG;
      this.seed = String(opts.seed);
      this.mode = opts.mode || 'main';
      this.tutorial = !!opts.tutorial;
      this.limit = opts.limit && opts.limit.type === 'moves' ? { type: 'moves', n: opts.limit.n } : LIMIT_TIME;
      this.remainingMoves = this.limit.type === 'moves' ? this.limit.n : null;
      this.activeMs = 0;            // 开局以来实际在玩的时间（不含暂停、重排冻结、教学），两种模式都记
      this.lastCommitActiveMs = 0;
      this.rInit = makeStream(this.seed, 'init');
      this.rRefill = makeStream(this.seed, 'refill');
      this.rShuffle = makeStream(this.seed, 'shuffle');
      this.rAssist = makeStream(this.seed, 'assist');
      this.board = createBoard(cfg);
      fillRandom(this.board, cfg, this.rInit);
      this.plantedPath = null;
      if (cfg.firstBoardLongPath > 0 && !findPath(this.board, cfg.firstBoardLongPath)) {
        this.plantedPath = plantLongPath(this.board, cfg, this.rInit, cfg.firstBoardLongPath);
      }
      if (!hasLegalMove(this.board, cfg)) shuffleBoard(this.board, cfg, this.rShuffle);
      this.initialLayout = this.board.grid.map((it) => it.kind);
      this.refillLog = [];
      this.moves = [];
      this.events = [];
      this.phase = 'ready';           // ready → playing → ended
      this.started = false;
      this.paused = false;
      this.freezeMs = 0;
      this.remainingMs = cfg.roundMs;
      this.lastTick = null;
      this.score = 0; this.longest = 0; this.collected = 0;
      this.commits = 0; this.sweeps = 0; this.shuffles = 0; this.cancels = 0;
      this.path = null; this.pathKind = -1;
      this.resultTaken = false;
      this.moveLog = [];            // 每次合法操作：得分、本次补充的种类、重排后布局（复盘用）
      // 可选的格子闸门：由画面层提供，只有“画面与逻辑一致、位置稳定”的格子才能被选中
      this.cellGate = (opts && opts.cellGate) || null;
    }
    canInput() { return this.phase !== 'ended' && !this.paused && this.freezeMs <= 0; }
    get timerRunning() { return this.phase === 'playing' && !this.paused && this.freezeMs <= 0; }
    emit(e) { this.events.push(e); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    tick(now) {
      if (this.lastTick === null) { this.lastTick = now; return; }
      let dt = now - this.lastTick;
      this.lastTick = now;
      if (!(dt > 0)) return;
      if (this.paused || this.phase === 'ended') return;
      if (this.freezeMs > 0) { const use = Math.min(this.freezeMs, dt); this.freezeMs -= use; dt -= use; }
      if (!this.tutorial && dt > 0) this.activeMs += dt;
      if (this.limit.type === 'time' && this.phase === 'playing' && !this.tutorial && dt > 0) {
        this.remainingMs -= dt;
        if (this.remainingMs <= 0) { this.remainingMs = 0; this.end(); }
      }
    }
    end() {
      if (this.phase === 'ended') return;
      this.phase = 'ended';
      this.path = null;
      this.emit({ type: 'end' });
    }
    pause(now) {
      this.tick(now);
      if (this.phase === 'ended' || this.paused) return false;
      this.paused = true;
      this.path = null;
      return true;
    }
    resume(now) {
      if (!this.paused) return false;
      this.paused = false;
      this.lastTick = now;
      return true;
    }

    beginPath(r, c, now) {
      if (now !== undefined) this.tick(now);
      if (!this.canInput()) return false;
      const cell = at(this.board, r, c);
      if (!cell) return false;
      if (this.cellGate && !this.cellGate(r, c)) return false;
      this.path = [{ r, c }];
      this.pathKind = cell.kind;
      return true;
    }
    // 单步：返回 'add' | 'back' | 'reject' | 'locked' | 'none'
    stepTo(r, c) {
      const p = this.path;
      if (!p || !this.canInput()) return 'none';
      if (!inB(this.board, r, c)) return 'reject';
      if (p.length >= 2) {
        const prev = p[p.length - 2];
        if (prev.r === r && prev.c === c) { p.pop(); return 'back'; }
      }
      const last = p[p.length - 1];
      if (!adjacent(last, { r, c })) return 'reject';
      if (this.cellGate && !this.cellGate(r, c)) return 'locked';
      const cell = at(this.board, r, c);
      if (!cell || cell.kind !== this.pathKind) return 'reject';
      for (const q of p) if (q.r === r && q.c === c) return 'reject';
      p.push({ r, c });
      return 'add';
    }
    // 指向某格：同行/同列时逐格推进（防止快速滑动漏格），斜向忽略
    dragToward(r, c) {
      const out = [];
      for (let guard = 0; guard < 16; guard++) {
        if (!this.path || !this.canInput()) break;
        const last = this.path[this.path.length - 1];
        if (last.r === r && last.c === c) break;
        let nr, nc;
        if (last.r === r) { nr = r; nc = last.c + Math.sign(c - last.c); }
        else if (last.c === c) { nc = c; nr = last.r + Math.sign(r - last.r); }
        else break;
        const res = this.stepTo(nr, nc);
        out.push(res);
        if (res !== 'add' && res !== 'back') break;
      }
      return out;
    }
    cancelPath() { this.path = null; }
    preview() { return this.path ? evaluateMove(this.board, this.path, this.cfg) : null; }

    release(now) {
      if (now !== undefined) this.tick(now);
      const p = this.path;
      this.path = null;
      if (!p) return { status: 'none' };
      if (!this.canInput()) return { status: 'blocked' };
      if (this.cellGate && !p.every((q) => this.cellGate(q.r, q.c))) { this.cancels++; this.emit({ type: 'cancel', path: p, ev: null, locked: true }); return { status: 'cancel' }; }
      const ev = evaluateMove(this.board, p, this.cfg);
      if (!ev.valid) {
        this.cancels++;
        const e = { type: 'cancel', path: p, ev };
        this.emit(e);
        return { status: 'cancel', ev };
      }
      return this.applyMove(ev, now);
    }

    applyMove(ev, now) {
      const b = this.board, cfg = this.cfg;
      const removed = [];
      ev.pathCells.forEach((p, i) => { const it = at(b, p.r, p.c); removed.push({ id: it.id, kind: it.kind, r: p.r, c: p.c, role: 'path', order: i }); });
      ev.sweepCells.forEach((p, i) => { const it = at(b, p.r, p.c); removed.push({ id: it.id, kind: it.kind, r: p.r, c: p.c, role: 'sweep', order: i }); });
      for (const x of removed) b.grid[keyOf(b, x.r, x.c)] = null;
      this.score += ev.total;
      this.collected += ev.count;
      this.commits++;
      if (ev.sweepTriggered) this.sweeps++;
      if (ev.pathLen > this.longest) this.longest = ev.pathLen;
      this.moves.push(ev.pathCells.map((p) => [p.r, p.c]));
      let firstCommit = false;
      if (!this.started && !this.tutorial) {
        this.started = true;
        this.phase = 'playing';
        firstCommit = true;
        if (now !== undefined) this.lastTick = now;
      }
      // 有效游戏时间：限时模式 = 已用掉的倒计时；步数模式 = 开局以来实际在玩的时间。都不含暂停与重排冻结
      const gameMs = !this.started ? null : this.limit.type === 'time' ? Math.round(cfg.roundMs - this.remainingMs) : Math.round(this.activeMs);
      const thinkMs = Math.round(this.activeMs - this.lastCommitActiveMs);   // 距上一次成功连接的思考+操作时间
      this.lastCommitActiveMs = this.activeMs;
      if (this.remainingMoves !== null) this.remainingMoves--;
      const r0 = this.refillLog.length;
      const g = gravityRefill(b, cfg, this.rRefill, this.refillLog);
      const refill = this.refillLog.slice(r0).join('');
      let shuffle = null, shuffleLayout = null;
      if (!hasLegalMove(b, cfg)) {
        shuffle = shuffleBoard(b, cfg, this.rShuffle);
        shuffleLayout = b.grid.map((it) => it.kind).join('');
        this.shuffles++;
        this.freezeMs = cfg.shuffleFreezeMs;
      }
      this.moveLog.push({ total: ev.total, refill, shuffleLayout });
      const e = { type: 'commit', ev, removed, falls: g.falls, spawns: g.spawns, shuffle, shuffleLayout, refill, gameMs, thinkMs, remainingMoves: this.remainingMoves, moveIndex: this.commits, firstCommit, score: this.score };
      this.emit(e);
      if (this.remainingMoves !== null && this.remainingMoves <= 0 && !this.tutorial) this.end();   // 步数用完：这一步结算完再结束
      return { status: 'commit', ev, event: e };
    }

    // 教学专用：保证当前盘面有一条足够长的路径
    ensureLongPath(len) {
      let p = findPath(this.board, len);
      if (!p) p = plantLongPath(this.board, this.cfg, this.rAssist, len);
      return p;
    }

    takeResult() {
      if (this.phase !== 'ended' || this.resultTaken) return null;
      this.resultTaken = true;
      return {
        score: this.score, longest: this.longest, collected: this.collected,
        commits: this.commits, sweeps: this.sweeps, shuffles: this.shuffles,
        seed: this.seed, mode: this.mode, limit: this.limit, activeMs: Math.round(this.activeMs),
      };
    }
    snapshot() {
      return {
        grid: this.board.grid.map((it) => (it ? it.id + ':' + it.kind : '-')).join(','),
        score: this.score, longest: this.longest, collected: this.collected,
        commits: this.commits, sweeps: this.sweeps, shuffles: this.shuffles,
        refill: this.refillLog.join(''), initial: this.initialLayout.join(''),
      };
    }
  }

  // 用种子 + 路径序列重放一局，用于检验可复现性
  function replay(seed, moves, opts) {
    const r = new Round(Object.assign({ seed }, opts || {}));
    let now = 0;
    r.tick(now);
    for (const m of moves) {
      now += r.freezeMs;           // 跳过重排冻结期
      r.tick(now);
      if (!r.beginPath(m[0][0], m[0][1], now)) break;
      for (let i = 1; i < m.length; i++) r.dragToward(m[i][0], m[i][1]);
      r.release(now);
    }
    return r;
  }

  // 复盘校验：
  //  A. 只用记录里的初始布局、路径、补充序列和重排后布局重建整局（不依赖随机数实现）；
  //  B. 若有种子，再用种子重新生成，确认初始布局、补充顺序、重排与记录一致。
  function verifyRecord(rec, cfgIn) {
    const cfg = cfgIn || CONFIG;
    const problems = [];
    const lim = rec.limit && rec.limit.type === 'moves' ? rec.limit : LIMIT_TIME;   // 0.2 版的记录没有 limit，都是限时模式
    if (rec.rulesHash && rec.rulesHash !== rulesHash(cfg, lim)) problems.push('规则指纹不同：' + rec.rulesHash + ' ≠ ' + rulesHash(cfg, lim));
    const layout = String(rec.initialLayout || '');
    const b = createBoard(cfg);
    if (layout.length !== b.grid.length || /[^0-9]/.test(layout)) return { ok: false, problems: problems.concat('初始布局格式不对'), score: 0 };
    for (let i = 0; i < b.grid.length; i++) b.grid[i] = { id: b.nextId++, kind: +layout[i] };
    let score = 0, applied = 0;
    const moves = rec.moves || [];
    if (lim.type === 'moves' && moves.length > lim.n) problems.push('步数模式只有 ' + lim.n + ' 步，记录里有 ' + moves.length + ' 步');
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      const path = (m.path || []).map((q) => ({ r: q[0], c: q[1] }));
      const ev = evaluateMove(b, path, cfg);
      if (!ev.valid) { problems.push('第 ' + (i + 1) + ' 步路径在复盘盘面上无效'); break; }
      if (ev.total !== m.total) problems.push('第 ' + (i + 1) + ' 步得分不符：复盘 ' + ev.total + '，记录 ' + m.total);
      score += ev.total;
      for (const q of ev.pathCells.concat(ev.sweepCells)) b.grid[keyOf(b, q.r, q.c)] = null;
      const q = String(m.refill || '');
      let k = 0, short = false;
      const feed = { int: () => { if (k >= q.length) { short = true; return 0; } return +q[k++]; } };
      gravityRefill(b, cfg, feed, []);
      if (short || k !== q.length) { problems.push('第 ' + (i + 1) + ' 步补充数量与记录不符'); break; }
      const dead = !hasLegalMove(b, cfg);
      if (m.shuffle) {
        if (!dead) problems.push('第 ' + (i + 1) + ' 步记录了重排，但盘面并非无解');
        const before = b.grid.map((it) => it.kind).sort().join(''), after = String(m.shuffle).split('').sort().join('');
        if (before !== after || m.shuffle.length !== b.grid.length) { problems.push('第 ' + (i + 1) + ' 步重排改变了种类数量'); break; }
        for (let j = 0; j < b.grid.length; j++) b.grid[j].kind = +m.shuffle[j];
        if (!hasLegalMove(b, cfg)) problems.push('第 ' + (i + 1) + ' 步重排后仍无解');
      } else if (dead) problems.push('第 ' + (i + 1) + ' 步后盘面无解，但记录里没有重排');
      applied++;
    }
    if (rec.finalScore !== undefined && rec.finalScore !== score && applied === moves.length) problems.push('总分不符：复盘 ' + score + '，记录 ' + rec.finalScore);
    let seedCheck = null;
    if (rec.seed !== undefined && rec.seed !== null) {
      const r = replay(rec.seed, moves.map((m) => m.path), { config: cfg, limit: lim });
      seedCheck = { initialLayout: r.initialLayout.join('') === layout, moves: r.moveLog.length === moves.length, refill: true, shuffle: true, score: r.score === score };
      r.moveLog.forEach((x, i) => {
        if (!moves[i]) return;
        if (x.refill !== String(moves[i].refill || '')) seedCheck.refill = false;
        if ((x.shuffleLayout || null) !== (moves[i].shuffle || null)) seedCheck.shuffle = false;
      });
      for (const key in seedCheck) if (!seedCheck[key]) problems.push('用种子重新生成时不一致：' + key);
    }
    return { ok: problems.length === 0, problems, score, applied, seedCheck };
  }

  return {
    CONFIG, DIRS, rulesHash, verifyRecord, stepLimit, LIMIT_TIME, mulberry32, hashString, makeStream, dateKey, dailySeed,
    createBoard, fillRandom, at, adjacent, pathIsWellFormed, evaluateMove, bonusFor,
    gravityRefill, hasLegalMove, findPath, plantLongPath, shuffleBoard, Round, replay,
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Core;
/*CORE-END*/

/* ============================ Native ============================ */
// 小红书小工具容器能力：只调用在线文档公开的 window.xhs.miniTool 方法，调用前核对客户端版本与方法
const Native = (() => {
  let buildVersion = null, readyP = null;
  function miniTool() { return (window.xhs && window.xhs.miniTool) || null; }
  function readBuildVersion(lo) {
    const env = lo && lo.miniToolEnv;
    const v = env && env.buildVersion;
    if (typeof v !== 'number' && typeof v !== 'string') return null;
    if (!/^[1-9]\d{6,}$/.test(String(v))) return null;
    const n = Number(v);
    return Number.isSafeInteger(n) ? n : null;
  }
  function withTimeout(p, ms) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('timeout')), ms);
      Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
    });
  }
  function ready() {
    if (readyP) return readyP;
    readyP = (async () => {
      const xhs = window.xhs;
      buildVersion = readBuildVersion(xhs && xhs.launchOptions);
      if (buildVersion !== null) return;
      const m = miniTool();
      if (!m || typeof m.getLaunchOptions !== 'function') return;
      try { buildVersion = readBuildVersion(await withTimeout(m.getLaunchOptions(), 2500)); } catch (e) { buildVersion = null; }
    })();
    return readyP;
  }
  // 例如 9462004 → 9462（客户端 9.46.2）；版本未知时一律视为不满足
  function atLeast(min) { return buildVersion !== null && Math.floor(buildVersion / 1000) >= min; }
  function api(min, names) {
    const m = miniTool();
    if (!atLeast(min) || !m) return null;
    for (const n of names) if (typeof m[n] !== 'function') return null;
    return m;
  }
  let lastVib = 0;
  function vibrate(strong) {
    const now = Date.now();
    if (now - lastVib < 80) return;          // 避免高频触发
    lastVib = now;
    const m = api(9500, ['vibrateShort']);
    if (!m) return;
    try {
      const p = m.vibrateShort({ type: strong ? 'medium' : 'light' });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (e) { /* 不影响游戏 */ }
  }
  return { ready, atLeast, api, withTimeout, vibrate, get buildVersion() { return buildVersion; } };
})();

/* ============================ Store ============================ */
// 正常业务只读写容器 Storage（客户端 9.46+）。版本未知、SDK / 方法缺失、读写失败时只保存在本次打开的内存里，
// 不回退到 localStorage 等浏览器存储，并如实提示“未保存”。
const Store = (() => {
  const PREFIX = 'yihua.v1.';
  const KEYS = ['settings', 'tutorialDone', 'best', 'bestSteps', 'dailyBestSteps', 'log'];
  const mem = Object.create(null);       // 本次会话里每个 key 的最新值（JSON 字符串）
  const stored = Object.create(null);    // 已确认写入容器 Storage 的值
  const failed = new Set();              // 最近一次写入失败的 key
  const readFailed = new Set();          // 读取失败的 key：为避免覆盖旧数据，本次不再写入
  const chain = Object.create(null);     // 每个 key 的写入串行队列
  let mt = null, ok = false;

  async function load() {
    await Native.ready();
    mt = Native.api(9460, ['setStorage', 'getStorage']);
    ok = !!mt;
    if (!ok) return;
    await Promise.all(KEYS.map(async (k) => {
      try {
        const r = await Native.withTimeout(mt.getStorage({ key: PREFIX + k }), 2500);
        const d = r && r.data;
        if (d === null || d === undefined || d === '') return;     // 无缓存（iOS 不存在时返回 ""）
        if (typeof d !== 'string') throw new Error('bad data');
        JSON.parse(d);
        stored[k] = d;
        if (!(k in mem)) mem[k] = d;
      } catch (e) {
        readFailed.add(k);
      }
    }));
  }
  function parse(raw, def) {
    if (raw === undefined || raw === null || raw === '') return def;
    try { return JSON.parse(raw); } catch (e) { return def; }
  }
  function get(key, def) { return parse(mem[key], def); }
  // 返回 Promise<boolean>：true 表示容器 Storage 已确认写入
  function set(key, val) {
    let raw;
    try { raw = JSON.stringify(val); } catch (e) { return Promise.resolve(false); }
    if (typeof raw !== 'string') return Promise.resolve(false);
    mem[key] = raw;
    if (!ok || readFailed.has(key)) { failed.add(key); return Promise.resolve(false); }
    const run = () => {
      if (mem[key] !== raw) return mem[key] === stored[key];   // 已有更新的值排在后面，跳过这次旧写入
      return Promise.resolve().then(() => mt.setStorage({ key: PREFIX + key, data: raw })).then((r) => {
        if (r && r.errMsg === 'setStorage:ok') { stored[key] = raw; if (mem[key] === raw) failed.delete(key); return true; }
        failed.add(key); return false;
      }, () => { failed.add(key); return false; });
    };
    chain[key] = (chain[key] || Promise.resolve()).then(run, run);
    return chain[key];
  }
  return {
    load, get, set,
    available: () => ok,                                                     // 容器存储是否可用
    persisted: (key) => ok && !failed.has(key) && !readFailed.has(key),      // 这个 key 当前没有写入失败
    readFailed: (key) => readFailed.has(key),
    storedValue: (key, def) => parse(stored[key], def),                      // 下次打开会读到的值
    unsavedKeys: () => [...failed],
  };
})();

/* ============================ Log ============================ */
// 只记录复盘与观察需要的字段；导出时按局整理，可用 Core.verifyRecord 校验复盘
const Log = (() => {
  const MAX_EVENTS = 6000;
  const MAX_CHARS = 700000;      // 容器 Storage 单个 key 上限 1MB，记录控制在约 0.7MB 以内
  let list = [];
  function load() { const v = Store.get('log', []); list = Array.isArray(v) ? v : []; }
  const session = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let roundSeq = 0;
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer); saveTimer = null;
    while (list.length > 50 && JSON.stringify(list).length > MAX_CHARS) list = list.slice(Math.floor(list.length / 4));
    return Store.set('log', list);
  }
  function push(type, data) {
    const e = Object.assign({ t: Date.now(), s: session, type }, data || {});
    list.push(e);
    if (list.length > MAX_EVENTS) list = list.slice(list.length - MAX_EVENTS);
    if (!saveTimer) saveTimer = setTimeout(save, 1500);
    return e;
  }
  function newRoundId() { roundSeq++; return session + '-' + roundSeq; }
  function all() { return list.slice(); }
  function clear() { list = []; save(); }

  // 按 roundId 整理出可复盘的局
  function rounds() {
    const map = new Map();
    for (const e of list) {
      if (!e.rid) continue;
      if (e.type === 'round_start') {
        if (e.tutorial) continue;
        map.set(e.rid, {
          roundId: e.rid, mode: e.mode, limit: e.limit || { type: 'time' }, seed: e.seed, rulesVersion: e.rulesVersion, rulesHash: e.rulesHash,
          appVersion: e.appVersion, initialLayout: e.initialLayout, startedAt: new Date(e.t).toISOString(),
          moves: [], ended: false, finalScore: undefined, complete: true,
        });
      } else {
        const r = map.get(e.rid);
        if (!r) continue;                 // 开局记录已被裁掉，这局无法复盘
        if (e.type === 'move') {
          if (e.n !== r.moves.length + 1) r.complete = false;
          r.moves.push({ path: e.path, gameMs: e.gameMs, thinkMs: e.thinkMs, total: e.total, sweep: e.sweep, refill: e.refill, shuffle: e.shuffle || null });
        } else if (e.type === 'round_end') { r.ended = true; r.finalScore = e.score; }
        else if (e.type === 'abandon') { r.abandonedScore = e.score; }
      }
    }
    return [...map.values()];
  }
  function exportObject() {
    return {
      app: '一划收干净', appVersion: Core.CONFIG.version,
      exportedAt: new Date().toISOString(),
      note: '本机原始操作记录，仅用于观察理解难度与重复游玩；不是用户留存数据，也没有上传。',
      rules: { rulesVersion: Core.CONFIG.rulesVersion, rulesHashTimed: Core.rulesHash(Core.CONFIG), rulesHashSteps: Core.rulesHash(Core.CONFIG, Core.stepLimit(Core.CONFIG)), config: Core.CONFIG },
      fields: { gameMs: '限时模式 = 已用掉的倒计时；步数模式 = 开局以来实际在玩的时间（都不含暂停与重排冻结）', thinkMs: '距上一次成功连接的时间（0.3 版起才有）', limit: '{type:"time"} 限时 / {type:"moves",n} 步数（0.2 版记录没有此字段，都是限时）' },
      replayHowTo: '每局 initialLayout 为 6×7 盘面从左上逐行的种类（0 圆 1 方 2 花 3 星）。每步 path 为 [行,列]，refill 为收走后按列从左到右、每列从上到下补入的种类，shuffle 为自动重排后的整盘种类。随机数为 mulberry32，种子由 FNV-1a(seed + "#init" / "#refill" / "#shuffle") 得到。',
      rounds: rounds(),
      events: list,
    };
  }
  function summary() {
    const rs = rounds();
    const ends = list.filter((e) => e.type === 'round_end');
    const moves = list.filter((e) => e.type === 'move');
    const sessions = new Set(list.map((e) => e.s)).size;
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    const replayable = rs.filter((r) => r.complete && r.ended);
    let verified = 0;
    for (const r of replayable) { try { if (Core.verifyRecord(r).ok) verified++; } catch (err) {} }
    return {
      events: list.length, sessions,
      roundsStarted: rs.length, roundsFinished: ends.length,
      restarts: list.filter((e) => e.type === 'restart').length,
      pauses: list.filter((e) => e.type === 'pause').length,
      avgScore: Math.round(avg(ends.map((e) => e.score))),
      maxScore: ends.reduce((m, e) => Math.max(m, e.score), 0),
      avgPath: avg(moves.map((e) => e.path.length)).toFixed(2),
      sweepRate: moves.length ? Math.round((moves.filter((e) => e.sweep > 0).length / moves.length) * 100) : 0,
      replayable: replayable.length, verified,
      saved: Store.persisted('log'),
      byMode: (() => {
        const modeOf = new Map(list.filter((e) => e.type === 'round_start' && !e.tutorial).map((e) => [e.rid, (e.limit && e.limit.type === 'moves') ? 'steps' : 'timed']));
        const out = {};
        for (const k of ['steps', 'timed']) {
          const en = ends.filter((e) => modeOf.get(e.rid) === k), mv = moves.filter((e) => modeOf.get(e.rid) === k);
          const th = mv.filter((e) => typeof e.thinkMs === 'number').map((e) => e.thinkMs);
          out[k] = { rounds: en.length, avgScore: Math.round(avg(en.map((e) => e.score))), avgPath: avg(mv.map((e) => e.path.length)).toFixed(2),
            sweepRate: mv.length ? Math.round((mv.filter((e) => e.sweep > 0).length / mv.length) * 100) : 0,
            perMove: mv.length ? Math.round(avg(mv.map((e) => e.total))) : 0, thinkS: th.length ? (avg(th) / 1000).toFixed(1) : '—' };
        }
        return out;
      })(),
    };
  }
  window.addEventListener('pagehide', save);
  return { load, push, all, clear, exportObject, summary, save, rounds, newRoundId };
})();

/* ============================ Sound ============================ */
const Sound = (() => {
  let ctx = null, master = null, enabled = true;
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31];
  function unlock() {
    if (!enabled) return;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) { ctx = null; }
  }
  function ready() { return enabled && ctx && ctx.state === 'running'; }
  function tone(freq, dur, opts) {
    if (!ready()) return;
    const o = opts || {};
    const t0 = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * o.slide), t0 + dur);
    const vol = o.vol === undefined ? 0.25 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }
  const note = (i) => 523.25 * Math.pow(2, SCALE[Math.min(i, SCALE.length - 1)] / 12);
  return {
    unlock,
    setEnabled(v) { enabled = !!v; if (enabled) unlock(); else if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {}); },
    get enabled() { return enabled; },
    get state() { return ctx ? ctx.state : 'none'; },
    step(i) { tone(note(i), 0.12, { type: 'triangle', vol: 0.18 }); },
    back() { tone(392, 0.07, { type: 'sine', vol: 0.1 }); },
    cancel() { tone(220, 0.16, { type: 'sine', vol: 0.15, slide: 0.7 }); },
    commit(len, sweep) {
      const base = Math.min(len, 9);
      tone(note(base), 0.18, { type: 'triangle', vol: 0.22 });
      tone(note(base + 2), 0.22, { type: 'sine', vol: 0.16, delay: 0.06 });
      if (sweep) { for (let i = 0; i < 4; i++) tone(note(base + 3 + i), 0.12, { type: 'sine', vol: 0.12, delay: 0.12 + i * 0.05 }); }
    },
    shuffle() { tone(330, 0.25, { type: 'sine', vol: 0.15, slide: 1.5 }); },
    tick() { tone(880, 0.05, { type: 'square', vol: 0.05 }); },
    end() { tone(659, 0.2, { vol: 0.2 }); tone(523, 0.35, { vol: 0.2, delay: 0.18 }); },
  };
})();

/* ============================ Renderer ============================ */
const Renderer = (() => {
  const KINDS = [
    { name: '圆圆', fill: '#FF7A6B', dark: '#C9473D', blush: '#FFC2B8' },  // 圆形
    { name: '方方', fill: '#45A8F5', dark: '#256FB0', blush: '#BFE2FF' },  // 圆角方块
    { name: '花花', fill: '#FFC83A', dark: '#C98D00', blush: '#FFE9A6' },  // 花形
    { name: '星星', fill: '#A07BFF', dark: '#6A45CC', blush: '#DCCBFF' },  // 星形
  ];
  const cfg = Core.CONFIG;
  let canvas, ctx, dpr = 1, cell = 60, pad = 10, W = 0, H = 0;
  let caches = [];
  const sprites = new Map();
  let ghosts = [], particles = [], floaters = [], rings = [], timed = [];
  let shake = null;
  let busyUntil = 0;
  let hint = null;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function roundRectPath(p, x, y, w, h, r) {
    p.moveTo(x + r, y);
    p.arcTo(x + w, y, x + w, y + h, r);
    p.arcTo(x + w, y + h, x, y + h, r);
    p.arcTo(x, y + h, x, y, r);
    p.arcTo(x, y, x + w, y, r);
    p.closePath();
  }
  function shapePath(kind, R) {
    const p = new Path2D();
    if (kind === 0) p.arc(0, 0, R * 0.86, 0, Math.PI * 2);
    else if (kind === 1) { const s = R * 1.52; roundRectPath(p, -s / 2, -s / 2, s, s, R * 0.4); }
    else if (kind === 2) {
      const pr = R * 0.44, d = R * 0.5;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * 2 * Math.PI / 5;
        const x = Math.cos(a) * d, y = Math.sin(a) * d + R * 0.03;
        p.moveTo(x + pr, y); p.arc(x, y, pr, 0, Math.PI * 2);
      }
      p.moveTo(R * 0.46, R * 0.03); p.arc(0, R * 0.03, R * 0.46, 0, Math.PI * 2);
    } else {
      const ro = R * 0.98, ri = R * 0.5;
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const rr = i % 2 ? ri : ro;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr + R * 0.07;
        if (i) p.lineTo(x, y); else p.moveTo(x, y);
      }
      p.closePath();
    }
    return p;
  }
  function paintKind(g, kind, cx, cy, R) {
    const k = KINDS[kind];
    const p = shapePath(kind, R);
    g.save();
    g.translate(cx, cy);
    g.lineJoin = 'round';
    // 柔和底影
    g.save(); g.translate(0, R * 0.1); g.fillStyle = 'rgba(120,70,40,.18)'; g.fill(p); g.restore();
    g.lineWidth = R * (kind === 3 ? 0.22 : 0.14);
    g.strokeStyle = k.dark; g.stroke(p);
    g.fillStyle = k.fill; g.fill(p);
    if (kind === 3) { g.lineWidth = R * 0.08; g.strokeStyle = k.fill; g.stroke(p); }
    // 高光
    g.save(); g.clip(p);
    g.fillStyle = 'rgba(255,255,255,.38)';
    g.beginPath(); g.ellipse(-R * 0.28, -R * 0.38, R * 0.42, R * 0.26, -0.5, 0, Math.PI * 2); g.fill();
    g.restore();
    // 小脸
    const ey = kind === 3 ? R * 0.14 : R * 0.04;
    const ex = kind === 3 ? R * 0.17 : R * 0.21;
    g.fillStyle = 'rgba(60,40,35,.85)';
    g.beginPath(); g.arc(-ex, ey, R * 0.075, 0, Math.PI * 2); g.arc(ex, ey, R * 0.075, 0, Math.PI * 2); g.fill();
    g.fillStyle = k.blush; g.globalAlpha = 0.8;
    g.beginPath(); g.ellipse(-ex - R * 0.14, ey + R * 0.16, R * 0.09, R * 0.06, 0, 0, Math.PI * 2);
    g.ellipse(ex + R * 0.14, ey + R * 0.16, R * 0.09, R * 0.06, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function buildCaches() {
    caches = KINDS.map((_, kind) => {
      const size = Math.ceil(cell * dpr);
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const g = c.getContext('2d');
      paintKind(g, kind, size / 2, size / 2, size * 0.4);
      return c;
    });
  }

  function init(cv) { canvas = cv; ctx = canvas.getContext('2d'); }
  function layout(availW, availH) {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const s = Math.floor(Math.min(availW / (cfg.cols + 0.36), availH / (cfg.rows + 0.36), 86));
    cell = Math.max(28, s);
    pad = Math.round(cell * 0.18);
    W = cfg.cols * cell + pad * 2;
    H = cfg.rows * cell + pad * 2;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    buildCaches();
  }
  const center = (c, r) => ({ x: pad + (c + 0.5) * cell, y: pad + (r + 0.5) * cell });
  function pointToCell(x, y, strict) {
    const fx = (x - pad) / cell, fy = (y - pad) / cell;
    const c = Math.floor(fx), r = Math.floor(fy);
    if (c < 0 || c >= cfg.cols || r < 0 || r >= cfg.rows) return null;
    if (strict) {
      const dx = fx - (c + 0.5), dy = fy - (r + 0.5);
      if (dx * dx + dy * dy > 0.44 * 0.44) return null;   // 只认格子中心区域，斜穿角落不会误连
    }
    return { r, c };
  }

  // ---- 精灵：位置由逻辑盘面决定，这里只做补间 ----
  function sprite(it, c, r) {
    let s = sprites.get(it.id);
    if (!s) { s = { id: it.id, x: c, y: r, q: [], pop: 0 }; sprites.set(it.id, s); }
    return s;
  }
  function queue(s, a) { s.q.push(a); }
  function updateSprite(s, now, tc, tr) {
    while (s.q.length) {
      const a = s.q[0];
      if (now < a.t0) break;
      if (a.fx === undefined) { a.fx = s.x; a.fy = s.y; }
      const p = Math.min(1, (now - a.t0) / a.dur);
      const e = a.ease === 'inout' ? (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2) : easeOutBounce(p);
      s.x = a.fx + (a.tx - a.fx) * e;
      s.y = a.fy + (a.ty - a.fy) * e;
      if (p >= 1) { s.x = a.tx; s.y = a.ty; s.q.shift(); continue; }
      break;
    }
    if (!s.q.length && (Math.abs(s.x - tc) > 0.001 || Math.abs(s.y - tr) > 0.001)) {
      queue(s, { tx: tc, ty: tr, t0: now, dur: 160, ease: 'inout' });   // 兜底对齐
    }
  }
  function easeOutBounce(p) { const q = 1 - p; const e = 1 - q * q * q; return p < 1 ? e + Math.sin(p * Math.PI) * 0.04 : 1; }

  // 这个格子上的物件是否已经落定：没有未完成的补间，画面位置就是逻辑位置
  function cellSettled(board, r, c, now) {
    const it = Core.at(board, r, c);
    if (!it) return false;
    const s = sprites.get(it.id);
    if (!s) return false;
    let tx = s.x, ty = s.y, end = -Infinity;
    for (const a of s.q) { tx = a.tx; ty = a.ty; end = Math.max(end, a.t0 + a.dur); }
    return end <= now && Math.abs(tx - c) < 1e-3 && Math.abs(ty - r) < 1e-3;
  }
  function spritePos(id) { const s = sprites.get(id); return s ? { x: s.x, y: s.y, pending: s.q.length } : null; }

  function resetBoard(board, now) {
    sprites.clear(); ghosts = []; particles = []; floaters = []; rings = []; timed = []; shake = null;
    for (let r = 0; r < board.rows; r++) for (let c = 0; c < board.cols; c++) {
      const it = Core.at(board, r, c);
      const s = sprite(it, c, r);
      s.y = r - board.rows - 0.5;
      queue(s, { tx: c, ty: r, t0: now + (board.rows - r) * 25 + c * 12, dur: reduced ? 1 : 360 });
    }
    busyUntil = now + 600;
  }

  function onCommit(e, now) {
    const ev = e.ev;
    const path = ev.pathCells;
    const len = path.length;
    const kind = ev.kind;
    const end = center(path[len - 1].c, path[len - 1].r);
    const stepMs = reduced ? 0 : Math.min(55, 320 / Math.max(1, len - 1));
    let maxEnd = now;
    for (const x of e.removed) {
      sprites.delete(x.id);
      if (x.role === 'path') {
        const pts = path.slice(x.order).map((p) => center(p.c, p.r));
        const dur = Math.max(90, (len - 1 - x.order) * stepMs + 90);
        ghosts.push({ kind: x.kind, pts, t0: now, dur, mode: 'path' });
        maxEnd = Math.max(maxEnd, now + dur);
      } else {
        const from = center(x.c, x.r);
        const t0 = now + 50;
        const dur = reduced ? 120 : 280;
        ghosts.push({ kind: x.kind, pts: [from, end], t0, dur, mode: 'sweep' });
        rings.push({ x: from.x, y: from.y, t0: now, dur: 360, r0: cell * 0.3, r1: cell * 0.62, color: KINDS[x.kind].fill, w: 3 });
        maxEnd = Math.max(maxEnd, t0 + dur);
      }
    }
    timed.push({ at: maxEnd, fn: (t) => {
      burst(end.x, end.y, kind, Math.min(36, 8 + ev.count * 2), t);
      if (ev.sweepTriggered) rings.push({ x: end.x, y: end.y, t0: t, dur: 480, r0: cell * 0.3, r1: cell * (1.4 + ev.sweepCells.length * 0.12), color: KINDS[kind].fill, w: 5 });
      floaters.push({ x: end.x, y: end.y - cell * 0.2, t0: t, dur: 950, text: '+' + ev.total, sub: ev.sweepCells.length ? '顺带 ×' + ev.sweepCells.length : (ev.bonus ? '长连 +' + ev.bonus : ''), color: KINDS[kind].dark, big: ev.sweepTriggered });
    } });
    // 下落（紧接着开始，不等收集动画结束）
    const fallDelay = reduced ? 0 : 70;
    let fallEnd = now;
    for (const f of e.falls) {
      const s = sprites.get(f.id);
      if (!s) continue;
      const dur = reduced ? 1 : 150 + 55 * Math.sqrt(f.toR - f.fromR);
      queue(s, { tx: f.c, ty: f.toR, t0: now + fallDelay, dur });
      fallEnd = Math.max(fallEnd, now + fallDelay + dur);
    }
    for (const sp of e.spawns) {
      const s = { id: sp.id, x: sp.c, y: sp.fromR, q: [], pop: 0 };
      sprites.set(sp.id, s);
      const dur = reduced ? 1 : 170 + 55 * Math.sqrt(sp.toR - sp.fromR);
      queue(s, { tx: sp.c, ty: sp.toR, t0: now + fallDelay + 20, dur });
      fallEnd = Math.max(fallEnd, now + fallDelay + 20 + dur);
    }
    if (e.shuffle) {
      const t0 = fallEnd + 220;
      for (const m of e.shuffle.moves) {
        const s = sprites.get(m.id);
        if (s) queue(s, { tx: m.c, ty: m.r, t0, dur: reduced ? 1 : 460, ease: 'inout' });
      }
      fallEnd = t0 + 460;
    }
    busyUntil = Math.max(busyUntil, maxEnd + 200, fallEnd);
  }
  function onCancel(path, now) { shake = { cells: path.slice(), t0: now, dur: 260 }; }
  function burst(x, y, kind, n, now) {
    if (reduced) n = Math.min(n, 8);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = cell * (1.2 + Math.random() * 2.6);
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - cell, t0: now, dur: 420 + Math.random() * 300, r: cell * (0.05 + Math.random() * 0.07), color: Math.random() < 0.3 ? '#FFFFFF' : KINDS[kind].fill });
    }
  }
  function setHint(path, now) { hint = path ? { path, t0: now } : null; }

  function polyAt(pts, p) {
    if (pts.length === 1) return pts[0];
    const segs = pts.length - 1;
    const f = Math.min(segs - 1e-6, p * segs);
    const i = Math.floor(f), t = f - i;
    return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t };
  }
  function drawItem(kind, x, y, scale, alpha) {
    const size = cell * scale;
    ctx.globalAlpha = alpha;
    ctx.drawImage(caches[kind], x - size / 2, y - size / 2, size, size);
    ctx.globalAlpha = 1;
  }
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function draw(now, round, ui) {
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 底板
    const bg = new Path2D(); roundRectPath(bg, 1, 1, W - 2, H - 2, Math.max(14, cell * 0.32));
    ctx.fillStyle = '#FFFDF9'; ctx.fill(bg);
    ctx.lineWidth = 2; ctx.strokeStyle = '#F0E2D2'; ctx.stroke(bg);
    for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) {
      const tp = new Path2D();
      roundRectPath(tp, pad + c * cell + 2.5, pad + r * cell + 2.5, cell - 5, cell - 5, cell * 0.22);
      ctx.fillStyle = (r + c) % 2 ? '#F8ECDD' : '#FAF1E5';
      ctx.fill(tp);
    }
    if (!round) return;
    const b = round.board;
    const path = round.path;
    const pv = ui.preview;
    const inPath = new Map();
    if (path) path.forEach((p, i) => inPath.set(p.r * cfg.cols + p.c, i));
    const sweepSet = new Set();
    if (pv && pv.valid) pv.sweepCells.forEach((p) => sweepSet.add(p.r * cfg.cols + p.c));

    ctx.save();
    ctx.beginPath(); ctx.rect(pad - 2, pad - 2, cfg.cols * cell + 4, cfg.rows * cell + 4); ctx.clip();

    // 路径底盘（白色圆垫），再画连线，最后画物件
    if (path && path.length) {
      ctx.fillStyle = 'rgba(255,255,255,.95)';
      for (const p of path) {
        const it = b.grid[p.r * b.cols + p.c];
        const s = it && sprites.get(it.id);
        const q = s ? center(s.x, s.y) : center(p.c, p.r);
        ctx.beginPath(); ctx.arc(q.x, q.y, cell * 0.47, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (path && path.length > 1) {
      const col = KINDS[round.pathKind].fill;
      const valid = path.length >= cfg.minPath;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      path.forEach((p, i) => { const q = center(p.c, p.r); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
      if (path.length >= cfg.sweepMinPath) { ctx.shadowColor = '#FFC83A'; ctx.shadowBlur = cell * 0.4; }
      ctx.strokeStyle = hexA(col, valid ? 0.85 : 0.45); ctx.lineWidth = cell * 0.3; ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = cell * 0.11; ctx.stroke();
    }
    // 顺带收走预览：与路径的连接短线
    if (sweepSet.size && path) {
      ctx.setLineDash([cell * 0.08, cell * 0.08]);
      ctx.lineDashOffset = -now / 30;
      ctx.strokeStyle = hexA(KINDS[round.pathKind].dark, 0.7); ctx.lineWidth = cell * 0.06;
      for (const p of pv.sweepCells) {
        for (const q of path) {
          if (Math.abs(q.r - p.r) + Math.abs(q.c - p.c) === 1) {
            const a = center(p.c, p.r), z = center(q.c, q.r);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(z.x, z.y); ctx.stroke();
            break;
          }
        }
      }
      ctx.setLineDash([]);
    }

    // 物件
    const live = new Set();
    const pulse = 0.5 + 0.5 * Math.sin(now / 130);
    for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++) {
      const it = b.grid[r * b.cols + c];
      if (!it) continue;
      live.add(it.id);
      const s = sprite(it, c, r);
      updateSprite(s, now, c, r);
      const k = r * cfg.cols + c;
      let scale = 0.92, alpha = 1;
      let dx = 0;
      if (inPath.has(k)) scale = 1.04 + (inPath.get(k) === path.length - 1 ? 0.06 : 0);
      else if (sweepSet.has(k)) scale = 0.95 + pulse * 0.08;
      else if (path && path.length) alpha = it.kind === round.pathKind ? 1 : 0.55;
      if (shake && now - shake.t0 < shake.dur && shake.cells.some((p) => p.r === r && p.c === c)) {
        const t = (now - shake.t0) / shake.dur;
        dx = Math.sin(t * Math.PI * 6) * cell * 0.08 * (1 - t);
      }
      const q = center(s.x, s.y);
      if (sweepSet.has(k)) {
        ctx.beginPath(); ctx.arc(q.x, q.y, cell * 0.47, 0, Math.PI * 2);
        ctx.fillStyle = hexA(KINDS[it.kind].fill, 0.18 + pulse * 0.15);
        ctx.fill();
        ctx.setLineDash([cell * 0.1, cell * 0.07]); ctx.lineDashOffset = now / 25;
        ctx.strokeStyle = KINDS[it.kind].dark; ctx.lineWidth = cell * 0.05; ctx.stroke(); ctx.setLineDash([]);
      }
      drawItem(it.kind, q.x + dx, q.y, scale, alpha);
    }
    for (const id of sprites.keys()) if (!live.has(id)) sprites.delete(id);
    ctx.restore();

    // 提示路线（教学）
    if (hint && !(path && path.length)) {
      const pts = hint.path.map((p) => center(p.c, p.r));
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.setLineDash([cell * 0.04, cell * 0.16]); ctx.lineDashOffset = -now / 20;
      ctx.strokeStyle = 'rgba(74,59,51,.55)'; ctx.lineWidth = cell * 0.12;
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      ctx.setLineDash([]);
      const cyc = 2200, tt = ((now - hint.t0) % cyc) / cyc;
      const prog = Math.min(1, tt / 0.75);
      const f = polyAt(pts, prog);
      const fade = tt > 0.85 ? 1 - (tt - 0.85) / 0.15 : 1;
      ctx.globalAlpha = fade;
      ctx.beginPath(); ctx.arc(f.x, f.y, cell * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fill();
      ctx.lineWidth = cell * 0.06; ctx.strokeStyle = '#4A3B33'; ctx.stroke();
      ctx.restore();
    }

    // 收集残影
    ghosts = ghosts.filter((g) => {
      const t = (now - g.t0) / g.dur;
      if (t >= 1) return false;
      if (t < 0) { drawItem(g.kind, g.pts[0].x, g.pts[0].y, 0.92, 1); return true; }
      const e = g.mode === 'sweep' ? t * t : t;
      const q = polyAt(g.pts, e);
      const sc = g.mode === 'sweep' ? 0.92 - 0.5 * e : 0.98 - 0.45 * e;
      drawItem(g.kind, q.x, q.y, sc, 1 - Math.max(0, (t - 0.7) / 0.3));
      return true;
    });
    // 定时特效
    timed = timed.filter((x) => { if (now >= x.at) { x.fn(now); return false; } return true; });
    rings = rings.filter((g) => {
      const t = (now - g.t0) / g.dur;
      if (t >= 1) return false;
      if (t < 0) return true;
      ctx.beginPath(); ctx.arc(g.x, g.y, g.r0 + (g.r1 - g.r0) * (1 - (1 - t) * (1 - t)), 0, Math.PI * 2);
      ctx.strokeStyle = hexA(g.color, 0.7 * (1 - t)); ctx.lineWidth = g.w; ctx.stroke();
      return true;
    });
    particles = particles.filter((p) => {
      const t = (now - p.t0) / p.dur;
      if (t >= 1) return false;
      const s = (now - p.t0) / 1000;
      const x = p.x + p.vx * s, y = p.y + p.vy * s + cell * 6 * s * s;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath(); ctx.arc(x, y, p.r * (1 - t * 0.5), 0, Math.PI * 2); ctx.fillStyle = p.color; ctx.fill();
      ctx.globalAlpha = 1;
      return true;
    });
    floaters = floaters.filter((f) => {
      const t = (now - f.t0) / f.dur;
      if (t >= 1) return false;
      const y = f.y - cell * 0.9 * (1 - (1 - t) * (1 - t));
      const x = Math.min(W - cell * 1.1, Math.max(cell * 1.1, f.x));
      ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 ' + Math.round(cell * (f.big ? 0.62 : 0.5)) + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      ctx.lineWidth = cell * 0.12; ctx.strokeStyle = '#fff'; ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
      if (f.sub) {
        ctx.font = '800 ' + Math.round(cell * 0.3) + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
        ctx.lineWidth = cell * 0.09; ctx.strokeText(f.sub, x, y + cell * 0.48); ctx.fillText(f.sub, x, y + cell * 0.48);
      }
      ctx.globalAlpha = 1;
      return true;
    });

    // 连接中的分数气泡（显示在手指上方）
    if (path && path.length && pv) {
      const last = path[path.length - 1];
      const q = center(last.c, last.r);
      const txt = pv.valid ? '+' + pv.total : path.length + '/' + cfg.minPath;
      ctx.font = '800 ' + Math.round(cell * 0.32) + 'px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
      const w = ctx.measureText(txt).width + cell * 0.36, h = cell * 0.46;
      let bx = q.x - w / 2, by = q.y - cell * 1.05 - h / 2;
      if (by < 2) by = q.y + cell * 0.62;
      bx = Math.max(2, Math.min(W - w - 2, bx));
      const bp = new Path2D(); roundRectPath(bp, bx, by, w, h, h / 2);
      ctx.fillStyle = pv.valid ? (pv.sweepTriggered ? '#F2A93B' : '#4A3B33') : 'rgba(74,59,51,.55)';
      ctx.fill(bp);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx + w / 2, by + h / 2 + 1);
    }
  }

  return {
    KINDS, init, layout, draw, pointToCell, resetBoard, cellSettled, spritePos, onCommit, onCancel, setHint, paintKind,
    get busyUntil() { return busyUntil; },
    get cellSize() { return cell; },
    get size() { return { W, H, pad, cell }; },
  };
})();

/* ============================ Input ============================ */
// 把指针移动转成格子序列：按小步长插值，保证快速滑动不漏格
const Input = (() => {
  let el, h, active = null, lastPt = null, lastKey = null;
  function local(e) { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function feed(pt) {
    const step = Math.max(4, Renderer.cellSize * 0.18);
    const from = lastPt || pt;
    const dist = Math.hypot(pt.x - from.x, pt.y - from.y);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) {
      const x = from.x + (pt.x - from.x) * (i / n), y = from.y + (pt.y - from.y) * (i / n);
      const cellRC = Renderer.pointToCell(x, y, true);
      if (!cellRC) continue;
      const k = cellRC.r * 100 + cellRC.c;
      if (k === lastKey) continue;
      lastKey = k;
      h.move(cellRC.r, cellRC.c);
    }
    lastPt = pt;
  }
  function attach(canvas, handlers) {
    el = canvas; h = handlers;
    el.addEventListener('pointerdown', (e) => {
      if (active !== null) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      const pt = local(e);
      const rc = Renderer.pointToCell(pt.x, pt.y, false);
      if (!rc) return;
      if (!h.down(rc.r, rc.c)) return;
      active = e.pointerId;
      lastPt = pt; lastKey = rc.r * 100 + rc.c;
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== active) return;
      e.preventDefault();
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      if (list && list.length) for (const ce of list) feed(local(ce)); else feed(local(e));
    });
    const finish = (e, cancelled) => {
      if (e.pointerId !== active) return;
      if (!cancelled) feed(local(e));
      active = null; lastPt = null; lastKey = null;
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
      if (cancelled) h.cancel(); else h.up();
    };
    el.addEventListener('pointerup', (e) => finish(e, false));
    el.addEventListener('pointercancel', (e) => finish(e, true));
    el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === active) finish(e, false); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function reset() { active = null; lastPt = null; lastKey = null; }
  return { attach, reset, get active() { return active !== null; } };
})();

/* ============================ App ============================ */
const App = (() => {
  const $ = (id) => document.getElementById(id);
  const cfg = Core.CONFIG;
  let round = null, mode = 'main', screen = 'home', dailyKey = null;
  let tutorialStep = 0, afterTutorial = 'steps';
  let baseBest = 0, celebrated = false;   // 本局比较基准：开局时本模式的最佳，不随本局保存而变
  // 模式：'steps' 25 步（主玩法）· 'daily' 每日挑战（25 步，同一天同一盘）· 'main' 限时 90 秒（0.2 版原玩法，作对照）
  const MODE_NAME = { steps: '25 步', daily: '每日挑战', main: '限时 90 秒' };
  const limitFor = (m) => (m === 'main' ? Core.LIMIT_TIME : Core.stepLimit(cfg));
  const isSteps = () => round && round.limit.type === 'moves';
  function readBest(m, key) {
    if (m === 'daily') { const v = (Store.get('dailyBestSteps', {}) || {})[key || Core.dateKey(new Date())]; return v || 0; }
    return Store.get(m === 'main' ? 'best' : 'bestSteps', 0);
  }
  const gameMsNow = () => (!round || !round.started ? 0 : round.limit.type === 'time' ? Math.round(cfg.roundMs - round.remainingMs) : Math.round(round.activeMs));
  let displayScore = 0, lastSecShown = null, lastFrame = 0;
  let endTimer = null, toastTimer = null;
  let roundStartWall = 0;
  let roundId = null;
  let pendingStart = null, pendingHover = null;   // 手指按在尚未落定的格子上时，等它落定再生效
  const urlSeed = (() => { try { return new URLSearchParams(location.search).get('seed'); } catch (e) { return null; } })();
  const settings = Object.assign({ sound: true }, Store.get('settings', {}));

  function randomSeed() {
    try { const a = new Uint32Array(2); crypto.getRandomValues(a); return a[0].toString(36) + a[1].toString(36); }
    catch (e) { return Math.random().toString(36).slice(2, 12); }
  }

  // ---------- 布局 ----------
  function layout() {
    const st = $('stage').getBoundingClientRect();
    Renderer.layout(Math.max(120, st.width), Math.max(120, st.height));
  }

  // ---------- 屏幕切换 ----------
  function showOverlay(id) {
    for (const o of ['ovHome', 'ovPause', 'ovResult', 'ovTutorialDone', 'ovLog']) $(o).classList.toggle('show', o === id);
  }
  function goHome() {
    clearTimeout(endTimer);
    if (round && round.phase !== 'ended' && !round.tutorial && round.started) Log.push('abandon', { rid: roundId, score: round.score, gameMs: gameMsNow() });
    round = null; screen = 'home'; pendingStart = pendingHover = null;
    Input.reset(); Renderer.setHint(null);
    refreshHome();
    showOverlay('ovHome');
  }
  // 如实说明纪录是否已保存到本机
  function storageNotice(keys) {
    if (!Store.available()) return '当前环境不能保存数据（需在小红书 App 9.46 及以上打开）：纪录只在本次打开期间有效，关闭后不会保留。';
    if (keys.some((k) => Store.readFailed(k))) return '读取本机纪录失败：为避免覆盖原有纪录，本次打开期间的新纪录不会保存。';
    const bad = keys.filter((k) => !Store.persisted(k));
    if (!bad.length) return '';
    for (const [k, name] of [['bestSteps', '25 步最佳'], ['best', '限时最佳']]) {
      if (bad.includes(k)) return '纪录没能写入本机存储（可能空间已满或被限制），本次打开期间有效；下次打开时' + name + '会显示为上次成功保存的 ' + Store.storedValue(k, 0) + ' 分。';
    }
    if (bad.includes('dailyBestSteps')) {
      const v = (Store.storedValue('dailyBestSteps', {}) || {})[dailyKey || Core.dateKey(new Date())];
      return '今日挑战最佳没能写入本机存储，本次打开期间有效；下次打开时会显示为 ' + (v === undefined ? '—' : v + ' 分') + '。';
    }
    return '部分设置没能写入本机存储，本次打开期间有效，下次打开时可能恢复为之前的状态。';
  }
  function setNote(el, text) { el.textContent = text; el.hidden = !text; }
  function refreshHome() {
    const now = new Date();
    $('dailySub').textContent = (now.getMonth() + 1) + '月' + now.getDate() + '日 · 25 步 · 今天所有人同一盘';
    const db = (Store.get('dailyBestSteps', {}) || {})[Core.dateKey(now)];
    $('homeBests').textContent = '25 步最佳 ' + Store.get('bestSteps', 0) + ' · 今日挑战 ' + (db === undefined ? '—' : db) + ' · 限时最佳 ' + Store.get('best', 0);
    setNote($('homeStore'), storageNotice(['bestSteps', 'best', 'dailyBestSteps', 'settings', 'tutorialDone']));
    updateSoundButtons();
  }

  // ---------- 开局 ----------
  function startRound(m, opts) {
    const o = opts || {};
    clearTimeout(endTimer);
    Input.reset();
    mode = m;
    const tutorial = !!o.tutorial;
    const today = new Date();
    dailyKey = m === 'daily' ? Core.dateKey(today) : null;
    const seed = tutorial ? 'tutorial-v1' : (m === 'daily' ? Core.dailySeed(today) : (urlSeed || randomSeed()));
    round = new Core.Round({ seed, mode: m, tutorial, limit: limitFor(m) });
    baseBest = tutorial ? 0 : readBest(m, dailyKey);
    celebrated = false;
    const R = round;
    round.cellGate = (r, c) => Renderer.cellSettled(R.board, r, c, performance.now());
    pendingStart = pendingHover = null;
    roundId = Log.newRoundId();
    const now = performance.now();
    round.tick(now);
    lastFrame = now;
    displayScore = 0; lastSecShown = null;
    roundStartWall = Date.now();
    screen = 'game';
    showOverlay(null);
    layout();
    Renderer.resetBoard(round.board, now);
    Renderer.setHint(null);
    if (tutorial) Log.push('round_start', { rid: roundId, tutorial: true });
    else Log.push('round_start', {
      rid: roundId, mode: m, limit: round.limit, seed, rulesVersion: cfg.rulesVersion, rulesHash: Core.rulesHash(cfg, round.limit),
      appVersion: cfg.version, initialLayout: round.initialLayout.join(''), baseBest,
    });
    if (tutorial) {
      tutorialStep = 1;
      Renderer.setHint(Core.findPath(round.board, 3), now);
    } else tutorialStep = 0;
    updateHud(now, true);
    updateFoot();
  }
  function requestPlay(m) {
    if (!Store.get('tutorialDone', false)) { afterTutorial = m; startRound(m, { tutorial: true }); }
    else startRound(m);
  }

  // ---------- 教学 ----------
  function tutorialAfterCommit(ev, now) {
    if (tutorialStep === 1) {
      tutorialStep = 2;
      Renderer.setHint(round.ensureLongPath(cfg.sweepMinPath), now);
    } else if (tutorialStep === 2) {
      if (ev.pathLen >= cfg.sweepMinPath) {
        tutorialStep = 3;
        Renderer.setHint(null);
        Store.set('tutorialDone', true);
        Log.push('tutorial_done');
        setTimeout(() => { if (screen === 'game' && round && round.tutorial) showOverlay('ovTutorialDone'); }, 900);
      } else {
        toast('再长一点：连满 6 个才会顺带收走');
        Renderer.setHint(round.ensureLongPath(cfg.sweepMinPath), now);
      }
    }
    updateFoot();
  }
  function updateFoot() {
    const foot = $('foot'), txt = $('footText'), skip = $('btnSkip');
    if (round && round.tutorial) {
      foot.classList.add('coach'); skip.hidden = tutorialStep >= 3;
      txt.textContent = tutorialStep === 1 ? '① 按住一个物件，横着或竖着滑过相同的，连满 3 个松手'
        : tutorialStep === 2 ? '② 沿虚线连满 6 个：路径旁边紧挨着的同类会一起收走' : '学会了！';
    } else {
      foot.classList.remove('coach'); skip.hidden = true;
      txt.textContent = goalText();
      foot.classList.toggle('goal', !!round && baseBest > 0);
    }
  }

  // 局内目标：以开局时本模式的最佳为基准
  function goalText() {
    if (!round) return '';
    if (!isSteps() && round.phase === 'ready') return '第一次收走后开始计时 · 沿原路退回可撤销';
    const sc = round.score;
    if (baseBest > 0) {
      if (sc < baseBest) return '距' + (mode === 'daily' ? '今日' : '本模式') + '最佳还差 ' + (baseBest - sc) + ' 分';
      if (sc === baseBest) return '追平最佳，再多一分就破纪录';
      return '新纪录 ' + sc + ' 分（原纪录 ' + baseBest + '）';
    }
    return isSteps() ? '25 步里尽量连长 · 连到 6 个起旁边同色一起收' : '连得长，旁边同色一起收';
  }

  // ---------- 输入 ----------
  function onDown(r, c) {
    Sound.unlock();
    pendingStart = pendingHover = null;
    if (!round || screen !== 'game' || round.phase === 'ended' || round.paused) return false;
    const ok = round.beginPath(r, c, performance.now());
    if (ok) { Sound.step(0); return true; }
    // 物件还在落下或重排：先接住这次按压，等手指下的物件落定再开始
    pendingStart = { r, c };
    return true;
  }
  function onMove(r, c) {
    if (!round) return;
    if (!round.path) { if (pendingStart) pendingStart = { r, c }; return; }
    const res = round.dragToward(r, c);
    pendingHover = res.length && res[res.length - 1] === 'locked' ? { r, c } : null;
    playSteps(res);
  }
  function playSteps(res) {
    for (const x of res) {
      if (x === 'add') Sound.step(round.path ? round.path.length - 1 : 0);
      else if (x === 'back') Sound.back();
    }
  }
  // 每帧：手指停在刚落定的格子上时补上这一步
  function retryPending(now) {
    if (!round || !Input.active || !round.canInput()) return;
    if (!round.path && pendingStart && Renderer.cellSettled(round.board, pendingStart.r, pendingStart.c, now)) {
      if (round.beginPath(pendingStart.r, pendingStart.c, now)) { Sound.step(0); pendingStart = null; }
    } else if (round.path && pendingHover && Renderer.cellSettled(round.board, pendingHover.r, pendingHover.c, now)) {
      const h = pendingHover; pendingHover = null;
      playSteps(round.dragToward(h.r, h.c));
    }
  }
  function onUp() {
    pendingStart = pendingHover = null;
    if (!round) return;
    const now = performance.now();
    round.release(now);
    processEvents(now);
  }
  function onCancelInput() { pendingStart = pendingHover = null; if (round) round.cancelPath(); }

  // ---------- 事件处理 ----------
  function processEvents(now) {
    if (!round) return;
    for (const e of round.drainEvents()) {
      if (e.type === 'commit') {
        const ev = e.ev;
        Renderer.onCommit(e, now);
        Sound.commit(ev.pathLen, ev.sweepTriggered);
        if (settings.sound) Native.vibrate(ev.sweepTriggered);
        if (!round.tutorial) {
          if (e.firstCommit) Log.push('first_commit', { rid: roundId, wallMsSinceStart: Date.now() - roundStartWall });
          const rec = { rid: roundId, n: e.moveIndex, path: ev.pathCells.map((q) => [q.r, q.c]), gameMs: e.gameMs, thinkMs: e.thinkMs, total: ev.total, sweep: ev.sweepCells.length, score: e.score, refill: e.refill };
          if (e.shuffleLayout) rec.shuffle = e.shuffleLayout;
          Log.push('move', rec);
        }
        if (ev.bonus) toast((ev.pathLen >= 9 ? '超长连 +' : '长连 +') + ev.bonus + (ev.sweepCells.length ? ' · 顺带收走 ' + ev.sweepCells.length + ' 个' : ''), 900);
        if (e.shuffle) {
          Sound.shuffle();
          setTimeout(() => toast(isSteps() ? '没有能连的了，自动重排（不扣步数）' : '没有能连的了，自动重排（计时暂停）', cfg.shuffleFreezeMs), 250);
        }
        if (round.tutorial) tutorialAfterCommit(ev, now);
        else {
          if (baseBest > 0 && !celebrated && e.score > baseBest) {   // 只在第一次超过开局时的最佳时庆祝一次
            celebrated = true;
            setTimeout(() => toast('破纪录！', 1100), ev.bonus ? 950 : 0);
            Log.push('record_break', { rid: roundId, score: e.score, baseBest });
          }
          updateFoot();
        }
      } else if (e.type === 'cancel') {
        if (e.path.length > 1) { Renderer.onCancel(e.path, now); Sound.cancel(); if (!round.tutorial) Log.push('path_cancel', { rid: roundId, len: e.path.length }); }
      } else if (e.type === 'end') {
        onEnd(now);
      }
    }
  }

  // ---------- 结束与结算 ----------
  function onEnd(now) {
    Input.reset();
    toast(isSteps() ? '步数用完' : '时间到', 1200);
    Sound.end();
    $('btnPause').disabled = true;
    const wait = Math.max(1000, Renderer.busyUntil - now + 350);
    clearTimeout(endTimer);
    endTimer = setTimeout(showResult, wait);
  }
  function showResult() {
    if (!round) return;
    const res = round.takeResult();     // 只能取一次，防止重复结算
    if (!res) return;
    // 三种模式的最佳分开保存：25 步 = bestSteps；每日挑战 = dailyBestSteps[日期]；限时 = best（0.2 版沿用）
    let key, prevBest, saveP = null;
    if (mode === 'daily' && dailyKey) {
      key = 'dailyBestSteps';
      const map = Store.get(key, {}) || {};
      prevBest = map[dailyKey] || 0;
      if (res.score > prevBest || !Store.persisted(key)) {
        map[dailyKey] = Math.max(prevBest, res.score);
        const ks = Object.keys(map).sort();
        while (ks.length > 60) delete map[ks.shift()];
        saveP = Store.set(key, map);
      }
    } else {
      key = mode === 'main' ? 'best' : 'bestSteps';
      prevBest = Store.get(key, 0);
      if (res.score > prevBest || !Store.persisted(key)) saveP = Store.set(key, Math.max(prevBest, res.score));
    }
    const newBest = res.score > prevBest;
    const best = Math.max(prevBest, res.score);
    const perMove = res.commits ? Math.round(res.score / res.commits) : 0;
    Log.push('round_end', {
      rid: roundId, mode, limit: res.limit, score: res.score, longest: res.longest, collected: res.collected, commits: res.commits,
      sweeps: res.sweeps, shuffles: res.shuffles, activeMs: res.activeMs, perMove, baseBest, newBest, recordSaved: Store.persisted(key),
    });
    Log.save();
    $('rKicker').textContent = mode === 'daily' ? '每日挑战 ' + dailyKey + ' · 25 步' : MODE_NAME[mode] + ' · 本局结束';
    $('rScore').textContent = res.score;
    $('rNew').hidden = !newBest || res.score === 0;
    $('rBestLabel').textContent = mode === 'daily' ? '今日挑战最佳' : MODE_NAME[mode] + '最佳';
    $('rBest').textContent = best;
    $('rDailyRow').hidden = true;
    $('rPerMoveRow').hidden = res.limit.type !== 'moves';
    $('rPerMove').textContent = perMove + ' 分';
    $('rLongest').textContent = res.longest + ' 个';
    $('rCollected').textContent = res.collected + ' 个';
    $('rSweeps').textContent = res.sweeps + ' 次';
    $('rSeed').textContent = '种子 ' + res.seed + ' · 规则 v' + cfg.rulesVersion;
    setNote($('rStore'), '');
    Promise.resolve(saveP).then(() => { if (screen === 'result') setNote($('rStore'), storageNotice([key])); });
    screen = 'result';
    showOverlay('ovResult');
  }

  // ---------- 暂停 ----------
  function pauseGame(reason) {
    if (!round || screen !== 'game' || round.phase === 'ended' || round.paused) return;
    if (!round.pause(performance.now())) return;
    Input.reset();
    $('pScore').textContent = round.score;
    if (isSteps()) { $('pTimeLabel').textContent = '剩余步数'; $('pTime').textContent = round.tutorial ? '教学不计步' : round.remainingMoves + ' 步'; $('pNote').textContent = '暂停时棋盘被遮住。'; }
    else { $('pTimeLabel').textContent = '剩余时间'; $('pTime').textContent = round.tutorial ? '教学不计时' : (round.started ? Math.ceil(round.remainingMs / 1000) + ' 秒' : '未开始计时'); $('pNote').textContent = '暂停时棋盘被遮住，计时停止。'; }
    showOverlay('ovPause');
    pendingStart = pendingHover = null;
    Log.push('pause', { rid: roundId, reason, gameMs: gameMsNow() });
  }
  function resumeGame() {
    if (!round || !round.paused) return;
    round.resume(performance.now());
    lastFrame = performance.now();
    showOverlay(null);
    Log.push('resume', { rid: roundId });
  }

  // ---------- HUD ----------
  function updateHud(now, force) {
    if (!round) return;
    if (displayScore !== round.score) {
      const d = round.score - displayScore;
      displayScore += Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * 0.22));
      if ((d > 0 && displayScore > round.score) || (d < 0 && displayScore < round.score)) displayScore = round.score;
      $('score').textContent = displayScore;
    } else if (force) $('score').textContent = displayScore;
    $('scoreLabel').textContent = round.tutorial ? '练习得分' : '得分';
    const tb = $('timerBox');
    let secs = Math.ceil(round.remainingMs / 1000);
    if (round.tutorial) { $('timer').textContent = '—'; $('timerLabel').textContent = '教学中'; tb.className = 'stat timer waiting'; }
    else if (isSteps()) {
      const left = round.remainingMoves, frozen = round.freezeMs > 0;
      $('timer').textContent = left;
      $('timerLabel').textContent = frozen ? '重排中' : round.phase === 'ended' ? '结束' : '剩余步数';
      tb.className = 'stat timer' + (frozen ? ' waiting' : '') + (round.phase !== 'ended' && left <= 3 ? ' warn' : '');
    } else {
      $('timer').textContent = secs;
      const frozen = round.phase === 'playing' && round.freezeMs > 0;
      $('timerLabel').textContent = round.phase === 'ready' ? '待开始' : frozen ? '重排中' : round.phase === 'ended' ? '结束' : '剩余秒';
      tb.className = 'stat timer' + (round.phase === 'ready' || frozen ? ' waiting' : '') + (round.phase === 'playing' && secs <= 10 ? ' warn' : '');
      if (round.timerRunning && secs <= 5 && secs !== lastSecShown && secs > 0) Sound.tick();
      lastSecShown = secs;
    }
    $('btnPause').disabled = round.phase === 'ended';
    // 预览
    const pv = round.preview();
    const el = $('preview');
    if (!pv) {
      el.className = 'idle';
      el.textContent = round.phase === 'ended' ? (isSteps() ? '步数用完' : '时间到') : '连到 ' + cfg.sweepMinPath + ' 个起：路径旁边同色一起收';
    } else if (!pv.valid) {
      el.className = 'short';
      el.textContent = '已连 ' + pv.pathLen + ' 个 · 再连 ' + pv.needMore + ' 个才能收';
    } else {
      el.className = pv.sweepTriggered ? 'big' : 'valid';
      let s = '连 ' + pv.pathLen;
      if (pv.sweepCells.length) s += ' · 顺带 ' + pv.sweepCells.length;
      else if (pv.sweepTriggered) s += ' · 旁边没同色';
      if (pv.bonus) s += ' · 长连 +' + pv.bonus;
      el.innerHTML = s + ' <b>+' + pv.total + '</b>';
    }
    return pv;
  }

  // ---------- 提示 ----------
  function toast(text, ms) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms || 1100);
  }

  // ---------- 声音按钮 ----------
  const ICON_ON = '<svg viewBox="0 0 24 24"><path d="M4 9h3l5-4v14l-5-4H4z" fill="#4A3B33"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" stroke="#4A3B33" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24"><path d="M4 9h3l5-4v14l-5-4H4z" fill="#9C887A"/><path d="M16 9l5 6M21 9l-5 6" stroke="#9C887A" stroke-width="2" stroke-linecap="round"/></svg>';
  function updateSoundButtons() {
    const on = settings.sound;
    const hb = $('btnSoundHud');
    hb.innerHTML = on ? ICON_ON : ICON_OFF;
    hb.setAttribute('aria-label', on ? '关闭声音' : '打开声音');
    document.querySelectorAll('.sound-chip').forEach((b) => (b.textContent = '声音：' + (on ? '开' : '关')));
  }
  function toggleSound() {
    settings.sound = !settings.sound;
    Store.set('settings', settings);
    Sound.setEnabled(settings.sound);
    updateSoundButtons();
  }

  // ---------- 本机记录 ----------
  function openLog() {
    const s = Log.summary();
    const rows = [
      ['记录条数', s.events], ['打开次数（会话）', s.sessions], ['开局次数', s.roundsStarted],
      ['完成局数', s.roundsFinished], ['重开次数', s.restarts], ['暂停次数', s.pauses],
      ['平均 / 最高得分', s.avgScore + ' / ' + s.maxScore], ['平均手动路径长度', s.avgPath],
      ['顺带收走触发占比', s.sweepRate + '%'],
      ...[['steps', '25 步模式'], ['timed', '限时模式']].map(([k, n]) => { const m = s.byMode[k];
        return [n, m.rounds + ' 局 · 平均 ' + m.avgScore + ' 分 · 路径 ' + m.avgPath + ' · 顺带 ' + m.sweepRate + '% · 每步 ' + m.perMove + ' 分 · 每步约 ' + m.thinkS + ' 秒']; }),
      ['可复盘的完整局 / 校验通过', s.replayable + ' / ' + s.verified],
      ['记录已保存到本机', s.saved ? '是' : '否（仅本次打开期间）'],
    ];
    $('logSummary').innerHTML = rows.map((r) => '<div class="kv"><span>' + r[0] + '</span><span>' + r[1] + '</span></div>').join('');
    $('logText').style.display = 'none';
    showOverlay('ovLog');
  }
  function exportLog() { showLogText(JSON.stringify(Log.exportObject(), null, 2)); }
  function showLogText(text) {
    const ta = $('logText');
    ta.value = text; ta.style.display = 'block';
    try { ta.focus(); ta.select(); ta.setSelectionRange(0, text.length); } catch (e) {}
  }
  function copyLog() { showLogText(JSON.stringify(Log.exportObject())); }

  // ---------- 主循环 ----------
  function frame() {
    const now = performance.now();
    if (round && screen === 'game') {
      // 若页面被冻结却没收到 visibilitychange，较长的帧间隔按后台处理，不扣时间
      if (now - lastFrame > 1500 && round.timerRunning) {
        round.pause(lastFrame);
        round.resume(now);
        pauseGame('stall');
      }
      round.tick(now);
      processEvents(now);
      retryPending(now);
    }
    lastFrame = now;
    const pv = round && screen === 'game' ? updateHud(now) : null;
    Renderer.draw(now, screen === 'game' || screen === 'result' ? round : null, { preview: pv });
    requestAnimationFrame(frame);
  }

  // ---------- 启动 ----------
  function drawLogo() {
    const c = $('logo'), g = c.getContext('2d');
    const d = Math.min(window.devicePixelRatio || 1, 3);
    c.width = 240 * d; c.height = 56 * d; c.style.width = '240px'; c.style.height = '56px';
    g.scale(d, d);
    for (let k = 0; k < 4; k++) Renderer.paintKind(g, k, 36 + k * 56, 28, 22);
  }
  function init() {
    Object.assign(settings, Store.get('settings', {}) || {});
    Sound.setEnabled(settings.sound);
    Renderer.init($('board'));
    Input.attach($('board'), { down: onDown, move: onMove, up: onUp, cancel: onCancelInput });
    $('btnPlay').onclick = () => { Sound.unlock(); requestPlay('steps'); };
    $('btnTimed').onclick = () => { Sound.unlock(); requestPlay('main'); };
    $('btnDaily').onclick = () => { Sound.unlock(); requestPlay('daily'); };
    $('btnTutorial').onclick = () => { Sound.unlock(); afterTutorial = 'steps'; startRound('steps', { tutorial: true }); };
    $('btnSkip').onclick = () => { Store.set('tutorialDone', true); Log.push('tutorial_skip'); startRound(afterTutorial); };
    $('btnTutorialGo').onclick = () => startRound(afterTutorial);
    $('btnPause').onclick = () => pauseGame('button');
    $('btnResume').onclick = resumeGame;
    $('btnRestartP').onclick = () => { if (round && round.started && !round.tutorial) Log.push('abandon', { rid: roundId, score: round.score, gameMs: gameMsNow() }); Log.push('restart', { rid: roundId, from: 'pause' }); startRound(mode, { tutorial: round && round.tutorial }); };
    $('btnHomeP').onclick = goHome;
    $('btnAgain').onclick = () => { Log.push('restart', { rid: roundId, from: 'result' }); startRound(mode); };
    $('btnHomeR').onclick = goHome;
    for (const id of ['btnSoundHud', 'btnSoundHome', 'btnSoundPause']) $(id).onclick = toggleSound;
    $('btnLog').onclick = openLog;
    $('btnCloseLog').onclick = goHome;
    $('btnExport').onclick = exportLog;
    $('btnCopyLog').onclick = copyLog;
    let clearArmed = 0;
    $('btnClearLog').onclick = () => {
      const b = $('btnClearLog');
      if (Date.now() - clearArmed < 3000) { clearArmed = 0; Log.clear(); b.textContent = '清空记录'; openLog(); return; }
      clearArmed = Date.now(); b.textContent = '再点一次确认';
      setTimeout(() => { if (clearArmed && Date.now() - clearArmed >= 3000) { clearArmed = 0; b.textContent = '清空记录'; } }, 3100);
    };
    document.addEventListener('pointerdown', () => Sound.unlock(), true);
    document.addEventListener('keydown', (e) => {
      Sound.unlock();
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P' || e.key === ' ') {
        if (screen !== 'game' || !round) return;
        e.preventDefault();
        if (round.paused) resumeGame(); else pauseGame('key');
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) pauseGame('background');
      else if (settings.sound) Sound.unlock();
    });
    window.addEventListener('pagehide', () => pauseGame('background'));
    window.addEventListener('resize', layout);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
    document.addEventListener('touchmove', (e) => { if (e.target.closest && !e.target.closest('.overlay')) e.preventDefault(); }, { passive: false });
    Log.push('session_start', { storage: Store.available() });
    layout();
    drawLogo();
    refreshHome();
    lastFrame = performance.now();
    requestAnimationFrame(frame);

  }

  return {
    init, startRound, pauseGame, resumeGame, goHome,
    get round() { return round; }, get screen() { return screen; }, get tutorialStep() { return tutorialStep; },
  };
})();

window.__YIHUA = { Core, App, Renderer, Store, Log, Sound, Native };
(function detectFlexGap() {
  try {
    const f = document.createElement('div');
    f.style.position = 'absolute'; f.style.visibility = 'hidden'; f.style.display = 'flex'; f.style.flexDirection = 'column'; f.style.rowGap = '1px';
    f.appendChild(document.createElement('div')); f.appendChild(document.createElement('div'));
    document.body.appendChild(f);
    if (f.scrollHeight === 1) document.documentElement.classList.add('supports-flex-gap');
    f.parentNode.removeChild(f);
  } catch (e) {}
})();
Store.load().catch(() => {}).then(() => { Log.load(); App.init(); });
