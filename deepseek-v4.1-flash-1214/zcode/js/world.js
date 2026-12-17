/* ==========================================================================
   3D 世界构建模块 — 场景、平台、敌人、道具、角色模型
   ========================================================================== */
(function () {
  'use strict';
  const MG = (window.MarioGame = window.MarioGame || {});
  const T = MG.Textures;
  const W = (MG.World = {});

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  function damp(cur, target, lambda, dt) {
    return lerp(cur, target, 1 - Math.exp(-lambda * dt));
  }
  function angleDamp(cur, target, lambda, dt) {
    let d = ((target - cur + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return cur + d * (1 - Math.exp(-lambda * dt));
  }

  /* ======================================================================
     共享资源
     ====================================================================== */
  let S = null;
  const matCache = {};

  function decorMat(color, opts) {
    const key = color + '|' + JSON.stringify(opts || {});
    if (matCache[key]) return matCache[key];
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.86, metalness: 0.0, flatShading: true }, opts || {}));
    m.userData.shared = true;
    matCache[key] = m;
    return m;
  }
  function glowMat(color, opacity) {
    const key = 'glow|' + color + '|' + opacity;
    if (matCache[key]) return matCache[key];
    const m = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    m.userData.shared = true;
    matCache[key] = m;
    return m;
  }
  function litMat(key, color, extra) {
    if (matCache[key]) return matCache[key];
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.55, metalness: 0.1 }, extra || {}));
    m.userData.shared = true;
    matCache[key] = m;
    return m;
  }

  function radialTexture(inner, outer, stops) {
    const size = 256;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    (stops || [[0, inner], [0.25, inner], [0.55, outer], [1, 'rgba(0,0,0,0)']]).forEach(([p, col]) => grd.addColorStop(p, col));
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.needsUpdate = true;
    return t;
  }

  function buildShared() {
    if (S) return S;
    S = {};

    /* 金币 */
    const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.1, 26);
    coinGeo.rotateZ(Math.PI / 2);
    const coinInnerGeo = new THREE.CylinderGeometry(0.235, 0.235, 0.118, 22);
    coinInnerGeo.rotateZ(Math.PI / 2);
    const coinSlotGeo = new THREE.BoxGeometry(0.13, 0.36, 0.085);
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc61c, metalness: 0.55, roughness: 0.28, emissive: 0x7a4600, emissiveIntensity: 0.5 });
    const coinInnerMat = new THREE.MeshStandardMaterial({ color: 0xffe36a, metalness: 0.45, roughness: 0.3, emissive: 0x8a5600, emissiveIntensity: 0.55 });
    const coinSlotMat = new THREE.MeshStandardMaterial({ color: 0xc98600, metalness: 0.5, roughness: 0.3, emissive: 0x4a2a00, emissiveIntensity: 0.4 });
    [coinGeo, coinInnerGeo, coinSlotGeo].forEach((g) => { g.userData.shared = true; });
    [coinMat, coinInnerMat, coinSlotMat].forEach((m) => { m.userData.shared = true; });

    /* 光晕贴图 */
    S.glowTex = radialTexture('rgba(255,255,255,0.95)', 'rgba(255,220,120,0.35)', [
      [0, 'rgba(255,255,255,0.95)'], [0.22, 'rgba(255,255,255,0.65)'], [0.55, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']
    ]);
    S.starGlowTex = radialTexture('rgba(255,244,170,0.95)', 'rgba(255,190,40,0.3)', [
      [0, 'rgba(255,250,210,0.95)'], [0.25, 'rgba(255,220,90,0.6)'], [0.6, 'rgba(255,180,40,0.16)'], [1, 'rgba(255,160,20,0)']
    ]);
    S.sunTex = radialTexture('rgba(255,255,255,1)', 'rgba(255,230,150,0.45)', [
      [0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,250,220,0.98)'], [0.26, 'rgba(255,232,160,0.72)'],
      [0.5, 'rgba(255,200,100,0.25)'], [1, 'rgba(255,180,70,0)']
    ]);
    S.moonTex = (function () {
      const size = 256; const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d');
      const grd = g.createRadialGradient(128, 128, 20, 128, 128, 128);
      grd.addColorStop(0, 'rgba(215,232,255,0.55)'); grd.addColorStop(0.4, 'rgba(170,200,255,0.2)'); grd.addColorStop(1, 'rgba(140,170,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, size, size);
      g.fillStyle = '#f2f5ff'; g.beginPath(); g.arc(128, 128, 56, 0, TAU); g.fill();
      g.fillStyle = 'rgba(160,178,220,0.55)';
      [[108, 112, 13], [146, 104, 9], [142, 146, 15], [112, 152, 8], [130, 130, 6]].forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); });
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.needsUpdate = true; return t;
    })();

    /* 通用几何 */
    S.sphere = new THREE.SphereGeometry(1, 12, 9);
    S.cone = new THREE.ConeGeometry(1, 1, 6);
    S.box = new THREE.BoxGeometry(1, 1, 1);
    [S.sphere, S.cone, S.box].forEach((g) => { g.userData.shared = true; });

    /* 物品材质 */
    S.starMat = new THREE.MeshStandardMaterial({ color: 0xffd82e, metalness: 0.35, roughness: 0.25, emissive: 0xffa800, emissiveIntensity: 0.6 });
    S.starMat.userData.shared = true;
    S.mushCapMat = litMat('mushCap', 0xe9302c, { roughness: 0.5, emissive: 0x3a0606, emissiveIntensity: 0.25 });
    S.mushStemMat = litMat('mushStem', 0xfff0d2, { roughness: 0.8 });
    S.mushSpotMat = litMat('mushSpot', 0xffffff, { roughness: 0.8 });

    S.coin = { geo: coinGeo, innerGeo: coinInnerGeo, slotGeo: coinSlotGeo, mat: coinMat, innerMat: coinInnerMat, slotMat: coinSlotMat };
    [coinGeo, coinInnerGeo, coinSlotGeo].forEach((g) => { g.userData.shared = true; });
    return S;
  }

  /* ======================================================================
     天空 / 远景 / 环境粒子
     ====================================================================== */
  function makeCloud(rng, mat) {
    const cloud = new THREE.Group();
    const n = 3 + Math.floor(rng() * 3);
    const base = 1.8 + rng() * 2.0;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(S.sphere, mat);
      const mid = i === Math.floor(n / 2);
      const s = (mid ? 1.35 : 0.8 + rng() * 0.45) * base;
      m.scale.set(s * 1.15, s * 0.68, s);
      m.position.set((i - (n - 1) / 2) * base * 1.15 + (rng() - 0.5) * 0.5, (rng() - 0.5) * base * 0.25, (rng() - 0.5) * base * 0.5);
      cloud.add(m);
    }
    return cloud;
  }

  function buildSky(level, theme, rng) {
    const group = new THREE.Group();
    group.name = 'sky';

    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(theme.skyTop) },
        midColor: { value: new THREE.Color(theme.skyMid) },
        bottomColor: { value: new THREE.Color(theme.skyBottom) }
      },
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; varying vec3 vDir; void main(){ float h = normalize(vDir).y; vec3 c = mix(bottomColor, midColor, smoothstep(-0.1, 0.2, h)); c = mix(c, topColor, smoothstep(0.13, 0.7, h)); gl_FragColor = vec4(c, 1.0); }'
    });
    skyMat.userData.own = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), skyMat);
    dome.frustumCulled = false; dome.renderOrder = -10;
    group.add(dome);

    // 星星（夜空）
    let starMatA = null, starMatB = null;
    if (theme.stars) {
      const mk = (count, size, opacity) => {
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const y = 0.03 + rng() * 0.92;
          const a = rng() * TAU;
          const r = Math.sqrt(Math.max(0, 1 - y * y));
          const rad = 380;
          pos[i * 3] = Math.cos(a) * r * rad;
          pos[i * 3 + 1] = y * rad;
          pos[i * 3 + 2] = Math.sin(a) * r * rad;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({ color: 0xe8f0ff, size: size, sizeAttenuation: false, transparent: true, opacity: opacity, depthWrite: false, fog: false });
        mat.userData.shared = true;
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false; pts.renderOrder = -9;
        group.add(pts);
        return mat;
      };
      starMatA = mk(460, 1.5, 0.85);
      starMatB = mk(90, 2.5, 0.95);
    }

    // 太阳 / 月亮
    let disc = null;
    if (theme.moon) {
      const m = new THREE.SpriteMaterial({ map: S.moonTex, transparent: true, depthWrite: false, fog: false });
      m.userData.own = true;
      disc = new THREE.Sprite(m);
      disc.position.set(0.56, 0.44, -0.46).normalize().multiplyScalar(350);
      disc.scale.set(64, 64, 1);
      disc.renderOrder = -8;
      group.add(disc);
    } else if (theme.sunDisc) {
      const m = new THREE.SpriteMaterial({ map: S.sunTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, opacity: 0.95 });
      m.userData.own = true;
      disc = new THREE.Sprite(m);
      if (level.theme === 'desert') {
        disc.position.set(0.62, 0.15, 0.3).normalize().multiplyScalar(350);
        disc.scale.set(118, 118, 1);
      } else {
        disc.position.set(0.5, 0.55, -0.45).normalize().multiplyScalar(350);
        disc.scale.set(76, 76, 1);
      }
      disc.renderOrder = -8;
      group.add(disc);
    }

    // 云朵（世界坐标，不随天空组移动）
    const clouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: theme.cloudColor, roughness: 1, metalness: 0, transparent: theme.cloudOpacity < 1, opacity: theme.cloudOpacity, fog: false, flatShading: true });
    cloudMat.userData.own = true;
    const cloudCount = theme.stars ? 9 : 15;
    for (let i = 0; i < cloudCount; i++) {
      const cl = makeCloud(rng, cloudMat);
      const side = rng() > 0.5 ? 1 : -1;
      const high = rng() > 0.78;
      cl.position.set(-22 + rng() * (level.goal.x + 60), 13 + rng() * 12 + (high ? 6 : 0), high ? (rng() - 0.5) * 16 : side * (15 + rng() * 26));
      const sc = 1.5 + rng() * 1.6;
      cl.scale.setScalar(sc);
      clouds.push({ group: cl, speed: 0.35 + rng() * 0.75, minX: -34, maxX: level.goal.x + 62 });
    }

    // 环境粒子
    const pCount = 110;
    const pPos = new Float32Array(pCount * 3);
    const pData = [];
    const isFirefly = theme.particles === 'fireflies';
    for (let i = 0; i < pCount; i++) {
      const d = {
        bx: level.start.x - 8 + rng() * (level.goal.x - level.start.x + 30),
        by: 0.8 + rng() * (theme.particles === 'dust' ? 6 : 9),
        bz: (rng() - 0.5) * 26,
        ph: rng() * TAU, sp: 0.35 + rng() * 0.9
      };
      pData.push(d);
      pPos[i * 3] = d.bx; pPos[i * 3 + 1] = d.by; pPos[i * 3 + 2] = d.bz;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: theme.particleColor, size: isFirefly ? 0.32 : (theme.particles === 'dust' ? 0.2 : 0.16),
      transparent: true, opacity: isFirefly ? 0.85 : 0.6, depthWrite: false,
      blending: isFirefly ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, sizeAttenuation: true
    });
    pMat.userData.own = true;
    const pPoints = new THREE.Points(pGeo, pMat);
    pPoints.frustumCulled = false;

    const sky = {
      group: group, dome: dome, clouds: clouds, starMatA: starMatA, starMatB: starMatB,
      disc: disc, particles: pPoints, particleGeo: pGeo, particleData: pData,
      update: function (cameraPos, dt, t) {
        group.position.copy(cameraPos);
        for (let i = 0; i < clouds.length; i++) {
          const c = clouds[i];
          c.group.position.x += c.speed * dt;
          if (c.group.position.x > c.maxX) c.group.position.x = c.minX;
        }
        if (starMatA) starMatA.opacity = 0.72 + Math.sin(t * 1.7) * 0.12;
        if (starMatB) starMatB.opacity = 0.8 + Math.sin(t * 2.6 + 1.2) * 0.16;
        if (disc) disc.material.opacity = (theme.moon ? 0.95 : 0.86) + Math.sin(t * 0.9) * 0.07;
        const arr = pGeo.attributes.position.array;
        for (let i = 0; i < pCount; i++) {
          const d = pData[i];
          arr[i * 3] = d.bx + Math.sin(t * d.sp * 0.6 + d.ph) * 1.2;
          arr[i * 3 + 1] = d.by + Math.sin(t * d.sp * 1.15 + d.ph * 2) * (isFirefly ? 0.8 : 0.5);
          arr[i * 3 + 2] = d.bz + Math.cos(t * d.sp * 0.5 + d.ph) * 0.9;
        }
        pGeo.attributes.position.needsUpdate = true;
        pMat.opacity = isFirefly ? 0.72 + Math.sin(t * 2.8) * 0.2 : 0.52 + Math.sin(t * 1.3) * 0.1;
      }
    };
    return sky;
  }

  function buildBackdrop(root, level, theme, rng) {
    const group = new THREE.Group();
    group.name = 'backdrop';
    const mats = theme.hills.map((c) => decorMat(c, { roughness: 1, flatShading: false }));
    const flatMats = theme.hills.map((c) => decorMat(c, { roughness: 1, flatShading: true }));
    const len = level.goal.x;
    const isDesert = level.theme === 'desert';
    const isCitadel = level.theme === 'citadel';
    const winMat = glowMat(0x8fe9ff, 0.95);
    const winMat2 = glowMat(0xffc861, 0.95);

    [-1, 1].forEach((side) => {
      let x = -30 + rng() * 8;
      while (x < len + 58) {
        const z = side * (25 + rng() * 27);
        if (isCitadel) {
          const kind = rng();
          if (kind < 0.48) {
            // 高塔
            const r = 2.8 + rng() * 2.6, h = 14 + rng() * 15;
            const topY = 4 + rng() * 11;
            const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r, h, 10), flatMats[Math.floor(rng() * 2)]);
            body.position.set(x, topY - h / 2, z);
            group.add(body);
            const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.22, r * 2.4, 10), flatMats[2]);
            roof.position.set(x, topY + r * 1.1, z);
            group.add(roof);
            // 发光窗
            const wn = 2 + Math.floor(rng() * 3);
            for (let k = 0; k < wn; k++) {
              const win = new THREE.Mesh(S.box, rng() > 0.4 ? winMat : winMat2);
              const wy = topY - 2.2 - k * (2.4 + rng() * 1.6);
              win.scale.set(0.25, 0.85, 0.55);
              win.position.set(x - r * 0.9, wy, z + (rng() - 0.5) * r * 0.6);
              win.rotation.y = (rng() - 0.5) * 0.4;
              group.add(win);
            }
          } else {
            // 尖塔
            const r = 3.2 + rng() * 3.6, h = 18 + rng() * 17;
            const topY = 5 + rng() * 12;
            const spire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), flatMats[1 + Math.floor(rng() * 2)]);
            spire.position.set(x, topY - h / 2, z);
            spire.rotation.y = rng() * TAU;
            group.add(spire);
            const tip = new THREE.Mesh(S.sphere, winMat);
            tip.scale.setScalar(0.28);
            tip.position.set(x, topY + 0.25, z);
            group.add(tip);
          }
        } else if (isDesert) {
          const kind = rng();
          if (kind < 0.58) {
            // 台地
            const rTop = 3 + rng() * 3.2, rBot = rTop + 3.5 + rng() * 3.5, h = 11 + rng() * 9;
            const topY = 2.5 + rng() * 7.5;
            const mesa = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), flatMats[Math.floor(rng() * 3)]);
            mesa.position.set(x, topY - h / 2, z);
            mesa.rotation.y = rng() * TAU;
            group.add(mesa);
          } else {
            // 金字塔
            const r = 7 + rng() * 7, h = 10 + rng() * 10;
            const topY = 2 + rng() * 6;
            const pyr = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4), flatMats[1 + Math.floor(rng() * 2)]);
            pyr.position.set(x, topY - h / 2, z + side * 10);
            pyr.rotation.y = Math.PI / 4 + rng() * 0.3;
            group.add(pyr);
          }
        } else {
          // 草地圆丘
          const rx = 8 + rng() * 8, ry = 6 + rng() * 7, rz = 7 + rng() * 6;
          const topY = 3.5 + rng() * 8;
          const hill = new THREE.Mesh(S.sphere, mats[Math.floor(rng() * 3)]);
          hill.scale.set(rx, ry, rz);
          hill.position.set(x, topY - ry, z);
          group.add(hill);
          // 山丘上的小树
          if (rng() > 0.35) {
            const tx = x + (rng() - 0.5) * rx * 0.7, tz = z + (rng() - 0.5) * rz * 0.5;
            const hy = topY - ry + ry * Math.sqrt(Math.max(0, 1 - ((tx - x) / rx) ** 2 - ((tz - z) / rz) ** 2));
            const th = 2.4 + rng() * 2.2;
            const tree = new THREE.Mesh(new THREE.ConeGeometry(th * 0.42, th, 6), decorMat('#2c8a4e', { roughness: 1, flatShading: true }));
            tree.position.set(tx, hy + th * 0.42, tz);
            group.add(tree);
          }
        }
        x += 10 + rng() * 10;
      }
    });

    // 中景漂浮小岛 / 岩石
    const nRocks = 10;
    for (let i = 0; i < nRocks; i++) {
      const rx = 4 + rng() * (len - 4);
      const side = rng() > 0.5 ? 1 : -1;
      const ry = 6.5 + rng() * 8;
      const rz = side * (11 + rng() * 13);
      const g = isCitadel ? new THREE.OctahedronGeometry(0.8 + rng() * 1.2, 0) : new THREE.DodecahedronGeometry(0.9 + rng() * 1.1, 0);
      const mesh = new THREE.Mesh(g, flatMats[Math.floor(rng() * 2)]);
      mesh.position.set(rx, ry, rz);
      mesh.scale.set(1.2, 0.8 + rng() * 0.6, 1.0);
      mesh.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      group.add(mesh);
    }

    root.add(group);
    return group;
  }

  /* ======================================================================
     平台与装饰
     ====================================================================== */
  function addFlower(g, x, z, color, s, R) {
    const stem = new THREE.Mesh(S.box, decorMat('#2f9b46', { roughness: 0.9 }));
    stem.scale.set(0.05, 0.34 * s, 0.05); stem.position.set(x, 0.17 * s, z); g.add(stem);
    const petal = new THREE.Mesh(S.sphere, decorMat(color, { roughness: 0.75 }));
    petal.scale.set(0.16 * s, 0.085 * s, 0.16 * s); petal.position.set(x, 0.38 * s, z); g.add(petal);
    const center = new THREE.Mesh(S.sphere, decorMat('#ffb416', { roughness: 0.7 }));
    center.scale.set(0.065 * s, 0.05 * s, 0.065 * s); center.position.set(x, 0.41 * s, z); g.add(center);
    // 叶片
    const leaf = new THREE.Mesh(S.sphere, decorMat('#3aad50', { roughness: 0.9 }));
    const a = R() * TAU;
    leaf.scale.set(0.13 * s, 0.035 * s, 0.075 * s);
    leaf.position.set(x + Math.cos(a) * 0.1 * s, 0.14 * s, z + Math.sin(a) * 0.1 * s);
    leaf.rotation.y = a; g.add(leaf);
  }
  function addTuft(g, x, z, color, s, R) {
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(S.cone, decorMat(color || '#3aaa4f', { roughness: 0.95 }));
      c.scale.set(0.075 * s, (0.26 + R() * 0.12) * s, 0.075 * s);
      c.position.set(x + (k - 1) * 0.11 * s, 0.14 * s, z + (R() - 0.5) * 0.12 * s);
      c.rotation.z = (k - 1) * 0.22; g.add(c);
    }
  }
  function addBush(g, x, z, s, color, R) {
    const m = decorMat(color || '#35a24b', { roughness: 0.95 });
    [[0, 0.26, 0, 0.34], [-0.28, 0.2, 0.08, 0.25], [0.27, 0.21, -0.06, 0.26]].forEach(([dx, y, dz, r]) => {
      const b = new THREE.Mesh(S.sphere, m);
      b.scale.set(r * s, r * 0.82 * s, r * s);
      b.position.set(x + dx * s, y * s, z + dz * s);
      b.rotation.y = R() * 3; g.add(b);
    });
  }
  function addMiniMushroom(g, x, z, s, R) {
    const stem = new THREE.Mesh(S.box, decorMat('#fff0d4', { roughness: 0.85 }));
    stem.scale.set(0.11 * s, 0.2 * s, 0.11 * s); stem.position.set(x, 0.1 * s, z); g.add(stem);
    const cap = new THREE.Mesh(S.sphere, decorMat('#e53a30', { roughness: 0.55 }));
    cap.scale.set(0.22 * s, 0.14 * s, 0.22 * s); cap.position.set(x, 0.24 * s, z); g.add(cap);
    const dot = new THREE.Mesh(S.sphere, decorMat('#fff8e8', { roughness: 0.7 }));
    dot.scale.set(0.05 * s, 0.035 * s, 0.05 * s); dot.position.set(x + 0.07 * s, 0.32 * s, z + 0.05 * s); g.add(dot);
    const dot2 = dot.clone(); dot2.position.set(x - 0.08 * s, 0.3 * s, z - 0.04 * s); g.add(dot2);
  }
  function addRock(g, x, z, s, color, R) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), decorMat(color || '#aeb4c2', { roughness: 0.95 }));
    r.scale.set(s * (0.9 + R() * 0.5), s * (0.6 + R() * 0.4), s * (0.9 + R() * 0.4));
    r.position.set(x, 0.14 * s, z); r.rotation.set(R() * 3, R() * 3, R() * 3); g.add(r);
  }
  function addCactus(g, x, z, s, color, R) {
    const m = decorMat(color || '#3e9b5c', { roughness: 0.9 });
    const trunk = new THREE.Mesh(S.sphere, m);
    trunk.scale.set(0.16 * s, 0.58 * s, 0.16 * s); trunk.position.set(x, 0.56 * s, z); g.add(trunk);
    const arm = new THREE.Mesh(S.sphere, m);
    arm.scale.set(0.09 * s, 0.26 * s, 0.09 * s); arm.position.set(x - 0.24 * s, 0.56 * s, z + 0.03 * s); g.add(arm);
    const elbow = new THREE.Mesh(S.sphere, m);
    elbow.scale.set(0.14 * s, 0.085 * s, 0.09 * s); elbow.position.set(x - 0.13 * s, 0.36 * s, z + 0.03 * s); g.add(elbow);
    const arm2 = new THREE.Mesh(S.sphere, m);
    arm2.scale.set(0.08 * s, 0.2 * s, 0.08 * s); arm2.position.set(x + 0.19 * s, 0.66 * s, z - 0.02 * s); g.add(arm2);
    const elbow2 = new THREE.Mesh(S.sphere, m);
    elbow2.scale.set(0.12 * s, 0.08 * s, 0.08 * s); elbow2.position.set(x + 0.09 * s, 0.48 * s, z - 0.02 * s); g.add(elbow2);
    const flower = new THREE.Mesh(S.sphere, decorMat(R() > 0.5 ? '#ff7a9c' : '#ffe45c', { roughness: 0.7 }));
    flower.scale.set(0.075 * s, 0.06 * s, 0.075 * s); flower.position.set(x, 1.16 * s, z); g.add(flower);
  }
  function addCrystal(g, x, z, s, color, R) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), decorMat(color || '#6fe4ff', { roughness: 0.25, metalness: 0.15, emissive: color || '#6fe4ff', emissiveIntensity: 0.75 }));
    c.scale.set(0.8 * s, (1.5 + R() * 0.5) * s, 1.25 * s);
    c.position.set(x, 0.32 * s, z); c.rotation.set((R() - 0.5) * 0.5, R() * TAU, (R() - 0.5) * 0.5); g.add(c);
    const c2 = c.clone(); c2.scale.set(0.5 * s, 0.9 * s, 0.7 * s); c2.position.set(x + 0.24 * s, 0.16 * s, z - 0.18 * s); c2.rotation.z = 0.45; g.add(c2);
  }
  function addLantern(g, x, z, s, color, R) {
    const post = new THREE.Mesh(S.box, decorMat('#272a57', { roughness: 0.7, metalness: 0.2 }));
    post.scale.set(0.075 * s, 0.95 * s, 0.075 * s); post.position.set(x, 0.48 * s, z); g.add(post);
    const arm = new THREE.Mesh(S.box, decorMat('#272a57', { roughness: 0.7, metalness: 0.2 }));
    arm.scale.set(0.07 * s, 0.07 * s, 0.36 * s); arm.position.set(x, 0.96 * s, z - 0.14 * s); g.add(arm);
    const lamp = new THREE.Mesh(S.sphere, decorMat(color || '#ffd66b', { roughness: 0.3, emissive: color || '#ffd66b', emissiveIntensity: 1.5 }));
    lamp.scale.setScalar(0.135 * s); lamp.position.set(x, 0.84 * s, z - 0.3 * s); g.add(lamp);
    const cap = new THREE.Mesh(S.cone, decorMat('#272a57', { roughness: 0.7 }));
    cap.scale.set(0.19 * s, 0.13 * s, 0.19 * s); cap.position.set(x, 0.99 * s, z - 0.3 * s); g.add(cap);
  }

  function addPlatformDecor(group, spec, level, theme, R, avoid) {
    if (!['grass', 'sand', 'castle', 'stone'].includes(spec.kind)) return;
    const count = spec.w >= 9 ? 4 : 2;
    const options = theme.miniDecor;
    for (let i = 0; i < count; i++) {
      const edge = i % 2 === 0 ? 1 : -1;
      const lz = edge * (spec.d / 2 - 0.5 - R() * Math.min(1.0, spec.d * 0.12));
      const lx = (R() - 0.5) * Math.max(1, spec.w - 1.6);
      const wx = spec.x + lx, wz = spec.z + lz;
      let blocked = false;
      for (let k = 0; k < avoid.length; k++) {
        const a = avoid[k];
        if (Math.abs(wx - a.x) < a.r && Math.abs(wz - a.z) < a.r) { blocked = true; break; }
      }
      if (blocked) continue;
      const type = options[Math.floor(R() * options.length)];
      const s = spec.w >= 9 ? 1 : 0.8;
      const flowerCols = ['#fff4d4', '#ffe45c', '#ff9ec4', '#ffffff', '#c5b1ff'];
      if (spec.kind === 'castle' || (spec.kind === 'stone' && level.theme === 'citadel')) {
        if (type === 'lantern') addLantern(group, lx, lz, s, R() > 0.5 ? '#ffd66b' : '#7fe8ff', R);
        else if (type === 'spire') addCrystal(group, lx, lz, s * 0.9, '#5866d8', R);
        else addCrystal(group, lx, lz, s, R() > 0.5 ? '#6fe4ff' : '#c38bff', R);
      } else if (spec.kind === 'stone') {
        if (level.theme === 'desert') { if (R() > 0.5) addRock(group, lx, lz, s, '#cf9a66', R); else addTuft(group, lx, lz, '#ae9252', s, R); }
        else addCrystal(group, lx, lz, s * 0.8, level.theme === 'meadow' ? '#8cd7ff' : '#b994ff', R);
      } else if (spec.kind === 'sand') {
        if (type === 'cactus') addCactus(group, lx, lz, s, '#3f9a5d', R);
        else if (type === 'rock') addRock(group, lx, lz, s, '#c99058', R);
        else if (type === 'spire') addCrystal(group, lx, lz, s * 0.95, '#e0aa62', R);
        else { addTuft(group, lx, lz, '#b59453', s, R); if (R() > 0.5) addRock(group, lx + 0.3, lz, s * 0.6, '#bd8956', R); }
      } else { // grass
        if (type === 'flower') { addFlower(group, lx, lz, flowerCols[Math.floor(R() * flowerCols.length)], s, R); if (R() > 0.45) addFlower(group, lx + 0.35, lz + 0.16, flowerCols[Math.floor(R() * flowerCols.length)], s * 0.8, R); }
        else if (type === 'bush') addBush(group, lx, lz, s, R() > 0.5 ? '#35a24b' : '#2e9645', R);
        else if (type === 'mushroom') addMiniMushroom(group, lx, lz, s, R);
        else { addRock(group, lx, lz, s * 0.9, '#b6bcc9', R); if (R() > 0.4) addTuft(group, lx + 0.32, lz + 0.1, '#3aaa4f', s * 0.9, R); }
        if (R() > 0.55) addTuft(group, lx - 0.35, lz + 0.05, '#43b156', s * 0.85, R);
      }
    }
  }

  function buildPlatforms(root, level, theme, world) {
    const R = MG.rng(2024 + level.index * 97);
    const avoid = [];
    avoid.push({ x: level.start.x, z: level.start.z, r: 1.4 });
    avoid.push({ x: level.goal.x, z: level.goal.z, r: 2.0 });
    level.checkpoints.forEach((c) => avoid.push({ x: c.x, z: c.z, r: 1.5 }));
    (level.signs || []).forEach((c) => avoid.push({ x: c.x, z: c.z, r: 1.0 }));

    level.platforms.forEach((spec, idx) => {
      const K = T.mats.kinds[spec.kind] || T.mats.kinds.stone;
      const group = new THREE.Group();
      const capT = spec.kind === 'grass' ? 0.26 : (spec.kind === 'sand' ? 0.2 : 0);
      if (capT > 0) {
        const capW = spec.w + 0.12, capD = spec.d + 0.14;
        const cap = T.makeTexturedBox(spec.kind, capW, capT, capD, { topMat: K.capTop, sideMat: K.capSide });
        // 让草皮/沙层的侧面贴图纵向铺满，以显示垂下的草边与纹理
        const uvAttr = cap.geometry.attributes.uv;
        const vMul = (K.tile || 2.6) / capT;
        [0, 1, 4, 5].forEach((f) => {
          for (let i = 0; i < 4; i++) {
            const idx = f * 4 + i;
            uvAttr.setY(idx, uvAttr.getY(idx) * vMul);
          }
        });
        uvAttr.needsUpdate = true;
        cap.position.y = -capT / 2;
        group.add(cap);
        const bodyH = Math.max(0.2, spec.h - capT);
        const body = T.makeTexturedBox(spec.kind, spec.w, bodyH, spec.d, { topMat: K.side, sideMat: K.side });
        body.position.y = -capT - bodyH / 2;
        group.add(body);
      } else {
        const main = T.makeTexturedBox(spec.kind, spec.w, spec.h, spec.d);
        main.position.y = -spec.h / 2;
        group.add(main);
      }

      // 底部悬浮岩体
      if (spec.w >= 6) {
        const cMat = decorMat(theme.edgeColor, { roughness: 1, flatShading: true });
        const n = spec.w >= 11 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const r = (n === 1 ? 0.34 : 0.24) * Math.min(spec.w, spec.d) * (0.85 + R() * 0.3);
          const ch = (n === 1 ? 2.2 : 1.7) + R() * 1.8;
          const cone = new THREE.Mesh(S.cone, cMat);
          cone.scale.set(r, ch, r);
          cone.rotation.x = Math.PI;
          cone.rotation.y = R() * TAU;
          cone.position.set(n === 1 ? 0 : (k === 0 ? -spec.w * 0.2 : spec.w * 0.22), -spec.h - ch / 2 + 0.25, (R() - 0.5) * spec.d * 0.16);
          group.add(cone);
        }
      }

      // 移动平台底部光条
      if (spec.kind === 'metal') {
        const stripMat = new THREE.MeshBasicMaterial({ color: 0x6fe7ff, transparent: true, opacity: 0.85, fog: false });
        stripMat.userData.own = true;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.72, 0.05, spec.d * 0.72), stripMat);
        strip.position.y = -spec.h - 0.02;
        group.add(strip);
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffd234, transparent: true, opacity: 0.9, fog: false });
        edgeMat.userData.own = true;
        const edge1 = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.03, 0.07, 0.05), edgeMat);
        edge1.position.set(0, -0.02, spec.d / 2 + 0.02); group.add(edge1);
        const edge2 = edge1.clone(); edge2.position.z = -spec.d / 2 - 0.02; group.add(edge2);
      }

      if (!spec.move && spec.kind !== 'metal') {
        addPlatformDecor(group, spec, level, theme, R, avoid);
      }

      group.position.set(spec.x, spec.y, spec.z);
      root.add(group);

      const collider = {
        minX: spec.x - spec.w / 2, maxX: spec.x + spec.w / 2,
        minZ: spec.z - spec.d / 2, maxZ: spec.z + spec.d / 2,
        minY: spec.y - spec.h, maxY: spec.y,
        active: true, isBlock: false, plat: null
      };
      const plat = {
        index: idx, spec: spec, group: group, kind: spec.kind,
        x: spec.x, y: spec.y, z: spec.z, baseX: spec.x, baseY: spec.y, baseZ: spec.z,
        w: spec.w, d: spec.d, h: spec.h, move: spec.move || null,
        deltaX: 0, deltaY: 0, deltaZ: 0, collider: collider
      };
      collider.plat = plat;
      world.platforms.push(plat);
      world.colliders.push(collider);
      if (spec.move) world.movingPlatforms.push(plat);
    });
  }

  /* ======================================================================
     砖块
     ====================================================================== */
  function buildBlocks(root, level, world) {
    const qMat = T.mats.question, usedMat = T.mats.questionUsed, brickMat = T.mats.brickBlock;
    world.blockMats = { question: qMat, used: usedMat, brick: brickMat };
    level.blocks.forEach((spec, idx) => {
      const group = new THREE.Group();
      const geo = new THREE.BoxGeometry(1.12, 1.12, 1.12);
      const mat = spec.type === 'question' ? qMat : brickMat;
      const mesh = new THREE.Mesh(geo, [mat, mat, mat, mat, mat, mat]);
      mesh.castShadow = true; mesh.receiveShadow = true;
      group.add(mesh);
      group.position.set(spec.x, spec.y, spec.z);
      root.add(group);

      const block = {
        index: idx, x: spec.x, y: spec.y, z: spec.z, baseY: spec.y,
        type: spec.type, item: spec.item || 'coin', used: false,
        group: group, mesh: mesh, bump: 0, bumpDir: 1,
        collider: {
          minX: spec.x - 0.56, maxX: spec.x + 0.56,
          minZ: spec.z - 0.56, maxZ: spec.z + 0.56,
          minY: spec.y - 0.56, maxY: spec.y + 0.56,
          active: true, isBlock: true, block: null
        }
      };
      block.collider.block = block;
      world.blocks.push(block);
      world.colliders.push(block.collider);
    });
  }

  /* ======================================================================
     金币 / 道具
     ====================================================================== */
  function buildCoins(root, level, world) {
    const C = S.coin;
    level.coins.forEach((spec, idx) => {
      const group = new THREE.Group();
      const m1 = new THREE.Mesh(C.geo, C.mat);
      const m2 = new THREE.Mesh(C.innerGeo, C.innerMat);
      const m3 = new THREE.Mesh(C.slotGeo, C.slotMat);
      m1.castShadow = false; m2.castShadow = false;
      group.add(m1, m2, m3);
      group.position.set(spec.x, spec.y, spec.z);
      root.add(group);
      world.coins.push({
        index: idx, x: spec.x, y: spec.y, z: spec.z, baseY: spec.y,
        group: group, alive: true, phase: idx * 0.73
      });
    });
  }

  function makeMushroomMesh() {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.42, 14), S.mushStemMat);
    stem.position.y = -0.08; stem.castShadow = true; g.add(stem);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 12, 0, TAU, 0, Math.PI * 0.58), S.mushCapMat);
    cap.scale.set(1, 0.82, 1); cap.position.y = 0.1; cap.castShadow = true; g.add(cap);
    const under = new THREE.Mesh(new THREE.CircleGeometry(0.355, 18), S.mushStemMat);
    under.rotation.x = Math.PI / 2; under.position.y = 0.115; g.add(under);
    // 白色斑点
    [[0.1, 0.37, 0.12, 0.09], [-0.17, 0.33, 0.14, 0.075], [0.2, 0.3, -0.14, 0.08], [-0.08, 0.39, -0.12, 0.07], [0, 0.43, 0.02, 0.065]].forEach(([x, y, z, r]) => {
      const s = new THREE.Mesh(S.sphere, S.mushSpotMat);
      s.scale.set(r, r * 0.55, r); s.position.set(x, y, z); g.add(s);
    });
    // 眼睛
    const eyeMat = litMat('mushEye', 0x2a1a12, { roughness: 0.4 });
    [-1, 1].forEach((sgn) => {
      const eye = new THREE.Mesh(S.sphere, eyeMat);
      eye.scale.set(0.03, 0.075, 0.045); eye.position.set(0.225, -0.06, sgn * 0.085); g.add(eye);
    });
    return g;
  }

  function makeStarMesh() {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    const spikes = 5, outer = 0.46, inner = 0.21;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i / (spikes * 2)) * TAU - Math.PI / 2;
      if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.055, bevelThickness: 0.055, bevelSegments: 2, curveSegments: 4 });
    geo.center();
    const star = new THREE.Mesh(geo, S.starMat);
    star.castShadow = true; g.add(star);
    const eyeMat = litMat('starEye', 0x32200a, { roughness: 0.4 });
    [-1, 1].forEach((sgn) => {
      [-1, 1].forEach((sx) => {
        const eye = new THREE.Mesh(S.sphere, eyeMat);
        eye.scale.set(0.055, 0.09, 0.03); eye.position.set(sx * 0.085, 0.04, sgn * 0.145); g.add(eye);
      });
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.starGlowTex, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    glow.scale.set(1.75, 1.75, 1); glow.position.z = -0.02; g.add(glow);
    return g;
  }

  function addItem(root, world, kind, x, y, z, phase) {
    const group = kind === 'mushroom' ? makeMushroomMesh() : makeStarMesh();
    group.position.set(x, y, z);
    root.add(group);
    const item = { kind: kind, x: x, y: y, z: z, baseY: y, group: group, alive: true, phase: phase || 0, mode: 'rest', riseFrom: y, riseTo: y, riseT: 0, vy: 0, driftSpeed: 2.2 };
    world.items.push(item);
    return item;
  }

  function buildItems(root, level, world) {
    (level.items || []).forEach((spec, idx) => {
      addItem(root, world, spec.kind, spec.x, spec.y, spec.z, idx * 1.7);
    });
  }

  /* ======================================================================
     敌人
     ====================================================================== */
  const EMATS = {};
  function initEnemyMats() {
    if (EMATS.ready) return;
    EMATS.body = new THREE.MeshStandardMaterial({ color: 0x9b5328, roughness: 0.82 });
    EMATS.bodyDark = new THREE.MeshStandardMaterial({ color: 0x6a3618, roughness: 0.85 });
    EMATS.face = new THREE.MeshStandardMaterial({ color: 0xf1d3a2, roughness: 0.85 });
    EMATS.white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
    EMATS.black = new THREE.MeshStandardMaterial({ color: 0x1d1510, roughness: 0.45 });
    EMATS.brown = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.8 });
    EMATS.feet = new THREE.MeshStandardMaterial({ color: 0x4c2811, roughness: 0.85 });
    EMATS.flyBody = new THREE.MeshStandardMaterial({ color: 0xe44a2c, roughness: 0.62 });
    EMATS.flyBelly = new THREE.MeshStandardMaterial({ color: 0xffe2ae, roughness: 0.8 });
    EMATS.flyWing = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.7, side: THREE.DoubleSide });
    EMATS.flyStripe = new THREE.MeshStandardMaterial({ color: 0xe44a2c, roughness: 0.65 });
    Object.values(EMATS).forEach((m) => { if (m && m.isMaterial) m.userData.shared = true; });
    EMATS.ready = true;
  }

  function makeGoomba() {
    const g = new THREE.Group();
    const body = new THREE.Group();
    g.add(body);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.48, 18, 14), EMATS.body);
    b.scale.set(1, 0.8, 0.98); b.position.y = 0.5; b.castShadow = true; body.add(b);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), EMATS.face);
    face.scale.set(0.66, 0.55, 0.84); face.position.set(0.23, 0.42, 0); body.add(face);
    const browGeo = new THREE.BoxGeometry(0.075, 0.055, 0.24);
    [-1, 1].forEach((sgn) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), EMATS.white);
      eye.scale.set(0.52, 1.05, 0.78); eye.position.set(0.405, 0.6, sgn * 0.165); body.add(eye);
      const pupil = new THREE.Mesh(S.sphere, EMATS.black);
      pupil.scale.set(0.05, 0.075, 0.06); pupil.position.set(0.462, 0.6, sgn * 0.15); body.add(pupil);
      const brow = new THREE.Mesh(browGeo, EMATS.brown);
      brow.position.set(0.44, 0.72, sgn * 0.17);
      brow.rotation.x = -sgn * 0.38; // 内侧下压，愤怒眼神
      body.add(brow);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.1, 6), EMATS.white);
      fang.rotation.z = Math.PI; fang.position.set(0.475, 0.37, sgn * 0.1); body.add(fang);
    });
    const footL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 9), EMATS.feet);
    footL.scale.set(1.3, 0.55, 0.92); footL.position.set(0.08, 0.09, 0.255); footL.castShadow = true; g.add(footL);
    const footR = footL.clone(); footR.position.z = -0.255; g.add(footR);
    return { group: g, parts: { body: body, footL: footL, footR: footR } };
  }

  function makeFlyer() {
    const g = new THREE.Group();
    const bodyRoot = new THREE.Group();
    g.add(bodyRoot);
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 14), EMATS.flyBody);
    b.scale.set(1, 0.88, 0.95); b.castShadow = true; bodyRoot.add(b);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), EMATS.flyBelly);
    belly.scale.set(0.62, 0.66, 0.82); belly.position.set(0.2, -0.11, 0); bodyRoot.add(belly);
    [-1, 1].forEach((sgn) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), EMATS.white);
      eye.scale.set(0.52, 1.0, 0.78); eye.position.set(0.335, 0.1, sgn * 0.15); bodyRoot.add(eye);
      const pupil = new THREE.Mesh(S.sphere, EMATS.black);
      pupil.scale.set(0.045, 0.07, 0.055); pupil.position.set(0.382, 0.1, sgn * 0.138); bodyRoot.add(pupil);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.2), EMATS.brown);
      brow.position.set(0.36, 0.21, sgn * 0.15); brow.rotation.x = -sgn * 0.35; bodyRoot.add(brow);
      const foot = new THREE.Mesh(S.sphere, EMATS.flyBelly);
      foot.scale.set(0.13, 0.08, 0.1); foot.position.set(0.02, -0.38, sgn * 0.2); bodyRoot.add(foot);
    });
    const wingL = new THREE.Group(); wingL.position.set(-0.02, 0.14, 0.3);
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.62), EMATS.flyWing);
    wl.position.z = 0.31; wl.castShadow = true; wingL.add(wl);
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.06, 0.16), EMATS.flyStripe);
    sl.position.set(0, 0.002, 0.55); wingL.add(sl);
    bodyRoot.add(wingL);
    const wingR = new THREE.Group(); wingR.position.set(-0.02, 0.14, -0.3);
    const wr = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.62), EMATS.flyWing);
    wr.position.z = -0.31; wr.castShadow = true; wingR.add(wr);
    const sr = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.06, 0.16), EMATS.flyStripe);
    sr.position.set(0, 0.002, -0.55); wingR.add(sr);
    bodyRoot.add(wingR);
    return { group: g, parts: { body: bodyRoot, wingL: wingL, wingR: wingR } };
  }

  function buildEnemies(root, level, world) {
    initEnemyMats();
    level.enemies.forEach((spec, idx) => {
      const isFlyer = spec.kind === 'flyer';
      const made = isFlyer ? makeFlyer() : makeGoomba();
      const group = made.group;
      const axis = spec.axis === 'z' ? 'z' : 'x';
      const omega = spec.speed / Math.max(0.8, spec.range);
      const a = spec.phase + 0;
      let x = spec.x, y = spec.y, z = spec.z;
      if (axis === 'x') x += Math.sin(a) * spec.range; else z += Math.sin(a) * spec.range;
      group.position.set(x, y, z);
      root.add(group);
      world.enemies.push({
        index: idx, kind: spec.kind, baseX: spec.x, baseY: spec.y, baseZ: spec.z,
        axis: axis, range: spec.range, speed: spec.speed, phase: spec.phase,
        omega: omega, dir: Math.cos(a) >= 0 ? 1 : -1,
        hover: spec.hover == null ? 0.25 : Math.min(0.25, spec.hover),
        x: x, y: y, z: z, group: group, parts: made.parts,
        alive: true, dying: false, deathT: 0, removed: false
      });
    });
  }

  /* ======================================================================
     检查点 / 终点 / 路牌
     ====================================================================== */
  function buildCheckpoints(root, level, world) {
    level.checkpoints.forEach((spec, idx) => {
      const g = new THREE.Group();
      const stoneMat = decorMat(level.theme === 'citadel' ? '#4a488f' : '#c9b89c', { roughness: 0.85, flatShading: true });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.7, 0.16, 16), stoneMat);
      base.position.y = 0.08; base.receiveShadow = true; base.castShadow = true; g.add(base);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xe8eefc, metalness: 0.55, roughness: 0.3 });
      poleMat.userData.shared = true;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.9, 10), poleMat);
      pole.position.y = 1.55; pole.castShadow = true; g.add(pole);
      const ballMat = new THREE.MeshStandardMaterial({ color: 0xffce3a, metalness: 0.6, roughness: 0.25, emissive: 0x6b4200, emissiveIntensity: 0.45 });
      ballMat.userData.shared = true;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), ballMat);
      ball.position.y = 3.05; g.add(ball);
      const flagGeo = new THREE.PlaneGeometry(1.0, 0.62);
      const flagMat = new THREE.MeshStandardMaterial({ map: MG.Textures.tex('flag'), color: 0x6b7692, roughness: 0.7, side: THREE.DoubleSide, transparent: true });
      flagMat.userData.own = true;
      const flagPivot = new THREE.Group(); flagPivot.position.set(0, 2.42, 0);
      const flag = new THREE.Mesh(flagGeo, flagMat);
      flag.rotation.y = Math.PI / 2; flag.position.z = 0.52;
      flagPivot.add(flag); g.add(flagPivot);
      // 底座光环
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x8ea3c8, transparent: true, opacity: 0.65, fog: false });
      ringMat.userData.own = true;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.045, 8, 28), ringMat);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
      // 激活光柱
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      beamMat.userData.own = true;
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.62, 4.6, 16, 1, true), beamMat);
      beam.position.y = 2.4; beam.visible = false; g.add(beam);

      g.position.set(spec.x, spec.y, spec.z);
      root.add(g);
      world.checkpoints.push({
        index: idx, x: spec.x, y: spec.y, z: spec.z, group: g,
        flagMat: flagMat, flagPivot: flagPivot, ringMat: ringMat, ring: ring,
        beamMat: beamMat, beam: beam, active: false,
        respawn: { x: spec.x, y: spec.y + 0.04, z: spec.z }
      });
    });
  }

  function buildGoal(root, level, world) {
    const g = new THREE.Group();
    const isCitadel = level.theme === 'citadel';
    // 地面光环
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffcf3a, metalness: 0.55, roughness: 0.3, emissive: 0x7a4a00, emissiveIntensity: 0.55 });
    ringMat.userData.shared = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.085, 10, 36), ringMat);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.09; ring.receiveShadow = true; g.add(ring);
    // 旗杆
    const poleMat = new THREE.MeshStandardMaterial({ color: isCitadel ? 0xdfe7ff : 0xf6f8ff, metalness: 0.65, roughness: 0.22 });
    poleMat.userData.shared = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 6.4, 14), poleMat);
    pole.position.y = 3.2; pole.castShadow = true; g.add(pole);
    // 杆身金色装饰环
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffcf3a, metalness: 0.7, roughness: 0.24, emissive: 0x6b4200, emissiveIntensity: 0.45 });
    goldMat.userData.shared = true;
    [0.6, 2.0, 3.4, 5.0].forEach((y) => {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.12, 14), goldMat);
      band.position.y = y; g.add(band);
    });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), goldMat);
    top.position.y = 6.55; top.castShadow = true; g.add(top);
    const topGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.starGlowTex, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    topGlow.scale.set(1.7, 1.7, 1); topGlow.position.set(0, 6.55, 0); g.add(topGlow);

    // 旗面（顶点可波动）
    const WIDTH = 2.05, HEIGHT = 1.28;
    const flagGeo = new THREE.PlaneGeometry(WIDTH, HEIGHT, 16, 8);
    flagGeo.translate(WIDTH / 2 + 0.08, 0, 0);
    const basePositions = new Float32Array(flagGeo.attributes.position.array);
    const flagMat = new THREE.MeshBasicMaterial({ map: MG.Textures.tex('flag'), side: THREE.DoubleSide, toneMapped: false });
    flagMat.userData.own = true;
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    flagMesh.rotation.y = -Math.PI / 2;
    flagMesh.position.y = 5.15;
    g.add(flagMesh);

    // 环绕的小星
    const orbiters = [];
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), goldMat);
      orbiters.push(o); g.add(o);
    }

    g.position.set(level.goal.x, level.goal.y, level.goal.z);
    root.add(g);
    world.goal = {
      x: level.goal.x, y: level.goal.y, z: level.goal.z, group: g,
      flagMesh: flagMesh, flagGeo: flagGeo, flagBase: basePositions,
      flagBaseY: 5.15, flagWidth: WIDTH, flagLift: 0, orbiters: orbiters, topGlow: topGlow
    };
  }

  function buildSigns(root, level, world) {
    if (!level.signs || !level.signs.length) return;
    if (!matCache.signMat) {
      const m = new THREE.MeshStandardMaterial({ map: MG.Textures.tex('signArrow'), transparent: true, alphaTest: 0.08, roughness: 0.8, side: THREE.DoubleSide });
      m.userData.shared = true; matCache.signMat = m;
    }
    const wood = decorMat('#8a5a30', { roughness: 0.9, flatShading: true });
    level.signs.forEach((spec) => {
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.12), wood);
      post.position.y = 0.67; post.castShadow = true; g.add(post);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.64), matCache.signMat);
      board.rotation.y = -Math.PI / 2; board.position.set(-0.085, 1.2, 0);
      g.add(board);
      g.position.set(spec.x, spec.y, spec.z);
      root.add(g);
      world.signs.push(g);
    });
  }

  /* ======================================================================
     构建整个关卡
     ====================================================================== */
  W.buildLevelScene = function (level, opts) {
    opts = opts || {};
    buildShared();
    const theme = MG.THEMES[level.theme] || MG.THEMES.meadow;
    const rng = MG.rng(777 + level.index * 131);
    const root = new THREE.Group();
    root.name = 'level-' + level.id;

    const world = {
      level: level, theme: theme, root: root, opts: opts,
      platforms: [], colliders: [], movingPlatforms: [],
      blocks: [], coins: [], enemies: [], items: [], checkpoints: [], signs: [],
      goal: null, sky: null, sunLight: null, hemiLight: null, ambLight: null, cloudMat: null,
      blockMats: null
    };

    // 天空
    world.sky = buildSky(level, theme, rng);
    root.add(world.sky.group);
    world.sky.clouds.forEach((c) => root.add(c.group));
    root.add(world.sky.particles);

    // 远景
    buildBackdrop(root, level, theme, rng);

    // 灯光
    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
    root.add(hemi);
    world.hemiLight = hemi;
    const amb = new THREE.AmbientLight(theme.ambientColor, theme.ambientIntensity);
    root.add(amb);
    world.ambLight = amb;
    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 110;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.025;
    sun.position.set(theme.sunPos[0], theme.sunPos[1], theme.sunPos[2]);
    root.add(sun);
    root.add(sun.target);
    world.sunLight = sun;

    // 场景物体
    buildPlatforms(root, level, theme, world);
    buildBlocks(root, level, world);
    buildCoins(root, level, world);
    buildItems(root, level, world);
    buildEnemies(root, level, world);
    buildCheckpoints(root, level, world);
    buildGoal(root, level, world);
    buildSigns(root, level, world);

    return world;
  };

  W.disposeRoot = function (root) {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared) {
        try { o.geometry.dispose(); } catch (e) { /* ignore */ }
      }
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      mats.forEach((m) => {
        if (m && m.userData && m.userData.own) {
          try { m.dispose(); } catch (e) { /* ignore */ }
        }
      });
    });
  };

  /* ======================================================================
     世界动态更新（移动平台、金币旋转、敌人巡逻、旗帜波动……）
     ====================================================================== */
  W.updateAmbient = function (world, t, dt, cameraPos) {
    world.sky.update(cameraPos, dt, t);
    const playerPos = world.opts.focusPos || cameraPos;

    // 太阳与阴影跟随
    if (world.sunLight) {
      const th = world.theme;
      const fx = playerPos.x, fy = Math.max(0, playerPos.y), fz = playerPos.z;
      world.sunLight.position.set(fx + th.sunPos[0], fy + th.sunPos[1], fz + th.sunPos[2]);
      world.sunLight.target.position.set(fx + 1.5, fy, fz);
      world.sunLight.target.updateMatrixWorld();
    }

    // 移动平台
    for (let i = 0; i < world.movingPlatforms.length; i++) {
      const p = world.movingPlatforms[i];
      const m = p.move;
      const off = Math.sin(t * m.speed + m.phase) * m.range;
      const nx = p.baseX + (m.axis === 'x' ? off : 0);
      const ny = p.baseY + (m.axis === 'y' ? off : 0);
      const nz = p.baseZ + (m.axis === 'z' ? off : 0);
      p.deltaX = nx - p.x; p.deltaY = ny - p.y; p.deltaZ = nz - p.z;
      p.x = nx; p.y = ny; p.z = nz;
      p.group.position.set(nx, ny, nz);
      const c = p.collider;
      c.minX = nx - p.w / 2; c.maxX = nx + p.w / 2;
      c.minZ = nz - p.d / 2; c.maxZ = nz + p.d / 2;
      c.minY = ny - p.h; c.maxY = ny;
    }

    // 金币
    for (let i = 0; i < world.coins.length; i++) {
      const c = world.coins[i];
      if (!c.alive) continue;
      c.group.rotation.y = t * 2.8 + c.phase;
      c.group.position.y = c.baseY + Math.sin(t * 2.4 + c.phase) * 0.085;
    }

    // 砖块顶起动画
    for (let i = 0; i < world.blocks.length; i++) {
      const b = world.blocks[i];
      if (b.bump > 0) {
        b.bump = Math.max(0, b.bump - dt);
        const k = 1 - b.bump / 0.3;
        b.group.position.y = b.baseY + Math.sin(Math.min(1, k) * Math.PI) * 0.32;
      } else if (b.group.position.y !== b.baseY) {
        b.group.position.y = b.baseY;
      }
    }

    // 道具
    for (let i = 0; i < world.items.length; i++) {
      const it = world.items[i];
      if (!it.alive) {
        if (it.group.parent) it.group.parent.remove(it.group);
        continue;
      }
      let bob = 0;
      if (it.mode === 'rise') {
        it.riseT += dt;
        const k = Math.min(1, it.riseT / 0.45);
        const e = 1 - Math.pow(1 - k, 3);
        it.y = lerp(it.riseFrom, it.riseTo, e);
        if (k >= 1) { it.mode = 'drift'; it.vy = 0; }
      } else if (it.mode === 'drift') {
        // 从砖块中弹出后向前漂移，落到下方平台上等待拾取
        const prevFeet = it.y - 0.42;
        it.vy -= 8.0 * dt;
        it.y += it.vy * dt;
        it.x += it.driftSpeed * dt;
        const feet = it.y - 0.42;
        let top = -Infinity;
        for (let ci = 0; ci < world.colliders.length; ci++) {
          const col = world.colliders[ci];
          if (!col.active || col.isBlock) continue;
          if (it.x + 0.28 <= col.minX || it.x - 0.28 >= col.maxX || it.z + 0.28 <= col.minZ || it.z - 0.28 >= col.maxZ) continue;
          if (col.maxY <= prevFeet + 0.08 && col.maxY >= feet - 0.001 && col.maxY > top) top = col.maxY;
        }
        if (top > -Infinity) {
          it.y = top + 0.56;
          it.baseY = it.y;
          it.vy = 0;
          it.mode = 'rest';
        } else if (it.y < -25) {
          it.alive = false;
        }
      } else {
        bob = Math.sin(t * 2.3 + it.phase) * 0.11;
      }
      it.group.rotation.y = t * 2.1 + it.phase;
      it.group.position.set(it.x, it.y + bob, it.z);
    }

    // 敌人
    for (let i = 0; i < world.enemies.length; i++) {
      const e = world.enemies[i];
      if (e.dying) {
        e.deathT += dt;
        const pr = Math.min(1, e.deathT / 0.5);
        if (e.kind === 'goomba') {
          e.group.scale.set(1 + 0.25 * pr, Math.max(0.12, 1 - 0.88 * pr), 1 + 0.25 * pr);
        } else {
          e.parts.body.rotation.z += dt * 14;
          e.group.position.y -= dt * (3 + 9 * pr);
          e.parts.wingL.rotation.x = -0.9; e.parts.wingR.rotation.x = 0.9;
        }
        if (e.deathT > 0.55) { e.group.visible = false; e.removed = true; }
        continue;
      }
      if (!e.alive) continue;
      const a = e.phase + t * e.omega;
      const s = Math.sin(a);
      let x = e.baseX, y = e.baseY, z = e.baseZ;
      if (e.axis === 'x') x += s * e.range; else z += s * e.range;
      if (e.kind === 'flyer') y += Math.sin(t * 2.4 + e.phase * 2.1) * e.hover;
      e.x = x; e.y = y; e.z = z;
      e.group.position.set(x, y, z);
      const vs = Math.cos(a);
      if (Math.abs(vs) > 0.06) e.dir = vs > 0 ? 1 : -1;
      const targetRot = e.axis === 'x' ? (e.dir > 0 ? 0 : Math.PI) : (e.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      e.group.rotation.y = angleDamp(e.group.rotation.y, targetRot, 7, dt);
      if (e.kind === 'goomba') {
        const wv = Math.sin(t * (9 + e.speed * 2.2) + e.phase * 3);
        e.parts.footL.position.x = 0.08 + wv * 0.085;
        e.parts.footR.position.x = 0.08 - wv * 0.085;
        e.parts.body.rotation.z = wv * 0.055;
        e.parts.body.position.y = Math.abs(wv) * 0.035;
      } else {
        const fl = Math.sin(t * 13 + e.phase * 6);
        e.parts.wingL.rotation.x = -fl * 0.78 + 0.08;
        e.parts.wingR.rotation.x = fl * 0.78 - 0.08;
        e.parts.body.rotation.z = Math.sin(t * 1.9 + e.phase) * 0.06;
      }
    }

    // 检查点
    for (let i = 0; i < world.checkpoints.length; i++) {
      const cp = world.checkpoints[i];
      cp.ring.rotation.z = t * (cp.active ? 1.4 : 0.5);
      const flutter = Math.sin(t * (cp.active ? 9 : 3.5) + i * 1.3) * (cp.active ? 0.22 : 0.08);
      cp.flagPivot.rotation.x = flutter;
      if (cp.active) {
        cp.beam.rotation.y = t * 0.7;
        cp.beamMat.opacity = 0.2 + Math.sin(t * 3.2 + i) * 0.06;
      }
    }

    // 终点旗杆
    const goal = world.goal;
    if (goal) {
      const pos = goal.flagGeo.attributes.position;
      const base = goal.flagBase;
      const amp = 0.18;
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3], by = base[i * 3 + 1];
        const k = clamp(bx / goal.flagWidth, 0, 1.2);
        pos.setZ(i, Math.sin(bx * 3.0 - t * 5.2) * amp * k + Math.cos(by * 3.2 + t * 3.4) * 0.035 * k);
      }
      pos.needsUpdate = true;
      goal.flagGeo.computeVertexNormals();
      goal.flagMesh.position.y = goal.flagBaseY + goal.flagLift * 1.05;
      const ph = t * 2.0;
      goal.orbiters.forEach((o, i) => {
        const a = ph + i * TAU / 3;
        o.position.set(Math.cos(a) * 1.25, 4.2 + Math.sin(a * 2 + i) * 0.4, Math.sin(a) * 1.25);
        o.rotation.y = t * 3 + i; o.rotation.x = t * 2;
      });
      goal.topGlow.material.opacity = 0.7 + Math.sin(t * 3) * 0.15;
    }
  };

  /* 激活检查点视觉 */
  W.activateCheckpoint = function (cp) {
    if (cp.active) return;
    cp.active = true;
    cp.flagMat.color.set(0xffffff);
    cp.flagMat.emissive = new THREE.Color(0x5a3200);
    cp.flagMat.emissiveIntensity = 0.6;
    cp.ringMat.color.set(0xffe066);
    cp.ringMat.opacity = 0.95;
    cp.beam.visible = true;
    cp.beamMat.opacity = 0.24;
  };

  /* 砖块顶起 */
  W.bumpBlock = function (block) {
    block.bump = 0.3;
  };

  /* 生成弹跳道具（蘑菇 / 星星） */
  W.spawnPowerup = function (world, kind, x, y, z) {
    const it = addItem(world.root, world, kind, x, y, z, (world.items.length + 1) * 1.7);
    it.mode = 'rise';
    it.riseFrom = y; it.riseTo = y + 1.15; it.riseT = 0;
    it.vy = 0; it.driftSpeed = 2.2; it.y = y; it.baseY = y; it.x = x; it.z = z;
    it.group.position.set(x, y, z);
    return it;
  };

  /* ======================================================================
     马力欧角色模型
     ====================================================================== */
  const PM = {};
  function initPlayerMats() {
    if (PM.ready) return;
    PM.red = new THREE.MeshStandardMaterial({ color: 0xe62b25, roughness: 0.58 });
    PM.redDark = new THREE.MeshStandardMaterial({ color: 0xb31815, roughness: 0.62 });
    PM.blue = new THREE.MeshStandardMaterial({ color: 0x2c62d6, roughness: 0.68 });
    PM.blueDark = new THREE.MeshStandardMaterial({ color: 0x1d459c, roughness: 0.7 });
    PM.skin = new THREE.MeshStandardMaterial({ color: 0xffc895, roughness: 0.72 });
    PM.skinDark = new THREE.MeshStandardMaterial({ color: 0xf0b17e, roughness: 0.75 });
    PM.brown = new THREE.MeshStandardMaterial({ color: 0x5b341b, roughness: 0.72 });
    PM.dark = new THREE.MeshStandardMaterial({ color: 0x34200f, roughness: 0.75 });
    PM.white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    PM.yellow = new THREE.MeshStandardMaterial({ color: 0xffd234, roughness: 0.4, metalness: 0.25 });
    PM.eyeBlue = new THREE.MeshStandardMaterial({ color: 0x2f7fe0, roughness: 0.45 });
    PM.black = new THREE.MeshStandardMaterial({ color: 0x16110d, roughness: 0.5 });
    PM.emblem = new THREE.MeshBasicMaterial({ map: MG.Textures.tex('emblem'), transparent: true, alphaTest: 0.1, toneMapped: false });
    PM.emblem.userData.shared = true;
    PM.starList = [PM.red, PM.blue, PM.blueDark, PM.redDark];
    PM.starBase = PM.starList.map((m) => m.color.clone());
    PM.ready = true;
  }

  class PlayerModel {
    constructor() {
      initPlayerMats();
      // 若上一局在无敌星状态下被直接重开，需先恢复共享材质的颜色
      for (let i = 0; i < PM.starList.length; i++) PM.starList[i].color.copy(PM.starBase[i]);
      this.group = new THREE.Group();
      this.visual = new THREE.Group();
      this.group.add(this.visual);
      this.walkPhase = 0;
      this.time = 0;
      this.scaleCur = 1;
      this.starActive = false;
      this.deadRoll = 0;

      function cast(m) { m.castShadow = true; m.receiveShadow = false; return m; }
      const sh = (r, mat, sx, sy, sz, x, y, z) => {
        const m = cast(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat));
        m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m;
      };

      /* 腿 + 鞋 */
      this.legL = new THREE.Group(); this.legL.position.set(0, 0.58, 0.165);
      this.legR = new THREE.Group(); this.legR.position.set(0, 0.58, -0.165);
      [this.legL, this.legR].forEach((leg) => {
        const pant = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.34, 10), PM.blue));
        pant.position.y = -0.17; leg.add(pant);
        const shoe = sh(0.165, PM.brown, 1.25, 0.72, 0.95, 0.085, -0.42, 0);
        leg.add(shoe);
        const sole = sh(0.15, PM.dark, 1.22, 0.3, 0.93, 0.085, -0.49, 0);
        leg.add(sole);
        this.visual.add(leg);
      });

      /* 身体 */
      this.body = new THREE.Group();
      this.visual.add(this.body);
      const overalls = sh(0.38, PM.blue, 0.86, 0.86, 0.9, 0, 0.87, 0);
      this.body.add(overalls);
      const shirt = sh(0.34, PM.red, 0.92, 0.66, 0.86, 0, 1.06, 0);
      this.body.add(shirt);
      // 背带裤前胸片
      const bib = cast(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.25, 0.32), PM.blue));
      bib.position.set(0.295, 0.99, 0); this.body.add(bib);
      // 背带
      [-1, 1].forEach((sgn) => {
        const strap = cast(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.25, 0.065), PM.blue));
        strap.position.set(0.255, 1.19, sgn * 0.17); strap.rotation.z = -0.15; strap.rotation.x = sgn * -0.08;
        this.body.add(strap);
        const btn = sh(0.06, PM.yellow, 1, 1, 0.55, 0.352, 1.04, sgn * 0.115);
        this.body.add(btn);
      });
      // 背后口袋
      const pocket = cast(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.17, 0.24), PM.blueDark));
      pocket.position.set(-0.31, 0.85, 0); this.body.add(pocket);

      /* 手臂 */
      this.armL = new THREE.Group(); this.armL.position.set(0, 1.13, 0.38);
      this.armR = new THREE.Group(); this.armR.position.set(0, 1.13, -0.38);
      [this.armL, this.armR].forEach((arm, i) => {
        const sleeve = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.32, 10), PM.red));
        sleeve.position.y = -0.16; arm.add(sleeve);
        const cuff = cast(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.07, 10), PM.white));
        cuff.position.y = -0.3; arm.add(cuff);
        const glove = sh(0.155, PM.white, 1, 0.95, 1, 0.01, -0.4, 0);
        arm.add(glove);
        arm.userData.side = i === 0 ? 1 : -1;
        this.visual.add(arm);
      });

      /* 头部 */
      this.head = new THREE.Group(); this.head.position.set(0, 1.42, 0);
      this.visual.add(this.head);
      this.head.add(sh(0.36, PM.skin, 0.94, 1, 0.92, 0, 0, 0));
      // 耳朵
      [-1, 1].forEach((sgn) => this.head.add(sh(0.095, PM.skinDark, 0.7, 1, 0.62, -0.02, -0.01, sgn * 0.335)));
      // 鼻子
      this.head.add(sh(0.118, PM.skinDark, 1.05, 0.92, 1, 0.345, -0.045, 0));
      // 眼睛
      [-1, 1].forEach((sgn) => {
        this.head.add(sh(0.075, PM.white, 0.52, 1.12, 0.82, 0.3, 0.075, sgn * 0.128));
        this.head.add(sh(0.04, PM.eyeBlue, 0.5, 1.0, 0.8, 0.337, 0.075, sgn * 0.122));
        this.head.add(sh(0.023, PM.black, 0.5, 1.0, 0.85, 0.359, 0.075, sgn * 0.12));
        const brow = cast(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.042, 0.135), PM.dark));
        brow.position.set(0.313, 0.205, sgn * 0.13); brow.rotation.x = sgn * 0.18; brow.rotation.z = 0.06;
        this.head.add(brow);
        // 鬓角
        this.head.add(sh(0.095, PM.dark, 0.5, 0.82, 0.45, 0.02, -0.03, sgn * 0.315));
      });
      // 胡子：四团
      this.head.add(sh(0.09, PM.dark, 0.72, 0.56, 1.0, 0.342, -0.106, 0.055));
      this.head.add(sh(0.09, PM.dark, 0.72, 0.56, 1.0, 0.342, -0.106, -0.055));
      this.head.add(sh(0.085, PM.dark, 0.68, 0.5, 0.95, 0.318, -0.128, 0.15));
      this.head.add(sh(0.085, PM.dark, 0.68, 0.5, 0.95, 0.318, -0.128, -0.15));
      // 嘴巴 / 下巴
      this.head.add(sh(0.1, PM.skin, 0.7, 0.5, 0.95, 0.27, -0.215, 0));

      /* 帽子 */
      const crown = cast(new THREE.Mesh(new THREE.SphereGeometry(0.39, 20, 14, 0, TAU, 0, Math.PI * 0.56), PM.red));
      crown.scale.set(1, 0.74, 1); crown.position.set(0, 0.16, 0); crown.rotation.x = -0.05; this.head.add(crown);
      const brim = cast(new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 10), PM.red));
      brim.scale.set(1.0, 0.16, 0.96); brim.position.set(0.275, 0.19, 0); this.head.add(brim);
      crown.castShadow = true;
      const button = sh(0.062, PM.redDark, 1, 0.8, 1, 0, 0.452, 0);
      this.head.add(button);
      const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), PM.emblem);
      emblem.position.set(0.352, 0.305, 0); emblem.rotation.y = Math.PI / 2; emblem.rotation.x = 0;
      this.head.add(emblem);

      /* 无敌星光晕 */
      this.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: S.starGlowTex, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe45c, fog: false }));
      this.aura.scale.set(2.7, 2.7, 1); this.aura.position.set(0, 0.9, 0); this.aura.visible = false;
      this.visual.add(this.aura);

      /* 记录基础姿态 */
      this.armL.rotation.x = -0.14; this.armR.rotation.x = 0.14;
      this.armL.rotation.z = 0; this.armR.rotation.z = 0;
      this.legL.rotation.z = 0; this.legR.rotation.z = 0;
    }

    resetPose() {
      this.visual.rotation.set(0, 0, 0);
      this.visual.position.set(0, 0, 0);
      this.armL.rotation.set(-0.14, 0, 0); this.armR.rotation.set(0.14, 0, 0);
      this.legL.rotation.set(0, 0, 0); this.legR.rotation.set(0, 0, 0);
      this.walkPhase = 0;
      this.visual.visible = true;
    }

    setStarColors(on, t) {
      if (on) {
        for (let i = 0; i < PM.starList.length; i++) {
          PM.starList[i].color.setHSL((t * 1.3 + i * 0.17) % 1, 0.95, 0.56);
        }
      } else {
        for (let i = 0; i < PM.starList.length; i++) PM.starList[i].color.copy(PM.starBase[i]);
      }
    }

    update(dt, s) {
      this.time += dt;
      const targetScale = s.big ? 1.33 : 1.0;
      this.scaleCur = damp(this.scaleCur, targetScale, 10, dt);
      this.group.scale.setScalar(this.scaleCur);

      const star = s.starTime > 0;
      if (star !== this.starActive) {
        this.starActive = star;
        this.aura.visible = star;
        if (!star) this.setStarColors(false);
      }
      if (star) {
        this.setStarColors(true, s.time || this.time);
        this.aura.material.opacity = 0.34 + Math.sin((s.time || this.time) * 12) * 0.12;
        const asc = 1 + Math.sin((s.time || this.time) * 9) * 0.08;
        this.aura.scale.set(2.7 * asc, 2.7 * asc, 1);
      }

      // 无敌时间闪烁
      this.visual.visible = !(s.invulnTime > 0 && !star && !s.dead && Math.floor((s.time || this.time) * 16) % 2 === 0);

      if (s.dead) {
        this.visual.rotation.z += dt * 7;
        this.visual.rotation.x = damp(this.visual.rotation.x, -0.25, 4, dt);
        this.armL.rotation.z = damp(this.armL.rotation.z, 2.5, 10, dt);
        this.armR.rotation.z = damp(this.armR.rotation.z, -2.3, 10, dt);
        this.legL.rotation.z = damp(this.legL.rotation.z, 0.5, 8, dt);
        this.legR.rotation.z = damp(this.legR.rotation.z, -0.5, 8, dt);
        return;
      }

      if (s.victory) {
        this.visual.rotation.z = damp(this.visual.rotation.z, 0, 10, dt);
        this.visual.rotation.x = damp(this.visual.rotation.x, 0, 10, dt);
        const hop = Math.abs(Math.sin(this.time * 7));
        this.visual.position.y = hop * 0.2;
        this.armL.rotation.z = damp(this.armL.rotation.z, 2.55 + Math.sin(this.time * 14) * 0.22, 12, dt);
        this.armR.rotation.z = damp(this.armR.rotation.z, 2.4 - Math.sin(this.time * 14) * 0.22, 12, dt);
        this.armL.rotation.x = damp(this.armL.rotation.x, -0.45, 10, dt);
        this.armR.rotation.x = damp(this.armR.rotation.x, 0.45, 10, dt);
        this.legL.rotation.z = damp(this.legL.rotation.z, -0.08, 10, dt);
        this.legR.rotation.z = damp(this.legR.rotation.z, 0.08, 10, dt);
        return;
      }

      const moving = s.moving && s.speedRatio > 0.08;
      const spd = clamp(s.speedRatio, 0, 1.35);

      if (s.grounded) {
        if (moving) {
          this.walkPhase += dt * (7.5 + spd * 8.5);
          const sw = Math.sin(this.walkPhase);
          const amp = (0.62 + Math.min(0.22, spd * 0.16)) * Math.min(1, spd + 0.15);
          this.legL.rotation.z = damp(this.legL.rotation.z, sw * amp, 22, dt);
          this.legR.rotation.z = damp(this.legR.rotation.z, -sw * amp, 22, dt);
          this.armL.rotation.z = damp(this.armL.rotation.z, -sw * amp * 0.85, 22, dt);
          this.armR.rotation.z = damp(this.armR.rotation.z, sw * amp * 0.85, 22, dt);
          this.armL.rotation.x = damp(this.armL.rotation.x, -0.16, 14, dt);
          this.armR.rotation.x = damp(this.armR.rotation.x, 0.16, 14, dt);
          const bob = Math.abs(Math.cos(this.walkPhase)) * 0.055 * Math.min(1, spd + 0.2);
          this.visual.position.y = damp(this.visual.position.y, bob, 24, dt);
          this.visual.rotation.z = damp(this.visual.rotation.z, -0.1 * Math.min(1, spd), 12, dt);
          this.visual.rotation.x = damp(this.visual.rotation.x, 0, 12, dt);
        } else {
          this.walkPhase = 0;
          this.legL.rotation.z = damp(this.legL.rotation.z, 0, 14, dt);
          this.legR.rotation.z = damp(this.legR.rotation.z, 0, 14, dt);
          this.armL.rotation.z = damp(this.armL.rotation.z, 0.04 * Math.sin(this.time * 2), 12, dt);
          this.armR.rotation.z = damp(this.armR.rotation.z, -0.04 * Math.sin(this.time * 2), 12, dt);
          this.armL.rotation.x = damp(this.armL.rotation.x, -0.14, 10, dt);
          this.armR.rotation.x = damp(this.armR.rotation.x, 0.14, 10, dt);
          this.visual.position.y = Math.sin(this.time * 2.1) * 0.014;
          this.visual.rotation.z = damp(this.visual.rotation.z, 0, 10, dt);
          this.visual.rotation.x = damp(this.visual.rotation.x, 0, 10, dt);
        }
      } else {
        const rising = s.vy > 0.5;
        const falling = s.vy < -5;
        const legA = rising ? 0.58 : (falling ? 0.34 : 0.25);
        const legB = rising ? -0.52 : (falling ? -0.2 : -0.1);
        const armA = rising ? 2.32 : (falling ? 1.55 : 1.15);
        const armB = rising ? 1.95 : (falling ? 1.25 : 0.95);
        this.legL.rotation.z = damp(this.legL.rotation.z, legA, 13, dt);
        this.legR.rotation.z = damp(this.legR.rotation.z, legB, 13, dt);
        this.armL.rotation.z = damp(this.armL.rotation.z, armA + Math.sin(this.time * 15) * (falling ? 0.12 : 0.03), 14, dt);
        this.armR.rotation.z = damp(this.armR.rotation.z, armB - Math.sin(this.time * 15) * (falling ? 0.12 : 0.03), 14, dt);
        this.armL.rotation.x = damp(this.armL.rotation.x, rising ? -0.42 : -0.7, 12, dt);
        this.armR.rotation.x = damp(this.armR.rotation.x, rising ? 0.42 : 0.7, 12, dt);
        this.visual.position.y = damp(this.visual.position.y, 0, 16, dt);
        this.visual.rotation.z = damp(this.visual.rotation.z, clamp(-s.vy * 0.012, -0.12, 0.14), 10, dt);
        this.visual.rotation.x = damp(this.visual.rotation.x, 0, 10, dt);
      }
    }
  }

  W.PlayerModel = PlayerModel;
  W.getShared = buildShared;
})();
