(function (global) {
  'use strict';

  var Drinks = global.MBDrinks;
  var Levels = global.MBLevels;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function easeOutCubic(t) {
    var k = 1 - t;
    return 1 - k * k * k;
  }

  function easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function createRenderer(canvas) {
    var ctx = canvas.getContext('2d');
    var width = 360;
    var height = 520;
    var dpr = 1;
    var layouts = [];
    var particles = [];

    function resize() {
      var rect = canvas.getBoundingClientRect();
      width = Math.max(240, Math.round(rect.width || 360));
      height = Math.max(260, Math.round(rect.height || 500));
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function computeLayouts(cupCount) {
      var rows = cupCount <= 5 ? 1 : 2;
      var topRowCount = rows === 1 ? cupCount : Math.ceil(cupCount / 2);
      var botRowCount = rows === 1 ? 0 : cupCount - topRowCount;
      var maxPerRow = Math.max(topRowCount, botRowCount);

      var padX = 18;
      var availW = width - padX * 2;
      var gapX = maxPerRow >= 6 ? 10 : 14;
      var cupW = Math.min(68, Math.floor((availW - gapX * (maxPerRow - 1)) / maxPerRow));
      cupW = Math.max(42, cupW);
      var cupH = Math.min(Math.round(cupW * 2.55), rows === 1 ? Math.round(height * 0.52) : Math.round(height * 0.34));
      cupH = Math.max(104, cupH);

      layouts = [];
      var rowCounts = rows === 1 ? [topRowCount] : [topRowCount, botRowCount];
      var r, c, idx = 0;

      for (r = 0; r < rows; r += 1) {
        var cnt = rowCounts[r];
        var rowW = cnt * cupW + (cnt - 1) * gapX;
        var startX = Math.round((width - rowW) / 2);
        var centerY = rows === 1
          ? Math.round(height * 0.53)
          : Math.round(height * (r === 0 ? 0.31 : 0.72));
        var topY = centerY - Math.round(cupH / 2);
        for (c = 0; c < cnt; c += 1) {
          var x = startX + c * (cupW + gapX);
          layouts.push({
            index: idx,
            row: r,
            x: x,
            y: topY,
            w: cupW,
            h: cupH,
            cx: x + cupW / 2,
            cy: topY + cupH / 2
          });
          idx += 1;
        }
      }
      return layouts;
    }

    function spawnBurst(cx, cy, color, count) {
      var i;
      for (i = 0; i < (count || 16); i += 1) {
        var ang = (Math.PI * 2 * i) / (count || 16) + Math.random() * 0.4;
        var spd = 45 + Math.random() * 95;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 35,
          r: 2.5 + Math.random() * 3.5,
          color: i % 3 === 0 ? '#FFE394' : color,
          life: 1
        });
      }
    }

    function drawWoodenShelf(rowLayouts) {
      if (!rowLayouts.length) return;
      var first = rowLayouts[0];
      var last = rowLayouts[rowLayouts.length - 1];
      var shelfX = Math.max(10, first.x - 16);
      var shelfW = Math.min(width - 20, (last.x + last.w) - first.x + 32);
      var shelfY = first.y + first.h + 5;

      // 柔和木托盘阴影
      ctx.save();
      ctx.fillStyle = 'rgba(116, 76, 36, 0.14)';
      roundRect(shelfX + 4, shelfY + 6, shelfW - 8, 12, 6);
      ctx.fill();

      var grad = ctx.createLinearGradient(shelfX, shelfY, shelfX, shelfY + 13);
      grad.addColorStop(0, '#E3C396');
      grad.addColorStop(0.55, '#CFA36E');
      grad.addColorStop(1, '#B88952');
      ctx.fillStyle = grad;
      roundRect(shelfX, shelfY, shelfW, 13, 6);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 248, 232, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(shelfX + 8, shelfY + 2);
      ctx.lineTo(shelfX + shelfW - 8, shelfY + 2);
      ctx.stroke();
      ctx.restore();
    }

    function roundRect(x, y, w, h, r) {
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

    function traceCupBody(w, h) {
      var topInset = w * 0.04;
      var botInset = w * 0.11;
      var r = Math.min(14, w * 0.24);
      ctx.beginPath();
      ctx.moveTo(topInset, 0);
      ctx.lineTo(w - topInset, 0);
      ctx.lineTo(w - botInset, h - r);
      ctx.quadraticCurveTo(w - botInset, h, w - botInset - r, h);
      ctx.lineTo(botInset + r, h);
      ctx.quadraticCurveTo(botInset, h, botInset, h - r);
      ctx.closePath();
    }

    function drawLayerTexture(drink, x, y, w, h, idx) {
      ctx.save();
      ctx.fillStyle = drink.accent;
      ctx.globalAlpha = 0.42;
      if (drink.pattern === 'boba' || drink.pattern === 'seeds' || drink.pattern === 'dots') {
        ctx.fillStyle = drink.pattern === 'boba' ? '#361D0E' : drink.accent;
        ctx.globalAlpha = drink.pattern === 'boba' ? 0.55 : 0.6;
        var k;
        for (k = 0; k < 4; k += 1) {
          var bx = x + w * (0.22 + (k * 0.19));
          var by = y + h * (k % 2 === 0 ? 0.66 : 0.36);
          ctx.beginPath();
          ctx.arc(bx, by, drink.pattern === 'boba' ? 3.2 : 2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (drink.pattern === 'fizz' || drink.pattern === 'rings') {
        ctx.strokeStyle = drink.accent;
        ctx.lineWidth = 1.2;
        var b;
        for (b = 0; b < 3; b += 1) {
          ctx.beginPath();
          ctx.arc(x + w * (0.26 + b * 0.24), y + h * (0.35 + (b % 2) * 0.3), 2.4, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // 柔和果肉/茶汤光斑
        ctx.beginPath();
        ctx.ellipse(x + w * 0.34, y + h * 0.48, w * 0.14, h * 0.16, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + w * 0.68, y + h * 0.62, w * 0.09, h * 0.12, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawSingleCup(layout, layers, hiddenFlags, opts, timeSec) {
      var w = layout.w;
      var h = layout.h;
      var lift = opts.selected ? -16 : 0;
      var drawX = opts.overrideX !== undefined ? opts.overrideX : layout.x;
      var drawY = opts.overrideY !== undefined ? opts.overrideY : (layout.y + lift);
      var angle = opts.angle || 0;

      ctx.save();
      ctx.translate(drawX + w / 2, drawY + h / 2);
      ctx.rotate(angle);
      ctx.translate(-w / 2, -h / 2);

      // 底部杯垫光晕（选中时突出提示）
      if (opts.selected) {
        ctx.save();
        ctx.strokeStyle = 'rgba(200, 68, 40, 0.55)';
        ctx.lineWidth = 3;
        traceCupBody(w, h);
        ctx.stroke();
        ctx.restore();
      }

      // 玻璃底色
      ctx.save();
      traceCupBody(w, h);
      ctx.fillStyle = opts.isBonus ? 'rgba(255, 248, 232, 0.72)' : 'rgba(255, 253, 249, 0.78)';
      ctx.fill();
      ctx.clip();

      // 绘制每一层特调茶饮
      var usableH = h * 0.84;
      var layerH = usableH / Levels.CAPACITY;
      var bottomY = h - 3;
      var i;
      for (i = 0; i < layers.length; i += 1) {
        var fillFrac = 1;
        if (opts.shrinkTop && i === layers.length - 1) {
          fillFrac = clamp(1 - opts.shrinkAmount, 0, 1);
        }
        if (opts.growTop && i === layers.length - 1) {
          fillFrac = clamp(opts.growAmount, 0, 1);
        }
        var curH = layerH * fillFrac;
        var ly = bottomY - (i * layerH) - curH;
        var isHidden = hiddenFlags && hiddenFlags[i];

        if (isHidden) {
          var hidGrad = ctx.createLinearGradient(0, ly, 0, ly + curH);
          hidGrad.addColorStop(0, '#D7C5AA');
          hidGrad.addColorStop(1, '#B9A382');
          ctx.fillStyle = hidGrad;
          ctx.fillRect(0, ly, w, curH + 1);
          ctx.fillStyle = '#FFF8EE';
          ctx.font = '900 ' + Math.max(12, Math.round(w * 0.28)) + 'px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', w / 2, ly + curH / 2 + 1);
        } else {
          var drink = Drinks.getById(layers[i]);
          var g = ctx.createLinearGradient(0, ly, 0, ly + curH);
          g.addColorStop(0, drink.c1);
          g.addColorStop(1, drink.c2);
          ctx.fillStyle = g;
          ctx.fillRect(0, ly, w, curH + 1);
          drawLayerTexture(drink, 0, ly, w, curH, i);

          // 顶层液面波纹与奶盖微光
          if (i === layers.length - 1 && curH > 3) {
            var waveAmp = opts.rippling ? 2.2 : 0.9;
            ctx.fillStyle = drink.foam;
            ctx.globalAlpha = 0.72;
            ctx.beginPath();
            ctx.moveTo(0, ly + 2);
            ctx.quadraticCurveTo(w * 0.25, ly - waveAmp * Math.sin(timeSec * 8), w * 0.5, ly + 1.5);
            ctx.quadraticCurveTo(w * 0.75, ly + 3 + waveAmp * Math.cos(timeSec * 8), w, ly + 1);
            ctx.lineTo(w, ly + 5);
            ctx.lineTo(0, ly + 5);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        }
      }

      // 左侧玻璃高光条
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      roundRect(w * 0.14, 10, Math.max(3, w * 0.1), h - 24, 4);
      ctx.fill();

      ctx.restore();

      // 玻璃杯外描边与杯口
      traceCupBody(w, h);
      ctx.strokeStyle = opts.completed ? '#C98A24' : (opts.selected ? '#C84428' : '#BE9C72');
      ctx.lineWidth = opts.completed ? 2.8 : (opts.selected ? 2.6 : 2);
      ctx.stroke();

      // 杯口椭圆形玻璃边缘
      ctx.beginPath();
      ctx.ellipse(w / 2, 1, w * 0.46, 4.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 253, 248, 0.85)';
      ctx.fill();
      ctx.strokeStyle = opts.completed ? '#C98A24' : '#C8A880';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // 满杯完成：封口木盖 + 招牌名贴纸
      if (opts.completed && layers.length === Levels.CAPACITY) {
        var topDrink = Drinks.getById(layers[0]);
        ctx.fillStyle = '#D9A55C';
        roundRect(w * 0.14, -9, w * 0.72, 10, 4);
        ctx.fill();
        ctx.strokeStyle = '#9D6A27';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 吸管小细节
        ctx.save();
        ctx.strokeStyle = topDrink.c2;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.62, -8);
        ctx.lineTo(w * 0.76, -21);
        ctx.stroke();
        ctx.restore();

        // 底部小茶名标签
        ctx.fillStyle = 'rgba(255, 252, 245, 0.94)';
        roundRect(w * 0.10, h * 0.40, w * 0.80, 22, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200, 140, 42, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#2F2016';
        ctx.font = '900 ' + Math.max(10, Math.round(w * 0.21)) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(topDrink.shortName, w / 2, h * 0.40 + 11.5);
      }

      ctx.restore();
    }

    function render(state, anim, timeSec, dt) {
      ctx.clearRect(0, 0, width, height);
      var cups = state.cups;
      computeLayouts(cups.length);

      // 绘制暖色吧台背景装饰圆晕
      ctx.save();
      var glow = ctx.createRadialGradient(width * 0.5, height * 0.42, 10, width * 0.5, height * 0.42, width * 0.75);
      glow.addColorStop(0, 'rgba(255, 251, 242, 0.75)');
      glow.addColorStop(1, 'rgba(241, 227, 202, 0.0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();

      // 分排绘制原木托盘
      var row0 = [];
      var row1 = [];
      var i;
      for (i = 0; i < layouts.length; i += 1) {
        if (layouts[i].row === 0) row0.push(layouts[i]);
        else row1.push(layouts[i]);
      }
      drawWoodenShelf(row0);
      if (row1.length) drawWoodenShelf(row1);

      // 绘制除正在倾倒源杯外的所有杯子
      for (i = 0; i < cups.length; i += 1) {
        if (anim && anim.from === i) continue;
        var layers = cups[i];
        var opts = {
          selected: state.selected === i,
          completed: Levels.isCupComplete(layers),
          isBonus: i >= state.baseCupCount
        };
        if (anim && anim.to === i) {
          var p = anim.pourProgress;
          if (p > 0) {
            // 动画中动态展示正在上升的新液层
            var temp = anim.dstBase.slice();
            var k;
            for (k = 0; k < anim.count; k += 1) temp.push(anim.colorId);
            layers = temp;
            opts.growTop = false;
            opts.rippling = true;
            // 平滑上升：直接用最后一层按总倒出进度展示
            var exactFilled = anim.count * p;
            var whole = Math.floor(exactFilled);
            var frac = exactFilled - whole;
            layers = anim.dstBase.slice();
            for (k = 0; k < whole; k += 1) layers.push(anim.colorId);
            if (frac > 0.02 && whole < anim.count) {
              layers.push(anim.colorId);
              opts.growTop = true;
              opts.growAmount = frac;
            }
          } else {
            layers = anim.dstBase;
          }
        }
        drawSingleCup(layouts[i], layers, state.hidden[i], opts, timeSec);
      }

      // 绘制倾倒动画（源杯飞至目标杯上方 + 丝滑液流）
      if (anim) {
        var srcL = layouts[anim.from];
        var dstL = layouts[anim.to];
        var dir = srcL.cx <= dstL.cx ? 1 : -1;
        var targetX = dstL.x - dir * (srcL.w * 0.52);
        var targetY = dstL.y - srcL.h * 0.56;
        var tiltAngle = dir * 0.92;

        var moveT = anim.phase === 'move' ? easeInOutQuad(anim.t)
          : (anim.phase === 'pour' ? 1 : 1 - easeOutCubic(anim.t));

        var curX = srcL.x + (targetX - srcL.x) * moveT;
        var curY = srcL.y + (targetY - srcL.y) * moveT - Math.sin(moveT * Math.PI) * 18;
        var curAngle = tiltAngle * moveT;

        // 倾倒时的流体弧线
        if (anim.phase === 'pour') {
          var drink = Drinks.getById(anim.colorId);
          var lipX = curX + srcL.w / 2 + dir * (srcL.h * 0.40);
          var lipY = curY + srcL.h / 2 - (srcL.w * 0.20);
          var liquidTopY = dstL.y + dstL.h - 6 - ((anim.dstBase.length + anim.count * anim.pourProgress) * (dstL.h * 0.84 / Levels.CAPACITY));

          ctx.save();
          ctx.strokeStyle = drink.c1;
          ctx.lineWidth = Math.max(5, dstL.w * 0.13);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lipX, lipY);
          ctx.quadraticCurveTo(dstL.cx, lipY + 12, dstL.cx, liquidTopY);
          ctx.stroke();

          ctx.strokeStyle = drink.foam;
          ctx.lineWidth = 2;
          ctx.globalAlpha = 0.7;
          ctx.beginPath();
          ctx.moveTo(lipX - dir * 1.5, lipY);
          ctx.quadraticCurveTo(dstL.cx - 1.5, lipY + 12, dstL.cx - 1.5, liquidTopY);
          ctx.stroke();
          ctx.restore();
        }

        // 源杯在动画期间逐步减少
        var srcLayers = anim.srcBase.slice();
        var srcOpts = {
          overrideX: curX,
          overrideY: curY,
          angle: curAngle
        };
        if (anim.phase === 'pour') {
          var removed = anim.count * anim.pourProgress;
          var remWhole = Math.floor(removed);
          var remFrac = removed - remWhole;
          srcLayers = anim.srcBase.slice(0, anim.srcBase.length - remWhole);
          if (remFrac > 0.02 && srcLayers.length > 0) {
            srcOpts.shrinkTop = true;
            srcOpts.shrinkAmount = remFrac;
          }
        } else if (anim.phase === 'return') {
          srcLayers = anim.srcAfter;
        }
        drawSingleCup(srcL, srcLayers, state.hidden[anim.from], srcOpts, timeSec);
      }

      // 更新与绘制粒子星芒
      if (particles.length) {
        for (i = particles.length - 1; i >= 0; i -= 1) {
          var pt = particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 190 * dt;
          pt.life -= dt * 1.5;
          if (pt.life <= 0) {
            particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = clamp(pt.life, 0, 1);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    function hitTest(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      var x = clientX - rect.left;
      var y = clientY - rect.top;
      var i;
      for (i = 0; i < layouts.length; i += 1) {
        var l = layouts[i];
        if (x >= l.x - 6 && x <= l.x + l.w + 6 && y >= l.y - 24 && y <= l.y + l.h + 10) {
          return l.index;
        }
      }
      return -1;
    }

    function getCupCenter(idx) {
      var l = layouts[idx];
      if (!l) return { x: width / 2, y: height / 2 };
      return { x: l.cx, y: l.y + 10 };
    }

    return {
      resize: resize,
      render: render,
      hitTest: hitTest,
      spawnBurst: spawnBurst,
      getCupCenter: getCupCenter
    };
  }

  global.MBRenderer = {
    create: createRenderer
  };
}(window));
