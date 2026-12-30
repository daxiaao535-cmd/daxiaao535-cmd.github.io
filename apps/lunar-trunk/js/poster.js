(function (global) {
  'use strict';

  function pickTitle(elapsedSec, moves, pieceCount, levelIndex) {
    if (elapsedSec <= 25 && moves <= pieceCount + 2) {
      return 'Master Trunk Packer';
    }
    if (levelIndex >= 4) {
      return 'Supreme Lunar Driver';
    }
    if (moves <= pieceCount + 4) {
      return 'Zero-Gap Perfectionist';
    }
    return 'Cozy Homecoming Pro';
  }

  function formatTime(sec) {
    var s = Math.max(1, Math.floor(sec || 1));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r;
  }

  // 生成 1080x1440（严格 3:4）2027丁未羊年返乡装箱战绩海报
  function renderPoster(state) {
    var W = 1080;
    var H = 1440;
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var art = global.NHArt;

    // 暖米白国潮纸感底色
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#FFFDF7');
    bg.addColorStop(0.55, '#FAF0DC');
    bg.addColorStop(1, '#F1DFBE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 柔和外框双金线
    ctx.strokeStyle = '#D9A44B';
    ctx.lineWidth = 4;
    art.roundRectPath(ctx, 34, 34, W - 68, H - 68, 36);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200, 62, 43, 0.25)';
    ctx.lineWidth = 2;
    art.roundRectPath(ctx, 48, 48, W - 96, H - 96, 28);
    ctx.stroke();

    // 顶部喜庆徽章
    var tagW = 460;
    var tagH = 58;
    ctx.fillStyle = '#C73826';
    art.roundRectPath(ctx, (W - tagW) * 0.5, 86, tagW, tagH, 29);
    ctx.fill();
    ctx.fillStyle = '#FFF6DC';
    ctx.font = '800 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2027 YEAR OF THE SHEEP · LUNAR TRUNK', W * 0.5, 115);

    // 主称号大字
    var rankTitle = pickTitle(state.elapsedSec, state.moves, state.level.pieces.length, state.level.index);
    ctx.fillStyle = '#8F1E12';
    ctx.font = '900 62px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(rankTitle, W * 0.5, 208);

    // 副标题关卡名
    ctx.fillStyle = '#7C523B';
    ctx.font = '700 30px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(state.level.name + ' · 100% Perfect Fit', W * 0.5, 272);

    // 居中真实渲染玩家亲手塞满的后备箱（上下预留充足留白，不贴副标题与数据卡）
    var maxW = 640;
    var maxH = 510;
    var cs = Math.floor(Math.min(maxW / state.level.cols, maxH / state.level.rows));
    var gw = state.level.cols * cs;
    var gh = state.level.rows * cs;
    var gx = Math.floor((W - gw) * 0.5);
    var gy = Math.floor(380 + (540 - gh) * 0.5);

    var posterLayout = {
      gridX: gx,
      gridY: gy,
      cellSize: cs
    };

    art.drawTrunk(ctx, posterLayout, state.level, state.skin, null);

    var i, p;
    for (i = 0; i < state.pieces.length; i += 1) {
      p = state.pieces[i];
      if (p.placed) {
        art.drawPiece(
          ctx,
          p,
          p.cells,
          gx + p.gridC * cs,
          gy + p.gridR * cs,
          cs,
          { showLabel: true }
        );
      }
    }

    // 右上角盖一个朱红「满载」印章
    ctx.save();
    ctx.translate(W - 165, 360);
    ctx.rotate(0.18);
    ctx.fillStyle = 'rgba(198, 45, 28, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFF5D6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#FFF7DF';
    ctx.font = '900 32px -apple-system, "PingFang SC", "Microsoft YaHei", serif';
    ctx.fillText('FULL', 0, -10);
    ctx.font = '800 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('100%', 0, 24);
    ctx.restore();

    // 数据卡片栏
    var cardY = 1042;
    var cardH = 148;
    var cardW = 920;
    var cardX = (W - cardW) * 0.5;
    ctx.fillStyle = '#FFF9EC';
    art.roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fill();
    ctx.strokeStyle = '#E4C181';
    ctx.lineWidth = 3;
    ctx.stroke();

    var cols = [
      { label: 'Time', val: formatTime(state.elapsedSec) },
      { label: 'Moves', val: String(state.moves) },
      { label: 'Items', val: String(state.level.pieces.length) }
    ];
    var ci, colX;
    for (ci = 0; ci < cols.length; ci += 1) {
      colX = cardX + (ci + 0.5) * (cardW / 3);
      if (ci > 0) {
        ctx.strokeStyle = '#EAD5B0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cardX + ci * (cardW / 3), cardY + 30);
        ctx.lineTo(cardX + ci * (cardW / 3), cardY + cardH - 30);
        ctx.stroke();
      }
      ctx.fillStyle = '#9F2517';
      ctx.font = '900 44px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(cols[ci].val, colX, cardY + 62);
      ctx.fillStyle = '#855E47';
      ctx.font = '700 24px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(cols[ci].label, colX, cardY + 112);
    }

    // 底部妈妈金句 + 纯净落款（无任何站外导流词）
    ctx.fillStyle = '#6A3F2B';
    ctx.font = '700 28px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('"' + state.level.momQuote + '"', W * 0.5, 1255);

    ctx.fillStyle = '#A87A56';
    ctx.font = '700 24px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText('Lunar Trunk: Cozy Packing · 2027 Year of the Sheep', W * 0.5, 1325);

    return {
      title: rankTitle,
      dataUrl: canvas.toDataURL('image/png')
    };
  }

  global.NHPoster = {
    renderPoster: renderPoster,
    formatTime: formatTime,
    pickTitle: pickTitle
  };
}(window));
