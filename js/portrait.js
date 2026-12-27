/* 原创风格化人物画像、印章与证书绘制
 * 不加载外部图片；所有画面均在浏览器 Canvas 中生成。
 */
(function () {
  'use strict';

  const KAI = '"Kaiti SC","STKaiti","KaiTi","FangSong","Songti SC",serif';
  const SONG = '"Songti SC","STSong","SimSun","Noto Serif CJK SC",serif';
  const XING = '"Xingkai SC","STXingkai","HanziPen SC","Kaiti SC","STKaiti","KaiTi",serif';
  const LI = '"Libian SC","STLiti","LiSu","Baoli SC","Weibei SC","Songti SC","STSong",serif';
  const CALLI_FONTS = { kai: KAI, xing: XING, li: LI };

  function rng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  function rgba(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function mix(hex, target, amount) {
    const a = hexToRgb(hex), b = hexToRgb(target);
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * amount));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  function lighten(hex, n) { return mix(hex, '#ffffff', n); }
  function darken(hex, n) { return mix(hex, '#000000', n); }

  function roundRect(ctx, x, y, w, h, r) {
    const rr = typeof r === 'number' ? [r, r, r, r] : r;
    const [tl, tr, br, bl] = rr;
    ctx.beginPath();
    ctx.moveTo(x + tl, y);
    ctx.lineTo(x + w - tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + tr);
    ctx.lineTo(x + w, y + h - br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    ctx.lineTo(x + bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - bl);
    ctx.lineTo(x, y + tl);
    ctx.quadraticCurveTo(x, y, x + tl, y);
    ctx.closePath();
  }

  function fitFont(ctx, text, maxWidth, startPx, fontFamily, weight) {
    let px = startPx;
    do {
      ctx.font = (weight || '400') + ' ' + px + 'px ' + fontFamily;
      if (ctx.measureText(text).width <= maxWidth) break;
      px -= 1;
    } while (px > 12);
    return px;
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const chars = Array.from(text);
    let line = '';
    let lines = [];
    for (const ch of chars) {
      if (ch === '\n') {
        lines.push(line);
        line = '';
        continue;
      }
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/.$/, '…');
    }
    lines.forEach((ln, i) => ctx.fillText(ln, x, y + i * lineHeight));
    return lines.length;
  }

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function drawSeal(ctx, x, y, size, text, opts) {
    const o = opts || {};
    const color = o.color || '#a32a20';
    const textColor = o.textColor || '#f7e7c9';
    ctx.save();
    if (o.filled === false) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, size * 0.045);
      roundRect(ctx, x + 2, y + 2, size - 4, size - 4, size * 0.12);
      ctx.stroke();
      ctx.fillStyle = color;
    } else {
      ctx.fillStyle = color;
      roundRect(ctx, x, y, size, size, size * 0.14);
      ctx.fill();
      ctx.strokeStyle = rgba('#f3d7ad', 0.6);
      ctx.lineWidth = Math.max(1.2, size * 0.025);
      roundRect(ctx, x + size * 0.08, y + size * 0.08, size * 0.84, size * 0.84, size * 0.08);
      ctx.stroke();
      ctx.fillStyle = textColor;
    }
    const chars = Array.from(text);
    ctx.font = '700 ' + Math.round(size * (chars.length >= 4 ? 0.3 : 0.36)) + 'px ' + KAI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (chars.length <= 2) {
      chars.forEach((ch, i) => {
        const cy = chars.length === 1 ? y + size / 2 : y + size * (0.27 + i * 0.46);
        ctx.fillText(ch, x + size / 2, cy);
      });
    } else if (chars.length === 3) {
      chars.forEach((ch, i) => ctx.fillText(ch, x + size / 2, y + size * (0.2 + i * 0.3)));
    } else {
      // 四字印排成两行，方便现代读者从上到下、从左到右辨认
      const p = [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]];
      chars.slice(0, 4).forEach((ch, i) => ctx.fillText(ch, x + size * p[i][0], y + size * p[i][1]));
    }
    ctx.restore();
  }

  /* ---- 背景纹样 ---- */
  function drawCloud(ctx, x, y, s, color, alpha, flip) {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = s * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s, s * 0.35);
    ctx.bezierCurveTo(-s * 0.75, -s * 0.05, -s * 0.45, -s * 0.05, -s * 0.35, s * 0.18);
    ctx.bezierCurveTo(-s * 0.45, -s * 0.35, s * 0.05, -s * 0.45, s * 0.18, -s * 0.05);
    ctx.bezierCurveTo(s * 0.35, -s * 0.35, s * 0.8, -s * 0.2, s * 0.72, s * 0.16);
    ctx.bezierCurveTo(s, s * 0.03, s * 1.05, s * 0.35, s * 0.82, s * 0.45);
    ctx.lineTo(-s * 0.65, s * 0.48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-s * 0.2, s * 0.24, s * 0.13, Math.PI * 0.9, Math.PI * 2.15);
    ctx.stroke();
    ctx.restore();
  }

  function drawPaintingBackground(ctx, f) {
    const p = f.palette;
    const rnd = rng(f.volume * 977 + 31);
    const grad = ctx.createLinearGradient(68, 70, 532, 592);
    grad.addColorStop(0, p.bgA);
    grad.addColorStop(1, p.bgB);
    ctx.fillStyle = grad;
    ctx.fillRect(68, 70, 464, 522);

    // 年轮般的柔光
    const halo = ctx.createRadialGradient(300, 270, 10, 300, 270, 235);
    halo.addColorStop(0, rgba('#ffe6b8', 0.36));
    halo.addColorStop(0.55, rgba('#ffe6b8', 0.1));
    halo.addColorStop(1, rgba('#ffe6b8', 0));
    ctx.fillStyle = halo;
    ctx.fillRect(68, 70, 464, 522);

    // 圆日与细环
    ctx.beginPath();
    ctx.arc(300, 274, 152, 0, Math.PI * 2);
    ctx.fillStyle = rgba('#ffe3b2', 0.1);
    ctx.fill();
    ctx.strokeStyle = rgba(p.accent, 0.42);
    ctx.lineWidth = 2;
    ctx.setLineDash([2, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 祥云
    drawCloud(ctx, 150, 154, 35, p.accent, 0.24, false);
    drawCloud(ctx, 468, 208, 31, p.accent, 0.2, true);
    drawCloud(ctx, 124, 420, 27, p.accent, 0.16, true);
    drawCloud(ctx, 492, 452, 30, p.accent, 0.16, false);

    // 远山三重
    const mountain = (baseY, amp, color, alpha, phase) => {
      ctx.beginPath();
      ctx.moveTo(68, 592);
      ctx.lineTo(68, baseY);
      for (let x = 68; x <= 532; x += 12) {
        const y = baseY - amp * (0.45 + 0.55 * Math.sin((x + phase) * 0.013)) * (0.55 + 0.45 * Math.sin((x + phase) * 0.031));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(532, 592);
      ctx.closePath();
      ctx.fillStyle = rgba(color, alpha);
      ctx.fill();
    };
    mountain(486, 78, '#0d1b1a', 0.35, 20);
    mountain(526, 42, '#0d1b1a', 0.32, 180);
    mountain(560, 26, '#091211', 0.36, 330);

    // 一侧疏枝，一侧竹影
    ctx.save();
    ctx.strokeStyle = rgba(p.accent, 0.36);
    ctx.fillStyle = rgba(p.accent, 0.34);
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(522, 556);
    ctx.bezierCurveTo(492, 500, 512, 444, 470, 388);
    ctx.bezierCurveTo(452, 362, 458, 328, 440, 300);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(498, 478);
    ctx.quadraticCurveTo(474, 450, 446, 452);
    ctx.moveTo(478, 404);
    ctx.quadraticCurveTo(504, 368, 510, 336);
    ctx.moveTo(488, 522);
    ctx.quadraticCurveTo(510, 500, 528, 494);
    ctx.stroke();
    const blossoms = [[450, 302, 12], [462, 328, 9], [444, 343, 10], [510, 338, 11], [446, 452, 10], [468, 444, 8], [476, 410, 9], [528, 494, 9]];
    blossoms.forEach(([bx, by, br]) => {
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(bx + Math.cos(a) * br * 0.5, by + Math.sin(a) * br * 0.5, br * 0.5, br * 0.33, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = rgba('#ffe2a4', 0.7);
      ctx.beginPath();
      ctx.arc(bx, by, br * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(p.accent, 0.34);
    });
    ctx.restore();

    // 左侧竹叶
    ctx.save();
    ctx.strokeStyle = rgba(p.accent, 0.26);
    ctx.fillStyle = rgba(p.accent, 0.24);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(105, 572);
    ctx.quadraticCurveTo(125, 500, 112, 430);
    ctx.stroke();
    for (let i = 0; i < 7; i++) {
      const y = 508 - i * 23;
      const dir = i % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(120 + dir * 23, y - 10, 27, 6, dir * -0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 底部压暗
    const shade = ctx.createLinearGradient(0, 480, 0, 592);
    shade.addColorStop(0, 'rgba(8,12,11,0)');
    shade.addColorStop(1, 'rgba(8,12,11,.36)');
    ctx.fillStyle = shade;
    ctx.fillRect(68, 470, 464, 122);

    // 纸面颗粒
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = 'rgba(255,244,220,' + (0.015 + rnd() * 0.035) + ')';
      ctx.fillRect(68 + rnd() * 464, 70 + rnd() * 522, 1 + rnd() * 2, 1 + rnd() * 2);
    }

    // 左侧竖题
    ctx.save();
    ctx.fillStyle = rgba('#f5dfb4', 0.72);
    ctx.font = '600 22px ' + KAI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    Array.from(f.theme).forEach((ch, i) => ctx.fillText(ch, 97, 125 + i * 34));
    ctx.restore();
  }

  /* ---- 人物绘制 ---- */
  function drawShoulders(ctx, f) {
    const p = f.palette;
    const outfit = f.art.outfit;
    const cx = 300;
    ctx.save();
    if (outfit === 'suit' || outfit === 'student') {
      const grad = ctx.createLinearGradient(170, 440, 430, 620);
      grad.addColorStop(0, lighten(p.robe, 0.13));
      grad.addColorStop(1, darken(p.robe, 0.16));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(168, 620);
      ctx.bezierCurveTo(170, 548, 198, 494, 252, 458);
      ctx.lineTo(282, 436);
      ctx.lineTo(318, 436);
      ctx.lineTo(348, 458);
      ctx.bezierCurveTo(402, 494, 430, 548, 432, 620);
      ctx.closePath();
      ctx.fill();
    } else {
      const grad = ctx.createLinearGradient(160, 425, 440, 620);
      grad.addColorStop(0, lighten(p.robe, 0.2));
      grad.addColorStop(0.55, p.robe);
      grad.addColorStop(1, darken(p.robe, 0.25));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(140, 620);
      ctx.bezierCurveTo(140, 536, 188, 474, 252, 438);
      ctx.lineTo(284, 410);
      ctx.lineTo(316, 410);
      ctx.lineTo(348, 438);
      ctx.bezierCurveTo(412, 474, 460, 536, 460, 620);
      ctx.closePath();
      ctx.fill();
    }

    // 衣褶
    ctx.strokeStyle = 'rgba(0,0,0,.16)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(202, 548);
    ctx.quadraticCurveTo(228, 580, 232, 616);
    ctx.moveTo(398, 548);
    ctx.quadraticCurveTo(372, 580, 368, 616);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(252, 480);
    ctx.quadraticCurveTo(230, 510, 222, 540);
    ctx.stroke();

    if (outfit === 'armor') {
      // 肩甲与胸甲
      [-1, 1].forEach((s) => {
        ctx.save();
        ctx.translate(cx + s * 142, 510);
        ctx.rotate(s * 0.18);
        const ag = ctx.createLinearGradient(-55, -40, 55, 55);
        ag.addColorStop(0, '#72856b');
        ag.addColorStop(1, '#304a3e');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.ellipse(0, 0, 68, 42, 0, Math.PI, Math.PI * 2.1);
        ctx.quadraticCurveTo(45, 55, 0, 58);
        ctx.quadraticCurveTo(-45, 55, -68, 12);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(20,34,29,.6)';
        ctx.lineWidth = 3;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(0, 10 + k * 16, 54 - k * 12, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
        }
        ctx.restore();
      });
      ctx.strokeStyle = rgba(p.accent, 0.75);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(214, 522);
      ctx.quadraticCurveTo(300, 562, 386, 522);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(17,27,23,.5)';
      ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.arc(300, 536 + k * 20, 76 - k * 8, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }

    // 领口
    if (outfit === 'suit' || outfit === 'student') {
      // 白衬衫
      ctx.fillStyle = '#f4ead8';
      ctx.beginPath();
      ctx.moveTo(258, 430);
      ctx.lineTo(342, 430);
      ctx.lineTo(300, 540);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,54,38,.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // 西装/学生装翻领
      ctx.fillStyle = lighten(p.robe, 0.12);
      ctx.beginPath();
      ctx.moveTo(252, 430);
      ctx.lineTo(228, 470);
      ctx.lineTo(272, 488);
      ctx.lineTo(278, 540);
      ctx.lineTo(300, 494);
      ctx.lineTo(282, 462);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.3)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(348, 430);
      ctx.lineTo(372, 470);
      ctx.lineTo(328, 488);
      ctx.lineTo(322, 540);
      ctx.lineTo(300, 494);
      ctx.lineTo(318, 462);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 领带或领结
      if (outfit === 'suit') {
        ctx.fillStyle = '#8d5f32';
        ctx.beginPath();
        ctx.moveTo(300, 486);
        ctx.lineTo(314, 496);
        ctx.lineTo(308, 520);
        ctx.lineTo(318, 600);
        ctx.lineTo(300, 620);
        ctx.lineTo(282, 600);
        ctx.lineTo(292, 520);
        ctx.lineTo(286, 496);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,232,178,.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(300, 500);
        ctx.lineTo(300, 612);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#932f2b';
        ctx.beginPath();
        ctx.moveTo(300, 482);
        ctx.lineTo(272, 466);
        ctx.lineTo(266, 494);
        ctx.lineTo(298, 502);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(300, 482);
        ctx.lineTo(328, 466);
        ctx.lineTo(334, 494);
        ctx.lineTo(302, 502);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(300, 492, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#b74438';
        ctx.fill();
      }
      ctx.fillStyle = p.robe;
      ctx.beginPath();
      ctx.moveTo(270, 456);
      ctx.lineTo(300, 512);
      ctx.lineTo(330, 456);
      ctx.lineTo(338, 478);
      ctx.lineTo(300, 544);
      ctx.lineTo(262, 478);
      ctx.closePath();
      ctx.fill();
    } else {
      // 交领
      ctx.fillStyle = '#f3e5c7';
      ctx.beginPath();
      ctx.moveTo(266, 438);
      ctx.lineTo(300, 518);
      ctx.lineTo(334, 438);
      ctx.lineTo(344, 450);
      ctx.lineTo(300, 548);
      ctx.lineTo(256, 450);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = p.trim;
      ctx.lineWidth = 13;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(250, 436);
      ctx.lineTo(300, 536);
      ctx.lineTo(300, 548);
      ctx.stroke();
      ctx.strokeStyle = darken(p.robe, 0.25);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(238, 444);
      ctx.lineTo(300, 558);
      ctx.stroke();
      ctx.strokeStyle = p.trim;
      ctx.beginPath();
      ctx.moveTo(350, 436);
      ctx.lineTo(300, 536);
      ctx.stroke();
      ctx.strokeStyle = darken(p.trim, 0.3);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(360, 446);
      ctx.lineTo(304, 552);
      ctx.stroke();

      // 补子（清官常服）
      if (f.art.hat && f.art.hat.indexOf('qing') === 0 && outfit !== 'armor') {
        ctx.save();
        ctx.translate(300, 560);
        ctx.fillStyle = '#1f2f42';
        roundRect(ctx, -64, 0, 128, 100, 8);
        ctx.fill();
        ctx.strokeStyle = rgba(p.accent, 0.85);
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = rgba(p.accent, 0.55);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 32, 22, Math.PI, Math.PI * 2);
        ctx.moveTo(-42, 50);
        ctx.bezierCurveTo(-24, 22, -10, 28, 0, 48);
        ctx.bezierCurveTo(12, 28, 26, 22, 42, 50);
        ctx.moveTo(-38, 68);
        ctx.quadraticCurveTo(0, 88, 38, 68);
        ctx.stroke();
        ctx.fillStyle = rgba(p.accent, 0.6);
        ctx.beginPath();
        ctx.arc(0, 26, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 朝珠
      if (f.art.hat && f.art.hat.indexOf('qing') === 0 && outfit !== 'armor') {
        ctx.save();
        const drawStrand = (side) => {
          for (let i = 0; i < 12; i++) {
            const t = i / 11;
            const x = 236 + side * (t * 48);
            const y = 452 + Math.sin(t * Math.PI) * 106;
            ctx.beginPath();
            ctx.arc(x, y, 7.2, 0, Math.PI * 2);
            ctx.fillStyle = i % 4 === 0 ? '#c7a069' : '#47756c';
            ctx.fill();
            ctx.strokeStyle = 'rgba(20,14,10,.35)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(x - 2, y - 2, 1.8, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,240,200,.6)';
            ctx.fill();
          }
        };
        drawStrand(-1);
        drawStrand(1);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawFace(ctx, f) {
    const a = f.art;
    const p = f.palette;
    const old = a.age === 'old';
    const cx = 300;

    // 脖子
    const neck = ctx.createLinearGradient(0, 386, 0, 452);
    neck.addColorStop(0, '#dca883');
    neck.addColorStop(1, '#f0c6a2');
    ctx.fillStyle = neck;
    roundRect(ctx, 270, 380, 60, 74, 24);
    ctx.fill();
    // 下巴投影
    ctx.fillStyle = 'rgba(91,47,30,.22)';
    ctx.beginPath();
    ctx.ellipse(300, 401, 42, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // 耳
    [-1, 1].forEach((s) => {
      const ex = cx + s * 85;
      ctx.fillStyle = '#ecc09a';
      ctx.beginPath();
      ctx.ellipse(ex, 302, 20, 31, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(104,56,36,.45)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + s * 1, 302, 10, Math.PI * 0.55, Math.PI * 1.5);
      ctx.strokeStyle = 'rgba(126,70,48,.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });

    // 面部轮廓
    const faceGrad = ctx.createLinearGradient(216, 200, 390, 406);
    faceGrad.addColorStop(0, '#f8d5b4');
    faceGrad.addColorStop(0.6, '#f0c29d');
    faceGrad.addColorStop(1, '#dfaa84');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.moveTo(300, 190);
    ctx.bezierCurveTo(254, 190, 218, 226, 215, 284);
    ctx.bezierCurveTo(212, 336, 244, 383, 278, 396);
    ctx.quadraticCurveTo(300, 404, 322, 396);
    ctx.bezierCurveTo(356, 383, 388, 336, 385, 284);
    ctx.bezierCurveTo(382, 226, 346, 190, 300, 190);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(102,55,37,.42)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 额头与颧骨高光
    ctx.fillStyle = 'rgba(255,241,219,.2)';
    ctx.beginPath();
    ctx.ellipse(300, 238, 52, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(250, 328, 24, 14, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // 腮红
    [-1, 1].forEach((s) => {
      const bg = ctx.createRadialGradient(cx + s * 60, 337, 2, cx + s * 60, 337, 32);
      bg.addColorStop(0, 'rgba(211,102,80,.25)');
      bg.addColorStop(1, 'rgba(211,102,80,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(cx + s * 60 - 34, 303, 68, 68);
    });

    // 胡须（颌下底层，先画）
    const beardColor = a.beard === 'long' ? '#d8d2c5' : (a.age === 'middle' ? '#3d3530' : (a.beard === 'none' ? '#3d3530' : '#5c544c'));
    if (a.beard === 'beard' || a.beard === 'short') {
      ctx.save();
      ctx.fillStyle = a.beard === 'beard' ? (old ? 'rgba(170,162,151,.55)' : 'rgba(94,82,72,.42)') : 'rgba(72,62,56,.3)';
      ctx.beginPath();
      ctx.moveTo(219, 334);
      ctx.bezierCurveTo(225, 386, 267, 414, 300, 418);
      ctx.bezierCurveTo(333, 414, 375, 386, 381, 334);
      ctx.bezierCurveTo(368, 370, 338, 386, 300, 388);
      ctx.bezierCurveTo(262, 386, 232, 370, 219, 334);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = rgba(beardColor, 0.6);
      ctx.lineWidth = 2;
      for (let i = -5; i <= 5; i++) {
        ctx.beginPath();
        ctx.moveTo(300 + i * 11, 382 + Math.abs(i) * 1.4);
        ctx.quadraticCurveTo(300 + i * 13, 400, 300 + i * 15, 411 - Math.abs(i) * 2.4);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (a.beard === 'long') {
      ctx.save();
      const lg = ctx.createLinearGradient(0, 352, 0, 520);
      lg.addColorStop(0, '#e3ded3');
      lg.addColorStop(0.7, '#c9c2b5');
      lg.addColorStop(1, 'rgba(191,184,172,.55)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(238, 354);
      ctx.bezierCurveTo(226, 407, 247, 455, 270, 486);
      ctx.quadraticCurveTo(287, 509, 300, 526);
      ctx.quadraticCurveTo(313, 509, 330, 486);
      ctx.bezierCurveTo(353, 455, 374, 407, 362, 354);
      ctx.bezierCurveTo(335, 380, 265, 380, 238, 354);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(82,73,63,.5)';
      ctx.lineWidth = 2.2;
      for (let i = -4; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(300 + i * 11, 382);
        ctx.bezierCurveTo(300 + i * 13, 420, 300 + i * 9, 462, 300 + i * 4, 506 - Math.abs(i) * 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 眉毛
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = a.beard === 'long' ? '#9b9387' : (a.age === 'old' ? '#4c423b' : '#29211d');
    ctx.lineWidth = old ? 7 : 6;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      const ex = cx + s * 40;
      ctx.moveTo(ex - s * 29, 267);
      ctx.quadraticCurveTo(ex, 255, ex + s * 25, 265);
      ctx.stroke();
    });
    ctx.restore();

    // 眼睛
    const eyeY = 291;
    ctx.save();
    [-1, 1].forEach((s) => {
      const ex = cx + s * 39;
      const eyeW = old ? 20 : 22;
      const eyeH = a.age === 'young' ? 15.5 : (old ? 11.5 : 12.5);
      // 眼白
      ctx.fillStyle = '#fbf4e7';
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, eyeY);
      ctx.quadraticCurveTo(ex, eyeY - eyeH - 4, ex + eyeW, eyeY);
      ctx.quadraticCurveTo(ex, eyeY + eyeH, ex - eyeW, eyeY);
      ctx.closePath();
      ctx.fill();
      // 虹膜
      const ig = ctx.createRadialGradient(ex + 2, eyeY - 2, 1, ex, eyeY, 12);
      ig.addColorStop(0, '#9b7755');
      ig.addColorStop(0.7, '#5e4231');
      ig.addColorStop(1, '#281a14');
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(ex, eyeY, a.age === 'young' ? 10.8 : 9.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c130f';
      ctx.beginPath();
      ctx.arc(ex, eyeY, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.beginPath();
      ctx.arc(ex + 4, eyeY - 4, a.age === 'young' ? 3.6 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.arc(ex - 3, eyeY + 4, 1.6, 0, Math.PI * 2);
      ctx.fill();
      // 上眼线
      ctx.strokeStyle = '#2a1c16';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - eyeW, eyeY);
      ctx.quadraticCurveTo(ex, eyeY - eyeH - 4, ex + eyeW, eyeY);
      ctx.stroke();
      // 眼尾
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex + s * eyeW, eyeY);
      ctx.lineTo(ex + s * (eyeW + 6), eyeY - s * 3);
      ctx.stroke();
      // 下眼睑
      ctx.strokeStyle = 'rgba(105,61,45,.45)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ex - eyeW * 0.55, eyeY + eyeH * 0.5);
      ctx.quadraticCurveTo(ex, eyeY + eyeH, ex + eyeW * 0.55, eyeY + eyeH * 0.5);
      ctx.stroke();
    });
    // 眼袋/笑纹
    if (old) {
      ctx.strokeStyle = 'rgba(112,64,45,.35)';
      ctx.lineWidth = 2.2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 25, eyeY + 19);
        ctx.quadraticCurveTo(cx + s * 40, eyeY + 23, cx + s * 59, eyeY + 17);
        ctx.stroke();
      });
    }
    ctx.restore();

    // 皱纹
    if (old) {
      ctx.strokeStyle = 'rgba(120,68,45,.22)';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(260, 230);
      ctx.quadraticCurveTo(300, 222, 340, 230);
      ctx.moveTo(270, 240);
      ctx.quadraticCurveTo(300, 235, 330, 240);
      ctx.stroke();
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 27, 318);
        ctx.quadraticCurveTo(cx + s * 28, 340, cx + s * 35, 352);
        ctx.stroke();
      });
    }

    // 鼻子
    ctx.strokeStyle = 'rgba(139,78,54,.7)';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(298, 304);
    ctx.quadraticCurveTo(292, 325, 302, 330);
    ctx.quadraticCurveTo(310, 332, 316, 326);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,239,215,.32)';
    ctx.beginPath();
    ctx.ellipse(302, 318, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 嘴
    const mouthY = 354;
    ctx.strokeStyle = '#8b4539';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(284, mouthY);
    ctx.quadraticCurveTo(300, mouthY + (a.beard === 'none' ? 10 : 7), 316, mouthY);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,55,44,.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(294, mouthY + 12);
    ctx.quadraticCurveTo(300, mouthY + 16, 306, mouthY + 12);
    ctx.stroke();

    // 八字须 / 短髭
    if (a.beard !== 'none') {
      ctx.save();
      ctx.strokeStyle = a.beard === 'long' ? '#d9d4c8' : (a.beard === 'goatee' || a.beard === 'short' ? '#4b4039' : '#60564e');
      ctx.lineWidth = a.beard === 'long' ? 8 : 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(294, 342);
      ctx.quadraticCurveTo(270, 344, 254, 365);
      ctx.moveTo(306, 342);
      ctx.quadraticCurveTo(330, 344, 346, 365);
      ctx.stroke();
      ctx.restore();
      if (a.beard === 'goatee' || a.beard === 'short') {
        ctx.save();
        ctx.fillStyle = rgba(beardColor, 0.88);
        ctx.beginPath();
        ctx.moveTo(283, 374);
        ctx.quadraticCurveTo(272, 402, 296, 444);
        ctx.quadraticCurveTo(302, 425, 303, 386);
        ctx.quadraticCurveTo(314, 424, 324, 444);
        ctx.quadraticCurveTo(342, 404, 321, 374);
        ctx.quadraticCurveTo(300, 385, 283, 374);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 眼镜（陈嘉庚画像的识别特征）
    if (a.glasses) {
      ctx.save();
      ctx.strokeStyle = '#5d4b37';
      ctx.lineWidth = 4.5;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.ellipse(cx + s * 39, 291, 36, 30, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(236,244,238,.08)';
        ctx.fill();
      });
      ctx.beginPath();
      ctx.moveTo(cx - 4, 289);
      ctx.quadraticCurveTo(cx, 282, cx + 4, 289);
      ctx.moveTo(cx - 75, 284);
      ctx.lineTo(cx - 92, 278);
      ctx.moveTo(cx + 75, 284);
      ctx.lineTo(cx + 92, 278);
      ctx.stroke();
      ctx.restore();
    }

    // 鬓发
    if (a.hat !== 'none') {
      ctx.fillStyle = a.hair;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(cx + s * 82, 250);
        ctx.quadraticCurveTo(cx + s * 99, 290, cx + s * 86, 344);
        ctx.quadraticCurveTo(cx + s * 76, 318, cx + s * 77, 282);
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  function drawHairAndHat(ctx, f) {
    const a = f.art;
    const p = f.palette;
    const cx = 300;
    ctx.save();
    if (a.female) {
      // 近现代女性画像：盘发或齐肩短发，以发髻与发丝区别于传统冠帽。
      const hg = ctx.createLinearGradient(215, 130, 385, 380);
      hg.addColorStop(0, lighten(a.hair || '#241a16', 0.18));
      hg.addColorStop(1, darken(a.hair || '#241a16', 0.24));
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(204, 321);
      ctx.bezierCurveTo(194, 235, 236, 163, 300, 158);
      ctx.bezierCurveTo(364, 163, 406, 235, 396, 321);
      ctx.lineTo(372, 284);
      ctx.bezierCurveTo(359, 241, 334, 223, 300, 221);
      ctx.bezierCurveTo(266, 223, 241, 241, 228, 284);
      ctx.closePath();
      ctx.fill();
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(300 + side * 79, 250);
        ctx.quadraticCurveTo(300 + side * 105, 292, 300 + side * 94, 360);
        ctx.quadraticCurveTo(300 + side * 77, 326, 300 + side * 77, 276);
        ctx.closePath();
        ctx.fill();
      });
      if (a.hairstyle === 'bun') {
        ctx.beginPath();
        ctx.arc(300, 121, 37, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(300, 148, 25, 9, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (f.id === 'linqiaozhi') {
          ctx.strokeStyle = rgba(p.accent, 0.7);
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(258, 121);
          ctx.lineTo(342, 113);
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.ellipse(300, 156, 91, 72, 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,245,223,.22)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(245, 220);
      ctx.quadraticCurveTo(268, 179, 303, 176);
      ctx.moveTo(233, 248);
      ctx.quadraticCurveTo(247, 206, 273, 191);
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (a.hat === 'song') {
      // 东坡巾
      const hg = ctx.createLinearGradient(220, 100, 380, 220);
      hg.addColorStop(0, '#3a3837');
      hg.addColorStop(1, '#111010');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(236, 202);
      ctx.lineTo(225, 137);
      ctx.quadraticCurveTo(300, 104, 375, 137);
      ctx.lineTo(364, 202);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,190,130,.42)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // 上层巾顶
      ctx.fillStyle = '#262424';
      roundRect(ctx, 244, 112, 112, 43, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.12)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(252, 150);
      ctx.quadraticCurveTo(300, 131, 348, 150);
      ctx.moveTo(231, 184);
      ctx.quadraticCurveTo(300, 162, 369, 184);
      ctx.stroke();
      // 帽带
      ctx.fillStyle = '#1a1818';
      roundRect(ctx, 231, 187, 138, 22, 7);
      ctx.fill();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(300, 187, 7, 0, Math.PI * 2);
      ctx.fill();
      // 垂带
      ctx.strokeStyle = '#232020';
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(232, 200);
      ctx.quadraticCurveTo(210, 242, 212, 290);
      ctx.moveTo(368, 200);
      ctx.quadraticCurveTo(390, 242, 388, 290);
      ctx.stroke();
    } else if (a.hat === 'qing' || a.hat === 'qingFeather') {
      if (a.hat === 'qingFeather') {
        // 花翎
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(26,72,66,.9)';
        ctx.lineWidth = 15;
        ctx.beginPath();
        ctx.moveTo(376, 208);
        ctx.bezierCurveTo(402, 148, 438, 92, 492, 54);
        ctx.stroke();
        ctx.strokeStyle = '#c59a51';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(382, 200);
        ctx.bezierCurveTo(408, 142, 444, 88, 496, 50);
        ctx.stroke();
        ctx.strokeStyle = '#4e9384';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(377, 204);
        ctx.bezierCurveTo(402, 150, 436, 96, 488, 60);
        ctx.stroke();
        ctx.fillStyle = '#1d5350';
        ctx.beginPath();
        ctx.ellipse(490, 55, 21, 14, -0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d8b66d';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#d8b66d';
        ctx.beginPath();
        ctx.ellipse(492, 54, 7, 5, -0.65, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // 帽檐
      const brim = ctx.createLinearGradient(0, 178, 0, 224);
      brim.addColorStop(0, '#3a2c24');
      brim.addColorStop(1, '#171310');
      ctx.fillStyle = brim;
      ctx.beginPath();
      ctx.ellipse(300, 202, 106, 39, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,186,126,.32)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(300, 196, 96, 31, 0, 0, Math.PI * 2);
      ctx.stroke();
      // 帽冠
      const hatGrad = ctx.createLinearGradient(235, 130, 365, 215);
      hatGrad.addColorStop(0, '#3d312b');
      hatGrad.addColorStop(1, '#151210');
      ctx.fillStyle = hatGrad;
      ctx.beginPath();
      ctx.moveTo(234, 198);
      ctx.bezierCurveTo(236, 150, 264, 125, 300, 122);
      ctx.bezierCurveTo(336, 125, 364, 150, 366, 198);
      ctx.closePath();
      ctx.fill();
      // 帽檐绒边
      ctx.strokeStyle = 'rgba(64,51,44,.9)';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.ellipse(300, 202, 102, 35, 0, 0.08, Math.PI - 0.08);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(145,123,99,.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 17; i++) {
        const ang = 0.3 + i * 0.15;
        ctx.beginPath();
        ctx.moveTo(300 + Math.cos(ang) * 90, 201 + Math.sin(ang) * 29);
        ctx.lineTo(300 + Math.cos(ang) * 101, 205 + Math.sin(ang) * 33);
        ctx.stroke();
      }
      // 红缨
      ctx.save();
      ctx.lineCap = 'round';
      const tasselCol = a.tassel || '#a83229';
      for (let i = -8; i <= 8; i++) {
        ctx.strokeStyle = i % 3 === 0 ? lighten(tasselCol, 0.2) : tasselCol;
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(300 + i * 1.4, 127);
        ctx.quadraticCurveTo(300 + i * 4.2, 105, 300 + i * 7.2, 92 + Math.abs(i) * 1.5);
        ctx.stroke();
      }
      ctx.fillStyle = '#c99e50';
      ctx.beginPath();
      ctx.arc(300, 126, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8c984';
      ctx.beginPath();
      ctx.arc(296, 122, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (a.hat === 'songWing') {
      // 宋代官员的展脚幞头
      ctx.fillStyle = '#1d1c1b';
      roundRect(ctx, 42, 184, 172, 16, 8);
      ctx.fill();
      roundRect(ctx, 386, 184, 172, 16, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(221,190,127,.32)';
      ctx.lineWidth = 2;
      roundRect(ctx, 46, 186, 164, 12, 6);
      ctx.stroke();
      roundRect(ctx, 390, 186, 164, 12, 6);
      ctx.stroke();
      const sg = ctx.createLinearGradient(225, 120, 375, 220);
      sg.addColorStop(0, '#353433');
      sg.addColorStop(1, '#111010');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(232, 207);
      ctx.lineTo(238, 158);
      ctx.quadraticCurveTo(262, 125, 300, 122);
      ctx.quadraticCurveTo(338, 125, 362, 158);
      ctx.lineTo(368, 207);
      ctx.closePath();
      ctx.fill();
      // 幞头后山
      ctx.fillStyle = '#252423';
      roundRect(ctx, 262, 110, 76, 28, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.1)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(270, 124);
      ctx.quadraticCurveTo(300, 114, 330, 124);
      ctx.stroke();
      ctx.fillStyle = '#171615';
      roundRect(ctx, 228, 190, 144, 23, 8);
      ctx.fill();
      ctx.strokeStyle = rgba(p.accent, 0.68);
      ctx.lineWidth = 3;
      roundRect(ctx, 236, 196, 128, 11, 5);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(300, 188);
      ctx.lineTo(309, 197);
      ctx.lineTo(300, 206);
      ctx.lineTo(291, 197);
      ctx.closePath();
      ctx.fill();
    } else if (a.hat === 'tang') {
      // 唐代幞头：软脚垂于脑后
      [-1, 1].forEach((s) => {
        ctx.save();
        ctx.translate(300 + s * 68, 230);
        ctx.rotate(s * 0.2);
        ctx.fillStyle = '#1d1c1b';
        roundRect(ctx, -15, 0, 30, 104, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(226,191,125,.22)';
        ctx.lineWidth = 2;
        roundRect(ctx, -11, 6, 22, 92, 11);
        ctx.stroke();
        ctx.restore();
      });
      const tg = ctx.createLinearGradient(230, 160, 370, 250);
      tg.addColorStop(0, '#393734');
      tg.addColorStop(1, '#131110');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.moveTo(222, 236);
      ctx.quadraticCurveTo(222, 184, 300, 170);
      ctx.quadraticCurveTo(378, 184, 378, 236);
      ctx.quadraticCurveTo(300, 258, 222, 236);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(300, 165, 52, 29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(p.accent, 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(230, 225);
      ctx.quadraticCurveTo(300, 248, 370, 225);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(300, 178, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (a.hat === 'ming') {
      // 乌纱帽双翅
      ctx.fillStyle = '#1c1b1a';
      roundRect(ctx, 170, 187, 112, 16, 8);
      ctx.fill();
      roundRect(ctx, 318, 187, 112, 16, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,187,126,.28)';
      ctx.lineWidth = 2;
      roundRect(ctx, 172, 189, 108, 12, 6);
      ctx.stroke();
      roundRect(ctx, 320, 189, 108, 12, 6);
      ctx.stroke();
      const hg = ctx.createLinearGradient(225, 120, 375, 220);
      hg.addColorStop(0, '#363434');
      hg.addColorStop(1, '#111010');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(232, 207);
      ctx.lineTo(236, 152);
      ctx.quadraticCurveTo(262, 122, 300, 120);
      ctx.quadraticCurveTo(338, 122, 364, 152);
      ctx.lineTo(368, 207);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#171615';
      roundRect(ctx, 228, 190, 144, 23, 8);
      ctx.fill();
      ctx.strokeStyle = rgba(p.accent, 0.65);
      ctx.lineWidth = 3;
      roundRect(ctx, 236, 196, 128, 11, 5);
      ctx.stroke();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(300, 188);
      ctx.lineTo(309, 197);
      ctx.lineTo(300, 206);
      ctx.lineTo(291, 197);
      ctx.closePath();
      ctx.fill();
    } else {
      // 无冠：现代短发
      const hairGrad = ctx.createLinearGradient(220, 180, 380, 300);
      hairGrad.addColorStop(0, lighten(a.hair, 0.2));
      hairGrad.addColorStop(1, darken(a.hair, 0.2));
      ctx.fillStyle = hairGrad;
      if (a.hair && a.hair > '#888888') {
        // 长者发色判断：陈嘉庚的银发
      }
      const silver = f.id === 'chenjiageng';
      ctx.fillStyle = silver ? '#8c8881' : hairGrad;
      ctx.beginPath();
      ctx.moveTo(215, 292);
      ctx.bezierCurveTo(207, 222, 246, 168, 300, 166);
      ctx.bezierCurveTo(354, 168, 393, 222, 385, 292);
      ctx.lineTo(367, 268);
      if (silver) {
        ctx.bezierCurveTo(356, 236, 334, 222, 300, 218);
        ctx.bezierCurveTo(266, 218, 242, 238, 233, 271);
      } else {
        ctx.bezierCurveTo(356, 228, 335, 219, 320, 229);
        ctx.bezierCurveTo(304, 239, 289, 234, 279, 245);
        ctx.bezierCurveTo(267, 253, 247, 252, 233, 274);
      }
      ctx.closePath();
      ctx.fill();
      // 鬓角
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(300 + s * 79, 254);
        ctx.quadraticCurveTo(300 + s * 96, 290, 300 + s * 86, 332);
        ctx.quadraticCurveTo(300 + s * 78, 308, 300 + s * 78, 278);
        ctx.closePath();
        ctx.fill();
      });
      // 发丝高光
      ctx.strokeStyle = silver ? 'rgba(232,226,214,.5)' : 'rgba(140,156,173,.45)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(246, 226);
      ctx.quadraticCurveTo(280, 188, 318, 188);
      ctx.moveTo(239, 245);
      ctx.quadraticCurveTo(258, 211, 282, 203);
      if (!silver) {
        ctx.moveTo(333, 199);
        ctx.quadraticCurveTo(356, 214, 367, 238);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFigure(ctx, f) {
    drawShoulders(ctx, f);
    drawFace(ctx, f);
    drawHairAndHat(ctx, f);
  }

  function drawFrameOrnaments(ctx) {
    // 画心四角回纹
    ctx.save();
    ctx.strokeStyle = 'rgba(238,207,147,.62)';
    ctx.lineWidth = 3;
    const corners = [[85, 87, 1, 1], [515, 87, -1, 1], [85, 575, 1, -1], [515, 575, -1, -1]];
    corners.forEach(([x, y, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(x + sx * 34, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * 34);
      ctx.moveTo(x + sx * 22, y + sy * 8);
      ctx.lineTo(x + sx * 8, y + sy * 8);
      ctx.lineTo(x + sx * 8, y + sy * 22);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawMounting(ctx, f) {
    const rnd = rng(f.volume * 337 + 5);
    ctx.fillStyle = '#cbb88f';
    ctx.fillRect(0, 0, 600, 900);

    const bg = ctx.createLinearGradient(0, 0, 600, 900);
    bg.addColorStop(0, '#d8c59c');
    bg.addColorStop(0.5, '#c7b38a');
    bg.addColorStop(1, '#b7a176');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 600, 900);

    // 绫边与织纹
    const sideGrad = ctx.createLinearGradient(0, 0, 30, 0);
    sideGrad.addColorStop(0, '#2c4844');
    sideGrad.addColorStop(0.5, '#47665f');
    sideGrad.addColorStop(1, '#2a423e');
    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, 28, 900);
    ctx.fillRect(572, 0, 28, 900);
    ctx.fillStyle = '#3b5853';
    ctx.fillRect(0, 0, 600, 42);
    ctx.fillRect(0, 858, 600, 42);
    ctx.fillStyle = '#273f3b';
    ctx.fillRect(0, 42, 600, 5);
    ctx.fillRect(0, 853, 600, 5);
    // 金色织锦小菱纹
    ctx.strokeStyle = 'rgba(222,188,120,.5)';
    ctx.lineWidth = 1.5;
    for (let y = 16; y < 900; y += 34) {
      [14, 586].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 6, y);
        ctx.closePath();
        ctx.stroke();
      });
    }
    for (let x = 16; x < 600; x += 32) {
      [21, 879].forEach((y) => {
        ctx.beginPath();
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 5, y);
        ctx.lineTo(x, y + 5);
        ctx.lineTo(x - 5, y);
        ctx.closePath();
        ctx.stroke();
      });
    }

    // 画心纸本
    const paper = ctx.createLinearGradient(28, 44, 572, 858);
    paper.addColorStop(0, '#eee0c6');
    paper.addColorStop(0.48, '#e7d5b5');
    paper.addColorStop(1, '#dbc6a2');
    ctx.fillStyle = paper;
    ctx.fillRect(28, 47, 544, 806);
    ctx.strokeStyle = 'rgba(85,54,32,.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(39, 58, 522, 782);
    ctx.strokeStyle = 'rgba(143,105,64,.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(45, 64, 510, 770);

    // 纸纤维与旧痕
    for (let i = 0; i < 850; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,247,229,.22)' : 'rgba(102,66,40,.06)';
      ctx.fillRect(30 + rnd() * 540, 48 + rnd() * 804, 1 + rnd() * 4, 1);
    }
    const edge = ctx.createLinearGradient(28, 0, 65, 0);
    edge.addColorStop(0, 'rgba(75,45,25,.22)');
    edge.addColorStop(1, 'rgba(75,45,25,0)');
    ctx.fillStyle = edge;
    ctx.fillRect(28, 48, 40, 804);
    const edgeR = ctx.createLinearGradient(572, 0, 535, 0);
    edgeR.addColorStop(0, 'rgba(75,45,25,.22)');
    edgeR.addColorStop(1, 'rgba(75,45,25,0)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(532, 48, 40, 804);
  }

  function drawNameArea(ctx, f) {
    const p = f.palette;
    // 分隔线
    ctx.save();
    ctx.strokeStyle = rgba('#805b33', 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(112, 626);
    ctx.lineTo(274, 626);
    ctx.moveTo(326, 626);
    ctx.lineTo(488, 626);
    ctx.stroke();
    ctx.fillStyle = '#9a6c33';
    ctx.beginPath();
    ctx.moveTo(300, 619);
    ctx.lineTo(308, 627);
    ctx.lineTo(300, 635);
    ctx.lineTo(292, 627);
    ctx.closePath();
    ctx.fill();

    // 姓名
    ctx.fillStyle = '#2d1b12';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 62px ' + KAI;
    ctx.fillText(f.name, 300, 678);
    ctx.fillStyle = rgba('#4a2a1a', 0.35);
    ctx.font = '600 13px ' + SONG;
    ctx.fillText('八闽家风录 · 卷' + f.volume, 300, 646);

    // 印章
    drawSeal(ctx, 486, 644, 62, f.theme.length > 4 ? f.theme.slice(0, 4) : f.theme, { filled: true, color: '#9d2c22' });

    // 生卒与籍贯
    let meta = f.lifespan + ' · ' + f.region;
    fitFont(ctx, meta, 454, 20, SONG, '500');
    ctx.fillStyle = '#573724';
    ctx.fillText(meta, 300, 726);

    // 主题句：先缩字排成一行，仍过长再折成两行，避免标点孤零零落到下一行
    const quote = String(f.motto).replace(/^[“”"'「」『』]+/, '').replace(/[“”"'「」『』]+$/, '');
    ctx.fillStyle = '#3f2617';
    let qpx = 27;
    ctx.font = '600 ' + qpx + 'px ' + KAI;
    while (ctx.measureText(quote).width > 430 && qpx > 21) {
      qpx -= 1;
      ctx.font = '600 ' + qpx + 'px ' + KAI;
    }
    let lines = 1;
    if (ctx.measureText(quote).width > 430) {
      ctx.font = '600 25px ' + KAI;
      lines = wrapText(ctx, quote, 300, 768, 430, 32, 2);
    } else {
      ctx.fillText(quote, 300, 778);
    }
    ctx.fillStyle = 'rgba(91,55,31,.86)';
    ctx.font = '400 17px ' + SONG;
    const by = lines > 1 ? 838 : 814;
    fitFont(ctx, '—— ' + f.mottoBy, 438, 17, SONG, '400');
    ctx.fillText('—— ' + f.mottoBy, 300, by);
    ctx.restore();
  }

  /**
   * 渲染一幅完整挂轴画像。
   * @param {object} f 人物数据
   * @param {number} width 像素宽
   * @param {number} height 像素高（建议 2:3）
   * @returns {HTMLCanvasElement}
   */
  function renderPortrait(f, width, height) {
    const w = width || 600, h = height || 900;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.scale(w / 600, h / 900);
    drawMounting(ctx, f);

    // 画心裁切
    ctx.save();
    roundRect(ctx, 68, 70, 464, 522, 10);
    ctx.clip();
    drawPaintingBackground(ctx, f);
    ctx.save();
    // 人物略压在画心下方，只露半身
    ctx.translate(0, 0);
    drawFigure(ctx, f);
    ctx.restore();
    // 画面内细框
    ctx.strokeStyle = 'rgba(45,27,18,.5)';
    ctx.lineWidth = 4;
    roundRect(ctx, 70, 72, 460, 518, 9);
    ctx.stroke();
    drawFrameOrnaments(ctx);
    ctx.restore();

    drawNameArea(ctx, f);
    // 内框线
    ctx.strokeStyle = 'rgba(68,45,28,.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 67, 504, 768);
    return canvas;
  }

  /* 小尺寸头像（用于图鉴、列表） */
  function renderPortraitThumb(f, size) {
    const s = size || 160;
    const full = renderPortrait(f, 400, 600);
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    const ctx = c.getContext('2d');
    // 裁出画心人物的头部区域，作为图鉴头像
    ctx.drawImage(full, 88, 104, 345, 345, 0, 0, s, s);
    return c;
  }

  /* 玩家脸部贴图（透明底） */
  function renderPlayerFace() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    // 眼睛
    ctx.fillStyle = '#221713';
    [-52, 52].forEach((x) => {
      ctx.beginPath();
      ctx.ellipse(128 + x, 110, 20, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(128 + x + 7, 100, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(128 + x - 6, 120, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#221713';
    });
    // 眉毛
    ctx.strokeStyle = '#2b1c17';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(128 + s * 76, 73);
      ctx.quadraticCurveTo(128 + s * 52, 62, 128 + s * 32, 70);
      ctx.stroke();
    });
    // 腮红
    [-1, 1].forEach((s) => {
      const g = ctx.createRadialGradient(128 + s * 74, 158, 2, 128 + s * 74, 158, 30);
      g.addColorStop(0, 'rgba(225,112,94,.55)');
      g.addColorStop(1, 'rgba(225,112,94,0)');
      ctx.fillStyle = g;
      ctx.fillRect(128 + s * 74 - 32, 126, 64, 64);
    });
    // 微笑
    ctx.strokeStyle = '#7d3b30';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(108, 168);
    ctx.quadraticCurveTo(128, 187, 148, 168);
    ctx.stroke();
    return c;
  }

  function drawCertificate(canvas, holderName, dateStr) {
    const W = 1600, H = 1120;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rnd = rng(4527);

    // 宣纸底
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f2e7d1');
    bg.addColorStop(0.5, '#eadcbe');
    bg.addColorStop(1, '#e3d0ad');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,248,230,.25)' : 'rgba(93,60,35,.045)';
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1);
    }
    // 水墨远山
    const mountains = (baseY, amp, alpha, phase) => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, baseY);
      for (let x = 0; x <= W; x += 18) {
        const y = baseY - amp * (0.42 + 0.58 * Math.sin((x + phase) * 0.006)) * (0.58 + 0.42 * Math.sin((x + phase) * 0.017));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = 'rgba(42,67,58,' + alpha + ')';
      ctx.fill();
    };
    mountains(920, 190, 0.055, 80);
    mountains(970, 125, 0.06, 480);
    mountains(1030, 65, 0.055, 820);

    // 双线边框
    ctx.strokeStyle = '#7d3025';
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, W - 84, H - 84);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(95,56,36,.8)';
    ctx.strokeRect(58, 58, W - 116, H - 116);
    // 四角回纹
    const corner = (x, y, sx, sy) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(sx, sy);
      ctx.strokeStyle = '#8d6a3f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 60); ctx.lineTo(0, 0); ctx.lineTo(60, 0);
      ctx.moveTo(14, 44); ctx.lineTo(14, 14); ctx.lineTo(44, 14);
      ctx.moveTo(28, 30); ctx.lineTo(28, 28); ctx.lineTo(30, 28);
      ctx.stroke();
      ctx.restore();
    };
    corner(78, 78, 1, 1);
    corner(W - 78, 78, -1, 1);
    corner(78, H - 78, 1, -1);
    corner(W - 78, H - 78, -1, -1);

    // 顶部题签
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7e3026';
    ctx.font = '600 26px ' + SONG;
    const header = '八 闽 家 风 录   ·   巡 堂 纪 念';
    ctx.fillText(header, W / 2, 124);
    ctx.fillStyle = '#2d1c14';
    ctx.font = '700 112px ' + KAI;
    ctx.fillText('家风传承人', W / 2, 228);
    ctx.fillStyle = 'rgba(69,43,28,.72)';
    ctx.font = '500 25px ' + SONG;
    ctx.fillText('一 堂 清 风   ·   薪 火 相 传', W / 2, 310);
    drawSeal(ctx, W / 2 + 352, 172, 82, '薪火相传', { filled: true, color: '#9c2b21' });

    // 证书正文
    const holder = (holderName || '清风同行者').trim().slice(0, 12) || '清风同行者';
    const figs = window.BAMIN_DATA.figures;
    const pageCount = figs.reduce((n, f) => n + (f.pages ? f.pages.length : 0), 0);
    ctx.fillStyle = '#372218';
    ctx.font = '600 44px ' + KAI;
    ctx.fillText(holder, W / 2, 392);
    ctx.strokeStyle = 'rgba(128,72,45,.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 220, 424);
    ctx.lineTo(W / 2 + 220, 424);
    ctx.stroke();
    ctx.fillStyle = '#4b3021';
    ctx.font = '400 28px ' + SONG;
    ctx.fillText('已寻访' + figs.length + '位闽籍先贤，读毕' + pageCount + '则家风故事，集齐' + figs.length + '枚家风印。', W / 2, 462);
    ctx.fillText('所读者，非独旧训；所行者，在今日点滴。', W / 2, 504);

    // 二十三枚印章：六坊、六列四排
    const cols = 6;
    const cellW = 216;
    const startX = W / 2 - cellW * (cols - 1) / 2;
    const rowH = 104;
    figs.forEach((f, i) => {
      const cx = startX + (i % cols) * cellW;
      const cy = 568 + Math.floor(i / cols) * rowH;
      const sz = 56;
      drawSeal(ctx, cx - sz / 2, cy, sz, f.sealText, { filled: true, color: '#9e2d22' });
      ctx.fillStyle = '#3e271b';
      ctx.font = '600 23px ' + KAI;
      ctx.fillText(f.name, cx, cy + sz + 23);
    });

    // 落款
    ctx.fillStyle = 'rgba(72,47,32,.78)';
    ctx.font = '400 21px ' + SONG;
    ctx.textAlign = 'right';
    ctx.fillText('八闽家风录 · 一堂清风', W - 116, H - 116);
    ctx.fillText(dateStr || '', W - 116, H - 84);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(72,47,32,.6)';
    ctx.font = '400 17px ' + SONG;
    ctx.fillText('读其书 · 知其人 · 践其行', 116, H - 116);
    ctx.fillText('故事据公开史料改写；画像为原创风格化插画。', 116, H - 84);

    // 中央淡印
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.translate(W / 2, 660);
    ctx.rotate(-0.12);
    ctx.strokeStyle = '#9e2d22';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, 185, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 160, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#9e2d22';
    ctx.font = '700 112px ' + KAI;
    ctx.textAlign = 'center';
    ctx.fillText('清风', 0, -4);
    ctx.restore();
  }

  /* =========================================================
     家风签筒 · 挥毫成幅
     ========================================================= */
  function calliFamily(key) { return CALLI_FONTS[key] || KAI; }

  function cleanCalligraphy(text) {
    return Array.from(String(text)).filter((ch) =>
      !/[，。；：！？、,.;:!?…\s“”"'‘’《》〈〉（）()—\-·|｜]/.test(ch)
    ).join('');
  }

  function wrappedCalliLines(ctx, text, px, fontKey, maxWidth) {
    ctx.save();
    ctx.font = '600 ' + px + 'px ' + calliFamily(fontKey);
    const source = String(text);
    let tokens = source.match(/[^，。；：！？、,.;:!?…]+[，。；：！？、,.;:!?…]*/g);
    if (!tokens) tokens = [source];
    const lines = [];
    let cur = '';
    const pushChars = (part) => {
      let piece = '';
      Array.from(part).forEach((ch) => {
        if (piece && ctx.measureText(piece + ch).width > maxWidth) {
          lines.push(piece);
          piece = ch;
        } else {
          piece += ch;
        }
      });
      cur = piece;
    };
    tokens.forEach((tok) => {
      if (!cur) {
        if (ctx.measureText(tok).width <= maxWidth) cur = tok;
        else pushChars(tok);
        return;
      }
      if (ctx.measureText(cur + tok).width <= maxWidth) {
        cur += tok;
      } else {
        lines.push(cur);
        cur = '';
        if (ctx.measureText(tok).width <= maxWidth) cur = tok;
        else pushChars(tok);
      }
    });
    if (cur) lines.push(cur);
    ctx.restore();
    return lines;
  }

  function drawCalliChar(ctx, ch, cx, cy, px, fontKey, color, rnd) {
    ctx.save();
    ctx.translate(cx, cy);
    if (fontKey === 'xing') {
      ctx.rotate((rnd() - 0.5) * 0.06);
      ctx.transform(1, 0, -0.085, 1, 0, 0);
      ctx.scale(0.97, 1.03);
    } else if (fontKey === 'li') {
      ctx.scale(1.07, 0.91);
    }
    ctx.font = '600 ' + px + 'px ' + calliFamily(fontKey);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    // 淡淡的洇墨边，模拟笔锋落纸
    ctx.globalAlpha = 0.2;
    ctx.fillText(ch, px * 0.014, px * 0.016);
    ctx.globalAlpha = 1;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    if (rnd() > 0.78) {
      ctx.save();
      ctx.globalAlpha = 0.13;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx + (rnd() - 0.5) * px * 0.16, cy + (rnd() - 0.5) * px * 0.16, Math.max(1, px * 0.013), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCalliLine(ctx, line, cx, cy, px, fontKey, color, rnd) {
    ctx.save();
    ctx.font = '600 ' + px + 'px ' + calliFamily(fontKey);
    const chars = Array.from(line);
    const widths = chars.map((ch) => Math.max(px * 0.48, ctx.measureText(ch).width));
    const total = widths.reduce((a, b) => a + b, 0);
    let x = cx - total / 2;
    chars.forEach((ch, i) => {
      drawCalliChar(ctx, ch, x + widths[i] / 2, cy, px, fontKey, color, rnd);
      x += widths[i];
    });
    ctx.restore();
  }

  function drawVerticalCalli(ctx, text, box, fontKey, color, rnd, opt) {
    const o = opt || {};
    const chars = Array.from(cleanCalligraphy(text));
    if (!chars.length) return 0;
    const maxCols = o.maxCols || 4;
    const targetRows = o.targetRows || 8;
    const cols = Math.max(1, Math.min(maxCols, Math.ceil(chars.length / targetRows)));
    const per = Math.ceil(chars.length / cols);
    const stepX = Math.min(box.w / cols, o.maxStep || 190);
    const stepY = box.h / per;
    const px = Math.min(stepX * 0.86, stepY * 0.9, o.maxPx || 150);
    const totalW = stepX * cols;
    for (let c = 0; c < cols; c++) {
      const x = box.centerX + totalW / 2 - stepX * (c + 0.5);
      const start = c * per;
      const count = Math.min(per, chars.length - start);
      for (let r = 0; r < count; r++) {
        drawCalliChar(ctx, chars[start + r], x, box.top + stepY * (r + 0.5), px, fontKey, color, rnd);
      }
    }
    return px;
  }

  function paintInkMountains(ctx, W, baseY, amp, rgb, alpha, rnd) {
    ctx.save();
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      ctx.moveTo(0, baseY + amp * 1.5);
      ctx.lineTo(0, baseY + layer * amp * 0.14);
      for (let x = 0; x <= W; x += 16) {
        const y = baseY + layer * amp * 0.14
          - Math.abs(Math.sin(x * 0.006 + layer * 1.7 + 0.5)) * amp * (0.72 + layer * 0.16)
          - Math.sin(x * 0.021 + layer) * amp * 0.08
          - rnd() * amp * 0.025;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, baseY + amp * 1.5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(' + rgb + ',' + (alpha * (1 - layer * 0.24)).toFixed(3) + ')';
      ctx.fill();
    }
    ctx.restore();
  }

  function paintPaperGrain(ctx, W, H, count, rnd, dark, light) {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = rnd() > 0.5 ? light : dark;
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1);
    }
  }

  function paintScrollRod(ctx, x, y, w, h) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#24140d');
    g.addColorStop(0.32, '#704425');
    g.addColorStop(0.58, '#a06a3d');
    g.addColorStop(1, '#2a1810');
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#c9a05b';
    roundRect(ctx, x - 10, y - 3, 26, h + 6, 8);
    ctx.fill();
    roundRect(ctx, x + w - 16, y - 3, 26, h + 6, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(250,224,170,.35)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x - 8, y - 1, 22, h + 2, 7);
    ctx.stroke();
    roundRect(ctx, x + w - 14, y - 1, 22, h + 2, 7);
    ctx.stroke();
  }

  function drawCalliScroll(canvas, quote, opts, dateStr, sealText) {
    const W = 1000, H = 1500;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rnd = rng(hashStr(String(quote.id) + 'scroll') % 2147483646 + 1);

    // 背景：墨绿夜色与淡淡金光
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1e2c26');
    bg.addColorStop(0.5, '#14221c');
    bg.addColorStop(1, '#0b1512');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(500, 500, 60, 500, 720, 720);
    glow.addColorStop(0, 'rgba(201,159,93,.13)');
    glow.addColorStop(1, 'rgba(201,159,93,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) drawCloud(ctx, 150 + i * 345, 1230 - (i % 2) * 30, 62 + i * 14, '#c8a56a', 0.055, i % 2 === 0);
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(235,203,143,.22)' : 'rgba(0,0,0,.28)';
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1);
    }

    // 挂轴纸面
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = '#eadcc1';
    ctx.fillRect(118, 126, 764, 1246);
    ctx.restore();
    const pg = ctx.createLinearGradient(118, 126, 882, 1372);
    pg.addColorStop(0, '#f3e8d3');
    pg.addColorStop(0.52, '#e9d9be');
    pg.addColorStop(1, '#dfcaa9');
    ctx.fillStyle = pg;
    ctx.fillRect(118, 126, 764, 1246);
    paintPaperGrain(ctx, 764, 1246, 390, rnd, 'rgba(91,57,32,.04)', 'rgba(255,249,233,.26)');

    // 上下锦绫与文字
    const bandG = ctx.createLinearGradient(0, 126, 0, 238);
    bandG.addColorStop(0, '#2a463c');
    bandG.addColorStop(1, '#1e342c');
    ctx.fillStyle = bandG;
    ctx.fillRect(118, 126, 764, 112);
    ctx.fillStyle = bandG;
    ctx.fillRect(118, 1262, 764, 110);
    [130, 236, 1266, 1368].forEach((y) => {
      ctx.strokeStyle = 'rgba(220,181,111,.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(136, y);
      ctx.lineTo(864, y);
      ctx.stroke();
    });
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f0dcb4';
    ctx.font = '500 24px ' + SONG;
    ctx.fillText('八闽家风录 · 翰墨签', 500, 182);
    ctx.font = '400 19px ' + SONG;
    ctx.fillStyle = 'rgba(234,212,171,.76)';
    ctx.fillText((opts.signLabel || ('第 ' + quote.signNo + ' 签')) + ' · 笔底家风', 500, 1316);
    ctx.textAlign = 'left';
    ctx.font = '400 17px ' + SONG;
    ctx.fillStyle = 'rgba(234,212,171,.7)';
    ctx.fillText('家风签', 148, 183);
    ctx.textAlign = 'right';
    ctx.fillText('七闽 · 家训', 852, 183);

    // 纸心：淡家字水印、淡远山
    ctx.save();
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = '#3d2a19';
    ctx.font = '700 520px ' + KAI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('家', 500, 700);
    ctx.restore();
    paintInkMountains(ctx, 500, 1040, 115, '57,78,65', 0.055, rnd);

    // 印章与正文
    drawSeal(ctx, 160, 276, 48, '翰墨', { filled: true, color: '#9e2d23' });
    const px = drawVerticalCalli(
      ctx, quote.text, { centerX: 500, top: 300, w: 600, h: 760 },
      opts.font, '#241910', rnd, { maxCols: 4, targetRows: 8, maxStep: 178, maxPx: 134 }
    );
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4c3524';
    const attr = '—— ' + quote.author + (quote.source ? ' · ' + quote.source : '');
    const attrPx = fitFont(ctx, attr, 470, 27, SONG, '500');
    ctx.font = '500 ' + attrPx + 'px ' + SONG;
    ctx.fillText(attr, 500, 1132);
    ctx.font = '400 18px ' + SONG;
    ctx.fillStyle = 'rgba(65,45,28,.62)';
    ctx.fillText('八闽家风录 · 翰墨斋 · ' + (dateStr || ''), 500, 1214);
    drawSeal(ctx, 738, 1098, 80, sealText || '家风', { filled: true, color: '#9e2d23' });

    // 上下木轴与挂绳
    ctx.strokeStyle = 'rgba(208,170,107,.76)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(500, 12);
    ctx.lineTo(438, 92);
    ctx.moveTo(500, 12);
    ctx.lineTo(562, 92);
    ctx.stroke();
    ctx.fillStyle = '#d1ab68';
    ctx.beginPath();
    ctx.arc(500, 12, 8, 0, Math.PI * 2);
    ctx.fill();
    paintScrollRod(ctx, 58, 92, 884, 38);
    paintScrollRod(ctx, 58, 1364, 884, 38);
    ctx.strokeStyle = '#a52e26';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(96, 1402);
    ctx.lineTo(99, 1470);
    ctx.moveTo(904, 1402);
    ctx.lineTo(901, 1470);
    ctx.stroke();
    return px;
  }

  function drawCalliBanner(canvas, quote, opts, dateStr, sealText) {
    const W = 1500, H = 1000;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rnd = rng(hashStr(String(quote.id) + 'banner') % 2147483646 + 1);

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f5ebd7');
    bg.addColorStop(0.55, '#eddfc5');
    bg.addColorStop(1, '#e4d1b1');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    paintPaperGrain(ctx, W, H, 1300, rnd, 'rgba(104,71,43,.045)', 'rgba(255,250,235,.26)');
    const sun = ctx.createRadialGradient(1190, 252, 10, 1190, 252, 154);
    sun.addColorStop(0, 'rgba(167,70,49,.13)');
    sun.addColorStop(1, 'rgba(167,70,49,0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(1190, 252, 154, 0, Math.PI * 2);
    ctx.fill();
    paintInkMountains(ctx, W, 858, 175, '40,74,66', 0.14, rnd);
    ctx.save();
    ctx.globalAlpha = 0.035;
    ctx.fillStyle = '#3d2a19';
    ctx.font = '700 620px ' + KAI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('家', 760, 530);
    ctx.restore();

    // 双线画框与回纹角
    ctx.strokeStyle = 'rgba(92,63,39,.42)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(34, 34, W - 68, H - 68);
    ctx.strokeStyle = 'rgba(92,63,39,.24)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    [[64, 64, 1, 1], [W - 64, 64, -1, 1], [64, H - 64, 1, -1], [W - 64, H - 64, -1, -1]].forEach(([x, y, sx, sy]) => {
      ctx.strokeStyle = 'rgba(118,77,43,.52)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + sx * 30, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * 30);
      ctx.stroke();
    });

    drawSeal(ctx, 84, 72, 58, '翰墨', { filled: true, color: '#9e2d23' });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7b382a';
    ctx.font = '500 28px ' + SONG;
    ctx.fillText('八闽家风录 · 翰墨签', 162, 100);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(86,58,35,.72)';
    ctx.font = '400 23px ' + SONG;
    ctx.fillText('第 ' + quote.signNo + ' 签', 1388, 100);

    // 横排正文：自动缩放，最多三行
    let px = 132, lines = [], lineH = 0;
    for (; px >= 56; px -= 2) {
      lines = wrappedCalliLines(ctx, quote.text, px, opts.font, 1180);
      lineH = px * 1.33;
      if (lines.length <= 3 && lines.length * lineH <= 432) break;
    }
    const blockH = lines.length * lineH;
    const startY = 472 - blockH / 2 + lineH / 2;
    lines.forEach((line, i) => drawCalliLine(ctx, line, 750, startY + i * lineH, px, opts.font, '#261b14', rnd));

    const attr = '—— ' + quote.author + (quote.source ? ' · ' + quote.source : '');
    const attrPx = fitFont(ctx, attr, 810, 32, SONG, '500');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4b3423';
    ctx.font = '500 ' + attrPx + 'px ' + SONG;
    const attrY = Math.max(720, 472 + blockH / 2 + 82);
    ctx.fillText(attr, 122, attrY);
    drawSeal(ctx, 1296, attrY - 56, 98, sealText || '家风', { filled: true, color: '#9e2d23' });
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(76,47,28,.62)';
    ctx.font = '400 19px ' + SONG;
    ctx.fillText('八闽家风录 · 翰墨斋 · ' + (dateStr || ''), 1402, 916);
    ctx.textAlign = 'left';
    ctx.fillText('原文有出处 · 原创书法排版', 122, 916);
    return { px, lines: lines.length };
  }

  function drawCalliRed(canvas, quote, opts, dateStr, sealText) {
    const W = 1200, H = 1200;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rnd = rng(hashStr(String(quote.id) + 'red') % 2147483646 + 1);

    const bg = ctx.createRadialGradient(540, 460, 80, 600, 600, 840);
    bg.addColorStop(0, '#ab392d');
    bg.addColorStop(0.58, '#982c23');
    bg.addColorStop(1, '#751d18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 620; i++) {
      const x = rnd() * W, y = rnd() * H;
      const s = rnd() > 0.84 ? 2.2 : 1.2;
      ctx.fillStyle = rnd() > 0.38 ? 'rgba(245,211,146,.34)' : 'rgba(74,19,14,.25)';
      ctx.beginPath();
      ctx.arc(x, y, s, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 5; i++) drawCloud(ctx, 150 + i * 270, 1060 - (i % 2) * 40, 50 + i * 8, '#f4d59d', 0.08, i % 2 === 0);

    // 洒金红笺边框
    ctx.strokeStyle = 'rgba(246,215,157,.86)';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, W - 72, H - 72);
    ctx.strokeStyle = 'rgba(246,215,157,.38)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(50, 50, W - 100, H - 100);
    [[50, 50], [W - 50, 50], [50, H - 50], [W - 50, H - 50]].forEach(([x, y]) => {
      ctx.strokeStyle = 'rgba(246,215,157,.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y + Math.sign(600 - y) * 28);
      ctx.lineTo(x, y);
      ctx.lineTo(x + Math.sign(600 - x) * 28, y);
      ctx.stroke();
    });
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.strokeStyle = '#f5d9a5';
    ctx.lineWidth = 3;
    for (let r = 240; r < 620; r += 90) { ctx.beginPath(); ctx.arc(600, 600, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(248,224,181,.86)';
    ctx.font = '500 26px ' + SONG;
    ctx.fillText('八闽家风录 · 翰墨签', 600, 91);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(248,224,181,.65)';
    ctx.font = '400 21px ' + SONG;
    ctx.fillText('第 ' + quote.signNo + ' 签', 1090, 91);
    ctx.textAlign = 'left';
    ctx.fillText('笔底家风', 112, 91);

    drawVerticalCalli(
      ctx, quote.text, { centerX: 600, top: 188, w: 820, h: 740 },
      opts.font, '#f7e2b3', rnd, { maxCols: 5, targetRows: 7, maxStep: 170, maxPx: 150 }
    );

    const attr = '—— ' + quote.author + (quote.source ? ' · ' + quote.source : '');
    const attrPx = fitFont(ctx, attr, 620, 28, SONG, '500');
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(249,229,187,.9)';
    ctx.font = '500 ' + attrPx + 'px ' + SONG;
    ctx.fillText(attr, 600, 986);
    ctx.font = '400 20px ' + SONG;
    ctx.fillStyle = 'rgba(249,229,187,.62)';
    ctx.fillText('八闽家风录 · 翰墨斋 · ' + (dateStr || ''), 600, 1054);
    ctx.font = '400 17px ' + SONG;
    ctx.fillStyle = 'rgba(249,229,187,.48)';
    ctx.fillText('原文有出处 · 原创书法排版', 600, 1102);
    drawSeal(ctx, 952, 932, 86, sealText || '家风', { filled: true, color: '#f1d49a', textColor: '#982b22' });
    return true;
  }

  /**
   * 家风签：根据签文生成一张可保存、分享的书法作品。
   * @param {HTMLCanvasElement} canvas
   * @param {object} quote { text, author, source, signNo, figureId, … }
   * @param {{font?: string, style?: string}} opts font: kai|xing|li；style: scroll|banner|red
   * @param {string} dateStr
   */
  function renderCalligraphy(canvas, quote, opts, dateStr) {
    const o = opts || {};
    const figures = (window.BAMIN_DATA && window.BAMIN_DATA.figures) || [];
    const fig = figures.find((f) => f.id === quote.figureId);
    const sealText = quote.sealText || (fig && fig.sealText) || '家风';
    if (o.style === 'banner') return drawCalliBanner(canvas, quote, o, dateStr, sealText);
    if (o.style === 'red') return drawCalliRed(canvas, quote, o, dateStr, sealText);
    return drawCalliScroll(canvas, quote, o, dateStr, sealText);
  }

  /**
   * 开场“巡堂小使”形象的 2D 预览：性别、发长、眼镜与 3D 小使保持一致。
   */
  function renderAvatarPreview(canvas, avatar) {
    const a = avatar || {};
    const D = window.BAMIN_DATA || {};
    const styles = D.avatarStyles || {};
    const era = a.era === 'modern' ? 'modern' : 'ancient';
    const outfits = (styles.outfits && styles.outfits[era]) || [];
    const style = outfits.find((o) => o.id === a.outfit) || outfits[0] || {};
    const girl = a.gender !== 'boy';
    const long = a.hair !== 'short';
    const glasses = era === 'modern' && !!a.glasses;
    const W = 360, H = 400;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rnd = rng(girl ? 811 : 833);
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f7eedb');
    bg.addColorStop(1, '#e7d3b0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,236,.24)' : 'rgba(95,61,33,.04)';
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 3, 1);
    }
    ctx.strokeStyle = 'rgba(110,77,46,.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.strokeStyle = 'rgba(110,77,46,.14)';
    ctx.strokeRect(15, 15, W - 30, H - 30);
    drawCloud(ctx, 72, 88, 54, '#b69664', 0.26, false);
    drawCloud(ctx, 292, 164, 38, '#b69664', 0.2, true);
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(213, 182, 122, .2)';
    ctx.beginPath();
    ctx.arc(180, 180, 134, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(103,71,44,.64)';
    ctx.font = '500 17px ' + SONG;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('巡 堂 小 使 · ' + (era === 'modern' ? '现代' : '古装'), 28, 34);

    const robe = style.robe || (era === 'modern' ? '#395d78' : '#ad3b30');
    const robeDark = style.robeDark || (era === 'modern' ? '#284357' : '#7e2a23');
    const trim = style.trim || '#efd8af';
    const accent = style.accent || '#d5ae68';
    const hair = '#211916';
    const skin = '#f2c39d';

    // 后发、肩与长衫 / 现代上衣
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(180, long ? 192 : 164, long ? 91 : 88, long ? 98 : 85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = robeDark;
    ctx.beginPath();
    ctx.moveTo(43, 400);
    ctx.quadraticCurveTo(52, 306, 122, 266);
    ctx.lineTo(238, 266);
    ctx.quadraticCurveTo(308, 306, 317, 400);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = robe;
    ctx.beginPath();
    ctx.moveTo(62, 400);
    ctx.quadraticCurveTo(73, 316, 137, 280);
    ctx.lineTo(223, 280);
    ctx.quadraticCurveTo(287, 316, 298, 400);
    ctx.closePath();
    ctx.fill();
    if (era === 'modern') {
      // 现代衬衫 / 开衫：一点白领口、门襟与小扣子。
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.moveTo(150, 268);
      ctx.lineTo(180, 302);
      ctx.lineTo(210, 268);
      ctx.lineTo(195, 262);
      ctx.lineTo(180, 280);
      ctx.lineTo(165, 262);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(51,35,27,.25)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(180, 301);
      ctx.lineTo(180, 392);
      ctx.stroke();
      ctx.fillStyle = accent;
      [321, 348, 374].forEach((y) => { ctx.beginPath(); ctx.arc(180, y, 4.5, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = 'rgba(255,250,232,.5)';
      ctx.fillRect(159, 286, 5, 68);
    } else {
      // 古装交领与腰带
      ctx.fillStyle = trim;
      ctx.beginPath();
      ctx.moveTo(148, 268);
      ctx.lineTo(180, 326);
      ctx.lineTo(212, 268);
      ctx.lineTo(196, 262);
      ctx.lineTo(180, 294);
      ctx.lineTo(164, 262);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(78, 358);
      ctx.quadraticCurveTo(180, 380, 282, 358);
      ctx.stroke();
    }
    // 脖子与耳朵
    ctx.fillStyle = skin;
    roundRect(ctx, 153, 232, 54, 62, 16);
    ctx.fill();
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.ellipse(180 + s * 73, 176, 15, 21, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // 脸
    const faceG = ctx.createRadialGradient(160, 150, 12, 180, 175, 92);
    faceG.addColorStop(0, '#f9d1ad');
    faceG.addColorStop(1, skin);
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.ellipse(180, 177, 76, 70, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,38,22,.72)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // 刘海
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(102, 158);
    ctx.quadraticCurveTo(110, 86, 180, 84);
    ctx.quadraticCurveTo(250, 86, 258, 158);
    ctx.quadraticCurveTo(233, 110, 180, 112);
    ctx.quadraticCurveTo(127, 110, 102, 158);
    ctx.closePath();
    ctx.fill();
    // 两侧鬓发
    [-1, 1].forEach((s) => {
      const bx = 180 + s * 68;
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(bx, 176, 16, long ? 49 : 30, s * -0.12, 0, Math.PI * 2);
      ctx.fill();
    });
    // 发髻 / 发簪 / 发带（古装才有发簪与发带；现代长发只束一个丸子头）
    if (long) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.arc(180, 76, 33, 0, Math.PI * 2);
      ctx.fill();
      if (era === 'ancient') {
        ctx.strokeStyle = '#b83b2e';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.ellipse(180, 103, 23, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (girl) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(136, 78);
          ctx.lineTo(230, 70);
          ctx.stroke();
          [136, 230].forEach((x, i) => {
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.arc(x, 78 - i * 8, 6, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.fillStyle = '#b8382c';
          [-1, 1].forEach((s) => {
            ctx.save();
            ctx.translate(180 + s * 23, 104);
            ctx.rotate(s * 0.34);
            ctx.fillRect(-7, 0, 14, 64);
            ctx.restore();
          });
        }
      } else {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.ellipse(180, 103, 22, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // 眼睛、眉毛、腮红与笑容
    [-1, 1].forEach((s) => {
      const ex = 180 + s * 33;
      ctx.fillStyle = '#221713';
      ctx.beginPath();
      ctx.ellipse(ex, 178, 9.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(ex + 3, 172, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b1c17';
      ctx.lineWidth = girl ? 3.2 : 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 15, 151);
      ctx.quadraticCurveTo(ex, 144, ex + 15, 151);
      ctx.stroke();
      if (girl) {
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ex + s * 10, 170);
        ctx.lineTo(ex + s * 16, 166);
        ctx.moveTo(ex + s * 11, 180);
        ctx.lineTo(ex + s * 17, 179);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(180 + s * 49, 202, 1, 180 + s * 49, 202, 19);
      g.addColorStop(0, girl ? 'rgba(225,112,94,.42)' : 'rgba(213,157,119,.2)');
      g.addColorStop(1, 'rgba(225,112,94,0)');
      ctx.fillStyle = g;
      ctx.fillRect(180 + s * 49 - 20, 183, 40, 38);
    });
    ctx.strokeStyle = girl ? '#9b4438' : '#6f372a';
    ctx.lineWidth = girl ? 4.4 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(164, 212);
    ctx.quadraticCurveTo(180, 230, 196, 212);
    ctx.stroke();
    // 眼镜只属于现代装扮
    if (glasses) {
      ctx.strokeStyle = '#3b271a';
      ctx.lineWidth = 5;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.arc(180 + s * 33, 178, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(180 + s * 60, 176);
        ctx.lineTo(180 + s * 76, 170);
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(207, 176);
      ctx.quadraticCurveTo(180, 166, 153, 176);
      ctx.stroke();
    }
    // 小印与装扮名
    drawSeal(ctx, 290, 332, 44, '小使', { filled: true, color: '#9e2d23' });
    ctx.fillStyle = 'rgba(83,55,35,.58)';
    ctx.font = '500 16px ' + SONG;
    ctx.textAlign = 'left';
    ctx.fillText((style.name || (era === 'modern' ? '现代装扮' : '古装')), 28, 381);
    return canvas;
  }

  /**
   * 将 3D 合影截图装进纪念相纸。
   * @param {HTMLCanvasElement} canvas 输出画布（1200×1600）
   * @param {string} dataURL WebGL 合影截图
   * @param {object} figure 人物数据
   * @param {string} dateStr 日期
   * @param {string} roomName 坊名
   * @param {string} roomPlace 地域
   * @returns {Promise<HTMLCanvasElement>}
   */
  function composeSelfie(canvas, dataURL, figure, dateStr, roomName, roomPlace) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onerror = () => reject(new Error('selfie image load failed'));
      img.onload = () => {
        const W = 1200, H = 1600;
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const rnd = rng(881 + figure.volume * 31);
        const CN = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

        // 宣纸底与纸纹
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#f3e8d3');
        bg.addColorStop(0.5, '#eadbc0');
        bg.addColorStop(1, '#e1ceaa');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 2300; i++) {
          ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,248,232,.24)' : 'rgba(93,60,35,.045)';
          ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd() * 4, 1);
        }
        // 远山淡影
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, 1480);
        for (let x = 0; x <= W; x += 20) {
          const y = 1480 - 95 * (0.45 + 0.55 * Math.sin(x * 0.006 + 1.2)) * (0.6 + 0.4 * Math.sin(x * 0.017 + 0.7));
          ctx.lineTo(x, y);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fillStyle = 'rgba(52,79,67,.07)';
        ctx.fill();
        ctx.restore();

        // 双线边框
        ctx.strokeStyle = '#7d3025';
        ctx.lineWidth = 5;
        ctx.strokeRect(32, 32, W - 64, H - 64);
        ctx.strokeStyle = 'rgba(95,56,36,.7)';
        ctx.lineWidth = 2;
        ctx.strokeRect(46, 46, W - 92, H - 92);

        // 顶部题签
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#7e3026';
        ctx.font = '600 24px ' + SONG;
        ctx.fillText('八 闽 家 风 录   ·   与 先 贤 合 影', W / 2, 62);

        // 3D 合影画面
        const px = 126, py = 88, pw = 948, ph = 1264;
        ctx.save();
        roundRect(ctx, px, py, pw, ph, 20);
        ctx.clip();
        const scale = Math.max(pw / img.width, ph / img.height);
        const dw = img.width * scale, dh = img.height * scale;
        ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
        // 相片边缘轻压暗
        const vg = ctx.createLinearGradient(0, py + ph - 220, 0, py + ph);
        vg.addColorStop(0, 'rgba(8,10,8,0)');
        vg.addColorStop(1, 'rgba(8,10,8,.34)');
        ctx.fillStyle = vg;
        ctx.fillRect(px, py + ph - 220, pw, 220);
        ctx.restore();
        ctx.strokeStyle = 'rgba(246,222,178,.72)';
        ctx.lineWidth = 4;
        roundRect(ctx, px, py, pw, ph, 20);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(70,43,26,.48)';
        ctx.lineWidth = 2;
        roundRect(ctx, px - 8, py - 8, pw + 16, ph + 16, 25);
        ctx.stroke();

        // 相片下方题字
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#2e1d14';
        ctx.font = '700 56px ' + KAI;
        ctx.fillText('与' + figure.name + '合影', 126, 1390);
        ctx.fillStyle = '#654a36';
        let meta = '卷' + CN[figure.volume] + ' · ' + figure.theme + '　｜　' + roomName + ' · ' + roomPlace;
        fitFont(ctx, meta, 794, 25, SONG, '500');
        ctx.fillText(meta, 128, 1438);
        ctx.fillStyle = '#856b53';
        ctx.font = '500 25px ' + KAI;
        ctx.fillText('把先贤的故事，带进今天的生活。', 128, 1478);

        // 右侧题印、日期
        drawSeal(ctx, 1004, 1358, 76, figure.theme.length > 4 ? figure.theme.slice(0, 4) : figure.theme, { filled: true, color: '#9e2d22' });
        ctx.textAlign = 'right';
        ctx.fillStyle = '#846a53';
        ctx.font = '400 19px ' + SONG;
        ctx.fillText(dateStr || '', 1080, 1462);

        // 页脚
        ctx.strokeStyle = 'rgba(103,72,46,.26)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(126, 1512);
        ctx.lineTo(1074, 1512);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(83,55,37,.68)';
        ctx.font = '400 18px ' + SONG;
        ctx.fillText('家风，是一封写在日常里的长信。', 126, 1536);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(83,55,37,.55)';
        ctx.font = '400 16px ' + SONG;
        ctx.fillText('原创风格化画像 · 非历史肖像', 1074, 1536);
        resolve(canvas);
      };
      img.src = dataURL;
    });
  }

  window.PortraitArt = {
    renderPortrait,
    renderPortraitThumb,
    renderPlayerFace,
    drawSeal,
    drawCertificate,
    composeSelfie,
    renderCalligraphy,
    renderAvatarPreview,
    rgba,
    lighten,
    darken,
    KAI,
    SONG
  };
})();
