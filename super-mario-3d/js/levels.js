/* ==========================================================================
   关卡数据 — 3 个主题世界
   坐标约定：+X 为前进方向，Z 为左右，Y 向上；平台 y 表示"顶面高度"
   ========================================================================== */
(function () {
  'use strict';
  const MG = (window.MarioGame = window.MarioGame || {});

  /* ------------------------- 金币摆放辅助函数 ------------------------- */
  function alongX(x1, x2, z, y, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      out.push([x1 + (x2 - x1) * t, y, z]);
    }
    return out;
  }
  function alongZ(x, z1, z2, y, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      out.push([x, y, z1 + (z2 - z1) * t]);
    }
    return out;
  }
  function arcX(x1, x2, z, baseY, height, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      out.push([x1 + (x2 - x1) * t, baseY + Math.sin(t * Math.PI) * height, z]);
    }
    return out;
  }
  function ring(cx, cz, r, y, n, startAngle) {
    const out = [];
    const a0 = startAngle || 0;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      out.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
    }
    return out;
  }
  function coinList() {
    let arr = [];
    for (let i = 0; i < arguments.length; i++) arr = arr.concat(arguments[i]);
    return arr;
  }

  /* ==========================================================================
     世界 1-1：蘑菇原野
     ========================================================================== */
  const meadow = {
    id: 'meadow',
    world: '1-1',
    name: '蘑菇原野',
    en: 'MUSHROOM MEADOWS',
    tagline: '微风、青草与满满的金币，冒险从这里开始！',
    theme: 'meadow',
    icon: '🍄',
    difficulty: 1,
    diffLabel: '轻松',
    tags: ['草地', '入门', '金币收集'],
    parTime: 85,
    parPct: 0.72,
    introSub: '冲向终点旗杆！',
    start: { x: 2, y: 0, z: 0 },
    goal: { x: 92, y: 0.4, z: 0 },
    killY: -8.5,
    platforms: [
      { x: 8, z: 0, y: 0, w: 18, d: 10, h: 2.6, kind: 'grass' },
      { x: 27, z: 1.5, y: 0, w: 14, d: 10, h: 2.6, kind: 'grass' },
      { x: 31, z: -0.8, y: 1.1, w: 4.5, d: 4, h: 1.2, kind: 'brick' },
      { x: 47, z: -1.5, y: 0, w: 19, d: 10, h: 2.8, kind: 'grass' },
      { x: 52.5, z: 2.4, y: 1.3, w: 4.5, d: 4, h: 1.0, kind: 'stone' },
      {
        x: 62, z: -0.2, y: 0.2, w: 4.6, d: 4.8, h: 0.65, kind: 'metal',
        move: { axis: 'x', range: 2.0, speed: 0.9, phase: 0 }
      },
      { x: 74.5, z: 0, y: 0.4, w: 15, d: 10, h: 2.6, kind: 'grass' },
      { x: 90, z: 0, y: 0.4, w: 10, d: 10, h: 2.6, kind: 'grass' }
    ],
    blocks: [
      { x: 12, z: -1.6, y: 3.15, type: 'question', item: 'mushroom' },
      { x: 12, z: -0.45, y: 3.15, type: 'brick' },
      { x: 12, z: 0.7, y: 3.15, type: 'question', item: 'coin' },
      { x: 44, z: 1.2, y: 3.15, type: 'question', item: 'coin' },
      { x: 44, z: 0.05, y: 3.15, type: 'brick' },
      { x: 44, z: -1.1, y: 3.15, type: 'question', item: 'coin' },
      { x: 52.5, z: 2.4, y: 4.45, type: 'question', item: 'coin' },
      { x: 75, z: 1.5, y: 3.55, type: 'question', item: 'mushroom' },
      { x: 75, z: 0.35, y: 3.55, type: 'brick' },
      { x: 75, z: -0.8, y: 3.55, type: 'question', item: 'coin' }
    ],
    coins: coinList(
      alongX(4, 10, 0, 1.15, 6),
      arcX(16.2, 20.8, 0.6, 1.4, 1.7, 5),
      alongZ(25, -1, 5, 1.15, 5),
      alongX(29.1, 32.9, -0.8, 2.15, 4),
      arcX(34.4, 37.1, 0, 1.4, 1.5, 4),
      alongX(39, 43, -4.2, 1.15, 5),
      alongX(46, 49, 1.5, 1.15, 4),
      alongX(51.2, 53.8, 2.4, 2.45, 3),
      arcX(56.8, 59.2, -0.2, 1.3, 1.4, 4),
      alongZ(69.6, -3.5, 3.5, 1.55, 6),
      alongX(77, 80, -3.2, 1.55, 4),
      arcX(82.3, 84.7, 0, 1.75, 1.4, 4),
      alongZ(88, -2.8, 2.8, 1.55, 4),
      ring(89.3, 0, 2.0, 3.3, 5, -Math.PI / 2)
    ),
    enemies: [
      { kind: 'goomba', x: 14, y: 0, z: 1.8, axis: 'x', range: 2.0, speed: 1.6, phase: 0.2 },
      { kind: 'goomba', x: 27, y: 0, z: 2.5, axis: 'z', range: 2.6, speed: 1.5, phase: 1.4 },
      { kind: 'goomba', x: 31, y: 1.1, z: -0.8, axis: 'x', range: 1.2, speed: 1.3, phase: 0.6 },
      { kind: 'goomba', x: 45, y: 0, z: -4.0, axis: 'x', range: 2.5, speed: 1.7, phase: 0.3 },
      { kind: 'goomba', x: 49.5, y: 0, z: 1.4, axis: 'z', range: 1.5, speed: 1.6, phase: 2.0 },
      { kind: 'flyer', x: 52, y: 2.85, z: -2.0, axis: 'x', range: 2.5, speed: 1.8, phase: 1.0 },
      { kind: 'goomba', x: 72, y: 0.4, z: -2.8, axis: 'x', range: 2.2, speed: 1.8, phase: 0.8 },
      { kind: 'goomba', x: 77, y: 0.4, z: 2.5, axis: 'z', range: 2.2, speed: 1.6, phase: 1.9 },
      { kind: 'goomba', x: 87.4, y: 0.4, z: 2.8, axis: 'z', range: 1.5, speed: 1.6, phase: 0.4 }
    ],
    items: [],
    checkpoints: [
      { x: 40, y: 0, z: -1.5 },
      { x: 69.8, y: 0.4, z: 0 }
    ],
    signs: [
      { x: 4.5, y: 0, z: 2.8 },
      { x: 54.8, y: 0, z: 3.0 }
    ]
  };

  /* ==========================================================================
     世界 2-2：日落沙丘
     ========================================================================== */
  const desert = {
    id: 'desert',
    world: '2-1',
    name: '日落沙丘',
    en: 'SUNSET DUNES',
    tagline: '在金色落日下跨越流沙与移动平台，小心飞行敌人！',
    theme: 'desert',
    icon: '🌵',
    difficulty: 2,
    diffLabel: '进阶',
    tags: ['沙漠', '移动平台', '飞行敌人'],
    parTime: 130,
    parPct: 0.68,
    introSub: '留意移动平台与飞行敌人！',
    start: { x: 2, y: 0, z: 0 },
    goal: { x: 118.2, y: 3.8, z: 0.5 },
    killY: -10,
    platforms: [
      { x: 7, z: 0, y: 0, w: 16, d: 9, h: 2.8, kind: 'sand' },
      { x: 25, z: -2.2, y: 0.6, w: 13.6, d: 9, h: 3.0, kind: 'sand' },
      { x: 41, z: 1.5, y: 1.4, w: 12.4, d: 9, h: 3.2, kind: 'stone' },
      { x: 43.4, z: 4.3, y: 2.65, w: 3.6, d: 3.0, h: 1.2, kind: 'stone' },
      {
        x: 50.5, z: 2.5, y: 1.8, w: 4.2, d: 4.2, h: 0.62, kind: 'metal',
        move: { axis: 'z', range: 3.0, speed: 0.85, phase: 0.6 }
      },
      { x: 62, z: -1.5, y: 2.2, w: 16, d: 9, h: 3.4, kind: 'sand' },
      { x: 66.6, z: -3.6, y: 3.3, w: 4.0, d: 3.6, h: 1.1, kind: 'stone' },
      {
        x: 73.2, z: -1.5, y: 3.0, w: 4.0, d: 4.6, h: 0.62, kind: 'metal',
        move: { axis: 'y', range: 1.1, speed: 0.85, phase: 0.4 }
      },
      { x: 85, z: 0.5, y: 3.8, w: 16, d: 10, h: 4.4, kind: 'sand' },
      { x: 88.4, z: 3.4, y: 4.75, w: 3.4, d: 3.0, h: 1.1, kind: 'stone' },
      { x: 102.5, z: 1.2, y: 3.8, w: 12, d: 10, h: 4.4, kind: 'stone' },
      { x: 116, z: 0.5, y: 3.8, w: 9, d: 10, h: 4.4, kind: 'sand' }
    ],
    blocks: [
      { x: 10, z: -1.8, y: 3.15, type: 'question', item: 'mushroom' },
      { x: 10, z: -0.65, y: 3.15, type: 'brick' },
      { x: 10, z: 0.5, y: 3.15, type: 'question', item: 'coin' },
      { x: 28, z: -4.3, y: 3.75, type: 'question', item: 'coin' },
      { x: 28, z: -3.15, y: 3.75, type: 'brick' },
      { x: 28, z: -2.0, y: 3.75, type: 'question', item: 'coin' },
      { x: 39.8, z: -1.8, y: 4.55, type: 'question', item: 'coin' },
      { x: 39.8, z: -0.65, y: 4.55, type: 'brick' },
      { x: 39.8, z: 0.5, y: 4.55, type: 'question', item: 'coin' },
      { x: 60.5, z: 1.8, y: 5.35, type: 'question', item: 'mushroom' },
      { x: 60.5, z: 0.65, y: 5.35, type: 'brick' },
      { x: 60.5, z: -0.5, y: 5.35, type: 'brick' },
      { x: 83.5, z: -2.8, y: 6.95, type: 'question', item: 'coin' },
      { x: 83.5, z: -1.65, y: 6.95, type: 'brick' },
      { x: 83.5, z: -0.5, y: 6.95, type: 'question', item: 'coin' },
      { x: 101, z: 2.9, y: 6.95, type: 'question', item: 'coin' },
      { x: 101, z: 4.05, y: 6.95, type: 'brick' }
    ],
    coins: coinList(
      alongX(3.5, 10.5, 0, 1.15, 6),
      arcX(15.2, 18.4, -1.0, 1.6, 1.6, 5),
      alongZ(21.5, -5, 1, 1.75, 5),
      arcX(32.2, 35.2, 0.2, 2.2, 1.7, 5),
      alongX(36.5, 41, -1.2, 2.55, 5),
      alongX(42.2, 44.6, 4.3, 3.75, 3),
      arcX(46.8, 49.2, 2.0, 2.7, 1.3, 4),
      alongX(56.5, 60, -4.5, 3.35, 4),
      alongX(65.4, 67.8, -3.6, 4.4, 3),
      arcX(74.9, 77.2, 0.5, 4.65, 1.3, 4),
      alongZ(81.5, -3, 4, 4.95, 6),
      arcX(92.6, 96.9, 1.2, 4.95, 1.5, 5),
      alongX(98, 102, -1.5, 4.95, 4),
      alongZ(105, -2, 4, 4.95, 5),
      arcX(108.8, 111.2, 0.8, 4.95, 1.4, 4),
      alongX(113, 115.5, 0.5, 4.95, 3)
    ),
    enemies: [
      { kind: 'goomba', x: 10.5, y: 0, z: 1.8, axis: 'x', range: 2.5, speed: 1.8, phase: 0.2 },
      { kind: 'goomba', x: 23, y: 0.6, z: -2.2, axis: 'z', range: 2.8, speed: 1.6, phase: 1.1 },
      { kind: 'flyer', x: 27.5, y: 3.45, z: -0.2, axis: 'x', range: 2.5, speed: 2.0, phase: 0.4 },
      { kind: 'goomba', x: 40, y: 1.4, z: 2.5, axis: 'x', range: 2.5, speed: 1.8, phase: 0.8 },
      { kind: 'flyer', x: 44.5, y: 4.25, z: 1.5, axis: 'x', range: 2.3, speed: 2.2, phase: 1.7 },
      { kind: 'goomba', x: 59.5, y: 2.2, z: -3.8, axis: 'x', range: 2.2, speed: 1.8, phase: 0.3 },
      { kind: 'goomba', x: 65, y: 2.2, z: 0.8, axis: 'z', range: 2.2, speed: 1.7, phase: 1.2 },
      { kind: 'flyer', x: 67.5, y: 5.05, z: -1.5, axis: 'x', range: 2.2, speed: 2.1, phase: 2.2 },
      { kind: 'goomba', x: 83, y: 3.8, z: -1.2, axis: 'x', range: 2.5, speed: 1.9, phase: 0.5 },
      { kind: 'goomba', x: 89, y: 3.8, z: 0.2, axis: 'z', range: 2.2, speed: 1.8, phase: 1.6 },
      { kind: 'flyer', x: 90.5, y: 6.65, z: 0.5, axis: 'x', range: 2.5, speed: 2.2, phase: 0.9 },
      { kind: 'goomba', x: 101, y: 3.8, z: -1.8, axis: 'x', range: 2.5, speed: 1.9, phase: 0.4 },
      { kind: 'flyer', x: 104.5, y: 6.65, z: 1.2, axis: 'z', range: 2.5, speed: 2.0, phase: 1.3 }
    ],
    items: [
      { kind: 'star', x: 88.4, y: 6.15, z: 3.4 }
    ],
    checkpoints: [
      { x: 37.5, y: 1.4, z: 1.5 },
      { x: 57.5, y: 2.2, z: -1.5 },
      { x: 80.5, y: 3.8, z: 0.5 },
      { x: 99.5, y: 3.8, z: 1.2 }
    ],
    signs: [
      { x: 4.5, y: 0, z: 2.8 },
      { x: 55.6, y: 2.2, z: 1.4 }
    ]
  };

  /* ==========================================================================
     世界 3-3：星夜城堡
     ========================================================================== */
  const citadel = {
    id: 'citadel',
    world: '3-1',
    name: '星夜城堡',
    en: 'STARLIGHT CITADEL',
    tagline: '月光下的高空城堡，狭窄踏板与机关正等待真正的勇者。',
    theme: 'citadel',
    icon: '🏰',
    difficulty: 3,
    diffLabel: '挑战',
    tags: ['夜空', '高空', '高手挑战'],
    parTime: 170,
    parPct: 0.66,
    introSub: '高空跳跃，小心脚下！',
    start: { x: 2, y: 0, z: 0 },
    goal: { x: 132, y: 5.2, z: 0 },
    killY: -10,
    platforms: [
      { x: 6.5, z: 0, y: 0, w: 15, d: 8.5, h: 2.6, kind: 'castle' },
      { x: 22, z: -2.0, y: 0.5, w: 9, d: 7.5, h: 2.8, kind: 'castle' },
      {
        x: 29.5, z: 0, y: 1.0, w: 3.8, d: 3.8, h: 0.6, kind: 'metal',
        move: { axis: 'z', range: 2.5, speed: 0.95, phase: 0.2 }
      },
      { x: 39.5, z: 1.5, y: 1.5, w: 12.6, d: 8.5, h: 3.2, kind: 'castle' },
      { x: 53, z: 2.5, y: 2.2, w: 7.2, d: 7, h: 3.0, kind: 'stone' },
      {
        x: 61.5, z: 0.5, y: 2.8, w: 4.2, d: 4.2, h: 0.6, kind: 'metal',
        move: { axis: 'x', range: 2.2, speed: 0.85, phase: 0.3 }
      },
      { x: 75, z: -0.5, y: 3.0, w: 15, d: 8.5, h: 3.6, kind: 'castle' },
      { x: 73.5, z: 2.2, y: 4.3, w: 3.2, d: 3.0, h: 1.2, kind: 'stone' },
      { x: 86.1, z: 0, y: 3.4, w: 3.8, d: 6.5, h: 2.8, kind: 'stone' },
      {
        x: 91.8, z: 0, y: 4.2, w: 4.0, d: 4.6, h: 0.6, kind: 'metal',
        move: { axis: 'y', range: 1.35, speed: 0.95, phase: 0.5 }
      },
      { x: 102.5, z: 0.5, y: 5.4, w: 13.8, d: 9, h: 4.2, kind: 'castle' },
      { x: 106.2, z: 3.3, y: 6.25, w: 3.2, d: 2.8, h: 1.1, kind: 'stone' },
      { x: 118, z: -0.5, y: 5.0, w: 10.4, d: 9, h: 4.2, kind: 'castle' },
      { x: 131, z: 0, y: 5.2, w: 9.2, d: 9.5, h: 4.6, kind: 'castle' }
    ],
    blocks: [
      { x: 10, z: -1.4, y: 3.15, type: 'question', item: 'mushroom' },
      { x: 10, z: -0.25, y: 3.15, type: 'brick' },
      { x: 10, z: 0.9, y: 3.15, type: 'question', item: 'coin' },
      { x: 38, z: -1.6, y: 4.65, type: 'question', item: 'coin' },
      { x: 38, z: -0.45, y: 4.65, type: 'brick' },
      { x: 38, z: 0.7, y: 4.65, type: 'question', item: 'coin' },
      { x: 77.5, z: -3.2, y: 6.15, type: 'question', item: 'mushroom' },
      { x: 77.5, z: -2.05, y: 6.15, type: 'brick' },
      { x: 77.5, z: -0.9, y: 6.15, type: 'question', item: 'coin' },
      { x: 100, z: -2.6, y: 8.55, type: 'question', item: 'coin' },
      { x: 100, z: -1.45, y: 8.55, type: 'brick' },
      { x: 100, z: -0.3, y: 8.55, type: 'brick' }
    ],
    coins: coinList(
      alongX(3.5, 9.5, 0, 1.15, 6),
      arcX(14.3, 17.2, -1.0, 1.6, 1.7, 5),
      alongZ(20, -4.2, 0.2, 1.65, 5),
      arcX(25.2, 28.2, 0, 2.2, 1.4, 4),
      alongX(35.2, 41.2, -2.0, 2.65, 6),
      arcX(46.2, 49.2, 2.8, 3.0, 1.5, 4),
      alongZ(51.5, -0.2, 5.2, 3.35, 5),
      arcX(56.8, 59.2, 0.5, 3.5, 1.3, 4),
      alongX(68.8, 72.5, -3.2, 4.15, 4),
      alongX(72.4, 74.6, 2.2, 5.4, 3),
      alongZ(79, -3.2, 3.2, 4.15, 5),
      arcX(82.8, 84.4, 0, 4.55, 1.0, 3),
      arcX(88.2, 90.1, 0, 4.7, 1.1, 3),
      alongZ(92.2, -1.5, 1.5, 6.75, 3),
      alongX(97, 101, -3.0, 6.55, 4),
      alongX(105, 107.4, 3.3, 7.4, 3),
      alongX(102, 105, 4.2, 6.55, 3),
      arcX(109.8, 112.4, -0.5, 6.1, 1.4, 4),
      alongX(114.5, 120.5, -3.5, 6.15, 5),
      arcX(123.5, 126.1, 0, 6.3, 1.5, 4),
      alongX(128, 131, -2.8, 6.35, 4)
    ),
    enemies: [
      { kind: 'goomba', x: 9.5, y: 0, z: 1.8, axis: 'z', range: 1.8, speed: 1.8, phase: 0.4 },
      { kind: 'flyer', x: 22, y: 3.35, z: -2.0, axis: 'x', range: 2.8, speed: 2.1, phase: 0.2 },
      { kind: 'goomba', x: 24, y: 0.5, z: -2.5, axis: 'z', range: 1.8, speed: 1.7, phase: 1.3 },
      { kind: 'goomba', x: 40, y: 1.5, z: -0.2, axis: 'z', range: 1.9, speed: 1.9, phase: 0.6 },
      { kind: 'goomba', x: 43, y: 1.5, z: 3.8, axis: 'x', range: 1.7, speed: 1.8, phase: 2.1 },
      { kind: 'flyer', x: 44, y: 4.35, z: 1.5, axis: 'x', range: 1.5, speed: 2.2, phase: 1.1 },
      { kind: 'flyer', x: 53, y: 5.05, z: 2.5, axis: 'x', range: 2.2, speed: 2.1, phase: 0.5 },
      { kind: 'goomba', x: 74.5, y: 3.0, z: -2.2, axis: 'x', range: 2.2, speed: 2.0, phase: 0.9 },
      { kind: 'goomba', x: 78, y: 3.0, z: 1.2, axis: 'z', range: 2.0, speed: 1.8, phase: 1.7 },
      { kind: 'flyer', x: 80, y: 5.85, z: 1.4, axis: 'x', range: 2.0, speed: 2.2, phase: 0.3 },
      { kind: 'goomba', x: 103, y: 5.4, z: -1.8, axis: 'x', range: 2.4, speed: 2.0, phase: 0.2 },
      { kind: 'goomba', x: 101.6, y: 5.4, z: 3.0, axis: 'z', range: 1.5, speed: 1.8, phase: 1.5 },
      { kind: 'flyer', x: 105, y: 8.25, z: -0.5, axis: 'x', range: 2.5, speed: 2.3, phase: 0.8 },
      { kind: 'flyer', x: 117, y: 7.85, z: -0.5, axis: 'x', range: 2.6, speed: 2.3, phase: 1.2 },
      { kind: 'goomba', x: 119.5, y: 5.0, z: 2.0, axis: 'z', range: 1.6, speed: 1.9, phase: 0.6 }
    ],
    items: [
      { kind: 'star', x: 73.5, y: 5.6, z: 2.2 }
    ],
    checkpoints: [
      { x: 36.5, y: 1.5, z: 1.5 },
      { x: 70.5, y: 3.0, z: -0.5 },
      { x: 99.5, y: 5.4, z: 0.5 }
    ],
    signs: [
      { x: 4.3, y: 0, z: 2.5 },
      { x: 69.6, y: 3.0, z: 1.8 }
    ]
  };

  const LEVELS = [meadow, desert, citadel];
  LEVELS.forEach((lv, i) => {
    lv.index = i;
    lv.totalCoins = lv.coins.length;
    lv.parCoins = Math.max(1, Math.round(lv.coins.length * lv.parPct));
  });

  /* 简单校验并统一格式（金币 [x,y,z] -> 对象） */
  LEVELS.forEach((lv) => {
    lv.coins = lv.coins.map((c) => ({ x: c[0], y: c[1], z: c[2] }));
    lv.checkpoints = lv.checkpoints || [];
    lv.enemies = lv.enemies || [];
    lv.blocks = lv.blocks || [];
    lv.items = lv.items || [];
    lv.signs = lv.signs || [];
  });

  /* ------------------------- 主题与环境配置 ------------------------- */
  MG.THEMES = {
    meadow: {
      skyTop: '#1e72e8', skyMid: '#58b6ff', skyBottom: '#d8f3ff',
      fogColor: '#bfe8ff', fogNear: 46, fogFar: 128,
      hemiSky: '#dff2ff', hemiGround: '#6aa85c', hemiIntensity: 0.78,
      ambientColor: '#ffffff', ambientIntensity: 0.32,
      sunColor: '#fff1cf', sunIntensity: 1.22, sunPos: [-16, 30, 14],
      hills: ['#57bd63', '#3b9e5c', '#2a8657'],
      cloudColor: '#ffffff', cloudOpacity: 0.92,
      stars: false, moon: false, sunDisc: true, sunDiscColor: '#fff2b0',
      particles: 'pollen', particleColor: '#fff7c2',
      edgeColor: '#2a714f', background: 0x6ec6ff,
      miniDecor: ['flower', 'bush', 'mushroom', 'rock']
    },
    desert: {
      skyTop: '#39206f', skyMid: '#f2745a', skyBottom: '#ffd89b',
      fogColor: '#ffc28e', fogNear: 44, fogFar: 128,
      hemiSky: '#ffe0ba', hemiGround: '#9a5a34', hemiIntensity: 0.76,
      ambientColor: '#ffd7b0', ambientIntensity: 0.34,
      sunColor: '#ffd29a', sunIntensity: 1.32, sunPos: [-30, 12, 18],
      hills: ['#c87644', '#a95c3c', '#864434'],
      cloudColor: '#ffd9c2', cloudOpacity: 0.78,
      stars: false, moon: false, sunDisc: true, sunDiscColor: '#ffe2a6',
      particles: 'dust', particleColor: '#ffe4b0',
      edgeColor: '#6f3a1c', background: 0xffb37a,
      miniDecor: ['cactus', 'rock', 'drybush', 'spire']
    },
    citadel: {
      skyTop: '#050724', skyMid: '#18184f', skyBottom: '#4a3590',
      fogColor: '#1a1648', fogNear: 38, fogFar: 124,
      hemiSky: '#a6b4ff', hemiGround: '#2a1c5c', hemiIntensity: 0.74,
      ambientColor: '#9b9cff', ambientIntensity: 0.32,
      sunColor: '#cfdcff', sunIntensity: 1.02, sunPos: [-18, 26, -10],
      hills: ['#211c5c', '#2f2278', '#3c2c8f'],
      cloudColor: '#8c82d8', cloudOpacity: 0.34,
      stars: true, moon: true, sunDisc: false, sunDiscColor: '#dfe8ff',
      particles: 'fireflies', particleColor: '#9fe8ff',
      edgeColor: '#0d0b2c', background: 0x0b0c2c,
      miniDecor: ['crystal', 'lantern', 'spire', 'crystal']
    }
  };

  MG.LEVELS = LEVELS;
  MG.levelHelpers = { alongX, alongZ, arcX, ring, coinList };
})();
