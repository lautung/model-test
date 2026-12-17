/* ==========================================================================
   游戏主逻辑 — 状态机、界面、输入、物理、交互、镜头与主循环
   ========================================================================== */
(function () {
  'use strict';
  const MG = window.MarioGame;
  const W = MG.World;
  const LEVELS = MG.LEVELS;
  const TAU = Math.PI * 2;
  const SAVE_KEY = 'mario3d_save_v1';

  /* ------------------------------ 工具函数 ------------------------------ */
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
  function angleDamp(cur, target, lambda, dt) {
    const d = ((target - cur + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return cur + d * (1 - Math.exp(-lambda * dt));
  }
  function approach(v, target, maxDelta) {
    if (v < target) return Math.min(target, v + maxDelta);
    if (v > target) return Math.max(target, v - maxDelta);
    return target;
  }
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec + 1e-4));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }
  function formatNumber(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function pulse(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms || 320);
  }

  /* ------------------------------ 存档 ------------------------------ */
  function defaultSave() { return { records: {} }; }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && typeof p === 'object' && p.records) return p;
      }
    } catch (e) { /* ignore */ }
    return defaultSave();
  }
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(G.save)); } catch (e) { /* ignore */ }
  }
  function getRecord(id) {
    const r = G.save && G.save.records ? G.save.records[id] : null;
    return r && r.cleared ? r : null;
  }
  function clearedCount() { return LEVELS.filter((l) => !!getRecord(l.id)).length; }
  function recommendedIndex() {
    const i = LEVELS.findIndex((l) => !getRecord(l.id));
    return i >= 0 ? i : 0;
  }

  /* ------------------------------ 全局状态 ------------------------------ */
  const G = {
    state: 'boot',            // boot | title | levels | transition | playing | paused | finishing | complete | gameover
    renderer: null, scene: null, camera: null,
    world: null, level: null, levelIndex: 0,
    player: null, attractModel: null, attractAnchor: { x: 6.2, y: 0, z: 0.35 },
    save: defaultSave(),
    run: { score: 0, coins: 0, lives: 3, elapsed: 0, checkpoint: -1, respawn: { x: 0, y: 0, z: 0 } },
    realTime: 0, lastT: 0,
    fading: false,
    fx: [], popups: [], pops: [],
    input: { keys: new Set(), jumpHeld: false, jumpBuffer: 0 },
    cam: {
      yaw: 0, pitch: 0.56, dist: 15.5, tYaw: 0, tPitch: 0.56, tDist: 15.5,
      focus: new THREE.Vector3(), pos: new THREE.Vector3(), shake: 0
    },
    timers: { music: null, intro: null, hint: null, toast: null, dmg: null, stars: [], fade: null, resetBtn: null },
    finishingT: 0, nextIndex: -1, musicTheme: 'meadow',
    lastHud: { coins: -1, score: '', time: '', lives: -1, power: '', progress: -1, star: '' },
    popupTexCache: {}, fxMats: {}, fxGeos: {},
    drag: null
  };
  MG.G = G;

  /* 临时向量，避免每帧分配 */
  const _v1 = new THREE.Vector3();
  const _v2 = new THREE.Vector3();

  /* 常用 DOM 引用 */
  const el = {};

  /* ======================================================================
     界面辅助：淡入淡出、遮罩、提示
     ====================================================================== */
  const SCREENS = ['screen-title', 'screen-levels', 'screen-pause', 'screen-complete', 'screen-gameover'];

  function hideAllScreens() {
    SCREENS.forEach((id) => { const n = $(id); if (n) n.classList.add('hidden'); });
  }
  function showOnlyScreen(id) {
    SCREENS.forEach((s) => { const n = $(s); if (n) n.classList.toggle('hidden', s !== id); });
  }
  function showToast(text, type, duration) {
    const t = el.toast;
    if (!t) return;
    t.textContent = text;
    t.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(G.timers.toast);
    G.timers.toast = setTimeout(() => { t.classList.remove('show'); }, duration || 1500);
  }
  function flashDamage() {
    if (!el.damageFlash) return;
    el.damageFlash.classList.add('show');
    clearTimeout(G.timers.dmg);
    G.timers.dmg = setTimeout(() => el.damageFlash.classList.remove('show'), 130);
  }
  function quickFadeBlink() {
    if (!el.fade) return;
    el.fade.classList.add('show');
    setTimeout(() => el.fade.classList.remove('show'), 70);
  }
  function applyTheme(themeKey) {
    const th = MG.THEMES[themeKey] || MG.THEMES.meadow;
    G.scene.fog = new THREE.Fog(th.fogColor, th.fogNear, th.fogFar);
    const bg = new THREE.Color(th.background);
    G.scene.background = bg;
    if (G.renderer) G.renderer.setClearColor(bg, 1);
  }
  function syncSoundUI() {
    const m = MG.audio.muted;
    if (el.btnSoundTitle) el.btnSoundTitle.textContent = m ? '🔇 声音：关闭' : '🔊 声音：开启';
    if (el.btnSoundPause) el.btnSoundPause.textContent = m ? '🔇 声音：关闭' : '🔊 声音：开启';
    if (el.btnSoundHud) el.btnSoundHud.textContent = m ? '🔇' : '🔊';
  }
  function refreshTitleUI() {
    const cleared = clearedCount();
    if (el.titleProgress) el.titleProgress.textContent = '🏆 已通关 ' + cleared + ' / ' + LEVELS.length;
    if (el.btnStartText) {
      el.btnStartText.textContent = cleared === 0 ? '开始冒险' : (cleared >= LEVELS.length ? '重新开始冒险' : '继续冒险');
    }
  }
  function setIntro(lv) {
    if (!el.stageIntro) return;
    el.introWorld.textContent = 'WORLD ' + lv.world;
    el.introName.textContent = lv.name;
    el.introSub.textContent = lv.introSub || '冲向终点旗杆！';
    el.stageIntro.classList.remove('show');
    void el.stageIntro.offsetWidth;
    el.stageIntro.classList.add('show');
    clearTimeout(G.timers.intro);
    G.timers.intro = setTimeout(() => el.stageIntro.classList.remove('show'), 2000);
  }
  function clearMusicTimer() {
    if (G.timers.music) { clearTimeout(G.timers.music); G.timers.music = null; }
  }
  function startLevelMusic(theme, delay) {
    clearMusicTimer();
    G.musicTheme = theme || 'meadow';
    if (delay && delay > 0) {
      G.timers.music = setTimeout(() => {
        G.timers.music = null;
        if (G.state === 'playing') MG.audio.playMusic(G.musicTheme);
      }, delay);
    } else if (G.state === 'playing') {
      MG.audio.playMusic(G.musicTheme);
    }
  }

  /* ======================================================================
     关卡卡片渲染
     ====================================================================== */
  function starSpans(count) {
    let s = '';
    for (let i = 0; i < 3; i++) s += '<span' + (i < count ? ' class="on"' : '') + '>★</span>';
    return s;
  }
  function populateLevels() {
    const wrap = $('level-cards');
    if (!wrap) return;
    wrap.innerHTML = '';
    const recIdx = recommendedIndex();
    LEVELS.forEach((lv) => {
      const rec = getRecord(lv.id);
      const recStars = rec ? (rec.bestStars || 0) : 0;
      const recommended = lv.index === recIdx && !rec;
      const card = document.createElement('div');
      card.className = 'level-card';
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', '开始 ' + lv.name);
      card.dataset.level = String(lv.index);
      const bestHtml = rec
        ? '最佳 <b>' + formatNumber(rec.bestScore) + '</b> 分<br>用时 ' + formatTime(rec.bestTime) + ' · 金币 ' + (rec.bestCoins || 0) + '/' + lv.totalCoins
        : '金币 ' + lv.totalCoins + ' 枚 · 限时 ' + formatTime(lv.parTime);
      card.innerHTML =
        '<div class="level-card-art theme-' + lv.theme + '">' +
          (recommended ? '<div class="level-card-recommend">推荐挑战</div>' : '') +
          '<div class="level-card-top"><span class="level-card-world">WORLD ' + lv.world + '</span><span class="level-card-stars">' + starSpans(recStars) + '</span></div>' +
          '<div class="level-card-icon">' + lv.icon + '</div>' +
        '</div>' +
        '<div class="level-card-body">' +
          '<div class="level-card-name">' + lv.name + '</div>' +
          '<div class="level-card-sub">' + lv.tagline + '</div>' +
          '<div class="level-card-tags"><span class="tag diff-' + lv.difficulty + '">' + lv.diffLabel + '</span>' +
            lv.tags.slice(0, 2).map((t) => '<span class="tag">' + t + '</span>').join('') + '</div>' +
          '<div class="level-card-foot"><div class="level-card-best">' + bestHtml + '</div>' +
            '<span class="level-card-go">出发 ▶</span></div>' +
        '</div>';
      const go = () => { MG.audio.unlock(); MG.audio.click(); startLevel(lv.index); };
      card.addEventListener('click', go);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
      wrap.appendChild(card);
    });
  }

  /* ======================================================================
     特效：粒子爆发、得分飘字、金币弹出
     ====================================================================== */
  function getFxGeo(type) {
    if (G.fxGeos[type]) return G.fxGeos[type];
    let g;
    if (type === 'box') g = new THREE.BoxGeometry(0.17, 0.17, 0.17);
    else if (type === 'confetti') g = new THREE.BoxGeometry(0.13, 0.02, 0.2);
    else if (type === 'star') g = new THREE.OctahedronGeometry(0.125, 0);
    else if (type === 'puff') g = new THREE.OctahedronGeometry(0.13, 0);
    else g = new THREE.OctahedronGeometry(0.11, 0);
    g.userData.shared = true;
    G.fxGeos[type] = g;
    return g;
  }
  function getFxMat(color, additive) {
    const key = color + '|' + (additive ? 'a' : 'n');
    if (G.fxMats[key]) return G.fxMats[key];
    const m = additive
      ? new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
      : new THREE.MeshBasicMaterial({ color: color, fog: false, toneMapped: false });
    m.userData.shared = true;
    G.fxMats[key] = m;
    return m;
  }
  function spawnBurst(pos, opts) {
    if (!G.world) return;
    opts = opts || {};
    const count = opts.count || 10;
    const colors = opts.colors || ['#ffd234', '#fff2a8', '#ff9a3c'];
    const speed = opts.speed == null ? 4 : opts.speed;
    const up = opts.up == null ? 3 : opts.up;
    const gravity = opts.gravity == null ? 12 : opts.gravity;
    const life = opts.life || 0.6;
    const size = opts.size || 0.16;
    const drag = opts.drag == null ? 0.6 : opts.drag;
    const spread = opts.spread == null ? 0.2 : opts.spread;
    const spreadX = opts.spreadX == null ? spread : opts.spreadX;
    const spreadY = opts.spreadY == null ? 0.2 : opts.spreadY;
    const spreadZ = opts.spreadZ == null ? spread : opts.spreadZ;
    const geoType = opts.geo || 'spark';
    const geo = getFxGeo(geoType);
    const additive = opts.additive !== undefined ? opts.additive : (geoType !== 'box' && geoType !== 'confetti');
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, getFxMat(colors[i % colors.length], additive));
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * spreadX,
        pos.y + (Math.random() - 0.5) * spreadY,
        pos.z + (Math.random() - 0.5) * spreadZ
      );
      const ang = Math.random() * TAU;
      const sp = speed * (0.38 + Math.random() * 0.82);
      const sc = size * (0.68 + Math.random() * 0.72);
      if (geoType === 'confetti') mesh.scale.set(sc * 1.3, sc * 0.35, sc * 1.8);
      else mesh.scale.set(sc, sc, sc);
      mesh.rotation.set(Math.random() * TAU, Math.random() * TAU, Math.random() * TAU);
      G.world.root.add(mesh);
      G.fx.push({
        mesh: mesh,
        vx: Math.cos(ang) * sp, vy: up * (0.45 + Math.random() * 0.95), vz: Math.sin(ang) * sp,
        gravity: gravity, drag: drag,
        life: life * (0.72 + Math.random() * 0.5), maxLife: life,
        spinX: (Math.random() - 0.5) * 13, spinY: (Math.random() - 0.5) * 13, spinZ: (Math.random() - 0.5) * 9,
        sX: mesh.scale.x, sY: mesh.scale.y, sZ: mesh.scale.z,
        shrink: opts.shrink !== false
      });
    }
  }
  function popupTexture(text, color) {
    const key = text + '|' + color;
    if (G.popupTexCache[key]) return G.popupTexCache[key];
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    const fontSize = text.length >= 5 ? 44 : 56;
    g.font = '900 ' + fontSize + 'px "Arial Black", "Microsoft YaHei", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(18, 26, 50, 0.92)'; g.lineWidth = 14;
    g.strokeText(text, 128, 52);
    g.fillStyle = color || '#ffe45c';
    g.fillText(text, 128, 52);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding; tex.needsUpdate = true;
    G.popupTexCache[key] = tex;
    return tex;
  }
  function addPopup(text, x, y, z, color) {
    if (!G.world) return;
    const tex = popupTexture(text, color || '#ffe45c');
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(1.9, 0.72, 1);
    sprite.renderOrder = 30;
    G.world.root.add(sprite);
    G.popups.push({ sprite: sprite, life: 0.92, maxLife: 0.92, vy: 1.8 });
  }
  function spawnCoinPop(x, y, z) {
    if (!G.world) return;
    const C = W.getShared().coin;
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(C.geo, C.mat), new THREE.Mesh(C.innerGeo, C.innerMat), new THREE.Mesh(C.slotGeo, C.slotMat));
    grp.position.set(x, y, z);
    G.world.root.add(grp);
    G.pops.push({ mesh: grp, vy: 7.4, life: 0.58 });
  }
  function spawnConfetti(gp) {
    const cols = ['#ff4d4d', '#ffd234', '#4fd1ff', '#7dff8a', '#ff8ad8', '#ffffff', '#b08bff'];
    spawnBurst({ x: gp.x, y: gp.y + 6.3, z: gp.z }, { count: 46, colors: cols, speed: 4.4, up: 5.0, gravity: 4.4, life: 2.9, size: 0.15, geo: 'confetti', additive: false, shrink: false, drag: 1.1, spreadX: 3.0, spreadY: 1.0, spreadZ: 3.0 });
    spawnBurst({ x: gp.x, y: gp.y + 4.6, z: gp.z }, { count: 36, colors: cols, speed: 5.8, up: 4.2, gravity: 4.2, life: 3.0, size: 0.15, geo: 'confetti', additive: false, shrink: false, drag: 1.2, spreadX: 4.5, spreadY: 1.6, spreadZ: 4.5 });
  }
  function updateFx(dt) {
    if (!G.world) return;
    for (let i = G.fx.length - 1; i >= 0; i--) {
      const f = G.fx[i];
      f.life -= dt;
      if (f.life <= 0) {
        if (f.mesh.parent) f.mesh.parent.remove(f.mesh);
        G.fx.splice(i, 1);
        continue;
      }
      f.vy -= f.gravity * dt;
      const k = Math.exp(-f.drag * dt);
      f.vx *= k; f.vz *= k;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.spinX * dt;
      f.mesh.rotation.y += f.spinY * dt;
      f.mesh.rotation.z += f.spinZ * dt;
      if (f.shrink) {
        const k2 = clamp(f.life / (f.maxLife * 0.5), 0, 1);
        f.mesh.scale.set(f.sX * k2, f.sY * k2, f.sZ * k2);
      }
    }
    for (let i = G.pops.length - 1; i >= 0; i--) {
      const c = G.pops[i];
      c.life -= dt;
      c.vy -= 20 * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.rotation.y += dt * 14;
      if (c.life <= 0) {
        if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
        G.pops.splice(i, 1);
      }
    }
    for (let i = G.popups.length - 1; i >= 0; i--) {
      const u = G.popups[i];
      u.life -= dt;
      if (u.life <= 0) {
        if (u.sprite.parent) u.sprite.parent.remove(u.sprite);
        u.sprite.material.dispose();
        G.popups.splice(i, 1);
        continue;
      }
      u.sprite.position.y += u.vy * dt;
      u.vy = Math.max(0.35, u.vy - 1.8 * dt);
      const prog = 1 - u.life / u.maxLife;
      u.sprite.material.opacity = clamp(u.life / 0.22, 0, 1);
      const sc = 1 + 0.16 * Math.sin(Math.min(1, prog * 3) * Math.PI * 0.5);
      u.sprite.scale.set(1.9 * sc, 0.72 * sc, 1);
    }
  }
  function clearFx() {
    G.fx.forEach((f) => { if (f.mesh.parent) f.mesh.parent.remove(f.mesh); });
    G.pops.forEach((c) => { if (c.mesh.parent) c.mesh.parent.remove(c.mesh); });
    G.popups.forEach((u) => { if (u.sprite.parent) u.sprite.parent.remove(u.sprite); u.sprite.material.dispose(); });
    G.fx = []; G.pops = []; G.popups = [];
  }

  /* ======================================================================
     初始化 Three.js / 场景切换
     ====================================================================== */
  function initRenderer() {
    const canvas = $('game-canvas');
    const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    G.renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    G.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touch ? 1.6 : 2));
    G.renderer.outputEncoding = THREE.sRGBEncoding;
    G.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    G.renderer.toneMappingExposure = 1.16;
    G.renderer.shadowMap.enabled = true;
    G.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    G.scene = new THREE.Scene();
    G.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 900);
    resize();
  }
  function resize() {
    if (!G.renderer || !G.camera) return;
    const w = window.innerWidth, h = window.innerHeight;
    G.renderer.setSize(w, h);
    G.camera.aspect = w / Math.max(1, h);
    G.camera.fov = G.camera.aspect < 0.85 ? 64 : 52;
    G.camera.updateProjectionMatrix();
  }

  function disposeCurrentWorld() {
    clearFx();
    if (G.world) {
      if (G.scene) G.scene.remove(G.world.root);
      W.disposeRoot(G.world.root);
    }
    G.world = null;
    G.player = null;
    G.attractModel = null;
  }

  function buildAttractScene() {
    disposeCurrentWorld();
    const lv = LEVELS[0];
    G.levelIndex = 0; G.level = lv;
    const world = W.buildLevelScene(lv, { attract: true });
    G.world = world;
    G.scene.add(world.root);
    applyTheme(lv.theme);
    const model = new W.PlayerModel();
    world.root.add(model.group);
    G.attractModel = model;
    const a = G.attractAnchor;
    model.group.position.set(a.x, a.y, a.z);
    model.group.rotation.y = -2.62;
    world.opts.focusPos = a;
    G.cam.yaw = 0.46; G.cam.tYaw = 0.46;
    G.cam.pitch = 0.33; G.cam.tPitch = 0.33;
    G.cam.dist = 15.3; G.cam.tDist = 15.3;
    updateAttractCamera();
    G.musicTheme = 'meadow';
    MG.audio.playMusic('meadow');
  }

  function updateAttractCamera() {
    const a = G.attractAnchor, t = G.realTime;
    const fx = a.x + 1.25 + Math.sin(t * 0.12) * 0.45;
    const fy = 2.05 + Math.sin(t * 0.17) * 0.12;
    const fz = -2.9;
    const yaw = 0.46 + Math.sin(t * 0.1) * 0.2;
    const pitch = 0.33 + Math.sin(t * 0.075) * 0.035;
    const dist = 15.3 + Math.sin(t * 0.09) * 0.55;
    G.cam.focus.set(fx, fy, fz);
    cameraOffset(yaw, pitch, dist, _v1);
    G.camera.position.set(fx + _v1.x, Math.max(2.2, fy + _v1.y), fz + _v1.z);
    G.camera.lookAt(fx, fy + 0.12, fz);
  }

  function updateAttract(dt) {
    const w = G.world;
    if (!w) return;
    w.opts.focusPos = G.attractAnchor;
    W.updateAmbient(w, G.realTime, dt, G.camera.position);
    if (G.attractModel) {
      G.attractModel.update(dt, { grounded: true, moving: false, speedRatio: 0, vy: 0, big: false, starTime: 0, invulnTime: 0, dead: false, victory: false, time: G.realTime });
    }
    updateAttractCamera();
  }

  /* 应用：隐藏/显示 HUD 与移动端控制 */
  function enterPlayingUI() {
    hideAllScreens();
    if (el.hud) el.hud.classList.remove('hidden');
    document.body.classList.add('playing');
    if (el.hintBar) el.hintBar.classList.remove('fade');
    clearTimeout(G.timers.hint);
    G.timers.hint = setTimeout(() => { if (el.hintBar) el.hintBar.classList.add('fade'); }, 9000);
  }
  function leavePlayingUI() {
    document.body.classList.remove('playing');
    clearTimeout(G.timers.hint);
  }

  /* ======================================================================
     相机
     ====================================================================== */
  function cameraOffset(yaw, pitch, dist, out) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    out.set(-Math.cos(yaw) * cp * dist, sp * dist, Math.sin(yaw) * cp * dist);
    return out;
  }
  function snapCameraPlay() {
    updateCamera(0, true);
  }
  function updateCamera(dt, snap) {
    const p = G.player;
    if (!p) return;
    const cam = G.cam;
    if (snap) {
      cam.yaw = cam.tYaw = 0;
      cam.pitch = cam.tPitch = 0.56;
      cam.dist = cam.tDist = 15.5;
      cam.shake = 0;
    } else {
      cam.yaw = damp(cam.yaw, cam.tYaw, 9, dt);
      cam.pitch = damp(cam.pitch, cam.tPitch, 9, dt);
      cam.dist = damp(cam.dist, cam.tDist, 9, dt);
    }
    // 镜头前向 F 与右向 R（水平面内）；默认 yaw=0 时 W 精确朝 +X 前进
    const fx = Math.cos(cam.yaw), fz = -Math.sin(cam.yaw);
    const rx = Math.sin(cam.yaw), rz = Math.cos(cam.yaw);
    const lookAhead = p.victory ? 0.5 : 2.8;
    const tx = p.x + fx * lookAhead;
    const ty = p.y + (p.big ? 1.55 : 1.25);
    const tz = p.z + fz * lookAhead;
    if (snap) {
      cam.focus.set(tx, ty, tz);
    } else {
      cam.focus.x = damp(cam.focus.x, tx, 10, dt);
      cam.focus.y = damp(cam.focus.y, ty, 6, dt);
      cam.focus.z = damp(cam.focus.z, tz, 10, dt);
    }
    // 肩部偏移：镜头位于路线左侧并保持与前进方向平行，使角色略微偏右，增强 3D 纵深
    const side = G.camera.aspect < 0.9 ? -1.5 : -2.4;
    _v2.set(cam.focus.x + rx * side, cam.focus.y, cam.focus.z + rz * side);
    const horiz = Math.cos(cam.pitch) * cam.dist;
    const vert = Math.sin(cam.pitch) * cam.dist;
    cam.pos.set(_v2.x - fx * horiz, _v2.y + vert, _v2.z - fz * horiz);
    const minY = p.y + 1.6;
    if (cam.pos.y < minY) cam.pos.y = minY;
    if (cam.shake > 0.001) {
      cam.shake = Math.max(0, cam.shake - dt * 2.2 - cam.shake * dt * 2.5);
      const s = cam.shake * 0.42;
      _v1.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      G.camera.position.copy(cam.pos).add(_v1);
    } else {
      cam.shake = 0;
      G.camera.position.copy(cam.pos);
    }
    G.camera.lookAt(_v2);
  }

  /* ======================================================================
     玩家状态与模型同步
     ====================================================================== */
  function createPlayerState(lv, model) {
    model.resetPose();
    model.scaleCur = 1;
    model.group.scale.setScalar(1);
    const p = {
      model: model,
      x: lv.start.x, y: lv.start.y, z: lv.start.z,
      vx: 0, vy: 0, vz: 0, heading: 0,
      radius: 0.34, height: 1.6,
      big: false, grounded: false, groundPlatform: null, coyote: 0, jumping: false,
      starTime: 0, invulnTime: 0, hurtLock: 0,
      dead: false, deathTimer: 0, fell: false, victory: false,
      combo: 0, prevY: lv.start.y, prevVy: 0, landedThisFrame: false,
      moving: false, speedRatio: 0,
      respawn: { x: lv.start.x, y: lv.start.y, z: lv.start.z },
      stepDust: 0, starFx: 0
    };
    model.group.position.set(p.x, p.y, p.z);
    model.group.rotation.y = 0;
    return p;
  }
  function syncPlayerModel(dt) {
    const p = G.player;
    if (!p || !p.model) return;
    const m = p.model;
    m.group.position.set(p.x, p.y, p.z);
    m.group.rotation.y = p.heading;
    m.update(dt, {
      grounded: p.grounded, moving: p.moving, speedRatio: p.speedRatio, vy: p.vy,
      big: p.big, starTime: p.starTime, invulnTime: p.invulnTime,
      dead: p.dead, victory: p.victory, time: G.realTime
    });
  }

  /* ======================================================================
     HUD
     ====================================================================== */
  function updateHUD(force) {
    const lv = G.level, p = G.player, run = G.run, c = G.lastHud;
    if (!lv || !p) return;
    if (force || run.coins !== c.coins) {
      el.hudCoins.textContent = String(run.coins);
      if (!force && run.coins > c.coins) pulse(el.coinPill, 'bump', 280);
      c.coins = run.coins;
    }
    const scoreStr = String(Math.max(0, Math.floor(run.score))).padStart(6, '0');
    if (force || scoreStr !== c.score) { el.hudScore.textContent = scoreStr; c.score = scoreStr; }
    const tStr = formatTime(run.elapsed);
    if (force || tStr !== c.time) { el.hudTime.textContent = tStr; c.time = tStr; }
    if (force || run.lives !== c.lives) { el.hudLives.textContent = '× ' + run.lives; c.lives = run.lives; }
    let pk = 'small', ptxt = '小马力欧';
    if (p.starTime > 0) { pk = 'star'; ptxt = '无敌星!'; }
    else if (p.big) { pk = 'big'; ptxt = '超级马力欧'; }
    if (force || pk !== c.power) {
      el.hudPower.className = 'power-pill' + (pk === 'big' ? ' is-big' : (pk === 'star' ? ' is-star' : ''));
      el.hudPowerText.textContent = ptxt;
      c.power = pk;
    }
    const prog = clamp((p.x - lv.start.x) / Math.max(1, lv.goal.x - lv.start.x), 0, 1);
    if (force || Math.abs(prog - c.progress) > 0.0005) {
      const pct = (prog * 100).toFixed(1) + '%';
      el.progressFill.style.width = pct;
      el.progressRunner.style.left = pct;
      c.progress = prog;
    }
    if (p.starTime > 0) {
      if (el.starTimer.classList.contains('hidden')) el.starTimer.classList.remove('hidden');
      el.starBar.style.width = clamp(p.starTime / 9 * 100, 0, 100) + '%';
      const sec = p.starTime.toFixed(1) + 's';
      if (sec !== c.star) { el.starSeconds.textContent = sec; c.star = sec; }
    } else {
      if (!el.starTimer.classList.contains('hidden')) el.starTimer.classList.add('hidden');
      c.star = '';
    }
  }

  /* ======================================================================
     输入
     ====================================================================== */
  const JUMP_KEYS = ['Space', 'KeyJ'];
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyJ'];

  function clearAllInput() {
    G.input.keys.clear();
    G.input.jumpHeld = false;
    G.input.jumpBuffer = 0;
    G.drag = null;
    document.querySelectorAll('#mobile-controls .pressed').forEach((b) => b.classList.remove('pressed'));
  }
  function isKeyDown(code) { return G.input.keys.has(code); }

  function onKeyDown(e) {
    const code = e.code;
    const tag = (e.target && e.target.tagName) || '';
    if ((code === 'Space' || code === 'Enter') && tag === 'BUTTON') return; // 让按钮响应原生键盘操作
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
    MG.audio.unlock();

    if (code === 'Escape' || code === 'KeyP') {
      if (e.repeat) return;
      if (G.state === 'playing') pauseGame();
      else if (G.state === 'paused') resumeGame();
      else if (G.state === 'levels') goTitleFromLevels();
      return;
    }
    if (code === 'Enter' && !e.repeat) {
      if (G.state === 'title') { MG.audio.click(); startLevel(recommendedIndex()); }
      return;
    }
    if (code === 'KeyR' && !e.repeat) {
      if (G.state === 'playing' || G.state === 'paused') restartCurrentLevel();
      return;
    }
    if (G.state !== 'playing') return;
    if (JUMP_KEYS.includes(code)) {
      if (!e.repeat) {
        G.input.jumpBuffer = 0.14;
        G.input.jumpHeld = true;
      }
      G.input.keys.add(code);
      return;
    }
    if (MOVE_KEYS.includes(code)) G.input.keys.add(code);
  }
  function onKeyUp(e) {
    const code = e.code;
    G.input.keys.delete(code);
    if (JUMP_KEYS.includes(code)) {
      G.input.jumpHeld = JUMP_KEYS.some((k) => G.input.keys.has(k));
    }
  }

  function initInput() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      clearAllInput();
      if (G.state === 'playing') pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && G.state === 'playing') pauseGame();
    });

    // 移动端按钮
    document.querySelectorAll('#mobile-controls [data-key]').forEach((btn) => {
      const key = btn.dataset.key;
      const press = (e) => {
        e.preventDefault();
        e.stopPropagation();
        MG.audio.unlock();
        if (G.state !== 'playing') return;
        if (key === 'Space') {
          if (!btn.classList.contains('pressed')) {
            G.input.jumpBuffer = 0.14;
            G.input.jumpHeld = true;
          }
        }
        G.input.keys.add(key);
        btn.classList.add('pressed');
        try { btn.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      };
      const release = (e) => {
        if (e) { e.preventDefault(); }
        G.input.keys.delete(key);
        btn.classList.remove('pressed');
        if (key === 'Space') G.input.jumpHeld = JUMP_KEYS.some((k) => G.input.keys.has(k));
      };
      btn.addEventListener('pointerdown', press);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', () => release());
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });

    // 画布拖拽旋转视角 + 滚轮缩放
    const canvas = $('game-canvas');
    canvas.addEventListener('pointerdown', (e) => {
      MG.audio.unlock();
      if (G.state !== 'playing') return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      G.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!G.drag || G.drag.id !== e.pointerId || G.state !== 'playing') return;
      const dx = e.clientX - G.drag.x, dy = e.clientY - G.drag.y;
      G.drag.x = e.clientX; G.drag.y = e.clientY;
      G.cam.tYaw -= dx * 0.0046;
      G.cam.tPitch = clamp(G.cam.tPitch + dy * 0.0034, 0.2, 1.12);
    });
    const endDrag = (e) => {
      if (G.drag && (e.pointerId === undefined || G.drag.id === e.pointerId)) G.drag = null;
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      if (G.state !== 'playing') return;
      e.preventDefault();
      G.cam.tDist = clamp(G.cam.tDist + e.deltaY * 0.0085, 9, 22);
    }, { passive: false });

    // 任意位置首次交互解锁音频
    window.addEventListener('pointerdown', () => { MG.audio.unlock(); }, { capture: true, passive: true });
    window.addEventListener('touchstart', () => { document.body.classList.add('touch'); }, { passive: true });
  }

  /* ======================================================================
     物理与碰撞
     ====================================================================== */
  const STEP_HEIGHT = 0.55;

  function overlapXZ(x, z, r, col, eps) {
    eps = eps || 0.001;
    return x + r > col.minX + eps && x - r < col.maxX - eps && z + r > col.minZ + eps && z - r < col.maxZ - eps;
  }

  function moveHorizontalAxis(axis, delta, p) {
    if (!delta) return;
    const r = p.radius, H = p.height;
    const cols = G.world.colliders;
    p[axis] += delta;
    const hits = [];
    const y0 = p.y + 0.06, y1 = p.y + H;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      if (overlapXZ(p.x, p.z, r, c) && y1 > c.minY + 0.02 && y0 < c.maxY - 0.02) hits.push(c);
    }
    if (!hits.length) return;

    // 尝试自动跨上小台阶
    if (p.grounded) {
      let maxTop = -Infinity, canStep = true;
      for (let i = 0; i < hits.length; i++) {
        const c = hits[i];
        const riseH = c.maxY - p.y;
        if (riseH > 0.001 && riseH <= STEP_HEIGHT + 0.02) maxTop = Math.max(maxTop, c.maxY);
        else { canStep = false; break; }
      }
      if (canStep && maxTop > -Infinity) {
        let blocked = false;
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (!c.active) continue;
          if (overlapXZ(p.x, p.z, r, c) && maxTop + H > c.minY + 0.02 && maxTop + 0.05 < c.maxY - 0.02) { blocked = true; break; }
        }
        if (!blocked) { p.y = maxTop; return; }
      }
    }

    if (axis === 'x') {
      if (delta > 0) {
        let m = Infinity;
        for (let i = 0; i < hits.length; i++) m = Math.min(m, hits[i].minX);
        p.x = m - r - 0.002;
      } else {
        let m = -Infinity;
        for (let i = 0; i < hits.length; i++) m = Math.max(m, hits[i].maxX);
        p.x = m + r + 0.002;
      }
      p.vx = 0;
    } else {
      if (delta > 0) {
        let m = Infinity;
        for (let i = 0; i < hits.length; i++) m = Math.min(m, hits[i].minZ);
        p.z = m - r - 0.002;
      } else {
        let m = -Infinity;
        for (let i = 0; i < hits.length; i++) m = Math.max(m, hits[i].maxZ);
        p.z = m + r + 0.002;
      }
      p.vz = 0;
    }
  }

  function moveVertical(p, dt) {
    const r = p.radius, H = p.height;
    const cols = G.world.colliders;
    const prevY = p.y;
    const dy = p.vy * dt;

    if (p.vy <= 0) {
      const newY = prevY + dy;
      let top = -Infinity, landCol = null;
      const rr = r * 0.86;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (!c.active) continue;
        if (!overlapXZ(p.x, p.z, rr, c)) continue;
        if (c.maxY <= prevY + 0.12 && c.maxY >= newY - 0.001) {
          if (c.maxY > top) { top = c.maxY; landCol = c; }
        }
      }
      if (landCol) {
        const wasGrounded = p.grounded;
        const impact = -p.vy;
        p.y = top;
        p.vy = 0;
        p.grounded = true;
        p.groundPlatform = landCol.plat || null;
        p.coyote = 0.11;
        p.jumping = false;
        p.landedThisFrame = true;
        if (!wasGrounded) onPlayerLand(p, impact);
        return true;
      }
      p.y = newY;
      p.grounded = false;
      p.groundPlatform = null;
      return false;
    }

    // 上升：检查头顶碰撞
    const newY = prevY + dy;
    const headPrev = prevY + H, headNew = newY + H;
    let ceil = Infinity, ceilCol = null;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.active) continue;
      if (!overlapXZ(p.x, p.z, r, c)) continue;
      if (c.minY >= headPrev - 0.06 && c.minY < headNew - 0.001) {
        if (c.minY < ceil) { ceil = c.minY; ceilCol = c; }
      }
    }
    if (ceilCol) {
      p.y = ceil - H;
      p.vy = 0;
      p.jumping = false;
      p.grounded = false;
      p.groundPlatform = null;
      if (ceilCol.isBlock) handleBlockHit(ceilCol.block, p);
      else { MG.audio.blockBump(); G.cam.shake = Math.max(G.cam.shake, 0.05); }
      return false;
    }
    p.y = newY;
    return false;
  }

  function onPlayerLand(p, impact) {
    if (impact > 6) {
      const cols = G.world.theme.particles === 'dust'
        ? ['#ffe7bd', '#fff4df', '#e9c690']
        : (G.world.theme.particles === 'fireflies' ? ['#b6a8ff', '#8fe6ff', '#e8e2ff'] : ['#ffffff', '#eef7ff', '#dff0df']);
      spawnBurst({ x: p.x, y: p.y + 0.06, z: p.z }, { count: Math.min(9, 3 + Math.floor(impact * 0.35)), colors: cols, speed: 2.2, up: 0.9, gravity: 3.2, life: 0.34, size: 0.13, geo: 'puff', additive: false, drag: 2.2, spreadX: 0.45, spreadZ: 0.45 });
    }
    if (impact > 13) G.cam.shake = Math.max(G.cam.shake, Math.min(0.22, impact * 0.008));
  }

  function doJump(p) {
    p.vy = p.big ? 11.7 : 11.4;
    p.grounded = false;
    p.groundPlatform = null;
    p.coyote = 0;
    p.jumpBuffer = 0;
    p.jumping = true;
    p.landedThisFrame = false;
    MG.audio.jump(p.big);
    spawnBurst({ x: p.x, y: p.y + 0.08, z: p.z }, {
      count: 5, colors: ['#ffffff', '#eef7ff'], speed: 1.7, up: 0.7, gravity: 2.6, life: 0.32, size: 0.12,
      geo: 'puff', additive: false, drag: 2.4, spreadX: 0.4, spreadZ: 0.4
    });
  }

  function updatePlayer(dt) {
    const p = G.player, inp = G.input;
    if (!p) return;
    const scale = p.big ? 1.33 : 1.0;
    p.radius = 0.34 * scale;
    p.height = 1.6 * scale;
    p.landedThisFrame = false;

    if (p.invulnTime > 0) p.invulnTime = Math.max(0, p.invulnTime - dt);
    if (p.hurtLock > 0) p.hurtLock = Math.max(0, p.hurtLock - dt);
    if (p.starTime > 0) {
      p.starTime = Math.max(0, p.starTime - dt);
      if (p.starTime === 0) showToast('⭐ 无敌星时间结束', '', 1200);
    }
    inp.jumpBuffer = Math.max(0, inp.jumpBuffer - dt);

    if (p.dead) { updateDeath(p, dt); return; }
    if (p.victory) { p.vx = 0; p.vz = 0; return; }

    // 随移动平台移动
    if (p.grounded && p.groundPlatform && p.groundPlatform.move) {
      const pl = p.groundPlatform;
      p.x += pl.deltaX; p.y += pl.deltaY; p.z += pl.deltaZ;
    }

    // 相机相对移动方向
    const f = ((isKeyDown('KeyW') || isKeyDown('ArrowUp')) ? 1 : 0) - ((isKeyDown('KeyS') || isKeyDown('ArrowDown')) ? 1 : 0);
    const s = ((isKeyDown('KeyD') || isKeyDown('ArrowRight')) ? 1 : 0) - ((isKeyDown('KeyA') || isKeyDown('ArrowLeft')) ? 1 : 0);
    const running = isKeyDown('ShiftLeft') || isKeyDown('ShiftRight');
    const hasInput = (f !== 0 || s !== 0) && p.hurtLock <= 0;
    let dirX = 0, dirZ = 0;
    if (hasInput) {
      const yaw = G.cam.yaw;
      const fx = Math.cos(yaw), fz = -Math.sin(yaw);
      const rx = Math.sin(yaw), rz = Math.cos(yaw);
      dirX = fx * f + rx * s;
      dirZ = fz * f + rz * s;
      const len = Math.hypot(dirX, dirZ) || 1;
      dirX /= len; dirZ /= len;
    }
    const maxSpeed = running ? 8.7 : 5.8;
    const rate = p.grounded ? 44 : 20;
    if (p.hurtLock > 0) {
      const k = Math.exp(-2.2 * dt);
      p.vx *= k; p.vz *= k;
    } else {
      const acc = hasInput ? rate : (p.grounded ? 38 : 4);
      p.vx = approach(p.vx, hasInput ? dirX * maxSpeed : 0, acc * dt);
      p.vz = approach(p.vz, hasInput ? dirZ * maxSpeed : 0, acc * dt);
    }
    p.moving = hasInput;
    if (hasInput) {
      const targetHeading = Math.atan2(-dirZ, dirX);
      p.heading = angleDamp(p.heading, targetHeading, 14, dt);
    }

    // 跳跃（含土狼时间与输入缓冲）
    if (inp.jumpBuffer > 0 && (p.grounded || p.coyote > 0) && p.hurtLock <= 0) {
      doJump(p);
    }

    // 水平移动
    const dx = p.vx * dt, dz = p.vz * dt;
    if (dx !== 0) moveHorizontalAxis('x', dx, p);
    if (dz !== 0) moveHorizontalAxis('z', dz, p);

    // 重力与垂直移动
    if (p.grounded && p.vy <= 0 && !p.jumping) p.vy = -2.0;
    if (!p.grounded) {
      const g = (p.vy > 0 && p.jumping && inp.jumpHeld) ? 23 : (p.vy > 0 ? 46 : 34);
      p.vy = Math.max(-30, p.vy - g * dt);
    }
    const wasGrounded = p.grounded;
    p.prevY = p.y;
    p.prevVy = p.vy;
    const landed = moveVertical(p, dt);
    if (p.grounded) {
      p.coyote = 0.11;
      if (landed) p.combo = 0;
    } else {
      if (wasGrounded) p.coyote = 0.11;
      else p.coyote = Math.max(0, p.coyote - dt);
    }

    // 奔跑扬尘
    p.stepDust -= dt;
    if (p.grounded && p.moving && p.stepDust <= 0 && Math.hypot(p.vx, p.vz) > 6.3) {
      p.stepDust = 0.15;
      const c = G.world.theme.particles === 'dust' ? ['#ffe5b8', '#fff2d8'] : (G.world.theme.particles === 'fireflies' ? ['#8f86e8', '#bcb2ff'] : ['#fff7de', '#e9f6e4']);
      spawnBurst({ x: p.x - dirX * 0.3, y: p.y + 0.06, z: p.z - dirZ * 0.3 }, { count: 2, colors: c, speed: 1.1, up: 0.5, gravity: 2, life: 0.3, size: 0.11, geo: 'puff', additive: false, drag: 2.2, spreadX: 0.25, spreadZ: 0.25 });
    }

    p.speedRatio = Math.hypot(p.vx, p.vz) / 5.8;

    if (p.y < G.level.killY) { diePlayer(true); return; }

    // 更新角色外观（放在这里以便死亡/暂停状态也能正确同步）
    syncPlayerModel(dt);
  }

  function updateDeath(p, dt) {
    p.deathTimer -= dt;
    if (p.fell) {
      p.vy = Math.min(p.vy, -10);
      p.y += p.vy * dt;
    } else {
      p.vy -= 32 * dt;
      p.y += p.vy * dt;
    }
    syncPlayerModel(dt);
    if (p.deathTimer <= 0) {
      if (G.run.lives > 0) respawnPlayer();
      else triggerGameOver();
    }
  }

  /* ======================================================================
     伤害、死亡、复活、过关
     ====================================================================== */
  function hurtPlayer(kx, kz, enemy) {
    const p = G.player;
    if (!p || p.dead || p.victory || p.invulnTime > 0 || p.starTime > 0 || G.state !== 'playing') return;
    if (p.big) {
      p.big = false;
      p.invulnTime = 2.5;
      p.hurtLock = 0.36;
      p.vx = kx * 6.8;
      p.vz = kz * 6.8;
      p.vy = 5.8;
      p.grounded = false;
      p.groundPlatform = null;
      p.jumping = false;
      p.landedThisFrame = false;
      MG.audio.powerdown();
      flashDamage();
      G.cam.shake = Math.max(G.cam.shake, 0.5);
      showToast('😵 被撞小了！小心别再受伤', 'warn', 1500);
      spawnBurst({ x: p.x, y: p.y + 1.1, z: p.z }, { count: 12, colors: ['#ffffff', '#ffd6cf', '#ff8d80', '#ffe45c'], speed: 4.2, up: 2.2, gravity: 9, life: 0.55, size: 0.17, geo: 'star', drag: 1.4 });
      updateHUD(true);
    } else {
      diePlayer(false);
    }
  }

  function diePlayer(fell) {
    const p = G.player;
    if (!p || p.dead || p.victory || G.state !== 'playing') return;
    p.dead = true;
    p.fell = !!fell;
    p.deathTimer = fell ? 0.85 : 1.55;
    p.vx = 0; p.vz = 0; p.hurtLock = 0; p.jumping = false;
    if (!fell) p.vy = 10.2; else p.vy = Math.min(p.vy, -10);
    G.run.lives = Math.max(0, G.run.lives - 1);
    clearAllInput();
    MG.audio.die();
    clearMusicTimer();
    MG.audio.stopMusic();
    flashDamage();
    G.cam.shake = Math.max(G.cam.shake, 0.42);
    showToast(fell ? '💧 掉下去了！' : '💥 哎呀，被击中了！', 'warn', 1000);
    pulse(el.livesPill, 'shake', 420);
    updateHUD(true);
  }

  function respawnPlayer() {
    const p = G.player;
    if (!p || G.state !== 'playing') return;
    const rs = G.run.respawn || G.level.start;
    p.dead = false; p.fell = false; p.victory = false;
    p.big = false; p.starTime = 0; p.invulnTime = 2.3; p.hurtLock = 0;
    p.jumping = false; p.grounded = false; p.groundPlatform = null;
    p.x = rs.x; p.y = rs.y + 0.06; p.z = rs.z;
    p.vx = 0; p.vy = 0; p.vz = 0;
    p.heading = 0; p.combo = 0; p.prevY = p.y; p.prevVy = 0; p.landedThisFrame = false; p.deathTimer = 0; p.stepDust = 0;
    p.model.resetPose();
    p.model.scaleCur = 1;
    p.model.group.scale.setScalar(1);
    p.model.starActive = false;
    p.model.setStarColors(false);
    p.model.aura.visible = false;
    G.cam.shake = 0;
    snapCameraPlay();
    quickFadeBlink();
    showToast(G.run.checkpoint >= 0 ? '🚩 从检查点重新出发！' : '💪 再来一次！', '', 1300);
    MG.audio.checkpoint();
    updateHUD(true);
    startLevelMusic(G.level.theme, 380);
  }

  function triggerGameOver() {
    if (G.state !== 'playing') return;
    G.state = 'gameover';
    clearAllInput();
    clearMusicTimer();
    MG.audio.stopMusic();
    MG.audio.gameover();
    leavePlayingUI();
    showOnlyScreen('screen-gameover');
    if (el.hud) el.hud.classList.add('hidden');
    refreshTitleUI();
  }

  function finishLevel() {
    if (G.state !== 'playing') return;
    const p = G.player, gp = G.world.goal;
    clearAllInput();
    clearMusicTimer();
    MG.audio.stopMusic();
    G.state = 'finishing';
    G.finishingT = 0;
    p.victory = true; p.dead = false;
    p.vx = 0; p.vz = 0; p.vy = 0;
    p.invulnTime = 0; p.hurtLock = 0; p.jumping = false; p.grounded = true; p.groundPlatform = null;
    p.starTime = 0; p.starFx = 0;
    if (p.y > gp.y) p.y = gp.y;
    if (p.x > gp.x - 0.35) p.x = gp.x - 0.35;
    leavePlayingUI();
    G.cam.shake = Math.max(G.cam.shake, 0.16);
    MG.audio.complete();
    spawnConfetti(gp);
    spawnBurst({ x: gp.x, y: gp.y + 5.9, z: gp.z }, { count: 18, colors: ['#ffe45c', '#fff3b0', '#ffffff'], speed: 3.6, up: 2.2, gravity: 1.6, life: 1.2, size: 0.2, geo: 'star', drag: 1.0, spread: 1.2 });
    if (el.starTimer) el.starTimer.classList.add('hidden');
    updateHUD(true);
  }

  function showComplete() {
    if (G.state !== 'finishing') return;
    G.state = 'complete';
    const lv = G.level, p = G.player;
    const elapsed = G.run.elapsed;
    const timeBonus = Math.max(0, Math.round((lv.parTime * 1.6 - elapsed) * 20));
    const finalScore = G.run.score + timeBonus;
    const coinsOk = G.run.coins >= lv.parCoins;
    const timeOk = elapsed <= lv.parTime;
    const stars = 1 + (coinsOk ? 1 : 0) + (timeOk ? 1 : 0);

    const prev = getRecord(lv.id) || { cleared: false, bestScore: 0, bestTime: Infinity, bestStars: 0, bestCoins: 0 };
    const prevTime = (prev.bestTime == null || !isFinite(prev.bestTime)) ? Infinity : prev.bestTime;
    const newBest = finalScore > (prev.bestScore || 0);
    const record = {
      cleared: true,
      bestScore: Math.max(prev.bestScore || 0, finalScore),
      bestTime: Math.min(prevTime, Math.round(elapsed * 10) / 10),
      bestStars: Math.max(prev.bestStars || 0, stars),
      bestCoins: Math.max(prev.bestCoins || 0, G.run.coins),
      totalCoins: lv.totalCoins
    };
    G.save.records[lv.id] = record;
    persistSave();

    $('complete-world').textContent = 'WORLD ' + lv.world + ' · ' + lv.name + ' · ' + lv.en;
    $('complete-title').textContent = stars === 3 ? '完美通关！三星达成！' : (stars === 2 ? '关卡通过！表现出色！' : '关卡通过！继续加油！');
    $('result-score').textContent = formatNumber(finalScore);
    $('result-score-note').textContent = '含时间奖励 +' + formatNumber(timeBonus);
    $('result-coins').textContent = G.run.coins + ' / ' + lv.totalCoins;
    $('result-coins-note').textContent = '收集目标 ' + lv.parCoins + ' 枚 ' + (coinsOk ? '✓' : '· 未达成');
    $('result-time').textContent = formatTime(elapsed);
    $('result-time-note').textContent = '限时目标 ' + formatTime(lv.parTime) + ' ' + (timeOk ? '✓' : '· 未达成');
    $('result-best').textContent = newBest ? '🎉 新纪录！' : ('历史最佳：' + formatNumber(record.bestScore) + ' 分');

    G.nextIndex = lv.index + 1 < LEVELS.length ? lv.index + 1 : -1;
    const nextBtn = $('btn-next-level');
    nextBtn.textContent = G.nextIndex >= 0 ? '下一关 →' : '返回冒险地图';

    const starWrap = $('complete-stars');
    starWrap.innerHTML = '';
    G.timers.stars.forEach((t) => clearTimeout(t));
    G.timers.stars = [];
    const starEls = [];
    for (let i = 0; i < 3; i++) {
      const s = document.createElement('span');
      s.textContent = '★';
      starWrap.appendChild(s);
      starEls.push(s);
    }
    for (let i = 0; i < stars; i++) {
      G.timers.stars.push(setTimeout(() => { starEls[i].classList.add('on'); MG.audio.click(); }, 220 + i * 230));
    }

    // 若玩家之前体型很大，胜利姿势保持当前外观即可
    leavePlayingUI();
    if (el.hud) el.hud.classList.add('hidden');
    showOnlyScreen('screen-complete');
    refreshTitleUI();
    G.finishingT = 0;
  }

  /* ======================================================================
     砖块、拾取物、敌人检查
     ====================================================================== */
  function handleBlockHit(block, p) {
    if (!block || !block.collider.active) return;
    if (block.type === 'brick') {
      if (p.big) {
        block.collider.active = false;
        block.group.visible = false;
        G.run.score += 50;
        addPopup('+50', block.x, block.y + 0.95, block.z, '#ffe0a0');
        MG.audio.brickBreak();
        G.cam.shake = Math.max(G.cam.shake, 0.26);
        spawnBurst({ x: block.x, y: block.y, z: block.z }, {
          count: 16, colors: ['#c95a26', '#e07a3a', '#a8451c', '#f0b07b'], speed: 6.2, up: 4.6, gravity: 22, life: 0.95, size: 0.22, geo: 'box', additive: false, drag: 0.4, spreadX: 0.7, spreadY: 0.7, spreadZ: 0.7
        });
        updateHUD(true);
      } else {
        W.bumpBlock(block);
        MG.audio.blockBump();
        G.cam.shake = Math.max(G.cam.shake, 0.08);
      }
      return;
    }
    if (block.used) {
      W.bumpBlock(block);
      MG.audio.blockBump();
      return;
    }
    block.used = true;
    W.bumpBlock(block);
    const used = G.world.blockMats.used;
    block.mesh.material = [used, used, used, used, used, used];
    if (block.item === 'mushroom' || block.item === 'star') {
      W.spawnPowerup(G.world, block.item, block.x, block.y + 0.72, block.z);
      MG.audio.powerupAppear();
      showToast(block.item === 'mushroom' ? '🍄 超级蘑菇出现了！' : '⭐ 无敌星出现了！', 'gold', 1400);
      spawnBurst({ x: block.x, y: block.y + 0.8, z: block.z }, { count: 12, colors: ['#fff3b0', '#ffe45c', '#ffffff'], speed: 3.2, up: 2.2, gravity: 4, life: 0.65, size: 0.16, geo: 'star', drag: 1.2 });
    } else {
      G.run.coins += 1;
      G.run.score += 100;
      MG.audio.coin();
      spawnCoinPop(block.x, block.y + 0.68, block.z);
      addPopup('+100', block.x, block.y + 1.2, block.z, '#ffe45c');
      spawnBurst({ x: block.x, y: block.y + 0.7, z: block.z }, { count: 8, colors: ['#ffe45c', '#fff3b0', '#ffffff'], speed: 2.8, up: 2.2, gravity: 5, life: 0.5, size: 0.14, geo: 'star', drag: 1.2 });
      updateHUD(false);
    }
  }

  function collectCoin(coin) {
    const p = G.player;
    coin.alive = false;
    if (coin.group.parent) coin.group.parent.remove(coin.group);
    G.run.coins += 1;
    G.run.score += 100;
    MG.audio.coin();
    addPopup('+100', coin.x, coin.baseY + 0.45, coin.z, '#ffe45c');
    spawnBurst({ x: coin.x, y: coin.baseY, z: coin.z }, { count: 7, colors: ['#ffe45c', '#fff5b8', '#ffffff'], speed: 2.8, up: 2.0, gravity: 4.5, life: 0.42, size: 0.14, geo: 'star', drag: 1.5 });
    updateHUD(false);
  }

  function collectItem(item) {
    const p = G.player;
    item.alive = false;
    if (item.group.parent) item.group.parent.remove(item.group);
    G.run.score += 1000;
    addPopup('+1000', item.x, item.y + 0.65, item.z, item.kind === 'star' ? '#ffe45c' : '#ffb8a8');
    if (item.kind === 'mushroom') {
      MG.audio.powerup();
      if (!p.big) {
        p.big = true;
        p.hurtLock = 0.12;
        p.invulnTime = Math.max(p.invulnTime, 0.8);
        showToast('🍄 变大啦！可以撞碎砖块了', 'good', 1600);
      } else {
        showToast('🍄 能量满满！', 'good', 1200);
      }
      spawnBurst({ x: item.x, y: item.y, z: item.z }, { count: 16, colors: ['#ffd0c8', '#ffffff', '#ffe45c', '#ff8d80'], speed: 4.4, up: 2.6, gravity: 5, life: 0.75, size: 0.18, geo: 'star', drag: 1.2 });
      G.cam.shake = Math.max(G.cam.shake, 0.16);
    } else if (item.kind === 'star') {
      p.starTime = 9.0;
      p.invulnTime = 0;
      MG.audio.star();
      showToast('⭐ 无敌星！9 秒内横冲直撞', 'gold', 1800);
      spawnBurst({ x: item.x, y: item.y, z: item.z }, { count: 22, colors: ['#ff6b6b', '#ffd234', '#7dff8a', '#6ec7ff', '#d59bff', '#ffffff'], speed: 5.2, up: 2.8, gravity: 2.5, life: 0.9, size: 0.2, geo: 'star', drag: 1.4 });
      G.cam.shake = Math.max(G.cam.shake, 0.2);
    }
    updateHUD(false);
  }

  function checkPickups() {
    const p = G.player, w = G.world;
    if (!p || p.dead || p.victory) return;
    const pcx = p.x, pcz = p.z;
    const pTop = p.y + p.height;
    const coinR = p.big ? 1.04 : 0.92;
    for (let i = 0; i < w.coins.length; i++) {
      const c = w.coins[i];
      if (!c.alive) continue;
      const dx = c.x - pcx, dz = c.z - pcz;
      if (dx * dx + dz * dz > coinR * coinR) continue;
      if (c.baseY < p.y - 0.38 || c.baseY > pTop + 0.58) continue;
      collectCoin(c);
    }
    for (let i = 0; i < w.items.length; i++) {
      const it = w.items[i];
      if (!it.alive || it.mode !== 'rest') continue;
      const dx = it.x - pcx, dz = it.z - pcz;
      const itemR = p.big ? 1.1 : 0.98;
      if (dx * dx + dz * dz > itemR * itemR) continue;
      const dy = it.y - (p.y + p.height * 0.5);
      if (Math.abs(dy) > (p.big ? 1.55 : 1.3)) continue;
      collectItem(it);
    }
  }

  function defeatEnemy(e, reason) {
    if (!e.alive) return;
    e.alive = false;
    e.dying = true;
    e.deathT = 0;
    if (reason === 'star') MG.audio.kick();
  }

  function checkEnemies() {
    const p = G.player, w = G.world;
    if (!p || p.dead || p.victory) return;
    const r = p.radius, H = p.height;
    for (let i = 0; i < w.enemies.length; i++) {
      const e = w.enemies[i];
      if (!e.alive || e.dying || e.removed) continue;
      const isFlyer = e.kind === 'flyer';
      const ecy = isFlyer ? e.y : e.y + 0.45;
      const eHalfH = isFlyer ? 0.4 : 0.45;
      const er = 0.43;
      const dx = p.x - e.x, dz = p.z - e.z;
      if (dx * dx + dz * dz > 4.0) continue;
      if (Math.abs(dx) > r + er || Math.abs(dz) > r + er) continue;
      const eTop = ecy + eHalfH, eBot = ecy - eHalfH;
      const pTop = p.y + H;
      if (p.y >= eTop - 0.015 || pTop <= eBot + 0.015) continue;

      // 无敌星：直接撞飞
      if (p.starTime > 0) {
        defeatEnemy(e, 'star');
        G.run.score += 200;
        addPopup('+200', e.x, ecy + 0.75, e.z, '#ffe45c');
        spawnBurst({ x: e.x, y: ecy, z: e.z }, { count: 10, colors: ['#ffe45c', '#ff9a3c', '#ffffff', '#ff7b7b'], speed: 4.6, up: 2.4, gravity: 10, life: 0.5, size: 0.17, geo: 'star', drag: 1.2 });
        updateHUD(false);
        continue;
      }

      // 踩头判定
      const downSpeed = p.grounded ? (p.landedThisFrame ? p.prevVy : 0) : p.vy;
      if (downSpeed < -0.6 && p.prevY >= eTop - 0.34) {
        defeatEnemy(e, 'stomp');
        p.combo = Math.min(5, (p.combo || 0) + 1);
        const pts = 200 * p.combo;
        G.run.score += pts;
        addPopup('+' + pts, e.x, ecy + 0.8, e.z, p.combo > 1 ? '#ffd234' : '#ffffff');
        p.vy = G.input.jumpHeld ? 11.5 : 9.7;
        p.grounded = false;
        p.groundPlatform = null;
        p.jumping = true;
        p.landedThisFrame = false;
        p.y = Math.max(p.y, eTop + 0.03);
        MG.audio.stomp();
        G.cam.shake = Math.max(G.cam.shake, 0.13);
        spawnBurst({ x: e.x, y: eTop, z: e.z }, { count: 9, colors: ['#fff2c8', '#ffd234', '#ffffff', '#ffb07b'], speed: 3.4, up: 2.2, gravity: 10, life: 0.46, size: 0.15, geo: 'star', drag: 1.3 });
        updateHUD(false);
        continue;
      }

      // 受伤
      if (p.invulnTime <= 0 && p.hurtLock <= 0) {
        let kx = dx, kz = dz;
        const len = Math.hypot(kx, kz) || 1;
        kx /= len; kz /= len;
        hurtPlayer(kx, kz, e);
        if (p.dead) break;
      }
    }
  }

  function checkCheckpoints() {
    const p = G.player, w = G.world;
    if (!p || p.dead || p.victory) return;
    for (let i = w.checkpoints.length - 1; i >= 0; i--) {
      const cp = w.checkpoints[i];
      if (cp.index <= G.run.checkpoint || cp.active) continue;
      if (p.x >= cp.x - 0.25 && Math.abs(p.z - cp.z) < 3.4 && Math.abs(p.y - cp.y) < 1.9) {
        G.run.checkpoint = cp.index;
        G.run.respawn = { x: cp.x, y: cp.y + 0.04, z: cp.z };
        W.activateCheckpoint(cp);
        MG.audio.checkpoint();
        showToast('🚩 检查点已激活！', 'good', 1500);
        addPopup('CHECK!', cp.x, cp.y + 3.1, cp.z, '#8ff0ff');
        spawnBurst({ x: cp.x, y: cp.y + 2.3, z: cp.z }, { count: 16, colors: ['#ffe45c', '#ffffff', '#8ff0ff', '#7dff8a'], speed: 3.4, up: 2.6, gravity: 2.6, life: 0.85, size: 0.16, geo: 'star', drag: 1.2, spread: 0.6 });
        updateHUD(false);
        break;
      }
    }
  }

  function checkGoal() {
    const p = G.player, gp = G.world.goal;
    if (!p || !gp || p.dead || p.victory) return;
    if (Math.abs(p.x - gp.x) < 0.95 && Math.abs(p.z - gp.z) < 1.2 && p.y > gp.y - 0.6 && p.y < gp.y + 3.8) {
      finishLevel();
    }
  }

  function updateStarFx(dt) {
    const p = G.player;
    if (!p || p.starTime <= 0 || p.dead) return;
    p.starFx -= dt;
    if (p.starFx <= 0) {
      p.starFx = 0.065;
      const cols = ['#ffe45c', '#ff8ad8', '#7fe9ff', '#9dff8a', '#ffffff'];
      spawnBurst({
        x: p.x - Math.cos(p.heading) * 0.3, y: p.y + (p.big ? 1.05 : 0.78), z: p.z + Math.sin(p.heading) * 0.3
      }, { count: 1, colors: cols, speed: 0.9, up: 0.8, gravity: 1.0, life: 0.5, size: 0.15, geo: 'star', drag: 1.4 });
    }
  }

  /* 生成硬币弹出特效（由 addPopup 触发时使用，保留给扩展） */
  function popStarBurst(x, y, z) {
    spawnBurst({ x: x, y: y, z: z }, { count: 20, colors: ['#ffe45c', '#fff3b0', '#ffb84d'], speed: 4.5, up: 3, gravity: 5, life: 0.8, size: 0.18, geo: 'star' });
  }

  /* ======================================================================
     关卡生命周期
     ====================================================================== */
  function buildAndPlay(index) {
    const lv = LEVELS[index];
    disposeCurrentWorld();
    clearAllInput();
    clearTimeout(G.timers.intro);
    clearTimeout(G.timers.toast);
    clearTimeout(G.timers.hint);
    G.levelIndex = index;
    G.level = lv;
    G.musicTheme = lv.theme;

    const world = W.buildLevelScene(lv, { attract: false });
    G.world = world;
    G.scene.add(world.root);
    applyTheme(lv.theme);

    const model = new W.PlayerModel();
    world.root.add(model.group);
    G.player = createPlayerState(lv, model);

    G.run = {
      score: 0, coins: 0, lives: 3, elapsed: 0, checkpoint: -1,
      respawn: { x: lv.start.x, y: lv.start.y, z: lv.start.z }
    };
    G.finishingT = 0;
    G.nextIndex = -1;
    G.lastHud = { coins: -1, score: '', time: '', lives: -1, power: '', progress: -1, star: '' };
    world.opts.focusPos = G.player;

    el.hudWorld.textContent = lv.world;
    el.hudLevel.textContent = lv.name;
    el.hudCoinsPar.textContent = '/ ' + lv.parCoins;
    el.starTimer.classList.add('hidden');
    if (el.toast) el.toast.classList.remove('show');
    if (el.stageIntro) el.stageIntro.classList.remove('show');

    syncPlayerModel(0.016);
    snapCameraPlay();

    G.state = 'playing';
    enterPlayingUI();
    updateHUD(true);
    setIntro(lv);

    MG.audio.unlock();
    MG.audio.start();
    startLevelMusic(lv.theme, 760);
  }

  function startLevel(index) {
    if (G.fading) return;
    index = clamp(typeof index === 'number' ? index : G.levelIndex, 0, LEVELS.length - 1);
    G.fading = true;
    G.state = 'transition';
    clearMusicTimer();
    MG.audio.stopMusic();
    clearAllInput();
    G.timers.stars.forEach((t) => clearTimeout(t));
    G.timers.stars = [];
    clearTimeout(G.timers.toast);
    if (el.toast) el.toast.classList.remove('show');
    clearTimeout(G.timers.intro);
    if (el.stageIntro) el.stageIntro.classList.remove('show');
    if (el.fade) el.fade.classList.add('show');
    clearTimeout(G.timers.fade);
    G.timers.fade = setTimeout(() => {
      G.timers.fade = null;
      try {
        buildAndPlay(index);
      } catch (err) {
        console.error(err);
        G.fading = false;
        G.state = 'title';
        if (el.fade) el.fade.classList.remove('show');
        leavePlayingUI();
        showOnlyScreen('screen-title');
        showToast('关卡加载失败：' + (err && err.message ? err.message : err), 'warn', 3000);
        return;
      }
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (el.fade) el.fade.classList.remove('show');
          G.fading = false;
        });
      });
    }, 250);
  }

  function restartCurrentLevel() {
    MG.audio.unlock();
    MG.audio.click();
    startLevel(G.levelIndex);
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    G.state = 'paused';
    clearAllInput();
    clearMusicTimer();
    MG.audio.pause();
    MG.audio.stopMusic();
    leavePlayingUI();
    showOnlyScreen('screen-pause');
  }

  function resumeGame() {
    if (G.state !== 'paused') return;
    MG.audio.unlock();
    MG.audio.click();
    hideAllScreens();
    G.state = 'playing';
    document.body.classList.add('playing');
    startLevelMusic(G.level.theme, 0);
    G.lastT = performance.now();
  }

  function openLevelSelect() {
    if (G.fading) return;
    MG.audio.click();
    clearMusicTimer();
    MG.audio.stopMusic();
    clearAllInput();
    G.timers.stars.forEach((t) => clearTimeout(t));
    G.timers.stars = [];
    const fromAttract = !!(G.world && G.world.opts && G.world.opts.attract);
    if (fromAttract) {
      G.state = 'levels';
      leavePlayingUI();
      if (el.hud) el.hud.classList.add('hidden');
      hideAllScreens();
      showOnlyScreen('screen-levels');
      populateLevels();
      refreshTitleUI();
      G.musicTheme = 'meadow';
      MG.audio.playMusic('meadow');
      return;
    }
    // 从关卡内返回：淡出并重建标题吸引场景
    G.fading = true;
    G.state = 'transition';
    leavePlayingUI();
    if (el.hud) el.hud.classList.add('hidden');
    clearTimeout(G.timers.intro);
    if (el.stageIntro) el.stageIntro.classList.remove('show');
    if (el.fade) el.fade.classList.add('show');
    clearTimeout(G.timers.fade);
    G.timers.fade = setTimeout(() => {
      G.timers.fade = null;
      try {
        buildAttractScene();
      } catch (err) {
        console.error(err);
        G.fading = false;
        if (el.fade) el.fade.classList.remove('show');
        return;
      }
      G.state = 'levels';
      hideAllScreens();
      showOnlyScreen('screen-levels');
      populateLevels();
      refreshTitleUI();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (el.fade) el.fade.classList.remove('show');
          G.fading = false;
        });
      });
    }, 250);
  }

  function goTitle() {
    if (G.fading) return;
    if (G.world && G.world.opts && G.world.opts.attract) {
      G.state = 'title';
      leavePlayingUI();
      if (el.hud) el.hud.classList.add('hidden');
      hideAllScreens();
      showOnlyScreen('screen-title');
      refreshTitleUI();
      G.musicTheme = 'meadow';
      MG.audio.playMusic('meadow');
      return;
    }
    G.fading = true;
    G.state = 'transition';
    leavePlayingUI();
    if (el.hud) el.hud.classList.add('hidden');
    if (el.fade) el.fade.classList.add('show');
    clearTimeout(G.timers.fade);
    G.timers.fade = setTimeout(() => {
      G.timers.fade = null;
      try { buildAttractScene(); } catch (err) { console.error(err); }
      G.state = 'title';
      hideAllScreens();
      showOnlyScreen('screen-title');
      refreshTitleUI();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (el.fade) el.fade.classList.remove('show');
          G.fading = false;
        });
      });
    }, 250);
  }
  function goTitleFromLevels() { goTitle(); }

  /* ======================================================================
     主循环
     ====================================================================== */
  function step(dt) {
    const st = G.state;
    if (st === 'paused' || st === 'boot') return;
    if (st === 'title' || st === 'levels') { updateAttract(dt); return; }
    const w = G.world, p = G.player;
    if (!w || !p) return;
    w.opts.focusPos = p;

    if (st === 'gameover') {
      W.updateAmbient(w, G.realTime, dt, G.camera.position);
      updateFx(dt);
      return;
    }

    W.updateAmbient(w, G.realTime, dt, G.camera.position);

    if (st === 'playing') {
      G.run.elapsed += dt;
      updatePlayer(dt);
      if (G.state === 'playing' && !p.dead && !p.victory) {
        checkPickups();
        checkEnemies();
        if (G.state === 'playing' && !p.dead && !p.victory) {
          checkCheckpoints();
          checkGoal();
        }
      }
      updateStarFx(dt);
      updateFx(dt);
      updateCamera(dt);
      updateHUD(false);
      return;
    }

    if (st === 'finishing') {
      G.finishingT += dt;
      const dx = G.camera.position.x - p.x, dz = G.camera.position.z - p.z;
      p.heading = angleDamp(p.heading, Math.atan2(-dz, dx), 7, dt);
      const k = clamp(G.finishingT / 0.85, 0, 1);
      if (w.goal) w.goal.flagLift = 1 - Math.pow(1 - k, 3);
      syncPlayerModel(dt);
      updateFx(dt);
      updateCamera(dt);
      updateHUD(false);
      if (G.finishingT > 1.05) showComplete();
      return;
    }

    if (st === 'complete') {
      syncPlayerModel(dt);
      updateFx(dt);
      updateCamera(dt);
      return;
    }

    if (st === 'transition') {
      updateFx(dt);
      updateCamera(dt);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - G.lastT) / 1000;
    if (!isFinite(dt) || dt < 0) dt = 0.016;
    G.lastT = now;
    const gdt = Math.min(dt, 0.05);
    if (G.state !== 'paused' && G.state !== 'boot') G.realTime += gdt;
    dt = gdt;
    try { step(dt); } catch (err) { console.error(err); }
    if (G.renderer && G.scene && G.camera) G.renderer.render(G.scene, G.camera);
  }

  /* ======================================================================
     DOM 引用与按钮绑定
     ====================================================================== */
  function initEls() {
    const ids = [
      'game-canvas', 'fade', 'damage-flash', 'hud', 'hud-world', 'hud-level', 'hud-progress-fill', 'hud-progress-runner',
      'hud-coins', 'hud-coins-par', 'hud-score', 'hud-time', 'hud-power', 'hud-power-text', 'hud-lives',
      'btn-sound-hud', 'btn-pause', 'star-timer', 'star-bar', 'star-seconds', 'toast', 'hint-bar',
      'stage-intro', 'intro-world', 'intro-name', 'intro-sub',
      'screen-title', 'btn-start', 'btn-levels', 'title-progress', 'btn-sound-title',
      'screen-levels', 'btn-levels-back', 'level-cards', 'btn-reset-save',
      'screen-pause', 'btn-resume', 'btn-restart', 'btn-pause-levels', 'btn-sound-pause',
      'screen-complete', 'complete-world', 'complete-title', 'complete-stars',
      'result-score', 'result-score-note', 'result-coins', 'result-coins-note', 'result-time', 'result-time-note', 'result-best',
      'btn-next-level', 'btn-replay', 'btn-complete-levels',
      'screen-gameover', 'btn-retry', 'btn-gameover-levels'
    ];
    ids.forEach((id) => {
      el[id.replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = $(id);
    });
    el.btnStartText = el.btnStart ? el.btnStart.querySelectorAll('span')[1] : null;
    el.progressFill = el.hudProgressFill;
    el.progressRunner = el.hudProgressRunner;
    el.coinPill = document.querySelector('.stat-coin');
    el.livesPill = document.querySelector('.lives-pill');
  }

  function handleResetSave() {
    const btn = el.btnResetSave;
    if (!btn) return;
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = '再点一次确认重置';
      clearTimeout(G.timers.resetBtn);
      G.timers.resetBtn = setTimeout(() => {
        if (btn) { delete btn.dataset.armed; btn.textContent = '重置存档'; }
      }, 3200);
      return;
    }
    delete btn.dataset.armed;
    clearTimeout(G.timers.resetBtn);
    G.save = defaultSave();
    persistSave();
    populateLevels();
    refreshTitleUI();
    btn.textContent = '✓ 已重置';
    G.timers.resetBtn = setTimeout(() => { if (btn) btn.textContent = '重置存档'; }, 1400);
  }

  function bindUI() {
    const on = (node, fn) => {
      if (!node) return;
      node.addEventListener('click', (e) => {
        // 点击后移除焦点，避免之后按 Space 跳跃时误触发按钮
        try { node.blur(); } catch (err) { /* ignore */ }
        fn(e);
      });
    };

    on(el.btnStart, () => { MG.audio.unlock(); MG.audio.click(); startLevel(recommendedIndex()); });
    on(el.btnLevels, () => openLevelSelect());
    on(el.btnLevelsBack, () => goTitleFromLevels());
    on(el.btnResetSave, () => handleResetSave());

    on(el.btnPause, () => pauseGame());
    on(el.btnResume, () => resumeGame());
    on(el.btnRestart, () => restartCurrentLevel());
    on(el.btnPauseLevels, () => openLevelSelect());

    const toggleSound = () => { MG.audio.unlock(); MG.audio.toggleMute(); syncSoundUI(); };
    on(el.btnSoundTitle, toggleSound);
    on(el.btnSoundPause, toggleSound);
    on(el.btnSoundHud, toggleSound);

    on(el.btnNextLevel, () => {
      MG.audio.click();
      if (G.nextIndex >= 0) startLevel(G.nextIndex);
      else openLevelSelect();
    });
    on(el.btnReplay, () => { MG.audio.click(); startLevel(G.levelIndex); });
    on(el.btnCompleteLevels, () => openLevelSelect());
    on(el.btnRetry, () => { MG.audio.click(); startLevel(G.levelIndex); });
    on(el.btnGameoverLevels, () => openLevelSelect());
  }

  /* ======================================================================
     启动
     ====================================================================== */
  function boot() {
    try {
      MG.Textures.init();
      initEls();
      G.save = loadSave();
      if (('ontouchstart' in window) || navigator.maxTouchPoints > 0) document.body.classList.add('touch');
      initRenderer();
      initInput();
      bindUI();
      MG.audio.onMuteChange = syncSoundUI;
      syncSoundUI();
      refreshTitleUI();
      if (el.hud) el.hud.classList.add('hidden');
      buildAttractScene();
      G.state = 'title';
      hideAllScreens();
      showOnlyScreen('screen-title');
      leavePlayingUI();
      G.lastT = performance.now();
      requestAnimationFrame(frame);
    } catch (err) {
      console.error(err);
      const d = document.querySelector('.title-desc');
      if (d) d.textContent = '初始化失败：' + (err && err.message ? err.message : err) + '。请使用支持 WebGL 的现代浏览器（Chrome / Edge / Firefox）打开本页面。';
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

