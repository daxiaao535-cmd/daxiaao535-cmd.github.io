(function (global) {
  'use strict';

  var Drinks = global.MBDrinks;

  function roundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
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

  function getTitleByCups(cups) {
    if (cups >= 80) return '满杯大掌柜';
    if (cups >= 35) return '金牌调茶师';
    if (cups >= 12) return '人气特调师';
    return '新晋调茶师';
  }

  function renderPoster(stats) {
    var W = 1080;
    var H = 1440;
    var c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    var ctx = c.getContext('2d');

    // 暖米白手账底色
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#FFFDF7');
    bg.addColorStop(1, '#F3E5CE');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 主卡片白底
    ctx.save();
    ctx.shadowColor = 'rgba(70, 42, 16, 0.10)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#FFFDF9';
    roundRect(ctx, 56, 56, W - 112, H - 112, 42);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = '#DFC6A1';
    ctx.lineWidth = 4;
    roundRect(ctx, 56, 56, W - 112, H - 112, 42);
    ctx.stroke();

    // 顶部角标
    ctx.fillStyle = '#C84428';
    roundRect(ctx, 114, 114, 336, 56, 28);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 28px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('满杯特调铺 · 出杯战报', 282, 143);

    // 大标题与称号
    var rankTitle = getTitleByCups(stats.totalCups || 0);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2F2016';
    ctx.font = '900 72px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('招牌特调 · ' + rankTitle, 114, 240);

    ctx.fillStyle = '#8B735E';
    ctx.font = '700 32px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(stats.subtitle || '同色分装满杯出茶，治愈解压每一局', 114, 314);

    // 3 项核心战绩卡
    var cards = [
      { k: '已通关数', v: String(stats.clearedCount || 0) + ' 关' },
      { k: '累计出杯', v: String(stats.totalCups || 0) + ' 杯' },
      { k: '茶单图鉴', v: String(stats.unlockedCount || 0) + ' / 12' }
    ];
    var i;
    for (i = 0; i < 3; i += 1) {
      var bx = 114 + i * 290;
      ctx.fillStyle = '#FAF2E3';
      roundRect(ctx, bx, 376, 268, 152, 24);
      ctx.fill();
      ctx.strokeStyle = '#E5D1B3';
      ctx.lineWidth = 2.5;
      roundRect(ctx, bx, 376, 268, 152, 24);
      ctx.stroke();

      ctx.fillStyle = '#8B735E';
      ctx.font = '700 26px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cards[i].k, bx + 134, 424);

      ctx.fillStyle = i === 0 ? '#C84428' : '#2F2016';
      ctx.font = '900 50px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(cards[i].v, bx + 134, 484);
    }

    // 招牌茶单展示区（12 款饮品胶囊网格）
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2F2016';
    ctx.font = '900 34px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('已点亮招牌特调茶单', 114, 594);

    var unlockedMap = stats.unlockedMap || {};
    var cols = 3;
    var cellW = 268;
    var cellH = 140;
    var gapX = 24;
    var gapY = 20;
    var startY = 640;

    for (i = 0; i < Drinks.LIST.length; i += 1) {
      var d = Drinks.LIST[i];
      var col = i % cols;
      var row = Math.floor(i / cols);
      var cx = 114 + col * (cellW + gapX);
      var cy = startY + row * (cellH + gapY);
      var isOpen = !!unlockedMap[d.key];

      ctx.fillStyle = isOpen ? '#FFFFFF' : '#F3ECE0';
      roundRect(ctx, cx, cy, cellW, cellH, 22);
      ctx.fill();
      ctx.strokeStyle = isOpen ? d.c1 : '#E2D4BD';
      ctx.lineWidth = isOpen ? 3 : 2;
      roundRect(ctx, cx, cy, cellW, cellH, 22);
      ctx.stroke();

      // 迷你玻璃杯图标
      var cupX = cx + 22;
      var cupY = cy + 28;
      ctx.fillStyle = isOpen ? d.c1 : '#D6C7B0';
      roundRect(ctx, cupX, cupY, 54, 84, 14);
      ctx.fill();
      if (isOpen) {
        ctx.fillStyle = d.c2;
        roundRect(ctx, cupX, cupY + 42, 54, 42, 12);
        ctx.fill();
        ctx.fillStyle = d.foam;
        roundRect(ctx, cupX + 4, cupY + 4, 46, 14, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = '#FFFDF9';
        ctx.font = '900 32px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', cupX + 27, cupY + 45);
      }

      ctx.textAlign = 'left';
      ctx.fillStyle = isOpen ? '#2F2016' : '#9B8976';
      ctx.font = '900 26px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(isOpen ? d.name : '待解锁特调', cx + 92, cy + 56);

      ctx.fillStyle = isOpen ? '#8B735E' : '#B2A392';
      ctx.font = '700 21px "PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText(isOpen ? d.tag : '凑满对应茶杯点亮', cx + 92, cy + 96);
    }

    // 底部印章签名
    ctx.strokeStyle = '#E4D1B4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(114, 1300);
    ctx.lineTo(W - 114, 1300);
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#8B735E';
    ctx.font = '700 26px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('满杯特调铺 · 纯离线解压分色小游戏', 114, 1344);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#C84428';
    ctx.font = '900 28px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(stats.dateText || '今日满杯大吉', W - 114, 1344);

    return c.toDataURL('image/png');
  }

  global.MBPoster = {
    render: renderPoster,
    getTitleByCups: getTitleByCups
  };
}(window));
