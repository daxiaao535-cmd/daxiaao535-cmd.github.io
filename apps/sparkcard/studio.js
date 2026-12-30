(function () {
  'use strict';

  const RATIOS = {
    '3:4': { w: 1080, h: 1440, label: '1080 × 1440 px（3:4 竖版笔记）' },
    '1:1': { w: 1080, h: 1080, label: '1080 × 1080 px（1:1 方形图卡）' },
    '16:9': { w: 1920, h: 1080, label: '1920 × 1080 px（16:9 封面横图）' }
  };

  const THEMES = [
    { id: 'rice', name: '米白杂志', bg1: '#FFFDF7', bg2: '#F5EAD6', card: '#FFFFFF', border: '#E4C89A', accent: '#C83A27', title: '#2C1B12', body: '#4A3528', muted: '#8E6E56', swatch: '#FAF0DC' },
    { id: 'tea', name: '暖茶手账', bg1: '#FAF3E6', bg2: '#EADBC1', card: '#FFFBF3', border: '#D7B98B', accent: '#367A5E', title: '#25382F', body: '#42524A', muted: '#7A857E', swatch: '#367A5E' },
    { id: 'mint', name: '清新薄荷', bg1: '#F3FBF7', bg2: '#DCF1E8', card: '#FFFFFF', border: '#B4DFCE', accent: '#1F7A61', title: '#163D32', body: '#31544A', muted: '#698A80', swatch: '#B4DFCE' },
    { id: 'cny', name: '羊年朱红', bg1: '#FFFBF2', bg2: '#FAE8CC', card: '#FFFDF9', border: '#E4B865', accent: '#C93121', title: '#8C1D11', body: '#523020', muted: '#996A4C', swatch: '#C93121' },
    { id: 'minimal', name: '极简白卡', bg1: '#F8F9FA', bg2: '#ECEFF3', card: '#FFFFFF', border: '#DCE1E8', accent: '#2563EB', title: '#111827', body: '#374151', muted: '#6B7280', swatch: '#2563EB' }
  ];

  const state = {
    ratio: '3:4',
    themeIdx: 0,
    tag: '高效干货 · 值得收藏',
    title: '普通人用 AI 提效的 3 个关键习惯',
    body: document.getElementById('inpBody').value,
    author: '知无不言AI · 每日精选'
  };

  const params = new URLSearchParams(window.location.search);
  if (params.get('mode') === 'popup') {
    document.body.classList.add('is-popup');
  } else {
    const btnOpen = document.getElementById('btnOpenTab');
    if (btnOpen) btnOpen.classList.add('is-hidden');
  }

  const canvas = document.getElementById('cardCanvas');
  const ctx = canvas.getContext('2d');
  const inpTag = document.getElementById('inpTag');
  const inpTitle = document.getElementById('inpTitle');
  const inpBody = document.getElementById('inpBody');
  const inpAuthor = document.getElementById('inpAuthor');
  const previewMeta = document.getElementById('previewMeta');
  const themeGrid = document.getElementById('themeGrid');
  const ratioRow = document.getElementById('ratioRow');
  const toastEl = document.getElementById('toast');

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove('is-hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add('is-hidden'), 2200);
  }

  function rr(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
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

  function wrapLines(text, maxW) {
    const out = [];
    const paras = String(text || '').split(/\r?\n/);
    for (const para of paras) {
      if (!para.trim()) {
        out.push('');
        continue;
      }
      let line = '';
      for (const ch of para) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      if (line) out.push(line);
    }
    return out;
  }

  function render() {
    const spec = RATIOS[state.ratio] || RATIOS['3:4'];
    const th = THEMES[state.themeIdx] || THEMES[0];
    canvas.width = spec.w;
    canvas.height = spec.h;
    previewMeta.textContent = '输出规格：' + spec.label + '（高清无水印 PNG）';

    const W = spec.w;
    const H = spec.h;
    const isWide = state.ratio === '16:9';
    const pad = isWide ? 64 : 58;

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, th.bg1);
    bg.addColorStop(1, th.bg2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 主白卡底板（带柔和立体阴影）
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 12, 0.10)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = th.card;
    rr(pad, pad, W - pad * 2, H - pad * 2, 38);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = th.border;
    ctx.lineWidth = 4;
    rr(pad, pad, W - pad * 2, H - pad * 2, 38);
    ctx.stroke();

    // 顶部左侧主题色竖条点缀
    const innerX = pad + (isWide ? 96 : 74);
    const innerW = W - innerX * 2;
    let curY = pad + (isWide ? 82 : 88);

    // 顶部角标胶囊
    const tagTxt = (state.tag || '').trim();
    if (tagTxt) {
      ctx.font = '800 30px "Microsoft YaHei", "PingFang SC", sans-serif';
      const tw = ctx.measureText(tagTxt).width + 48;
      ctx.fillStyle = th.accent;
      rr(innerX, curY, tw, 56, 28);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tagTxt, innerX + 24, curY + 29);
      curY += 96;
    }

    // 主标题（自动换行）
    const titleSize = isWide ? 72 : (state.ratio === '1:1' ? 62 : 68);
    ctx.fillStyle = th.title;
    ctx.font = '900 ' + titleSize + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleLines = wrapLines((state.title || '未命名卡片').trim(), innerW);
    for (const ln of titleLines.slice(0, 3)) {
      ctx.fillText(ln, innerX, curY);
      curY += Math.round(titleSize * 1.28);
    }

    // 主题强调分割线
    curY += 16;
    ctx.fillStyle = th.accent;
    rr(innerX, curY, 96, 8, 4);
    ctx.fill();
    curY += 48;

    // 正文金句段落
    const bodySize = isWide ? 40 : (state.ratio === '1:1' ? 36 : 40);
    const lineH = Math.round(bodySize * 1.62);
    ctx.fillStyle = th.body;
    ctx.font = '600 ' + bodySize + 'px "Microsoft YaHei", "PingFang SC", sans-serif';
    const bodyLines = wrapLines(state.body, innerW);
    const maxBottom = H - pad - 110;
    for (const ln of bodyLines) {
      if (curY + lineH > maxBottom) break;
      if (ln === '') {
        curY += Math.round(lineH * 0.45);
      } else {
        ctx.fillText(ln, innerX, curY);
        curY += lineH;
      }
    }

    // 底部署名条
    const footY = H - pad - 62;
    ctx.strokeStyle = th.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(innerX, footY - 26);
    ctx.lineTo(W - innerX, footY - 26);
    ctx.stroke();

    ctx.fillStyle = th.muted;
    ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText((state.author || '').trim(), innerX, footY + 6);

    ctx.textAlign = 'right';
    ctx.fillStyle = th.accent;
    ctx.font = '800 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('SparkCard · 灵卡排版', W - innerX, footY + 6);
  }

  function buildThemes() {
    themeGrid.textContent = '';
    THEMES.forEach((t, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-btn' + (idx === state.themeIdx ? ' is-active' : '');
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = t.swatch;
      btn.appendChild(sw);
      btn.appendChild(document.createTextNode(t.name));
      btn.addEventListener('click', () => {
        state.themeIdx = idx;
        buildThemes();
        render();
      });
      themeGrid.appendChild(btn);
    });
  }

  ratioRow.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ratio]');
    if (!btn) return;
    state.ratio = btn.getAttribute('data-ratio');
    ratioRow.querySelectorAll('.seg-btn').forEach((el) => {
      el.classList.toggle('is-active', el === btn);
    });
    render();
  });

  inpTag.addEventListener('input', () => { state.tag = inpTag.value; render(); });
  inpTitle.addEventListener('input', () => { state.title = inpTitle.value; render(); });
  inpBody.addEventListener('input', () => { state.body = inpBody.value; render(); });
  inpAuthor.addEventListener('input', () => { state.author = inpAuthor.value; render(); });

  const btnOpenTab = document.getElementById('btnOpenTab');
  if (btnOpenTab) {
    btnOpenTab.addEventListener('click', () => {
      if (window.chrome && chrome.tabs && chrome.runtime) {
        chrome.tabs.create({ url: chrome.runtime.getURL('studio.html?mode=tab') });
      }
    });
  }

  document.getElementById('btnExport').addEventListener('click', () => {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sparkcard-' + state.ratio.replace(':', 'x') + '-' + Date.now() + '.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('高清 PNG 卡片已开始下载！');
  });

  // 如果是从网页右键摘录进来的，自动填入草稿
  if (window.chrome && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(['sparkcard_draft'], (res) => {
      const d = res && res.sparkcard_draft;
      if (d && d.body) {
        state.title = d.title || state.title;
        state.body = d.body;
        state.tag = d.tag || state.tag;
        state.author = d.author || state.author;
        inpTitle.value = state.title;
        inpBody.value = state.body;
        inpTag.value = state.tag;
        inpAuthor.value = state.author;
      }
      buildThemes();
      render();
    });
  } else {
    buildThemes();
    render();
  }
}());
