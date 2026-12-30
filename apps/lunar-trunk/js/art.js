(function (global) {
  'use strict';

  function roundRectPath(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function hasCell(cellSet, r, c) {
    return !!cellSet[r + ',' + c];
  }

  // 绘制开放式国潮 SUV 后备箱外壳与格子
  function drawTrunk(ctx, layout, level, skin, anim) {
    var gx = layout.gridX;
    var gy = layout.gridY;
    var cs = layout.cellSize;
    var gw = level.cols * cs;
    var gh = level.rows * cs;

    var uiScale = Math.max(0.85, cs / 56);
    var padX = Math.max(18, cs * 0.34);
    var padTop = Math.max(24, cs * 0.44);
    var padBot = Math.max(30, cs * 0.54);

    var bx = gx - padX;
    var by = gy - padTop;
    var bw = gw + padX * 2;
    var bh = gh + padTop + padBot;

    ctx.save();
    if (anim && anim.shakeX) {
      ctx.translate(anim.shakeX, anim.shakeY || 0);
    }

    // 车身地面投影
    ctx.save();
    ctx.fillStyle = 'rgba(72, 34, 16, 0.16)';
    roundRectPath(ctx, bx + 2 * uiScale, by + 10 * uiScale, bw, bh + 4 * uiScale, 26 * uiScale);
    ctx.fill();
    ctx.restore();

    // 车身外漆外壳
    var bodyGrad = ctx.createLinearGradient(bx, by, bx, by + bh);
    bodyGrad.addColorStop(0, skin.bodyTop);
    bodyGrad.addColorStop(0.55, skin.bodyMid);
    bodyGrad.addColorStop(1, skin.bodyDark);
    ctx.fillStyle = bodyGrad;
    roundRectPath(ctx, bx, by, bw, bh, 24 * uiScale);
    ctx.fill();

    // 金色腰线描边
    ctx.strokeStyle = skin.trim;
    ctx.lineWidth = Math.max(2, 2.4 * uiScale);
    roundRectPath(ctx, bx + 2 * uiScale, by + 2 * uiScale, bw - 4 * uiScale, bh - 4 * uiScale, 22 * uiScale);
    ctx.stroke();

    // 顶部掀开的尾门阴影横梁 + 羊年福结装饰
    ctx.fillStyle = 'rgba(30, 10, 6, 0.28)';
    roundRectPath(ctx, bx + 14 * uiScale, by + 5 * uiScale, bw - 28 * uiScale, Math.max(10, padTop * 0.48), 6 * uiScale);
    ctx.fill();

    // 顶部车标铭牌（按比例适配高分战绩海报）
    var badgeW = Math.min(bw * 0.46, 124 * uiScale);
    var badgeH = Math.max(16, 17 * uiScale);
    var badgeX = bx + (bw - badgeW) * 0.5;
    var badgeY = by + (padTop - badgeH) * 0.45;
    ctx.fillStyle = '#FFF5D6';
    roundRectPath(ctx, badgeX, badgeY, badgeW, badgeH, badgeH * 0.5);
    ctx.fill();
    ctx.fillStyle = '#992214';
    ctx.font = '800 ' + Math.round(10.5 * uiScale) + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2027 · ' + (level.carTag || 'LUNAR EXPRESS'), badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);

    // 左右尾灯（带暖红高光）
    var lightW = Math.max(10, padX * 0.52);
    var lightH = Math.min(46 * uiScale, bh * 0.22);
    var lightY = by + bh - padBot - lightH + 12 * uiScale;
    drawTailLight(ctx, bx - 2 * uiScale, lightY, lightW, lightH, true);
    drawTailLight(ctx, bx + bw - lightW + 2 * uiScale, lightY, lightW, lightH, false);

    // 底部保险杠与趣味车牌
    var plateW = Math.min(bw * 0.42, 114 * uiScale);
    var plateH = Math.max(19, 20 * uiScale);
    var plateX = bx + (bw - plateW) * 0.5;
    var plateY = by + bh - plateH - Math.max(5, 5.5 * uiScale);
    ctx.fillStyle = '#2B1610';
    roundRectPath(ctx, plateX - 3 * uiScale, plateY - 2 * uiScale, plateW + 6 * uiScale, plateH + 4 * uiScale, 6 * uiScale);
    ctx.fill();
    ctx.fillStyle = '#E8B84B';
    roundRectPath(ctx, plateX, plateY, plateW, plateH, 4 * uiScale);
    ctx.fill();
    ctx.strokeStyle = '#9C2516';
    ctx.lineWidth = Math.max(1.2, 1.4 * uiScale);
    roundRectPath(ctx, plateX + 1.5 * uiScale, plateY + 1.5 * uiScale, plateW - 3 * uiScale, plateH - 3 * uiScale, 3 * uiScale);
    ctx.stroke();
    ctx.fillStyle = '#7C1A0E';
    ctx.font = '900 ' + Math.round(11 * uiScale) + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2027 · SHEEP', plateX + plateW * 0.5, plateY + plateH * 0.5 + 0.5);

    // 后备箱内衬槽底板
    var bayPad = 6;
    ctx.fillStyle = skin.carpet;
    roundRectPath(ctx, gx - bayPad, gy - bayPad, gw + bayPad * 2, gh + bayPad * 2, 14);
    ctx.fill();

    // 内衬缝线高光
    ctx.strokeStyle = 'rgba(255, 232, 186, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    roundRectPath(ctx, gx - bayPad + 2.5, gy - bayPad + 2.5, gw + bayPad * 2 - 5, gh + bayPad * 2 - 5, 11);
    ctx.stroke();
    ctx.setLineDash([]);

    // 建阻塞表
    var blockedMap = {};
    var i;
    for (i = 0; i < level.blocked.length; i += 1) {
      blockedMap[level.blocked[i][0] + ',' + level.blocked[i][1]] = true;
    }

    // 绘制格子或轮拱凸起
    var r, c, cx, cy;
    var gap = 2.5;
    for (r = 0; r < level.rows; r += 1) {
      for (c = 0; c < level.cols; c += 1) {
        cx = gx + c * cs;
        cy = gy + r * cs;
        if (blockedMap[r + ',' + c]) {
          drawWheelArch(ctx, cx + gap, cy + gap, cs - gap * 2, cs - gap * 2, c < level.cols * 0.5);
        } else {
          ctx.fillStyle = (r + c) % 2 === 0 ? skin.slotBg : skin.carpetAlt;
          roundRectPath(ctx, cx + gap, cy + gap, cs - gap * 2, cs - gap * 2, 8);
          ctx.fill();
          ctx.strokeStyle = skin.slotBorder;
          ctx.lineWidth = 1;
          roundRectPath(ctx, cx + gap + 0.5, cy + gap + 0.5, cs - gap * 2 - 1, cs - gap * 2 - 1, 7.5);
          ctx.stroke();

          // 中心小定位十字点
          ctx.fillStyle = 'rgba(255, 224, 175, 0.16)';
          ctx.beginPath();
          ctx.arc(cx + cs * 0.5, cy + cs * 0.5, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }

  function drawTailLight(ctx, x, y, w, h, isLeft) {
    ctx.save();
    ctx.fillStyle = '#FF5A36';
    roundRectPath(ctx, x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = '#FFD36E';
    roundRectPath(ctx, x + (isLeft ? 2 : 1), y + h * 0.62, w - 3, h * 0.28, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    roundRectPath(ctx, x + 2, y + 4, Math.max(2, w * 0.3), h * 0.4, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWheelArch(ctx, x, y, w, h, isLeft) {
    ctx.save();
    var grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, '#362A27');
    grad.addColorStop(1, '#1E1614');
    ctx.fillStyle = grad;
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();

    // 凸起金属防滑纹
    ctx.strokeStyle = 'rgba(220, 195, 165, 0.22)';
    ctx.lineWidth = 1.6;
    var step = Math.max(6, h * 0.22);
    var ly;
    for (ly = y + step; ly < y + h - 4; ly += step) {
      ctx.beginPath();
      ctx.moveTo(x + 6, ly);
      ctx.lineTo(x + w - 6, ly);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(245, 215, 170, 0.55)';
    ctx.font = '700 ' + Math.max(9, Math.floor(w * 0.22)) + 'px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ARCH', x + w * 0.5, y + h * 0.5);
    ctx.restore();
  }

  // 绘制连通一体的多格年货手绘件
  function drawPiece(ctx, piece, cells, originX, originY, cellSize, opts) {
    opts = opts || {};
    var item = piece.item;
    var scale = opts.scale || 1;
    var alpha = typeof opts.alpha === 'number' ? opts.alpha : 1;
    var lifted = !!opts.lifted;
    var selected = !!opts.selected;
    var showLabel = opts.showLabel !== false;

    var bounds = global.NHLevels.getBounds(cells);
    var pw = bounds.cols * cellSize;
    var ph = bounds.rows * cellSize;
    var cxCenter = originX + pw * 0.5;
    var cyCenter = originY + ph * 0.5;

    ctx.save();
    ctx.globalAlpha = alpha;
    if (scale !== 1) {
      ctx.translate(cxCenter, cyCenter);
      ctx.scale(scale, scale);
      ctx.translate(-cxCenter, -cyCenter);
    }

    var cellSet = {};
    var i, r, c;
    for (i = 0; i < cells.length; i += 1) {
      cellSet[cells[i][0] + ',' + cells[i][1]] = true;
    }

    var pad = Math.max(2, cellSize * 0.06);
    var rad = Math.max(6, cellSize * 0.18);

    // 1. 底部柔和投影（拖拽抬起时加深拉远）
    var shadowDy = lifted ? 10 : 3.5;
    var shadowDx = lifted ? 4 : 1.5;
    ctx.fillStyle = lifted ? 'rgba(46, 18, 8, 0.30)' : 'rgba(42, 18, 8, 0.24)';
    drawUnifiedShape(ctx, cells, cellSet, originX + shadowDx, originY + shadowDy, cellSize, pad, rad);

    // 2. 厚实 3D 底座阴影层
    ctx.fillStyle = item.dark;
    drawUnifiedShape(ctx, cells, cellSet, originX, originY + 2.5, cellSize, pad, rad);

    // 3. 主体礼盒/竹篮色块
    var grad = ctx.createLinearGradient(originX, originY, originX, originY + ph);
    grad.addColorStop(0, item.light);
    grad.addColorStop(0.22, item.base);
    grad.addColorStop(1, item.dark);
    ctx.fillStyle = grad;
    drawUnifiedShape(ctx, cells, cellSet, originX, originY, cellSize, pad, rad);

    // 4. 选中金色呼吸描边（辅助单手点按模式）
    if (selected) {
      ctx.strokeStyle = '#FFE478';
      ctx.lineWidth = 3;
      strokeUnifiedCells(ctx, cells, originX, originY, cellSize, pad - 1, rad);
    }

    // 5. 内部顶边纸盒/漆器微高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
    for (i = 0; i < cells.length; i += 1) {
      r = cells[i][0];
      c = cells[i][1];
      if (!hasCell(cellSet, r - 1, c)) {
        roundRectPath(
          ctx,
          originX + c * cellSize + pad + 3,
          originY + r * cellSize + pad + 2,
          cellSize - (pad + 3) * 2,
          Math.max(3, cellSize * 0.12),
          3
        );
        ctx.fill();
      }
    }

    // 6. 每个年货专属国潮插画细节
    drawItemMotif(ctx, item, cells, cellSet, originX, originY, cellSize, pad);

    // 7. 清晰幽默小铭牌（放在视觉锚点格上，自适应海报高分辨率）
    if (showLabel && cellSize >= 26) {
      var anchor = pickAnchorCell(cells);
      var ax = originX + (anchor[1] + 0.5) * cellSize;
      var ay = originY + (anchor[0] + 0.79) * cellSize;
      var fontSize = Math.max(9, Math.min(28, Math.floor(cellSize * 0.20)));
      ctx.font = '800 ' + fontSize + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      var textW = ctx.measureText(item.name).width;
      var pillW = textW + Math.max(10, fontSize * 0.85);
      var pillH = fontSize + Math.max(5, Math.round(fontSize * 0.42));
      ctx.fillStyle = 'rgba(54, 24, 14, 0.78)';
      roundRectPath(ctx, ax - pillW * 0.5, ay - pillH * 0.5, pillW, pillH, pillH * 0.5);
      ctx.fill();
      ctx.fillStyle = '#FFF7DF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.name, ax, ay + 0.5);
    }

    ctx.restore();
  }

  function drawUnifiedShape(ctx, cells, cellSet, ox, oy, cs, pad, rad) {
    var i, r, c, x, y, w, h;
    for (i = 0; i < cells.length; i += 1) {
      r = cells[i][0];
      c = cells[i][1];
      x = ox + c * cs + pad;
      y = oy + r * cs + pad;
      w = cs - pad * 2;
      h = cs - pad * 2;
      roundRectPath(ctx, x, y, w, h, rad);
      ctx.fill();
      // 与右邻、下邻无缝连接
      if (hasCell(cellSet, r, c + 1)) {
        ctx.fillRect(x + w - rad, y, pad * 2 + rad * 2, h);
      }
      if (hasCell(cellSet, r + 1, c)) {
        ctx.fillRect(x, y + h - rad, w, pad * 2 + rad * 2);
      }
      // 填满 2x2 内角空隙
      if (hasCell(cellSet, r, c + 1) && hasCell(cellSet, r + 1, c) && hasCell(cellSet, r + 1, c + 1)) {
        ctx.fillRect(x + w - rad, y + h - rad, pad * 2 + rad * 2, pad * 2 + rad * 2);
      }
    }
  }

  function strokeUnifiedCells(ctx, cells, ox, oy, cs, pad, rad) {
    var i, r, c;
    for (i = 0; i < cells.length; i += 1) {
      r = cells[i][0];
      c = cells[i][1];
      roundRectPath(ctx, ox + c * cs + pad, oy + r * cs + pad, cs - pad * 2, cs - pad * 2, rad);
      ctx.stroke();
    }
  }

  function pickAnchorCell(cells) {
    // 选取最靠近质心的实心格，保证文字与主图标落在件内
    var sumR = 0;
    var sumC = 0;
    var i;
    for (i = 0; i < cells.length; i += 1) {
      sumR += cells[i][0];
      sumC += cells[i][1];
    }
    var avgR = sumR / cells.length;
    var avgC = sumC / cells.length;
    var best = cells[0];
    var bestDist = 9999;
    for (i = 0; i < cells.length; i += 1) {
      var dr = cells[i][0] - avgR;
      var dc = cells[i][1] - avgC;
      var d = dr * dr + dc * dc;
      if (d < bestDist) {
        bestDist = d;
        best = cells[i];
      }
    }
    return best;
  }

  function drawItemMotif(ctx, item, cells, cellSet, ox, oy, cs, pad) {
    var key = item.key;
    var i, r, c, cx, cy;

    if (key === 'orange') {
      // 每一格塞满 2~3 颗油亮砂糖橘 + 绿叶
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.45) * cs;
        drawMiniOrange(ctx, cx - cs * 0.17, cy + cs * 0.05, cs * 0.17);
        drawMiniOrange(ctx, cx + cs * 0.17, cy + cs * 0.06, cs * 0.17);
        drawMiniOrange(ctx, cx, cy - cs * 0.12, cs * 0.18);
      }
      return;
    }

    if (key === 'chicken') {
      // 竹编斜纹 + 探出头的可爱土鸡
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 82, 24, 0.35)';
      ctx.lineWidth = 1.5;
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + c * cs + pad + 4;
        cy = oy + r * cs + pad + 4;
        ctx.beginPath();
        ctx.moveTo(cx, cy + cs * 0.35);
        ctx.lineTo(cx + cs * 0.7, cy + cs * 0.35);
        ctx.moveTo(cx, cy + cs * 0.62);
        ctx.lineTo(cx + cs * 0.7, cy + cs * 0.62);
        ctx.stroke();
      }
      var ac = pickAnchorCell(cells);
      var hx = ox + (ac[1] + 0.5) * cs;
      var hy = oy + (ac[0] + 0.42) * cs;
      var hr = cs * 0.24;
      // 鸡冠
      ctx.fillStyle = '#D93020';
      ctx.beginPath();
      ctx.arc(hx - hr * 0.25, hy - hr * 0.9, hr * 0.3, 0, Math.PI * 2);
      ctx.arc(hx + hr * 0.12, hy - hr * 0.95, hr * 0.32, 0, Math.PI * 2);
      ctx.fill();
      // 鸡头
      ctx.fillStyle = '#FFF6DF';
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
      // 眼睛与黄嘴
      ctx.fillStyle = '#2B1910';
      ctx.beginPath();
      ctx.arc(hx - hr * 0.32, hy - hr * 0.1, Math.max(1.5, hr * 0.14), 0, Math.PI * 2);
      ctx.arc(hx + hr * 0.32, hy - hr * 0.1, Math.max(1.5, hr * 0.14), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F59A1D';
      ctx.beginPath();
      ctx.moveTo(hx - hr * 0.2, hy + hr * 0.18);
      ctx.lineTo(hx + hr * 0.2, hy + hr * 0.18);
      ctx.lineTo(hx, hy + hr * 0.52);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }

    if (key === 'mahjong') {
      // 翠绿台呢边框 + 发财/红中麻将牌
      ctx.save();
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.42) * cs;
        var tw = cs * 0.42;
        var th = cs * 0.52;
        ctx.fillStyle = '#FFFDF5';
        roundRectPath(ctx, cx - tw * 0.5, cy - th * 0.5, tw, th, 4);
        ctx.fill();
        ctx.strokeStyle = '#C9B794';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? '#1C7C4E' : '#C92A1E';
        ctx.font = '900 ' + Math.max(10, Math.floor(cs * 0.27)) + 'px "PingFang SC", "Microsoft YaHei", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(i % 2 === 0 ? '發' : '中', cx, cy + 0.5);
      }
      ctx.restore();
      return;
    }

    if (key === 'sheep') {
      // 2027 丁未羊年招财金羊！蓬松卷毛 + 弯角 + 红围巾 + 金铃铛
      ctx.save();
      var sx = ox + (cells[0][1] + 0.5) * cs;
      var sy = oy + (cells[0][0] + 0.42) * cs;
      var sr = cs * 0.27;
      // 蓬松卷毛光环
      ctx.fillStyle = '#FFFDF4';
      var ang;
      for (ang = 0; ang < 6; ang += 1) {
        var a = (ang / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * sr * 0.62, sy + Math.sin(a) * sr * 0.55, sr * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }
      // 小弯角
      ctx.strokeStyle = '#C68216';
      ctx.lineWidth = Math.max(2, cs * 0.06);
      ctx.beginPath();
      ctx.arc(sx - sr * 0.72, sy - sr * 0.45, sr * 0.3, Math.PI * 0.3, Math.PI * 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + sr * 0.72, sy - sr * 0.45, sr * 0.3, -Math.PI * 0.4, Math.PI * 0.7);
      ctx.stroke();
      // 小脸
      ctx.fillStyle = '#FFE4C0';
      ctx.beginPath();
      ctx.arc(sx, sy + sr * 0.08, sr * 0.62, 0, Math.PI * 2);
      ctx.fill();
      // 眼睛 + 腮红
      ctx.fillStyle = '#331A10';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.22, sy, Math.max(1.5, sr * 0.12), 0, Math.PI * 2);
      ctx.arc(sx + sr * 0.22, sy, Math.max(1.5, sr * 0.12), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(232, 92, 74, 0.55)';
      ctx.beginPath();
      ctx.arc(sx - sr * 0.36, sy + sr * 0.2, sr * 0.14, 0, Math.PI * 2);
      ctx.arc(sx + sr * 0.36, sy + sr * 0.2, sr * 0.14, 0, Math.PI * 2);
      ctx.fill();
      // 喜庆红围巾与金铃铛
      ctx.fillStyle = '#CE2E1E';
      roundRectPath(ctx, sx - sr * 0.52, sy + sr * 0.56, sr * 1.04, sr * 0.28, 4);
      ctx.fill();
      ctx.fillStyle = '#FFD95A';
      ctx.beginPath();
      ctx.arc(sx, sy + sr * 0.72, sr * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (key === 'firework') {
      // 烟花炮筒 + 金色绑带与火星点
      ctx.save();
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.44) * cs;
        ctx.fillStyle = '#F6CE58';
        ctx.fillRect(ox + c * cs + pad + 4, cy - 3, cs - (pad + 4) * 2, 5);
        ctx.fillStyle = '#FFF4C2';
        drawMiniStar(ctx, cx, cy - cs * 0.16, cs * 0.12);
      }
      ctx.restore();
      return;
    }

    if (key === 'liquor') {
      // 瓷瓶剪影 + 金穗纹
      ctx.save();
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.44) * cs;
        ctx.fillStyle = '#FFF6E3';
        roundRectPath(ctx, cx - cs * 0.14, cy - cs * 0.18, cs * 0.28, cs * 0.38, 4);
        ctx.fill();
        ctx.fillStyle = '#D93B28';
        ctx.fillRect(cx - cs * 0.13, cy - cs * 0.04, cs * 0.26, cs * 0.14);
        ctx.fillStyle = '#F5C445';
        ctx.fillRect(cx - cs * 0.08, cy - cs * 0.27, cs * 0.16, cs * 0.1);
      }
      ctx.restore();
      return;
    }

    if (key === 'bacon' || key === 'ham') {
      // 腊肉/火腿条纹与麻绳捆扎
      ctx.save();
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.44) * cs;
        ctx.fillStyle = '#F7DFC4';
        roundRectPath(ctx, cx - cs * 0.26, cy - cs * 0.1, cs * 0.52, cs * 0.2, 5);
        ctx.fill();
        ctx.fillStyle = '#9E2B1C';
        roundRectPath(ctx, cx - cs * 0.22, cy - cs * 0.05, cs * 0.44, cs * 0.1, 3);
        ctx.fill();
        ctx.strokeStyle = '#F2CA66';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - cs * 0.1, cy - cs * 0.14);
        ctx.lineTo(cx - cs * 0.1, cy + cs * 0.14);
        ctx.moveTo(cx + cs * 0.1, cy - cs * 0.14);
        ctx.lineTo(cx + cs * 0.1, cy + cs * 0.14);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (key === 'dumpling') {
      // 饱满月牙饺子
      ctx.save();
      for (i = 0; i < cells.length; i += 1) {
        r = cells[i][0];
        c = cells[i][1];
        cx = ox + (c + 0.5) * cs;
        cy = oy + (r + 0.46) * cs;
        ctx.fillStyle = '#FFFDF7';
        ctx.beginPath();
        ctx.arc(cx, cy + cs * 0.04, cs * 0.22, Math.PI, 0, false);
        ctx.quadraticCurveTo(cx, cy + cs * 0.16, cx - cs * 0.22, cy + cs * 0.04);
        ctx.fill();
        ctx.strokeStyle = '#D1B386';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    // 其余礼盒（坚果/花生油/年茶/海鲜/红包）：缎带 + 中式菱形福徽
    ctx.save();
    var anchorCell = pickAnchorCell(cells);
    var fx = ox + (anchorCell[1] + 0.5) * cs;
    var fy = oy + (anchorCell[0] + 0.42) * cs;

    // 十字缎带
    ctx.fillStyle = item.ribbon || '#F5C445';
    for (i = 0; i < cells.length; i += 1) {
      r = cells[i][0];
      c = cells[i][1];
      ctx.fillRect(ox + (c + 0.5) * cs - 3, oy + r * cs + pad + 2, 6, cs - pad * 2 - 4);
    }

    // 中央菱形年礼徽章
    var dr = cs * 0.23;
    ctx.fillStyle = '#FFF7DF';
    ctx.beginPath();
    ctx.moveTo(fx, fy - dr);
    ctx.lineTo(fx + dr, fy);
    ctx.lineTo(fx, fy + dr);
    ctx.lineTo(fx - dr, fy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#B82B1B';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    var glyph = '福';
    if (key === 'oil') glyph = '油';
    else if (key === 'tea') glyph = '茶';
    else if (key === 'seafood') glyph = '鲜';
    else if (key === 'nuts') glyph = '礼';
    ctx.fillStyle = '#B82B1B';
    ctx.font = '900 ' + Math.max(10, Math.floor(cs * 0.22)) + 'px "PingFang SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, fx, fy + 0.5);
    ctx.restore();
  }

  function drawMiniOrange(ctx, x, y, r) {
    ctx.fillStyle = '#FF7E15';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFB44D';
    ctx.beginPath();
    ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2F8A47';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.25, y - r * 0.82, r * 0.38, r * 0.18, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawMiniStar(ctx, x, y, r) {
    ctx.beginPath();
    var k;
    for (k = 0; k < 8; k += 1) {
      var rad = k % 2 === 0 ? r : r * 0.42;
      var a = (k * Math.PI) / 4 - Math.PI / 2;
      if (k === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  // 绘制拖拽吸附虚影预览
  function drawGhost(ctx, layout, cells, gridR, gridC, valid) {
    var gx = layout.gridX;
    var gy = layout.gridY;
    var cs = layout.cellSize;
    var i, x, y;
    ctx.save();
    for (i = 0; i < cells.length; i += 1) {
      x = gx + (gridC + cells[i][1]) * cs + 3;
      y = gy + (gridR + cells[i][0]) * cs + 3;
      ctx.fillStyle = valid ? 'rgba(65, 201, 134, 0.34)' : 'rgba(235, 76, 62, 0.34)';
      roundRectPath(ctx, x, y, cs - 6, cs - 6, 8);
      ctx.fill();
      ctx.strokeStyle = valid ? '#5DF0A6' : '#FF7B6B';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 第1关首步无弹窗动态引导手势（玩家一碰即消失）
  function drawTutorialGuide(ctx, layout, firstTraySlot, nowMs) {
    if (!firstTraySlot) return;
    var phase = (nowMs % 2100) / 2100;
    var ease = phase < 0.72 ? (phase / 0.72) : 1;
    // 平滑缓动
    var t = ease < 0.5 ? 2 * ease * ease : 1 - Math.pow(-2 * ease + 2, 2) / 2;

    var cs = layout.cellSize;
    var tx = layout.gridX + cs;
    var ty = layout.gridY + cs;
    var sx = firstTraySlot.cx;
    var sy = firstTraySlot.cy;

    ctx.save();
    // 目标格虚线金框
    var pulse = 0.55 + 0.4 * Math.sin(nowMs * 0.007);
    ctx.strokeStyle = 'rgba(255, 224, 118, ' + pulse.toFixed(2) + ')';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    roundRectPath(ctx, layout.gridX + 4, layout.gridY + 4, cs * 2 - 8, cs * 2 - 8, 12);
    ctx.stroke();
    ctx.setLineDash([]);

    // 动态移动小手圆点
    var hx = sx + (tx - sx) * t;
    var hy = sy + (ty - sy) * t - Math.sin(t * Math.PI) * 26;
    var alpha = phase > 0.85 ? Math.max(0, (1 - phase) / 0.15) : 0.92;

    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255, 232, 146, 0.45)';
    ctx.beginPath();
    ctx.arc(hx, hy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = '#B82B1B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hx, hy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#B82B1B';
    ctx.font = '900 11px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GO', hx, hy + 0.5);

    // 底部轻提示条（贴在托盘顶部内缘，绝不遮挡车牌「年·2027羊」）
    ctx.globalAlpha = 0.96;
    var tipText = 'Drag into trunk · Tap piece or Rotate to turn';
    ctx.font = '700 11.5px -apple-system, "PingFang SC", sans-serif';
    var tw = ctx.measureText(tipText).width + 20;
    var tipX = layout.width * 0.5 - tw * 0.5;
    var tipY = layout.trayY + 2;
    ctx.fillStyle = 'rgba(164, 38, 22, 0.94)';
    roundRectPath(ctx, tipX, tipY, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#FFF8E6';
    ctx.fillText(tipText, layout.width * 0.5, tipY + 11.5);
    ctx.restore();
  }

  // 绘制粒子火花与烟花
  function drawParticles(ctx, particles) {
    var i, p;
    ctx.save();
    for (i = 0; i < particles.length; i += 1) {
      p = particles[i];
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      if (p.shape === 'star') {
        drawMiniStar(ctx, 0, 0, p.size);
      } else {
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  global.NHArt = {
    roundRectPath: roundRectPath,
    drawTrunk: drawTrunk,
    drawPiece: drawPiece,
    drawGhost: drawGhost,
    drawTutorialGuide: drawTutorialGuide,
    drawParticles: drawParticles
  };
}(window));
