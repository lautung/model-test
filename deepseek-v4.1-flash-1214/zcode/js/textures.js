/* ==========================================================================
   程序化贴图与材质 — 全部由 Canvas 绘制，无任何外部图片资源
   ========================================================================== */
(function () {
  'use strict';
  const MG = (window.MarioGame = window.MarioGame || {});

  /* 可复现随机数 */
  MG.rng = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  function canvasTexture(w, h, draw, opts) {
    opts = opts || {};
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    return t;
  }

  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  const T = {};
  const MATS = {};
  let ready = false;

  function buildTextures() {
    /* ---------- 草地顶面 ---------- */
    T.grassTop = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(101);
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#5fd05c'); grd.addColorStop(0.5, '#4dbf4f'); grd.addColorStop(1, '#43ad4a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) {
        const x = R() * w, y = R() * h, rx = 10 + R() * 34, ry = 6 + R() * 18;
        g.fillStyle = R() > 0.5 ? 'rgba(126, 232, 112, 0.22)' : 'rgba(38, 142, 68, 0.22)';
        g.beginPath(); g.ellipse(x, y, rx, ry, R() * 3.14, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 46; i++) {
        const x = R() * w, y = R() * h, len = 7 + R() * 10, lean = (R() - 0.5) * 7;
        g.strokeStyle = R() > 0.45 ? 'rgba(158, 244, 132, 0.75)' : 'rgba(32, 128, 58, 0.6)';
        g.lineWidth = 2.2; g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.4, y - len * 0.6, x + lean, y - len); g.stroke();
        g.beginPath(); g.moveTo(x + 4, y); g.quadraticCurveTo(x + 5 + lean * 0.3, y - len * 0.5, x + 8 + lean, y - len * 0.8); g.stroke();
      }
      const flowerCols = ['#fff6d8', '#ffe45c', '#ffd0e2', '#fff'];
      for (let i = 0; i < 9; i++) {
        const x = 16 + R() * (w - 32), y = 16 + R() * (h - 32);
        g.fillStyle = flowerCols[i % flowerCols.length];
        for (let k = 0; k < 5; k++) {
          const a = k / 5 * Math.PI * 2;
          g.beginPath(); g.arc(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.7, 0, Math.PI * 2); g.fill();
        }
        g.fillStyle = '#ffb416'; g.beginPath(); g.arc(x, y, 2.2, 0, Math.PI * 2); g.fill();
      }
    }, { clamp: false });

    /* ---------- 草地侧边（盖层） ---------- */
    T.grassCapSide = canvasTexture(256, 128, (g, w, h) => {
      const R = MG.rng(202);
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#63d45f'); grd.addColorStop(0.55, '#48b74b'); grd.addColorStop(1, '#2f913c');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = R() > 0.5 ? 'rgba(150, 240, 130, 0.25)' : 'rgba(26, 112, 48, 0.24)';
        g.beginPath(); g.ellipse(R() * w, R() * h * 0.8, 8 + R() * 14, 3 + R() * 5, 0, 0, Math.PI * 2); g.fill();
      }
      // 下沿垂草
      g.fillStyle = '#2f913c';
      g.fillRect(0, h - 15, w, 15);
      for (let x = 0; x < w; x += 16) {
        const drop = 10 + R() * 15;
        g.beginPath();
        g.moveTo(x, h - 16);
        g.quadraticCurveTo(x + 5, h - 16 + drop * 0.6, x + 9, h - 16 + drop);
        g.quadraticCurveTo(x + 13, h - 16 + drop * 0.5, x + 16, h - 16);
        g.closePath(); g.fill();
      }
    });

    /* ---------- 泥土地面侧面 ---------- */
    T.dirtSide = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(303);
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#a9673a'); grd.addColorStop(1, '#7e4727');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 5; row++) {
        const y = 30 + row * 48 + (R() - 0.5) * 8;
        g.strokeStyle = 'rgba(70, 36, 16, 0.22)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, y);
        for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.05 + row) * 5);
        g.stroke();
      }
      for (let i = 0; i < 85; i++) {
        const x = R() * w, y = R() * h, rx = 5 + R() * 15, ry = 3 + R() * 8;
        g.fillStyle = R() > 0.5 ? 'rgba(64, 33, 15, 0.28)' : 'rgba(206, 138, 82, 0.32)';
        g.beginPath(); g.ellipse(x, y, rx, ry, R() * 3, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 14; i++) {
        const x = R() * w, y = R() * h, r = 4 + R() * 7;
        g.fillStyle = '#b99878'; g.beginPath(); g.ellipse(x, y, r, r * 0.78, R() * 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(60, 34, 18, 0.35)'; g.beginPath(); g.ellipse(x + r * 0.25, y + r * 0.3, r * 0.62, r * 0.42, 0, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 沙地顶面 ---------- */
    T.sandTop = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(404);
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#f6dc98'); grd.addColorStop(0.55, '#ecc97c'); grd.addColorStop(1, '#ddb262');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9; i++) {
        const y0 = 16 + i * 28;
        g.strokeStyle = i % 2 ? 'rgba(190, 134, 62, 0.42)' : 'rgba(255, 244, 200, 0.55)';
        g.lineWidth = 4; g.beginPath(); g.moveTo(0, y0);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.04 + i * 1.3) * 7);
        g.stroke();
      }
      for (let i = 0; i < 120; i++) {
        g.fillStyle = R() > 0.5 ? 'rgba(163, 108, 46, 0.28)' : 'rgba(255, 246, 208, 0.45)';
        g.beginPath(); g.arc(R() * w, R() * h, 1 + R() * 2.4, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 砂岩侧面 ---------- */
    T.sandSide = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(505);
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#e1a45c'); grd.addColorStop(0.5, '#d28f4a'); grd.addColorStop(1, '#b8753a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      for (let row = 0; row < 5; row++) {
        const y = row * 52;
        g.fillStyle = row % 2 ? 'rgba(255, 214, 148, 0.22)' : 'rgba(120, 66, 26, 0.18)';
        g.fillRect(0, y, w, 24);
        g.strokeStyle = 'rgba(104, 56, 22, 0.35)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, y + 1);
        for (let x = 0; x <= w; x += 16) g.lineTo(x, y + 1 + Math.sin(x * 0.07 + row * 2) * 3);
        g.stroke();
        for (let c = 0; c < 2; c++) {
          const x = 40 + c * 128 + (row % 2) * 48 + (R() - 0.5) * 24;
          g.strokeStyle = 'rgba(105, 58, 24, 0.3)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x % w, y + 6); g.lineTo(x % w, y + 46); g.stroke();
        }
      }
      for (let i = 0; i < 45; i++) {
        g.fillStyle = R() > 0.5 ? 'rgba(255, 224, 164, 0.28)' : 'rgba(112, 62, 24, 0.22)';
        g.beginPath(); g.ellipse(R() * w, R() * h, 5 + R() * 12, 2 + R() * 5, 0, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 石材顶面 ---------- */
    T.stoneTop = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(606);
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#bcc6da'); grd.addColorStop(1, '#98a4be');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // 2x2 石板
      g.strokeStyle = 'rgba(64, 76, 104, 0.45)'; g.lineWidth = 6;
      g.strokeRect(3, 3, w - 6, h - 6);
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.strokeStyle = 'rgba(255, 255, 255, 0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(8, h / 2 + 8); g.lineTo(w / 2 - 8, h / 2 + 8); g.moveTo(w / 2 + 8, 8); g.lineTo(w - 8, 8); g.stroke();
      for (let i = 0; i < 60; i++) {
        g.fillStyle = R() > 0.5 ? 'rgba(255, 255, 255, 0.14)' : 'rgba(48, 60, 88, 0.14)';
        g.beginPath(); g.ellipse(R() * w, R() * h, 4 + R() * 13, 2 + R() * 6, R() * 3, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 石材侧面（砖石） ---------- */
    T.stoneSide = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(707);
      g.fillStyle = '#5d6b88'; g.fillRect(0, 0, w, h);
      const rows = 4, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 56;
        for (let c = -1; c < 4; c++) {
          const x = c * 112 + offset + 3, y = r * bh + 3, bw = 106, bhh = bh - 6;
          const tone = 142 + Math.floor(R() * 28);
          const grd = g.createLinearGradient(0, y, 0, y + bhh);
          grd.addColorStop(0, `rgb(${tone + 26}, ${tone + 34}, ${tone + 52})`);
          grd.addColorStop(1, `rgb(${tone - 8}, ${tone + 2}, ${tone + 24})`);
          g.fillStyle = grd; rr(g, x, y, bw, bhh, 7); g.fill();
          g.strokeStyle = 'rgba(30, 40, 64, 0.4)'; g.lineWidth = 3; rr(g, x, y, bw, bhh, 7); g.stroke();
          g.fillStyle = 'rgba(255, 255, 255, 0.22)'; rr(g, x + 7, y + 6, bw - 14, 8, 4); g.fill();
          if (R() > 0.55) {
            g.strokeStyle = 'rgba(42, 54, 84, 0.35)'; g.lineWidth = 2.5;
            g.beginPath(); g.moveTo(x + 20 + R() * 40, y + 12); g.lineTo(x + 36 + R() * 40, y + bhh - 10); g.stroke();
          }
        }
      }
    });

    /* ---------- 城堡顶面 ---------- */
    T.castleTop = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(808);
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#3e3a87'); grd.addColorStop(1, '#28245f');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(16, 13, 52, 0.7)'; g.lineWidth = 5;
      g.strokeRect(2, 2, w - 4, h - 4);
      g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.strokeStyle = 'rgba(150, 132, 255, 0.4)'; g.lineWidth = 2.5;
      g.strokeRect(12, 12, w / 2 - 24, h / 2 - 24);
      g.strokeRect(w / 2 + 12, 12, w / 2 - 24, h / 2 - 24);
      g.strokeRect(12, h / 2 + 12, w / 2 - 24, h / 2 - 24);
      g.strokeRect(w / 2 + 12, h / 2 + 12, w / 2 - 24, h / 2 - 24);
      // 中央与四角星纹
      const stars = [[64, 64], [192, 64], [64, 192], [192, 192], [128, 128]];
      stars.forEach(([cx, cy], idx) => {
        g.save(); g.translate(cx, cy);
        if (idx === 4) g.scale(1.35, 1.35);
        g.fillStyle = idx === 4 ? 'rgba(110, 224, 255, 0.75)' : 'rgba(255, 212, 92, 0.6)';
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4 - Math.PI / 2, rad = i % 2 === 0 ? 12 : 4.6;
          g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        g.closePath(); g.fill(); g.restore();
      });
      for (let i = 0; i < 50; i++) {
        g.fillStyle = R() > 0.5 ? 'rgba(130, 112, 255, 0.15)' : 'rgba(8, 6, 36, 0.22)';
        g.beginPath(); g.arc(R() * w, R() * h, 1 + R() * 2.2, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 城堡侧面 ---------- */
    T.castleSide = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(909);
      g.fillStyle = '#17133f'; g.fillRect(0, 0, w, h);
      const rows = 4, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 60;
        for (let c = -1; c < 3; c++) {
          const x = c * 124 + offset + 3, y = r * bh + 3, bw = 118, bhh = bh - 6;
          const base = 48 + Math.floor(R() * 20);
          const grd = g.createLinearGradient(0, y, 0, y + bhh);
          grd.addColorStop(0, `rgb(${base + 28}, ${base + 14}, ${base + 76})`);
          grd.addColorStop(1, `rgb(${base - 6}, ${base - 14}, ${base + 36})`);
          g.fillStyle = grd; rr(g, x, y, bw, bhh, 6); g.fill();
          g.strokeStyle = 'rgba(10, 8, 34, 0.8)'; g.lineWidth = 3; rr(g, x, y, bw, bhh, 6); g.stroke();
          g.fillStyle = 'rgba(168, 148, 255, 0.22)'; rr(g, x + 8, y + 6, bw - 16, 7, 3); g.fill();
          if (R() > 0.72) {
            g.strokeStyle = 'rgba(106, 232, 255, 0.55)'; g.lineWidth = 2.2; g.shadowColor = '#6ae8ff'; g.shadowBlur = 6;
            g.beginPath(); g.moveTo(x + 16 + R() * 50, y + 10); g.lineTo(x + 34 + R() * 46, y + 30); g.lineTo(x + 28 + R() * 56, y + 48); g.stroke();
            g.shadowBlur = 0;
          }
        }
      }
    });

    /* ---------- 经典砖块（平台用） ---------- */
    T.brick = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(1010);
      g.fillStyle = '#f3dfc1'; g.fillRect(0, 0, w, h);
      const rows = 4, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 64;
        for (let c = -1; c < 3; c++) {
          const x = c * 132 + offset + 4, y = r * bh + 4, bw = 124, bhh = bh - 8;
          const tone = R();
          const grd = g.createLinearGradient(0, y, 0, y + bhh);
          grd.addColorStop(0, tone > 0.5 ? '#d8682c' : '#cb5b24');
          grd.addColorStop(0.5, '#b84a1d');
          grd.addColorStop(1, '#983715');
          g.fillStyle = grd; rr(g, x, y, bw, bhh, 5); g.fill();
          g.fillStyle = 'rgba(255, 206, 142, 0.4)'; rr(g, x + 6, y + 5, bw - 12, 7, 3); g.fill();
          g.fillStyle = 'rgba(82, 24, 6, 0.35)'; rr(g, x + 6, y + bhh - 10, bw - 12, 6, 3); g.fill();
        }
      }
    });

    /* ---------- 木板 ---------- */
    T.wood = canvasTexture(256, 256, (g, w, h) => {
      const R = MG.rng(1111);
      g.fillStyle = '#7d4a22'; g.fillRect(0, 0, w, h);
      const planks = 4, ph = h / planks;
      for (let p = 0; p < planks; p++) {
        const y = p * ph + 3;
        const grd = g.createLinearGradient(0, y, 0, y + ph - 6);
        grd.addColorStop(0, '#e7a252'); grd.addColorStop(0.5, '#d58a3c'); grd.addColorStop(1, '#bd722c');
        g.fillStyle = grd; rr(g, 4, y, w - 8, ph - 6, 5); g.fill();
        for (let k = 0; k < 4; k++) {
          g.strokeStyle = 'rgba(120, 62, 20, 0.32)'; g.lineWidth = 2;
          g.beginPath();
          const yy = y + 10 + k * 12 + R() * 4;
          g.moveTo(10, yy); g.bezierCurveTo(70, yy + (R() - 0.5) * 8, 150, yy - (R() - 0.5) * 8, w - 12, yy + (R() - 0.5) * 4);
          g.stroke();
        }
        g.fillStyle = '#5b3418';
        g.beginPath(); g.arc(17, y + (ph - 6) / 2, 3.6, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(w - 17, y + (ph - 6) / 2, 3.6, 0, Math.PI * 2); g.fill();
      }
    });

    /* ---------- 金属移动平台 ---------- */
    T.metalTop = canvasTexture(256, 256, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, h);
      grd.addColorStop(0, '#6e8fbd'); grd.addColorStop(0.55, '#4a6b9b'); grd.addColorStop(1, '#34517e');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(14, 26, 52, 0.55)'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
      g.strokeStyle = 'rgba(180, 214, 255, 0.45)'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28);
      // 黄色导向箭头（+X 朝上）
      g.fillStyle = '#ffd234';
      for (let k = 0; k < 2; k++) {
        const y = 134 + k * 46;
        g.beginPath();
        g.moveTo(w / 2, y - 24); g.lineTo(w / 2 + 34, y + 6); g.lineTo(w / 2 + 16, y + 6);
        g.lineTo(w / 2 + 16, y + 18); g.lineTo(w / 2 - 16, y + 18); g.lineTo(w / 2 - 16, y + 6);
        g.lineTo(w / 2 - 34, y + 6); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(20, 34, 64, 0.55)';
      [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]].forEach(([x, y]) => {
        g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(210, 232, 255, 0.55)'; g.beginPath(); g.arc(x - 2, y - 2, 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(20, 34, 64, 0.55)';
      });
    });

    T.metalSide = canvasTexture(128, 128, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#5b7dae'); grd.addColorStop(0.5, '#3d5a88'); grd.addColorStop(1, '#293f66');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(12, 22, 44, 0.5)'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
      g.fillStyle = '#ffd234'; g.fillRect(0, h * 0.42, w, 12);
      g.fillStyle = 'rgba(18, 30, 58, 0.6)';
      for (let x = 16; x < w; x += 32) { g.beginPath(); g.arc(x, h / 2, 4, 0, Math.PI * 2); g.fill(); }
    });

    /* ---------- 问号砖块 ---------- */
    T.question = canvasTexture(256, 256, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#ffd94e'); grd.addColorStop(0.5, '#ffbf22'); grd.addColorStop(1, '#ee9407');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      // 外框斜面
      g.fillStyle = 'rgba(255, 246, 186, 0.75)'; g.fillRect(0, 0, w, 10); g.fillRect(0, 0, 10, h);
      g.fillStyle = 'rgba(132, 68, 0, 0.55)'; g.fillRect(0, h - 12, w, 12); g.fillRect(w - 12, 0, 12, h);
      g.strokeStyle = 'rgba(126, 62, 0, 0.55)'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40);
      g.strokeStyle = 'rgba(255, 240, 160, 0.6)'; g.lineWidth = 3; g.strokeRect(28, 28, w - 56, h - 56);
      // 铆钉
      [[42, 42], [w - 42, 42], [42, h - 42], [w - 42, h - 42]].forEach(([x, y]) => {
        g.fillStyle = '#8a4a00'; g.beginPath(); g.arc(x, y, 8.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffeaa0'; g.beginPath(); g.arc(x - 2.5, y - 2.5, 3.5, 0, Math.PI * 2); g.fill();
      });
      // 问号
      g.font = '900 172px "Arial Black", Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(112, 52, 0, 0.9)'; g.lineWidth = 26;
      g.strokeText('?', w / 2, h / 2 + 8);
      g.fillStyle = '#fffdf2';
      g.fillText('?', w / 2, h / 2 + 8);
      g.fillStyle = 'rgba(255, 255, 255, 0.38)'; rr(g, 38, 30, 68, 16, 8); g.fill();
    }, { clamp: true });

    T.questionUsed = canvasTexture(256, 256, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#c99658'); grd.addColorStop(0.5, '#ad7a3e'); grd.addColorStop(1, '#8a5a28');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255, 234, 190, 0.42)'; g.fillRect(0, 0, w, 10); g.fillRect(0, 0, 10, h);
      g.fillStyle = 'rgba(62, 34, 8, 0.5)'; g.fillRect(0, h - 12, w, 12); g.fillRect(w - 12, 0, 12, h);
      g.strokeStyle = 'rgba(70, 38, 10, 0.5)'; g.lineWidth = 8; g.strokeRect(20, 20, w - 40, h - 40);
      [[44, 44], [w - 44, 44], [44, h - 44], [w - 44, h - 44]].forEach(([x, y]) => {
        g.fillStyle = '#5f3714'; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#e2b477'; g.beginPath(); g.arc(x - 2.5, y - 2.5, 3.4, 0, Math.PI * 2); g.fill();
      });
      g.fillStyle = 'rgba(70, 38, 10, 0.32)'; rr(g, 74, 100, 108, 56, 14); g.fill();
    }, { clamp: true });

    /* ---------- 可击碎砖块 ---------- */
    T.brickBlock = canvasTexture(256, 256, (g, w, h) => {
      g.fillStyle = '#f1d7b4'; g.fillRect(0, 0, w, h);
      const rows = 4, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * 60;
        for (let c = -1; c < 3; c++) {
          const x = c * 126 + off + 5, y = r * bh + 5, bw = 116, bhh = bh - 10;
          const grd = g.createLinearGradient(0, y, 0, y + bhh);
          grd.addColorStop(0, '#d46a2e'); grd.addColorStop(0.55, '#b74b1f'); grd.addColorStop(1, '#943615');
          g.fillStyle = grd; rr(g, x, y, bw, bhh, 4); g.fill();
          g.fillStyle = 'rgba(255, 210, 150, 0.4)'; rr(g, x + 5, y + 5, bw - 10, 6, 3); g.fill();
        }
      }
      g.strokeStyle = 'rgba(92, 46, 18, 0.6)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
      g.strokeStyle = 'rgba(255, 234, 200, 0.5)'; g.lineWidth = 3; g.strokeRect(14, 14, w - 28, h - 28);
    }, { clamp: true });

    /* ---------- 帽子徽章 ---------- */
    T.emblem = canvasTexture(128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#fffdf5'; g.beginPath(); g.arc(w / 2, h / 2, 56, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#d8d2c0'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, 53, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#e52521';
      g.font = '900 78px "Arial Black", Arial, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('M', w / 2, h / 2 + 6);
    }, { clamp: true });

    /* ---------- 终点旗面 ---------- */
    T.flag = canvasTexture(256, 160, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, w, 0);
      grd.addColorStop(0, '#ff5a3c'); grd.addColorStop(1, '#d91f1b');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffd234';
      g.beginPath(); g.moveTo(w * 0.56, h * 0.16); g.lineTo(w * 0.64, h * 0.4); g.lineTo(w * 0.9, h * 0.42); g.lineTo(w * 0.69, h * 0.58);
      g.lineTo(w * 0.77, h * 0.84); g.lineTo(w * 0.56, h * 0.68); g.lineTo(w * 0.35, h * 0.84); g.lineTo(w * 0.43, h * 0.58);
      g.lineTo(w * 0.22, h * 0.42); g.lineTo(w * 0.48, h * 0.4); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.22)'; g.fillRect(0, 0, w, 8); g.fillRect(0, h - 8, w, 8);
    }, { clamp: true });

    /* ---------- 路牌 ---------- */
    T.signArrow = canvasTexture(256, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      rr(g, 6, 8, w - 12, h - 16, 18); g.fillStyle = '#f7e0b5'; g.fill();
      g.strokeStyle = '#6e441f'; g.lineWidth = 10; rr(g, 6, 8, w - 12, h - 16, 18); g.stroke();
      g.fillStyle = '#5a3515'; g.font = '900 64px "Arial Black", "Microsoft YaHei", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('GO! →', w / 2, h / 2 + 4);
    }, { clamp: true });
  }

  function buildMaterials() {
    const std = (map, extra) => new THREE.MeshStandardMaterial(Object.assign({ map: map, roughness: 0.9, metalness: 0.0 }, extra || {}));

    MATS.grassTop = std(T.grassTop, { roughness: 0.95 });
    MATS.grassSide = std(T.grassCapSide, { roughness: 0.95 });
    MATS.dirt = std(T.dirtSide);
    MATS.sandTop = std(T.sandTop, { roughness: 0.95 });
    MATS.sandSide = std(T.sandSide);
    MATS.sandstone = std(T.sandSide);
    MATS.stoneTop = std(T.stoneTop, { roughness: 0.82 });
    MATS.stoneSide = std(T.stoneSide, { roughness: 0.86 });
    MATS.castleTop = std(T.castleTop, { roughness: 0.7, metalness: 0.12 });
    MATS.castleSide = std(T.castleSide, { roughness: 0.72, metalness: 0.1 });
    MATS.brickTop = std(T.brick);
    MATS.brickSide = std(T.brick);
    MATS.wood = std(T.wood, { roughness: 0.82 });
    MATS.metalTop = std(T.metalTop, { roughness: 0.38, metalness: 0.45 });
    MATS.metalSide = std(T.metalSide, { roughness: 0.4, metalness: 0.45 });
    MATS.question = std(T.question, {
      roughness: 0.35, metalness: 0.18, emissive: 0xffffff, emissiveMap: T.question, emissiveIntensity: 0.22
    });
    MATS.questionUsed = std(T.questionUsed, { roughness: 0.85 });
    MATS.brickBlock = std(T.brickBlock, { roughness: 0.85 });

    // 每种方块类型使用的上下左右材质
    MATS.kinds = {
      grass: { top: MATS.grassTop, side: MATS.dirt, capTop: MATS.grassTop, capSide: MATS.grassSide, tile: 2.6 },
      sand: { top: MATS.sandTop, side: MATS.sandSide, capTop: MATS.sandTop, capSide: MATS.sandSide, tile: 2.8 },
      stone: { top: MATS.stoneTop, side: MATS.stoneSide, tile: 2.8 },
      castle: { top: MATS.castleTop, side: MATS.castleSide, tile: 2.6 },
      brick: { top: MATS.brickTop, side: MATS.brickSide, tile: 2.2 },
      wood: { top: MATS.wood, side: MATS.wood, tile: 2.2 },
      metal: { top: MATS.metalTop, side: MATS.metalSide, tile: 2.6, clampTop: true }
    };
  }

  MG.Textures = {
    init: function () {
      if (ready) return;
      buildTextures();
      buildMaterials();
      ready = true;
    },
    tex: function (name) { return T[name]; },
    mats: MATS,
    /* 调整 BoxGeometry 各面的 UV，使贴图按世界尺寸平铺 */
    scaleBoxUV: function (geometry, w, h, d, tile) {
      const uv = geometry.attributes.uv;
      if (!uv) return geometry;
      const reps = [
        [d / tile, h / tile], // +x
        [d / tile, h / tile], // -x
        [w / tile, d / tile], // +y
        [w / tile, d / tile], // -y
        [w / tile, h / tile], // +z
        [w / tile, h / tile]  // -z
      ];
      for (let f = 0; f < 6; f++) {
        for (let i = 0; i < 4; i++) {
          const idx = f * 4 + i;
          uv.setXY(idx, uv.getX(idx) * reps[f][0], uv.getY(idx) * reps[f][1]);
        }
      }
      uv.needsUpdate = true;
      return geometry;
    },
    /* 创建一个带正确 UV 与材质数组的 Box 网格 */
    makeTexturedBox: function (kind, w, h, d, opts) {
      opts = opts || {};
      const K = MATS.kinds[kind] || MATS.kinds.stone;
      const geo = new THREE.BoxGeometry(w, h, d);
      MG.Textures.scaleBoxUV(geo, w, h, d, K.tile || 2.4);
      const topMat = opts.topMat || K.top;
      const sideMat = opts.sideMat || K.side;
      const mats = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
      const mesh = new THREE.Mesh(geo, mats);
      mesh.castShadow = opts.castShadow !== false;
      mesh.receiveShadow = opts.receiveShadow !== false;
      return mesh;
    },
    cloneTex: function (texture, rx, ry) {
      const t = texture.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      t.needsUpdate = true;
      return t;
    },
    simpleMaterial: function (color, opts) {
      return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.75, metalness: 0.02 }, opts || {}));
    }
  };
})();
