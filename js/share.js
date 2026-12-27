(function () {
  'use strict';
  const PA = window.PortraitArt;
  const KAI = PA.KAI;
  const SONG = PA.SONG;
  const W = 1080, H = 1440;
  const INK = '#2f1e15';
  const RED = '#96372a';
  const MUTED = '#806851';

  function rr(ctx, x, y, w, h, r) {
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

  function wrapText(ctx, text, maxWidth, maxLines) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let line = '';
    let i = 0;
    for (; i < chars.length; i++) {
      const ch = chars[i];
      if (ch === '\n') {
        lines.push(line);
        line = '';
        if (lines.length >= maxLines) break;
        continue;
      }
      if (line && ctx.measureText(line + ch).width > maxWidth) {
        lines.push(line);
        line = '';
        if (lines.length >= maxLines) break;
      }
      line += ch;
    }
    if (i >= chars.length) line += '';
    if (lines.length < maxLines) {
      if (line) lines.push(line);
    } else if (i < chars.length) {
      if (lines.length) lines[lines.length - 1] = lines[lines.length - 1].replace(/…$/, '') + '…';
    }
    return lines;
  }

  function fitFont(ctx, text, maxWidth, startSize, weight, family) {
    let size = startSize;
    while (size > 18) {
      ctx.font = (weight || '500') + ' ' + size + 'px ' + (family || KAI);
      if (ctx.measureText(text).width <= maxWidth) break;
      size -= 2;
    }
    return size;
  }

  function fillLines(ctx, lines, x, y, size, lineHeight, color, family, weight, align) {
    ctx.fillStyle = color;
    ctx.font = (weight || '500') + ' ' + size + 'px ' + (family || SONG);
    ctx.textAlign = align || 'left';
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
    return y + lines.length * lineHeight;
  }

  function drawCover(ctx, img, x, y, w, h) {
    const iw = img.width || 1, ih = img.height || 1;
    const ia = iw / ih, ca = w / h;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (ia > ca) { sw = ih * ca; sx = (iw - sw) / 2; }
    else { sh = iw / ca; sy = (ih - sh) * 0.32; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  }

  function drawContain(ctx, img, x, y, w, h, bg) {
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); }
    const iw = img.width || 1, ih = img.height || 1;
    const scale = Math.min(w / iw, h / ih);
    const dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function drawQr(ctx, text, x, y, size) {
    if (!window.qrcodegen || !window.qrcodegen.QrCode) return false;
    let qr;
    try { qr = window.qrcodegen.QrCode.encodeText(text, window.qrcodegen.QrCode.Ecc.MEDIUM); }
    catch (err) { return false; }
    const total = qr.size + 8;
    const scale = Math.floor(size / total);
    const actual = scale * total;
    const ox = x + Math.floor((size - actual) / 2), oy = y + Math.floor((size - actual) / 2);
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(ox, oy, actual, actual);
    ctx.fillStyle = '#1d2a22';
    for (let j = 0; j < qr.size; j++) {
      for (let i = 0; i < qr.size; i++) {
        if (qr.getModule(i, j)) ctx.fillRect(ox + (i + 4) * scale, oy + (j + 4) * scale, scale, scale);
      }
    }
    ctx.strokeStyle = 'rgba(103,71,43,.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(ox + 0.5, oy + 0.5, actual - 1, actual - 1);
    return true;
  }

  function drawBackground(ctx) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f7eedb');
    bg.addColorStop(0.52, '#f0e2c8');
    bg.addColorStop(1, '#e4d0ad');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    let seed = 987654321;
    for (let i = 0; i < 2200; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = (seed % 100000) / 100000 * W;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const y = (seed % 100000) / 100000 * H;
      ctx.fillStyle = i % 2 ? 'rgba(255,250,235,.22)' : 'rgba(94,61,34,.045)';
      ctx.fillRect(x, y, 1 + (i % 3), 1 + (i % 2));
    }
    ctx.strokeStyle = 'rgba(107,75,43,.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.strokeStyle = 'rgba(156,117,67,.38)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.strokeStyle = 'rgba(156,117,67,.2)';
    ctx.beginPath();
    ctx.arc(W - 130, 120, 86, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawHeader(ctx, m) {
    PA.drawSeal(ctx, 70, 62, 78, '八闽', { filled: true, color: '#9e2d22' });
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '700 38px ' + KAI;
    ctx.fillText('八闽家风录', 166, 103);
    ctx.fillStyle = MUTED;
    ctx.font = '500 20px ' + SONG;
    ctx.fillText('一堂清风 · 福建家风文化互动小游戏', 168, 138);
    ctx.textAlign = 'right';
    ctx.font = '500 20px ' + SONG;
    ctx.fillStyle = '#987b60';
    ctx.fillText('福建 · 八闽家风', W - 72, 100);
    ctx.fillText(m.date || '', W - 72, 130);
    ctx.textAlign = 'left';
    const size = fitFont(ctx, m.title || '八闽家风录', 910, 77, '700', KAI);
    ctx.font = '700 ' + size + 'px ' + KAI;
    ctx.fillStyle = INK;
    ctx.fillText(m.title || '八闽家风录', 72, 246);
    ctx.font = '500 25px ' + SONG;
    ctx.fillStyle = MUTED;
    const subs = wrapText(ctx, m.subtitle || '', 920, 1);
    ctx.fillText(subs[0] || '', 74, 288);
  }

  function drawAfterImage(ctx, m, topY) {
    let y = topY;
    ctx.textAlign = 'left';
    if (m.headline) {
      const size = fitFont(ctx, m.headline, 920, 45, '700', KAI);
      ctx.font = '700 ' + size + 'px ' + KAI;
      ctx.fillStyle = '#382419';
      ctx.fillText(m.headline, 74, y);
      y += 47;
    }
    if (m.quote) {
      ctx.font = '500 37px ' + KAI;
      let lines = wrapText(ctx, '“' + m.quote + '”', 900, 2);
      if (y + lines.length * 49 > 1070) lines = lines.slice(0, 1);
      y = fillLines(ctx, lines, 74, y + 8, 37, 49, '#382419', KAI, '500');
      if (m.quoteBy) {
        ctx.font = '400 21px ' + SONG;
        ctx.fillStyle = MUTED;
        ctx.fillText('—— ' + m.quoteBy, 76, Math.min(y + 8, 1065));
        y += 30;
      }
    }
    return y;
  }

  function drawStory(ctx, m) {
    const f = m.figure;
    const p = m.page;
    const ix = 70, iy = 320, iw = 360, ih = 540;
    ctx.save();
    rr(ctx, ix, iy, iw, ih, 14);
    ctx.clip();
    if (m.image) drawCover(ctx, m.image, ix, iy, iw, ih);
    else { ctx.fillStyle = '#d8c5a4'; ctx.fillRect(ix, iy, iw, ih); }
    ctx.restore();
    ctx.strokeStyle = 'rgba(109,78,46,.45)';
    ctx.lineWidth = 2;
    rr(ctx, ix + 1, iy + 1, iw - 2, ih - 2, 14);
    ctx.stroke();
    let y = 362;
    ctx.textAlign = 'left';
    ctx.fillStyle = RED;
    ctx.font = '500 22px ' + SONG;
    ctx.fillText(m.volumeLabel || '', 474, y);
    y += 46;
    const tsize = fitFont(ctx, m.storyTitle || '', 532, 51, '700', KAI);
    ctx.font = '700 ' + tsize + 'px ' + KAI;
    ctx.fillStyle = INK;
    const tl = wrapText(ctx, m.storyTitle || '', 532, 2);
    fillLines(ctx, tl, 474, y, tsize, 58, INK, KAI, '700');
    y += tl.length * 58 + 40;
    ctx.font = '500 38px ' + KAI;
    const ql = wrapText(ctx, '“' + (m.quote || '') + '”', 530, 3);
    if (y + ql.length * 48 > 970) ql.splice(2);
    y = fillLines(ctx, ql, 474, y, 38, 48, '#39261a', KAI, '500');
    if (m.quoteBy) {
      ctx.font = '400 21px ' + SONG;
      ctx.fillStyle = MUTED;
      const qb = wrapText(ctx, '—— ' + m.quoteBy, 530, 2);
      y = fillLines(ctx, qb, 476, y + 8, 21, 28, MUTED, SONG, '400');
    }
    // A quiet closing line on the portrait side, if room remains.
    ctx.fillStyle = 'rgba(84,54,33,.55)';
    ctx.font = '500 20px ' + SONG;
    ctx.fillText('在《八闽家风录》读八闽家风', 74, 900);
  }

  function drawEnding(ctx, m) {
    ctx.textAlign = 'center';
    ctx.fillStyle = RED;
    ctx.font = '500 25px ' + SONG;
    ctx.fillText(m.endingKicker || '', W / 2, 364);
    const et = fitFont(ctx, m.endingTitle || '', 900, 112, '700', KAI);
    ctx.font = '700 ' + et + 'px ' + KAI;
    ctx.fillStyle = INK;
    ctx.fillText(m.endingTitle || '', W / 2, 484);
    ctx.font = '500 32px ' + KAI;
    ctx.fillStyle = '#874b37';
    ctx.fillText(m.endingSub || '', W / 2, 535);
    ctx.strokeStyle = 'rgba(113,80,47,.33)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(300, 572);
    ctx.lineTo(780, 572);
    ctx.stroke();
    ctx.fillStyle = '#92724a';
    ctx.font = '500 22px ' + SONG;
    ctx.fillText('玩 家 评 价 称 号', W / 2, 620);
    const pt = fitFont(ctx, m.playerTitle || '', 880, 64, '700', KAI);
    ctx.font = '700 ' + pt + 'px ' + KAI;
    ctx.fillStyle = RED;
    ctx.fillText(m.playerTitle || '', W / 2, 687);
    const hasIntegrityWarning = !!m.integrityWarning;
    const reviewText = (m.review || '') + (hasIntegrityWarning ? '\n' + m.integrityWarning : '');
    const reviewSize = hasIntegrityWarning ? 19 : 25;
    const reviewLead = hasIntegrityWarning ? 27 : 37;
    ctx.font = '500 ' + reviewSize + 'px ' + SONG;
    const rl = wrapText(ctx, reviewText, 820, hasIntegrityWarning ? 4 : 3);
    fillLines(ctx, rl, W / 2, 736, reviewSize, reviewLead, hasIntegrityWarning ? '#792f24' : '#5d4532', SONG, '500', 'center');
    // stats panel
    const sy = hasIntegrityWarning ? 736 + rl.length * reviewLead + 8 : 824;
    const sx = 90, sw = 900, sh = 156;
    ctx.fillStyle = 'rgba(255,249,235,.5)';
    rr(ctx, sx, sy, sw, sh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,87,52,.3)';
    ctx.lineWidth = 2;
    rr(ctx, sx, sy, sw, sh, 10);
    ctx.stroke();
    const stats = m.stats || [];
    stats.forEach((s, i) => {
      const cx = sx + sw * (i + 0.5) / Math.max(1, stats.length);
      ctx.fillStyle = '#8b6b50';
      ctx.font = '500 21px ' + SONG;
      ctx.textAlign = 'center';
      ctx.fillText(s.label, cx, sy + 47);
      ctx.fillStyle = i === 0 ? '#8b3327' : INK;
      ctx.font = '700 53px ' + KAI;
      ctx.fillText(String(s.value), cx, sy + 111);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(89,62,40,.72)';
    ctx.font = '500 22px ' + SONG;
    ctx.fillText('八个家世 · ' + (m.spanLabel || '多年') + '选择 · 一份家风', W / 2, 1032);
  }

  function drawFooter(ctx, m) {
    ctx.strokeStyle = 'rgba(110,78,44,.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(72, 1082);
    ctx.lineTo(W - 72, 1082);
    ctx.stroke();
    const qx = 72, qy = 1106, qs = 238;
    let hasQr = false;
    if (m.url) hasQr = drawQr(ctx, m.url, qx, qy, qs);
    if (!hasQr) {
      ctx.fillStyle = 'rgba(255,251,240,.5)';
      rr(ctx, qx, qy, qs, qs, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(112,79,47,.35)';
      ctx.lineWidth = 2;
      rr(ctx, qx, qy, qs, qs, 8);
      ctx.stroke();
      ctx.fillStyle = '#775a41';
      ctx.textAlign = 'center';
      ctx.font = '700 38px ' + KAI;
      ctx.fillText('本地文件', qx + qs / 2, qy + 100);
      ctx.font = '500 20px ' + SONG;
      ctx.fillText('把整个游戏文件夹', qx + qs / 2, qy + 142);
      ctx.fillText('发给朋友即可游玩', qx + qs / 2, qy + 170);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '700 30px ' + KAI;
    ctx.fillText(m.url ? '扫码打开《八闽家风录》' : '把八闽的清风，分享给朋友', 338, 1146);
    ctx.font = '450 21px ' + SONG;
    ctx.fillStyle = MUTED;
    if (m.url) {
      const ul = wrapText(ctx, m.url, 618, 2);
      fillLines(ctx, ul, 340, 1184, 21, 28, MUTED, SONG, '450');
    } else {
      ctx.fillText('在浏览器打开 index.html 即可游玩', 340, 1184);
    }
    const invite = wrapText(ctx, '喜欢这个游戏？欢迎把这一页清风分享给朋友。', 620, 2);
    fillLines(ctx, invite, 340, 1255, 26, 35, '#8d3b2c', KAI, '500');
    ctx.fillStyle = 'rgba(82,55,33,.58)';
    ctx.font = '400 19px ' + SONG;
    ctx.font = '400 18px ' + SONG;
    ctx.fillText('八闽家风录 · 一堂清风 · 福建家风文化互动小游戏', 340, 1328);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(82,55,33,.48)';
    ctx.font = '400 17px ' + SONG;
    ctx.fillText('原创风格化画面 · 非历史测绘复原', W - 72, 1368);
    ctx.textAlign = 'left';
  }

  function compose(canvas, m) {
    if (!canvas || !m) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    drawBackground(ctx);
    drawHeader(ctx, m);
    if (m.mode === 'ending') {
      drawEnding(ctx, m);
    } else if (m.mode === 'story') {
      drawStory(ctx, m);
    } else {
      const ix = 70, iy = 320, iw = 940, ih = m.imageH || 500;
      ctx.save();
      rr(ctx, ix, iy, iw, ih, 16);
      ctx.clip();
      ctx.fillStyle = '#d8c5a4';
      ctx.fillRect(ix, iy, iw, ih);
      if (m.image) {
        if (m.imageFit === 'contain') drawContain(ctx, m.image, ix, iy, iw, ih, '#d4c09e');
        else drawCover(ctx, m.image, ix, iy, iw, ih);
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(107,76,45,.5)';
      ctx.lineWidth = 2;
      rr(ctx, ix + 1, iy + 1, iw - 2, ih - 2, 16);
      ctx.stroke();
      drawAfterImage(ctx, m, iy + ih + 58);
    }
    drawFooter(ctx, m);
  }

  window.BaminShare = { compose };
})();
