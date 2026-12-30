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

  function drawCloud(ctx, cx, cy, scale, color) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(-42, 6, 22, 0, Math.PI * 2);
    ctx.arc(-14, -6, 30, 0, Math.PI * 2);
    ctx.arc(20, -2, 26, 0, Math.PI * 2);
    ctx.arc(46, 8, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-44, 6, 92, 20);
    ctx.restore();
  }

  function drawLantern(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    // 挂绳
    ctx.strokeStyle = '#F5C654';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -70);
    ctx.lineTo(0, -36);
    ctx.stroke();
    // 暖光晕
    var glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 74);
    glow.addColorStop(0, 'rgba(255, 214, 102, 0.42)');
    glow.addColorStop(1, 'rgba(255, 214, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 74, 0, Math.PI * 2);
    ctx.fill();
    // 灯笼主体
    var grad = ctx.createRadialGradient(-10, -10, 8, 0, 0, 44);
    grad.addColorStop(0, '#FF6842');
    grad.addColorStop(1, '#B31F12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // 金色骨架
    ctx.strokeStyle = '#F5C654';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 33, 0, 0, Math.PI * 2);
    ctx.stroke();
    // 上下金盖
    ctx.fillStyle = '#EBB746';
    roundRectPath(ctx, -18, -38, 36, 9, 4);
    ctx.fill();
    roundRectPath(ctx, -16, 30, 32, 9, 4);
    ctx.fill();
    // 流苏
    ctx.strokeStyle = '#F5C654';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 39);
    ctx.lineTo(0, 72);
    ctx.moveTo(-7, 41);
    ctx.lineTo(-10, 68);
    ctx.moveTo(7, 41);
    ctx.lineTo(10, 68);
    ctx.stroke();
    ctx.restore();
  }

  // 绘制高萌 2027 丁未羊年招财金羊吉祥物
  function drawLuckySheep(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);

    // 背后福光圆盘
    var halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.25);
    halo.addColorStop(0, 'rgba(255, 240, 178, 0.78)');
    halo.addColorStop(0.65, 'rgba(246, 198, 86, 0.24)');
    halo.addColorStop(1, 'rgba(246, 198, 86, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();

    // 蓬松卷毛身体
    ctx.fillStyle = '#FFFDF5';
    var puffs = [
      [-0.56, 0.28, 0.34], [0.56, 0.28, 0.34],
      [-0.36, 0.56, 0.36], [0.36, 0.56, 0.36],
      [0, 0.64, 0.38], [0, 0.22, 0.58]
    ];
    var i;
    for (i = 0; i < puffs.length; i += 1) {
      ctx.beginPath();
      ctx.arc(puffs[i][0] * r, puffs[i][1] * r, puffs[i][2] * r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 小蹄子抱金元宝
    ctx.fillStyle = '#75462B';
    ctx.beginPath();
    ctx.ellipse(-0.34 * r, 0.88 * r, 0.14 * r, 0.10 * r, -0.2, 0, Math.PI * 2);
    ctx.ellipse(0.34 * r, 0.88 * r, 0.14 * r, 0.10 * r, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 红围巾
    ctx.fillStyle = '#D42E1E';
    roundRectPath(ctx, -0.46 * r, 0.24 * r, 0.92 * r, 0.22 * r, 0.11 * r);
    ctx.fill();
    roundRectPath(ctx, 0.18 * r, 0.32 * r, 0.18 * r, 0.34 * r, 0.08 * r);
    ctx.fill();
    // 金铃铛
    ctx.fillStyle = '#FFD754';
    ctx.beginPath();
    ctx.arc(0, 0.44 * r, 0.12 * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#B87612';
    ctx.lineWidth = Math.max(2, r * 0.025);
    ctx.stroke();

    // 胸前金元宝
    ctx.fillStyle = '#F7C644';
    ctx.beginPath();
    ctx.ellipse(0, 0.68 * r, 0.28 * r, 0.13 * r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE482';
    ctx.beginPath();
    ctx.arc(0, 0.62 * r, 0.13 * r, Math.PI, 0, false);
    ctx.fill();

    // 耳朵
    ctx.fillStyle = '#FFE6C4';
    ctx.beginPath();
    ctx.ellipse(-0.62 * r, -0.18 * r, 0.22 * r, 0.11 * r, -0.35, 0, Math.PI * 2);
    ctx.ellipse(0.62 * r, -0.18 * r, 0.22 * r, 0.11 * r, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F4ABA0';
    ctx.beginPath();
    ctx.ellipse(-0.60 * r, -0.17 * r, 0.13 * r, 0.06 * r, -0.35, 0, Math.PI * 2);
    ctx.ellipse(0.60 * r, -0.17 * r, 0.13 * r, 0.06 * r, 0.35, 0, Math.PI * 2);
    ctx.fill();

    // 金色弯角
    ctx.strokeStyle = '#DF9A26';
    ctx.lineWidth = Math.max(6, r * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-0.46 * r, -0.42 * r, 0.21 * r, Math.PI * 0.35, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.46 * r, -0.42 * r, 0.21 * r, -Math.PI * 0.45, Math.PI * 0.65);
    ctx.stroke();

    // 圆润小脸
    ctx.fillStyle = '#FFE7C7';
    ctx.beginPath();
    ctx.arc(0, -0.10 * r, 0.48 * r, 0, Math.PI * 2);
    ctx.fill();

    // 头顶云朵卷毛刘海
    ctx.fillStyle = '#FFFDF5';
    var topPuffs = [[-0.30, -0.48, 0.20], [-0.10, -0.56, 0.23], [0.14, -0.55, 0.22], [0.32, -0.46, 0.19]];
    for (i = 0; i < topPuffs.length; i += 1) {
      ctx.beginPath();
      ctx.arc(topPuffs[i][0] * r, topPuffs[i][1] * r, topPuffs[i][2] * r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 亮晶晶大眼 + 腮红 + 开心笑嘴
    ctx.fillStyle = '#331A10';
    ctx.beginPath();
    ctx.arc(-0.18 * r, -0.10 * r, 0.065 * r, 0, Math.PI * 2);
    ctx.arc(0.18 * r, -0.10 * r, 0.065 * r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-0.20 * r, -0.125 * r, 0.024 * r, 0, Math.PI * 2);
    ctx.arc(0.16 * r, -0.125 * r, 0.024 * r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(235, 102, 86, 0.46)';
    ctx.beginPath();
    ctx.ellipse(-0.30 * r, 0.04 * r, 0.10 * r, 0.06 * r, 0, 0, Math.PI * 2);
    ctx.ellipse(0.30 * r, 0.04 * r, 0.10 * r, 0.06 * r, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#6E321D';
    ctx.lineWidth = Math.max(3, r * 0.032);
    ctx.beginPath();
    ctx.arc(-0.055 * r, 0.03 * r, 0.055 * r, 0.1, Math.PI - 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.055 * r, 0.03 * r, 0.055 * r, 0.1, Math.PI - 0.1);
    ctx.stroke();

    ctx.restore();
  }

  function drawRedStamp(ctx, cx, cy, text, size) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(0.14);
    ctx.fillStyle = '#C92B1B';
    roundRectPath(ctx, -size * 0.5, -size * 0.5, size, size, size * 0.16);
    ctx.fill();
    ctx.strokeStyle = '#FFE8A6';
    ctx.lineWidth = Math.max(3, size * 0.045);
    roundRectPath(ctx, -size * 0.43, -size * 0.43, size * 0.86, size * 0.86, size * 0.11);
    ctx.stroke();

    ctx.fillStyle = '#FFF8E3';
    var chars = text.slice(0, 4);
    var fs = Math.floor(size * 0.34);
    ctx.font = '900 ' + fs + 'px "PingFang SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (chars.length === 4) {
      ctx.fillText(chars.charAt(0), -size * 0.2, -size * 0.19);
      ctx.fillText(chars.charAt(1), size * 0.2, -size * 0.19);
      ctx.fillText(chars.charAt(2), -size * 0.2, size * 0.2);
      ctx.fillText(chars.charAt(3), size * 0.2, size * 0.2);
    } else {
      ctx.fillText(chars, 0, 2);
    }
    ctx.restore();
  }

  function drawWrappedText(ctx, text, cx, startY, maxW, lineH) {
    var chars = text.split('');
    var line = '';
    var lines = [];
    var i;
    for (i = 0; i < chars.length; i += 1) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxW && line.length > 0) {
        lines.push(line);
        line = chars[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    for (i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], cx, startY + i * lineH);
    }
    return lines.length;
  }

  function drawPhotoCircle(ctx, img, cx, cy, radius, strokeColor) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var scale = Math.max((radius * 2) / iw, (radius * 2) / ih);
    var dw = iw * scale;
    var dh = ih * scale;
    ctx.drawImage(img, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function renderDesign(canvas, state) {
    var modeSpec = global.YNPreset.MODES[state.mode] || global.YNPreset.MODES.avatar;
    var W = modeSpec.width;
    var H = modeSpec.height;
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var theme = state.theme;

    // 1. 渐变背景底色
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, theme.bgTop);
    bg.addColorStop(0.55, theme.bgMid);
    bg.addColorStop(1, theme.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. 柔和祥云与星点底纹
    drawCloud(ctx, W * 0.16, H * 0.22, 1.45, 'rgba(255, 244, 214, 0.13)');
    drawCloud(ctx, W * 0.85, H * 0.30, 1.35, 'rgba(255, 244, 214, 0.11)');
    drawCloud(ctx, W * 0.22, H * 0.84, 1.55, 'rgba(255, 244, 214, 0.11)');
    drawCloud(ctx, W * 0.82, H * 0.78, 1.25, 'rgba(255, 244, 214, 0.12)');

    // 3. 精致双层国潮金线外框
    ctx.strokeStyle = theme.frameStroke;
    ctx.lineWidth = 6;
    roundRectPath(ctx, 36, 36, W - 72, H - 72, 46);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 242, 200, 0.38)';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 54, 54, W - 108, H - 108, 36);
    ctx.stroke();

    // 左右喜庆暖灯笼
    drawLantern(ctx, 134, 138, 1.05);
    drawLantern(ctx, W - 134, 138, 1.05);

    var nameText = (state.name || '羊').trim() || '羊';
    var blessingText = (state.blessing || '丁未羊年大吉，喜气洋洋财运旺！').trim();
    var signText = (state.sign || '2027 除夕贺岁').trim();
    var stampText = state.stamp || '丁未大吉';

    if (state.mode === 'avatar') {
      // ===== 1:1 招财姓氏 / 照片头像 =====
      // 顶部年份徽标
      ctx.fillStyle = theme.accent;
      roundRectPath(ctx, W * 0.5 - 166, 86, 332, 60, 30);
      ctx.fill();
      ctx.fillStyle = theme.id === 'cream-cute' || theme.id === 'blush-peach' ? '#FFFDF7' : '#6A190B';
      ctx.font = '900 30px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2027 · 丁未羊年', W * 0.5, 117);

      if (state.photoImg) {
        // 本人照片圆框 + 右下萌羊角标 + 底部姓名条
        drawPhotoCircle(ctx, state.photoImg, W * 0.5, H * 0.48, 286, theme.frameStroke);
        drawLuckySheep(ctx, W * 0.78, H * 0.72, 126);
        drawRedStamp(ctx, W * 0.21, H * 0.74, stampText, 134);

        ctx.fillStyle = theme.cardBg;
        roundRectPath(ctx, W * 0.5 - 220, H - 186, 440, 88, 44);
        ctx.fill();
        ctx.strokeStyle = theme.frameStroke;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.fillStyle = theme.ink;
        ctx.font = '900 46px "PingFang SC", "Microsoft YaHei", serif';
        ctx.fillText(nameText + ' · 羊年大吉', W * 0.5, H - 140);
      } else {
        // 经典中央国潮大圆牌 + 姓氏巨字 + 萌羊坐镇
        ctx.fillStyle = theme.cardBg;
        ctx.beginPath();
        ctx.arc(W * 0.5, H * 0.47, 305, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = theme.frameStroke;
        ctx.lineWidth = 10;
        ctx.stroke();

        // 巨大姓氏/昵称字
        var fs = nameText.length <= 1 ? 268 : (nameText.length === 2 ? 196 : (nameText.length === 3 ? 142 : 112));
        ctx.fillStyle = theme.ink;
        ctx.font = '900 ' + fs + 'px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(nameText, W * 0.5, H * 0.43);

        // 下方招财小羊坐镇
        drawLuckySheep(ctx, W * 0.5, H * 0.76, 134);
        drawRedStamp(ctx, W * 0.80, H * 0.27, stampText, 140);

        // 底部短吉言
        ctx.fillStyle = theme.textSub;
        ctx.font = '800 32px -apple-system, "PingFang SC", sans-serif';
        ctx.fillText(stampText + ' · 2027 顺遂招财', W * 0.5, H - 84);
      }
      return;
    }

    if (state.mode === 'poster') {
      // ===== 3:4 高清拜年祝福海报 =====
      ctx.fillStyle = theme.accent;
      roundRectPath(ctx, W * 0.5 - 210, 96, 420, 66, 33);
      ctx.fill();
      ctx.fillStyle = theme.id === 'cream-cute' || theme.id === 'blush-peach' ? '#FFFDF7' : '#6A190B';
      ctx.font = '900 32px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('2027 丁未羊年 · 新春贺礼', W * 0.5, 130);

      // 主标题
      ctx.fillStyle = theme.textMain;
      ctx.font = '900 84px "PingFang SC", "Microsoft YaHei", serif';
      ctx.fillText(nameText + ' 祝您羊年大吉', W * 0.5, 250);

      // 中央主视觉卡
      ctx.fillStyle = theme.cardBg;
      roundRectPath(ctx, 110, 326, W - 220, 640, 44);
      ctx.fill();
      ctx.strokeStyle = theme.frameStroke;
      ctx.lineWidth = 6;
      ctx.stroke();

      if (state.photoImg) {
        drawPhotoCircle(ctx, state.photoImg, W * 0.5, 592, 224, theme.accent);
        drawLuckySheep(ctx, W * 0.76, 780, 108);
      } else {
        drawLuckySheep(ctx, W * 0.5, 620, 220);
      }
      drawRedStamp(ctx, W - 186, 420, stampText, 146);

      // 祝福语暖卡
      ctx.fillStyle = theme.ink;
      ctx.font = '900 42px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawWrappedText(ctx, '「' + blessingText + '」', W * 0.5, 888, 760, 56);

      // 底部金色祝福条与署名
      ctx.fillStyle = 'rgba(255, 248, 232, 0.16)';
      roundRectPath(ctx, 110, 1020, W - 220, 228, 32);
      ctx.fill();
      ctx.strokeStyle = theme.frameStroke;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = theme.textMain;
      ctx.font = '900 48px "PingFang SC", "Microsoft YaHei", serif';
      ctx.fillText('喜气羊羊 · 财运亨通 · 岁岁平安', W * 0.5, 1102);

      ctx.fillStyle = theme.textSub;
      ctx.font = '800 34px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('—— ' + signText + ' ——', W * 0.5, 1188);

      ctx.fillStyle = theme.textSub;
      ctx.font = '700 24px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText('2027 丁未年 · 吉祥安康', W * 0.5, H - 96);
      return;
    }

    // ===== 9:16 开运手机壁纸（顶部为锁屏时钟预留干净大气留白） =====
    ctx.fillStyle = theme.textSub;
    ctx.font = '800 30px -apple-system, "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2027 · 丁未羊年开运壁纸', W * 0.5, 420);

    ctx.fillStyle = theme.textMain;
    ctx.font = '900 94px "PingFang SC", "Microsoft YaHei", serif';
    ctx.fillText(stampText, W * 0.5, 520);

    // 居中圆牌与小羊/照片
    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.arc(W * 0.5, 960, 326, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.frameStroke;
    ctx.lineWidth = 10;
    ctx.stroke();

    if (state.photoImg) {
      drawPhotoCircle(ctx, state.photoImg, W * 0.5, 960, 294, theme.accent);
      drawLuckySheep(ctx, W * 0.77, 1190, 122);
    } else {
      drawLuckySheep(ctx, W * 0.5, 960, 232);
    }
    drawRedStamp(ctx, W * 0.80, 710, stampText, 144);

    // 底部专属心愿签卡片
    ctx.fillStyle = theme.cardBg;
    roundRectPath(ctx, 116, 1368, W - 232, 276, 38);
    ctx.fill();
    ctx.strokeStyle = theme.frameStroke;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = theme.ink;
    ctx.font = '900 50px "PingFang SC", "Microsoft YaHei", serif';
    ctx.fillText(nameText + ' 的 2027 开运签', W * 0.5, 1442);

    ctx.fillStyle = '#6E422B';
    ctx.font = '800 34px -apple-system, "PingFang SC", sans-serif';
    drawWrappedText(ctx, blessingText, W * 0.5, 1528, 740, 50);

    ctx.fillStyle = theme.textSub;
    ctx.font = '800 28px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(signText, W * 0.5, H - 154);
  }

  global.YNRenderer = {
    renderDesign: renderDesign
  };
}(window));
