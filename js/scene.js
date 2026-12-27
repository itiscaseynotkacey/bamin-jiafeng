/* 八闽家风录 · 3D 闽式大厅
 * 依赖：three.js（全局 THREE）
 * 场景完全由程序生成：红砖白石、燕尾脊、木构梁柱、宫灯、挂轴与 Q 版巡堂小使。
 */
(function () {
  'use strict';

  const D = window.BAMIN_DATA;
  const F = D.figures;
  const PA = window.PortraitArt;
  const AREAS = D.areas || D.rooms;

  const HALF = 9.5;
  const WALL_H = 7.2;
  const EYE_TARGET = 1.45;
  const NEAR_DIST = 2.95;
  const PLAYER_SPEED = 3.55;
  const STUDIO_TUBE_X = -1.8;
  const STUDIO_TUBE_Z = -4.02;
  const STUDIO_NEAR = 2.9;
  const STUDIO_CHAIR_Z = -6.72;
  const STUDIO_STATIONS = [
    { id: 'studio-tube', x: STUDIO_TUBE_X, z: STUDIO_TUBE_Z, near: STUDIO_NEAR, baseY: 2.58 },
    { id: 'studio-chair', x: 0, z: STUDIO_CHAIR_Z, near: 2.75, baseY: 2.32 }
  ];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const TAU = Math.PI * 2;
  const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '二十一', '二十二', '二十三'];
  const COURT_VISITOR_SPOTS = [[-2.9, -2.2], [2.8, -2.4], [0, -5.4]];

  function isModernVisitor(v) {
    if (!v) return false;
    if (v.hat === 'modern') return true;
    if (v.hat === 'qing' || v.hat === 'wings' || v.hat === 'scholar') return false;
    return /近现代|现当代|当代/.test(v.era || '');
  }

  function normalizeAvatar(a) {
    const src = a || {};
    const styles = D.avatarStyles || { outfits: { ancient: [], modern: [] } };
    const era = src.era === 'modern' ? 'modern' : 'ancient';
    const list = (styles.outfits && styles.outfits[era]) || [];
    const outfit = list.some((o) => o.id === src.outfit) ? src.outfit : (list[0] ? list[0].id : 'cinnabar');
    return {
      gender: src.gender === 'boy' ? 'boy' : 'girl',
      hair: src.hair === 'short' ? 'short' : 'long',
      glasses: era === 'modern' && (src.glasses === true || src.glasses === 'true' || src.glasses === 1),
      era: era,
      outfit: outfit
    };
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function textureFrom(canvas, opts) {
    const o = opts || {};
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = o.anisotropy || 4;
    if (o.repeat) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(o.repeat[0], o.repeat[1]);
    }
    return t;
  }
  function rng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  class HallScene {
    constructor(canvas, options) {
      this.canvas = canvas;
      this.options = options || {};
      this.roomId = AREAS.some((r) => r.id === this.options.roomId) ? this.options.roomId : AREAS[0].id;
      this.mode = 'entry';
      this.time = 0;
      this.lastT = 0;
      this.running = false;
      this.paused = false;
      this.collected = new Set(this.options.collected || []);
      this.nearId = null;
      this.stationId = null;
      this.stationNear = false;
      this.stationMarker = null;
      this.stationMarkers = {};
      this.studioGroup = null;
      this.studioHit = null;
      this.studioHits = [];
      this.indoorGroup = null;
      this.courtyardGroup = null;
      this.visitorGroup = null;
      this.visitorStations = [];
      this.avatar = normalizeAvatar(this.options.avatar);
      this.courtyardSway = [];
      this.courtyardLanterns = [];
      this.hoverId = null;
      this.keys = { KeyW: false, KeyA: false, KeyS: false, KeyD: false, ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false };
      this.joy = { x: 0, y: 0 };
      this.player = {
        x: 0,
        z: 2.0,
        facing: Math.PI,
        vx: 0,
        vz: 0,
        phase: 0,
        moving: false
      };
      this.cam = { yaw: 0, targetYaw: 0, pitch: 0.34, targetPitch: 0.34, dist: 7.3, targetDist: 7.3 };
      this.pointers = new Map();
      this.drag = null;
      this.lanterns = [];
      this.portraits = {};
      this.interactables = [];
      this.colliders = [];
      this.portraitMaterials = {};
      this.markers = {};
      this.labelTextures = {};
      this.plaques = {};
      this.letterMeshes = {};
      this._ray = new THREE.Raycaster();
      this._ndc = new THREE.Vector2();
      this._tmpV = new THREE.Vector3();
      this._tmpV2 = new THREE.Vector3();
      this._clock = new THREE.Clock();
      this._build();
      this._bindPointer();
      this._bindResize();
      this.onNearChange = null;
      this.onPortraitClick = null;
      this.onPortraitFar = null;
      this.onLetterClick = null;
      this.onLetterFar = null;
      this.onStationChange = null;
      this.onStationClick = null;
      this.onStationFar = null;
      this.onFirstMove = null;
      this._firstMoved = false;
      this._setCameraEntry(true);
      this._loop = this._loop.bind(this);
      this.running = true;
      requestAnimationFrame(this._loop);
    }

    /* =========================================================
     *  基础材质与贴图
     * ========================================================= */
    _buildRenderer() {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      this.renderer.setClearColor(0x0c1114, 1);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this._setSize();
    }

    _setSize() {
      const w = window.innerWidth, h = window.innerHeight;
      const mobile = w < 820 || h > w * 1.25;
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.7 : 2);
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      if (this.camera) {
        this.camera.aspect = w / h;
        this.camera.fov = mobile ? 64 : 56;
        this.camera.updateProjectionMatrix();
      }
      this.isMobileLayout = mobile;
    }

    _makeToonGradient() {
      const data = new Uint8Array([62, 62, 62, 255, 136, 136, 136, 255, 210, 210, 210, 255, 252, 252, 252, 255]);
      const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.needsUpdate = true;
      return tex;
    }

    _build() {
      this._buildRenderer();
      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x0b1114);
      this.scene.fog = new THREE.Fog(0x0e1112, 22, 48);
      this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 90);
      this.camera.fov = this.isMobileLayout ? 64 : 56;
      this.camera.updateProjectionMatrix();
      this.toonGradient = this._makeToonGradient();
      this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

      this.mat = {
        wood: new THREE.MeshStandardMaterial({ color: 0x5b3020, roughness: 0.67, metalness: 0.02 }),
        woodDark: new THREE.MeshStandardMaterial({ color: 0x301a12, roughness: 0.72 }),
        woodRed: new THREE.MeshStandardMaterial({ color: 0x7e2e23, roughness: 0.55 }),
        lacquer: new THREE.MeshStandardMaterial({ color: 0x23140f, roughness: 0.38, metalness: 0.08 }),
        gold: new THREE.MeshStandardMaterial({ color: 0xc9a15f, roughness: 0.42, metalness: 0.52 }),
        goldSoft: new THREE.MeshStandardMaterial({ color: 0x9f7d49, roughness: 0.55, metalness: 0.25 }),
        stone: new THREE.MeshStandardMaterial({ color: 0x777a70, roughness: 0.9 }),
        stoneDark: new THREE.MeshStandardMaterial({ color: 0x434a46, roughness: 0.92 }),
        bronze: new THREE.MeshStandardMaterial({ color: 0x735b35, roughness: 0.48, metalness: 0.5 }),
        porcelain: new THREE.MeshStandardMaterial({ color: 0xecebe0, roughness: 0.3, metalness: 0.02 }),
        redCloth: new THREE.MeshStandardMaterial({ color: 0xa52e25, roughness: 0.8 }),
        black: new THREE.MeshBasicMaterial({ color: 0x1c120e }),
        floor: null,
        plaster: null,
        brick: null,
        tile: null
      };

      this._buildTexturesKeep();
      this._buildSky();
      this._buildLights();
      const envBefore = new Set(this.scene.children);
      this._buildFloor();
      this._buildHall();
      this._buildLanterns();
      this.indoorGroup = new THREE.Group();
      this.indoorGroup.name = 'indoorHall';
      this.scene.add(this.indoorGroup);
      this.scene.children.slice().forEach((child) => {
        if (envBefore.has(child) || child === this.indoorGroup || child === this.studioGroup) return;
        this.indoorGroup.add(child);
      });
      this._buildCourtyard();
      this._buildPortals();
      this._buildDust();
      this._buildPlayer();
      this._buildMarkers();
      this._applyRoomVisuals(this.roomId);
    }

    _buildTexturesKeep() {
      this.textures = {};
      this.textures.floor = textureFrom(this._makeFloorTexture(), { anisotropy: this.anisotropy });
      this.textures.plaster = textureFrom(this._makePlasterTexture(), { anisotropy: this.anisotropy });
      this.textures.brick = textureFrom(this._makeBrickTexture(), { anisotropy: this.anisotropy });
      this.textures.window = textureFrom(this._makeWindowTexture(), { anisotropy: this.anisotropy });
      this.textures.eave = textureFrom(this._makeEaveTexture(), { anisotropy: this.anisotropy });
      this.textures.porcelain = textureFrom(this._makePorcelainTexture(), { anisotropy: this.anisotropy });
    }

    _makeFloorTexture() {
      const c = makeCanvas(1024, 1024);
      const ctx = c.getContext('2d');
      const rnd = rng(1208);
      ctx.fillStyle = '#2f3634';
      ctx.fillRect(0, 0, 1024, 1024);

      // 外圈石带
      ctx.fillStyle = '#3b423d';
      ctx.fillRect(0, 0, 1024, 1024);
      ctx.strokeStyle = '#96845c';
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 22, 980, 980);
      ctx.strokeStyle = 'rgba(22,25,23,.8)';
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, 952, 952);

      // 细密斜铺石砖
      const tile = 86;
      const offsetX = 30, offsetY = 30;
      ctx.save();
      ctx.beginPath();
      ctx.rect(56, 56, 912, 912);
      ctx.clip();
      for (let gy = -1; gy < 12; gy++) {
        for (let gx = -1; gx < 12; gx++) {
          const x = offsetX + gx * tile, y = offsetY + gy * tile;
          const base = 80 + Math.floor(rnd() * 16);
          const r = base + 1, g = base + 8, b = base + 3;
          ctx.fillStyle = 'rgb(' + r + ',' + g + ',' + b + ')';
          ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
          // 每块石板的受光与纹理
          ctx.fillStyle = 'rgba(255,246,214,.035)';
          ctx.fillRect(x + 5, y + 5, tile - 10, 8);
          for (let k = 0; k < 12; k++) {
            ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,240,.035)' : 'rgba(10,15,14,.06)';
            ctx.fillRect(x + rnd() * (tile - 8), y + rnd() * (tile - 8), 2 + rnd() * 7, 1 + rnd() * 2);
          }
          ctx.strokeStyle = 'rgba(25,31,28,.82)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
          if (rnd() > 0.8) {
            ctx.strokeStyle = 'rgba(19,24,22,.4)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x + 10 + rnd() * 40, y + 10);
            ctx.lineTo(x + 20 + rnd() * 40, y + tile - 12);
            ctx.stroke();
          }
        }
      }
      ctx.restore();

      // 中央“家风”石雕圆台纹样
      const cx = 512, cy = 512;
      const g = ctx.createRadialGradient(cx, cy, 60, cx, cy, 290);
      g.addColorStop(0, '#5e685f');
      g.addColorStop(0.7, '#4d5952');
      g.addColorStop(1, '#3b4540');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 288, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#b49a66';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 286, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20,27,24,.95)';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(cx, cy, 266, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(194,168,114,.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 244, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(194,168,114,.38)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = i * TAU / 16;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 215, cy + Math.sin(a) * 215, 25, 0, TAU);
        ctx.stroke();
      }
      // 八瓣莲纹
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(i * TAU / 8);
        ctx.strokeStyle = 'rgba(190,161,104,.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -102);
        ctx.bezierCurveTo(-60, -140, -86, -203, 0, -238);
        ctx.bezierCurveTo(86, -203, 60, -140, 0, -102);
        ctx.stroke();
        ctx.fillStyle = 'rgba(219,189,133,.055)';
        ctx.fill();
        ctx.restore();
      }
      // 中心方印
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#8c4b36';
      rr(ctx, -82, -82, 164, 164, 16);
      ctx.fill();
      ctx.strokeStyle = '#dfbb7a';
      ctx.lineWidth = 5;
      rr(ctx, -69, -69, 138, 138, 10);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#f0d69e';
      ctx.font = '700 122px ' + PA.KAI;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('家', cx, cy - 4);

      // 四向回纹与金色嵌线
      ctx.strokeStyle = 'rgba(210,177,113,.42)';
      ctx.lineWidth = 4;
      [[512, 130, 1, 0], [512, 894, 1, 0], [130, 512, 0, 1], [894, 512, 0, 1]].forEach(([x, y, hx, hy]) => {
        ctx.beginPath();
        if (hx) { ctx.moveTo(x - 72, y); ctx.lineTo(x + 72, y); ctx.moveTo(x - 54, y - 14); ctx.lineTo(x - 20, y - 14); ctx.lineTo(x - 20, y + 14); ctx.lineTo(x + 20, y + 14); ctx.lineTo(x + 20, y - 14); ctx.lineTo(x + 54, y - 14); }
        else { ctx.moveTo(x, y - 72); ctx.lineTo(x, y + 72); ctx.moveTo(x - 14, y - 54); ctx.lineTo(x - 14, y - 20); ctx.lineTo(x + 14, y - 20); ctx.lineTo(x + 14, y + 20); ctx.lineTo(x - 14, y + 20); ctx.lineTo(x - 14, y + 54); }
        ctx.stroke();
      });
      // 四角纹
      [[100, 100], [924, 100], [100, 924], [924, 924]].forEach(([x, y]) => {
        ctx.strokeStyle = 'rgba(203,173,114,.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, 26, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, TAU);
        ctx.stroke();
      });

      // 整体旧化与颗粒
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = rnd() > 0.45 ? 'rgba(255,244,218,.025)' : 'rgba(8,11,10,.04)';
        ctx.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 5, 1 + rnd() * 2);
      }
      const v = ctx.createRadialGradient(512, 512, 250, 512, 512, 740);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(5,8,7,.34)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, 1024, 1024);
      return c;
    }

    _makePlasterTexture() {
      const c = makeCanvas(512, 512), ctx = c.getContext('2d'), rnd = rng(88);
      const g = ctx.createLinearGradient(0, 0, 0, 512);
      g.addColorStop(0, '#e5d8bd');
      g.addColorStop(0.55, '#d9caad');
      g.addColorStop(1, '#c9b696');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,248,228,.12)' : 'rgba(108,80,48,.055)';
        ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 6, 1 + rnd() * 2);
      }
      for (let i = 0; i < 14; i++) {
        const x = rnd() * 512, y = rnd() * 512;
        const rg = ctx.createRadialGradient(x, y, 2, x, y, 40 + rnd() * 70);
        rg.addColorStop(0, 'rgba(108,84,54,.055)');
        rg.addColorStop(1, 'rgba(108,84,54,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(x - 110, y - 110, 220, 220);
      }
      return c;
    }

    _makeBrickTexture() {
      const c = makeCanvas(1024, 128), ctx = c.getContext('2d'), rnd = rng(391);
      ctx.fillStyle = '#b9a98c';
      ctx.fillRect(0, 0, 1024, 128);
      const rows = 3, bh = 128 / rows, bw = 52;
      for (let r = 0; r < rows; r++) {
        for (let x = -bw; x < 1024 + bw; x += bw) {
          const off = r % 2 ? bw / 2 : 0;
          const px = x + off + 2, py = r * bh + 2;
          const shades = ['#914b3c', '#9f5543', '#7e4033', '#a65946', '#8e4337', '#b2644d'];
          ctx.fillStyle = shades[Math.floor(rnd() * shades.length)];
          rr(ctx, px, py, bw - 4, bh - 5, 2.5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,220,181,.12)';
          ctx.fillRect(px + 3, py + 3, bw - 10, 3);
          ctx.fillStyle = 'rgba(42,21,16,.17)';
          ctx.fillRect(px + 3, py + bh - 10, bw - 10, 3);
          for (let i = 0; i < 5; i++) {
            ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,213,170,.1)' : 'rgba(48,22,17,.15)';
            ctx.fillRect(px + 4 + rnd() * (bw - 14), py + 3 + rnd() * (bh - 12), 2 + rnd() * 5, 1 + rnd() * 2);
          }
        }
      }
      // “出砖入石”：不规则白石嵌块
      const stones = [[150, 28, 56, 37], [404, 82, 42, 34], [656, 24, 64, 42], [872, 86, 48, 32], [274, 92, 29, 25], [562, 87, 30, 28]];
      stones.forEach(([x, y, w, h]) => {
        ctx.fillStyle = 'rgba(30,22,17,.34)';
        rr(ctx, x + 3, y + 4, w, h, 8);
        ctx.fill();
        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, '#e4d6b8');
        g.addColorStop(0.6, '#c7b89a');
        g.addColorStop(1, '#ab9c80');
        ctx.fillStyle = g;
        rr(ctx, x, y, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,248,230,.36)';
        ctx.lineWidth = 1.5;
        rr(ctx, x + 2, y + 2, w - 4, h - 4, 6);
        ctx.stroke();
        for (let k = 0; k < 8; k++) {
          ctx.fillStyle = 'rgba(102,82,56,.12)';
          ctx.fillRect(x + rnd() * w, y + rnd() * h, 3 + rnd() * 6, 1 + rnd() * 2);
        }
      });
      ctx.fillStyle = 'rgba(31,19,14,.25)';
      ctx.fillRect(0, 0, 1024, 6);
      return c;
    }

    _makeWindowTexture() {
      const c = makeCanvas(512, 768), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(256, 340, 20, 256, 380, 520);
      g.addColorStop(0, '#fff0c4');
      g.addColorStop(0.45, '#e9bc70');
      g.addColorStop(1, '#a9693f');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 768);
      // 窗外剪影
      ctx.fillStyle = 'rgba(82,53,37,.28)';
      ctx.beginPath();
      ctx.moveTo(0, 768); ctx.lineTo(0, 590);
      ctx.quadraticCurveTo(120, 480, 220, 575);
      ctx.quadraticCurveTo(300, 500, 380, 600);
      ctx.quadraticCurveTo(470, 530, 512, 600);
      ctx.lineTo(512, 768); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(58,41,31,.25)';
      ctx.beginPath();
      ctx.moveTo(70, 768); ctx.quadraticCurveTo(90, 480, 125, 360);
      ctx.strokeStyle = 'rgba(58,41,31,.28)';
      ctx.lineWidth = 16; ctx.stroke();
      // 木格棂
      ctx.strokeStyle = '#4e2d1e';
      ctx.lineWidth = 22;
      ctx.strokeRect(18, 18, 476, 732);
      ctx.lineWidth = 12;
      [176, 384, 592].forEach((y) => {
        ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(480, y); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(256, 32); ctx.lineTo(256, 736); ctx.stroke();
      ctx.lineWidth = 8;
      [112, 256, 400].forEach((x) => {
        ctx.beginPath(); ctx.moveTo(x, 32); ctx.lineTo(x, 736); ctx.stroke();
      });
      // 菱形花格
      ctx.strokeStyle = 'rgba(74,43,28,.9)';
      ctx.lineWidth = 8;
      [[128, 140, 64], [384, 140, 64], [128, 490, 64], [384, 490, 64], [256, 280, 72], [256, 660, 60]].forEach(([x, y, s]) => {
        ctx.beginPath();
        ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x, y - s / 2); ctx.lineTo(x + s / 2, y); ctx.lineTo(x, y + s / 2); ctx.lineTo(x - s / 2, y); ctx.closePath();
        ctx.stroke();
      });
      // 窗边细金线
      ctx.strokeStyle = 'rgba(218,178,105,.7)';
      ctx.lineWidth = 4;
      ctx.strokeRect(39, 39, 434, 690);
      // 底部压暗
      const sh = ctx.createLinearGradient(0, 600, 0, 768);
      sh.addColorStop(0, 'rgba(72,46,32,0)');
      sh.addColorStop(1, 'rgba(52,32,23,.52)');
      ctx.fillStyle = sh;
      ctx.fillRect(0, 600, 512, 168);
      return c;
    }

    _makeEaveTexture() {
      const c = makeCanvas(1024, 128), ctx = c.getContext('2d');
      ctx.fillStyle = '#26332f';
      ctx.fillRect(0, 0, 1024, 128);
      const cols = 32, cw = 1024 / cols;
      for (let i = 0; i < cols; i++) {
        const x = i * cw;
        const g = ctx.createLinearGradient(x, 0, x + cw, 0);
        g.addColorStop(0, '#1d2b27');
        g.addColorStop(0.28, '#61736a');
        g.addColorStop(0.55, '#344840');
        g.addColorStop(0.82, '#17231f');
        g.addColorStop(1, '#283b34');
        ctx.fillStyle = g;
        rr(ctx, x + 2, 0, cw - 4, 128, [0, 0, 14, 14]);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(214,181,117,.55)';
      ctx.fillRect(0, 123, 1024, 4);
      return c;
    }

    _makePorcelainTexture() {
      const c = makeCanvas(512, 512), ctx = c.getContext('2d'), rnd = rng(607);
      ctx.fillStyle = '#edf0e7';
      ctx.fillRect(0, 0, 512, 512);
      const blue = '#315b83', pale = 'rgba(69,104,139,.36)';
      ctx.strokeStyle = blue;
      ctx.lineWidth = 12;
      [30, 472].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); });
      ctx.lineWidth = 4;
      [58, 446].forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); });
      ctx.strokeStyle = 'rgba(49,91,131,.72)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 8) {
        const y = 256 + Math.sin(x * 0.04) * 46;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      for (let i = 0; i < 24; i++) {
        const x = 30 + (i % 8) * 62 + rnd() * 22, y = 110 + Math.floor(i / 8) * 135 + rnd() * 40;
        ctx.fillStyle = i % 3 === 0 ? blue : pale;
        for (let k = 0; k < 5; k++) {
          const a = k * TAU / 5;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 15, y + Math.sin(a) * 15, 14, 7, a, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#eaf0e7';
        ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
        ctx.strokeStyle = pale; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + 16, y + 20); ctx.quadraticCurveTo(x + 42, y + 40, x + 26, y + 72); ctx.stroke();
      }
      return c;
    }

    _makeGlowTexture(alpha) {
      const c = makeCanvas(128, 128), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,226,168,' + (alpha || 0.8) + ')');
      g.addColorStop(0.35, 'rgba(255,158,82,' + ((alpha || 0.8) * 0.5) + ')');
      g.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      return textureFrom(c, { anisotropy: 1 });
    }

    _makePlaqueTexture(mainText, smallText, main) {
      const c = makeCanvas(1024, 256), ctx = c.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 0, 256);
      bg.addColorStop(0, '#261913');
      bg.addColorStop(1, '#110c09');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 256);
      ctx.strokeStyle = '#9e7c43';
      ctx.lineWidth = 8;
      rr(ctx, 14, 14, 996, 228, 8);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(222,187,117,.55)';
      ctx.lineWidth = 3;
      rr(ctx, 29, 29, 966, 198, 5);
      ctx.stroke();
      const gold = ctx.createLinearGradient(0, 50, 0, 210);
      gold.addColorStop(0, '#fae4ae');
      gold.addColorStop(0.55, '#d7b16e');
      gold.addColorStop(1, '#aa7e46');
      ctx.fillStyle = gold;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = Array.from(mainText);
      const step = main ? 210 : 168;
      const start = 512 - ((chars.length - 1) * step) / 2 - (main ? 26 : 14);
      ctx.font = '700 ' + (main ? 154 : 132) + 'px ' + PA.KAI;
      chars.forEach((ch, i) => {
        ctx.shadowColor = 'rgba(0,0,0,.5)';
        ctx.shadowBlur = 10;
        ctx.fillText(ch, start + i * step, 126);
      });
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#9c2c22';
      rr(ctx, 898, 94, 56, 68, 8);
      ctx.fill();
      ctx.fillStyle = '#f5daa8';
      ctx.font = '600 20px ' + PA.KAI;
      ctx.fillText(smallText.charAt(0), 926, 116);
      ctx.fillText(smallText.charAt(1) || '', 926, 140);
      return c;
    }

    _makeLabelCanvas(f, isCollected) {
      const c = makeCanvas(512, 144), ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 144);
      g.addColorStop(0, '#382319');
      g.addColorStop(1, '#20130e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 144);
      ctx.strokeStyle = isCollected ? '#d9b16c' : '#8c7048';
      ctx.lineWidth = 5;
      ctx.strokeRect(5, 5, 502, 134);
      ctx.strokeStyle = 'rgba(223,188,121,.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(14, 14, 484, 116);
      // 小印
      PA.drawSeal(ctx, 28, 34, 76, f.theme.length > 4 ? f.theme.slice(0, 4) : f.theme, { filled: true, color: isCollected ? '#a52c21' : '#6b4133' });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isCollected ? '#f3d397' : '#e2c99c';
      ctx.font = '700 52px ' + PA.KAI;
      ctx.fillText(f.name, 124, 57);
      ctx.fillStyle = isCollected ? '#d8afe6' : '#c9ae86';
      ctx.fillStyle = isCollected ? '#e4c07e' : '#c1a57b';
      ctx.font = '500 25px ' + PA.SONG;
      ctx.fillText(isCollected ? f.theme + ' · 已收家风印' : f.theme + ' · 未翻阅', 126, 107);
      if (isCollected) {
        ctx.fillStyle = '#e3b967';
        ctx.beginPath();
        ctx.arc(467, 46, 10, 0, TAU);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(203,170,110,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(467, 46, 10, 0, TAU);
        ctx.stroke();
      }
      return c;
    }

    /* =========================================================
     *  天空、灯光、地面
     * ========================================================= */
    _buildSky() {
      const skyGeo = new THREE.SphereGeometry(46, 32, 16);
      const skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          topColor: { value: new THREE.Color('#07121d') },
          midColor: { value: new THREE.Color('#16262c') },
          bottomColor: { value: new THREE.Color('#51392b') }
        },
        vertexShader: 'varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: 'varying vec3 vPos; uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; void main(){ float h=normalize(vPos).y; vec3 c=mix(bottomColor,midColor,smoothstep(-0.2,0.25,h)); c=mix(c,topColor,smoothstep(0.25,0.85,h)); gl_FragColor=vec4(c,1.0); }'
      });
      const sky = new THREE.Mesh(skyGeo, skyMat);
      this.scene.add(sky);
      this.skyMesh = sky;
      this.skyMaterial = skyMat;

      // 月亮与月晕
      const moonTex = (() => {
        const c = makeCanvas(256, 256), ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
        g.addColorStop(0, 'rgba(255,243,206,1)');
        g.addColorStop(0.22, 'rgba(255,231,176,.95)');
        g.addColorStop(0.3, 'rgba(255,211,146,.4)');
        g.addColorStop(0.65, 'rgba(255,175,95,.08)');
        g.addColorStop(1, 'rgba(255,170,80,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        return textureFrom(c, { anisotropy: 1 });
      })();
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      moon.position.set(9.5, 17, -26);
      moon.scale.set(15, 15, 1);
      this.scene.add(moon);
      this.moonSprite = moon;

      const starGeo = new THREE.BufferGeometry();
      const arr = [];
      const rnd = rng(66);
      for (let i = 0; i < 220; i++) {
        const az = rnd() * TAU, el = 0.2 + rnd() * 1.1, r = 41;
        arr.push(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r + 2, Math.sin(az) * Math.cos(el) * r);
      }
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe6ba, size: 0.22, transparent: true, opacity: 0.75, depthWrite: false, fog: false, toneMapped: false }));
      this.scene.add(stars);
      this.stars = stars;

      // 白昼庭院：暖阳、软云与亮蓝天空；切到榕荫庭院时显示，回到室内恢复夜色。
      const daySky = new THREE.Group();
      daySky.visible = false;
      this.scene.add(daySky);
      this.daySkyGroup = daySky;

      const sunTex = (() => {
        const c = makeCanvas(256, 256), ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 126);
        g.addColorStop(0, 'rgba(255,250,222,1)');
        g.addColorStop(0.22, 'rgba(255,239,178,.98)');
        g.addColorStop(0.42, 'rgba(255,220,127,.46)');
        g.addColorStop(0.72, 'rgba(255,204,111,.11)');
        g.addColorStop(1, 'rgba(255,206,112,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
        return textureFrom(c, { anisotropy: 1 });
      })();
      const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
      sunDisc.position.set(-10.5, 11.8, -28);
      sunDisc.scale.set(8.8, 8.8, 1);
      daySky.add(sunDisc);

      const cloudTex = (() => {
        const c = makeCanvas(512, 256), ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 512, 256);
        const blobs = [[112, 148, 83], [190, 119, 101], [270, 133, 89], [344, 128, 95], [410, 148, 69], [238, 158, 122]];
        blobs.forEach(([x, y, r]) => {
          const g = ctx.createRadialGradient(x, y - 12, 5, x, y, r);
          g.addColorStop(0, 'rgba(255,254,246,.96)');
          g.addColorStop(0.6, 'rgba(255,253,243,.72)');
          g.addColorStop(1, 'rgba(255,253,243,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(x, y, r * 1.15, r * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        return textureFrom(c, { anisotropy: 1 });
      })();
      [
        [-12.0, 10.8, -27.5, 8.6, 3.8, 0.82],
        [6.8, 11.8, -30.0, 11.2, 4.7, 0.86],
        [18.0, 10.2, -28.0, 7.8, 3.3, 0.64],
        [2.0, 14.8, -27.0, 7.2, 3.0, 0.55],
        [-19.0, 13.6, -30.0, 7.0, 3.0, 0.5]
      ].forEach(([x, y, z, sx, sy, op]) => {
        const cloud = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: op, depthWrite: false, fog: false, toneMapped: false }));
        cloud.position.set(x, y, z);
        cloud.scale.set(sx, sy, 1);
        daySky.add(cloud);
      });
    }

    _buildLights() {
      this.hemi = new THREE.HemisphereLight(0xffe3ba, 0x33221a, 1.28);
      this.scene.add(this.hemi);

      const sun = new THREE.DirectionalLight(0xffd7a0, 2.55);
      sun.position.set(6.5, 14, 5.5);
      sun.target.position.set(0, 0, 0);
      sun.castShadow = true;
      const shadowSize = this.isMobileLayout ? 1024 : 2048;
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      sun.shadow.camera.left = -12;
      sun.shadow.camera.right = 12;
      sun.shadow.camera.top = 12;
      sun.shadow.camera.bottom = -12;
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 32;
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.035;
      this.scene.add(sun);
      this.scene.add(sun.target);
      this.sun = sun;

      const fill = new THREE.DirectionalLight(0x7ea7c7, 0.55);
      fill.position.set(-6, 6, -5);
      this.scene.add(fill);
      this.fillLight = fill;

      const centerLight = new THREE.PointLight(0xffc17c, 14, 15, 2);
      centerLight.position.set(0, 6.0, 0.5);
      this.scene.add(centerLight);
      this.centerLight = centerLight;

      const roomAccentLight = new THREE.PointLight(0x8b5a33, 10, 13, 2);
      roomAccentLight.position.set(0, 5.4, -5.4);
      this.scene.add(roomAccentLight);
      this.roomAccentLight = roomAccentLight;
    }

    _buildFloor() {
      const mat = new THREE.MeshStandardMaterial({
        map: this.textures.floor,
        roughness: 0.83,
        metalness: 0.04,
        color: 0xffffff
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 0.2, HALF * 2 + 0.2), mat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      floor.receiveShadow = true;
      this.scene.add(floor);
      this.floor = floor;

      // 贴墙石质踢脚与外围石阶线
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(HALF - 0.05, HALF + 0.25, 4, 1),
        new THREE.MeshStandardMaterial({ color: 0x4c514b, roughness: 0.9, side: THREE.DoubleSide })
      );
      rim.rotation.x = -Math.PI / 2;
      rim.rotation.z = Math.PI / 4;
      rim.position.y = 0.012;
      // 简单用四条边石带代替 ring，避免视觉奇怪
    }

    /* =========================================================
     *  大厅建筑
     * ========================================================= */
    _buildHall() {
      this.walls = {};
      this.windowsByWall = {};
      const wallDefs = [
        { key: 'north', pos: [0, 0, -HALF], rot: 0 },
        { key: 'east', pos: [HALF, 0, 0], rot: -Math.PI / 2 },
        { key: 'south', pos: [0, 0, HALF], rot: Math.PI },
        { key: 'west', pos: [-HALF, 0, 0], rot: Math.PI / 2 }
      ];
      wallDefs.forEach((def) => {
        const g = new THREE.Group();
        g.position.set(def.pos[0], def.pos[1], def.pos[2]);
        g.rotation.y = def.rot;
        this.scene.add(g);
        this.walls[def.key] = g;

        // 抹灰墙
        const plasterMat = new THREE.MeshStandardMaterial({ map: this.textures.plaster, roughness: 0.96, color: 0xffffff });
        const plaster = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, WALL_H - 1.26), plasterMat);
        plaster.position.set(0, (WALL_H + 1.26) / 2, 0);
        plaster.receiveShadow = true;
        g.add(plaster);

        // 红砖白石墙裙
        const brickMat = new THREE.MeshStandardMaterial({ map: this.textures.brick, roughness: 0.9, color: 0xffffff });
        const wainscot = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.26), brickMat);
        wainscot.position.set(0, 0.63, 0.018);
        wainscot.receiveShadow = true;
        g.add(wainscot);
        // 腰线木条
        const belt = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.16, 0.1), this.mat.woodDark);
        belt.position.set(0, 1.28, 0.06);
        g.add(belt);
        const beltGold = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.035, 0.11), this.mat.goldSoft);
        beltGold.position.set(0, 1.36, 0.068);
        g.add(beltGold);

        // 顶部额枋
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2 + 0.1, 0.92, 0.22), this.mat.woodDark);
        frieze.position.set(0, WALL_H - 0.48, 0.12);
        frieze.castShadow = true;
        g.add(frieze);
        const friezeLine = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.045, 0.24), this.mat.gold);
        friezeLine.position.set(0, WALL_H - 0.94, 0.135);
        g.add(friezeLine);
        const topLine = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.12, 0.3), this.mat.woodDark);
        topLine.position.set(0, WALL_H - 0.02, 0.15);
        g.add(topLine);

        // 墙上梁柱与雀替式小斗拱
        this._addWallBrackets(g);
        this._addWallColumns(g);
        this._addWallRidge(g);

        // 两扇花窗（有门的位置在切换房间时隐藏，不再窗上叠门）
        this.windowsByWall[def.key] = [];
        [-7.05, 7.05].forEach((wx) => {
          const startIndex = g.children.length;
          this._addWindow(g, wx);
          this.windowsByWall[def.key].push({ x: wx, objects: g.children.slice(startIndex) });
        });

        // 挂轴画像
        const figs = F.filter((f) => f.wall === def.key);
        figs.forEach((f) => {
          const item = this._addPortrait(g, f);
          this.portraits[f.id] = item;
        });

        // 供桌与案上陈设
        this._addConsole(g, def.key);
        this.plaques[def.key] = this._addPlaque(g, def.key);

        // 柱础石
      });

      // 四角立柱与柱础
      [[-9.05, -9.05], [9.05, -9.05], [-9.05, 9.05], [9.05, 9.05]].forEach(([x, z]) => {
        this._addColumnAt(x, z, true);
      });

      // 柱间连梁，强化木构框架
      [-6.3, 6.3].forEach((p) => {
        const beamX = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.22, 0.28), this.mat.woodDark);
        beamX.position.set(0, 6.98, p);
        beamX.castShadow = true;
        this.scene.add(beamX);
        const beamZ = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, HALF * 2), this.mat.woodDark);
        beamZ.position.set(p, 6.98, 0);
        beamZ.castShadow = true;
        this.scene.add(beamZ);
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(HALF * 2, 0.025, 0.29), this.mat.goldSoft);
        trimX.position.set(0, 6.86, p);
        this.scene.add(trimX);
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.025, HALF * 2), this.mat.goldSoft);
        trimZ.position.set(p, 6.86, 0);
        this.scene.add(trimZ);
      });

      // 一圈垂挂的宫灯绳，给上方留出厅堂的纵深
      this._addCeilingRopes();

      // 第五个区域：翰墨斋（只在进入该区域时显示）
      this._buildStudio();

      // 初始坊的牌匾、人物与灯光
      this._applyRoomVisuals(this.roomId);
    }

    /* =========================================================
     *  翰墨斋：长案、笔砚、家风签筒与悬挂的朱子家训
     * ========================================================= */
    _buildStudio() {
      if (this.studioGroup) return;
      const g = new THREE.Group();
      g.visible = false;
      this.scene.add(g);
      this.studioGroup = g;
      const topY = 1.0;
      const deskZ = -4.55;

      // 案下毡毯
      const rugTex = textureFrom(this._makeStudioRugTexture(), { anisotropy: this.anisotropy });
      const rug = new THREE.Mesh(
        new THREE.PlaneGeometry(7.2, 3.0),
        new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.94 })
      );
      rug.rotation.x = -Math.PI / 2;
      rug.position.set(0, 0.012, deskZ);
      rug.receiveShadow = true;
      g.add(rug);

      // 长书案
      const desk = new THREE.Group();
      desk.position.set(0, 0, deskZ);
      g.add(desk);
      const top = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.13, 1.9), this.mat.woodDark);
      top.position.y = topY - 0.065;
      top.castShadow = true;
      top.receiveShadow = true;
      desk.add(top);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(5.64, 0.035, 1.94), this.mat.goldSoft);
      topTrim.position.y = topY + 0.002;
      desk.add(topTrim);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.22, 1.58), this.mat.woodRed);
      apron.position.y = 0.78;
      desk.add(apron);
      [-2.5, 2.5].forEach((x) => {
        [-0.73, 0.73].forEach((z) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.86, 0.16), this.mat.woodDark);
          leg.position.set(x, 0.43, z);
          leg.castShadow = true;
          desk.add(leg);
        });
      });
      [-2.5, 2.5].forEach((x) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.46), this.mat.woodDark);
        rail.position.set(x, 0.25, 0);
        desk.add(rail);
      });
      // 牙板上的回纹小饰
      for (let i = -3; i <= 3; i++) {
        const inset = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.03), this.mat.goldSoft);
        inset.position.set(i * 0.62, 0.8, 0.8);
        desk.add(inset);
      }

      // 案上铺开的一张宣纸
      const paperTex = textureFrom(this._makeStudioPaperTexture(), { anisotropy: this.anisotropy });
      const paper = new THREE.Mesh(
        new THREE.PlaneGeometry(3.15, 1.38),
        new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.94, side: THREE.DoubleSide })
      );
      paper.rotation.x = -Math.PI / 2;
      paper.position.set(0.5, topY + 0.014, 0.02);
      paper.receiveShadow = true;
      desk.add(paper);

      // 镇纸与文房小件
      [-0.99, 1.99].forEach((x) => {
        const weight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.92), this.mat.lacquer);
        weight.position.set(x, topY + 0.05, 0.02);
        weight.castShadow = true;
        desk.add(weight);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.012, 0.1), this.mat.gold);
        cap.position.set(x, topY + 0.076, 0.02);
        desk.add(cap);
      });
      const sealBox = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), this.mat.redCloth);
      sealBox.position.set(-1.52, topY + 0.12, -0.52);
      sealBox.castShadow = true;
      desk.add(sealBox);
      const sealCap = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.035, 0.21), this.mat.gold);
      sealCap.position.set(-1.52, topY + 0.25, -0.52);
      desk.add(sealCap);

      // 砚台与墨池
      const inkBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.44), this.mat.stoneDark);
      inkBase.position.set(2.26, topY + 0.05, 0.38);
      inkBase.castShadow = true;
      desk.add(inkBase);
      const inkPool = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.26),
        new THREE.MeshStandardMaterial({ color: 0x090c0b, roughness: 0.16, metalness: 0.2 })
      );
      inkPool.rotation.x = -Math.PI / 2;
      inkPool.position.set(2.26, topY + 0.102, 0.38);
      desk.add(inkPool);

      // 水盂
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.16, 20), this.mat.porcelain);
      bowl.position.set(1.78, topY + 0.08, 0.55);
      desk.add(bowl);
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.11, 20), new THREE.MeshBasicMaterial({ color: 0x657b76 }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(1.78, topY + 0.165, 0.55);
      desk.add(water);

      // 笔筒与几竿毛笔
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.34, 20, 1, true), this.mat.porcelain);
      pot.position.set(2.32, topY + 0.17, -0.36);
      pot.castShadow = true;
      desk.add(pot);
      const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.018, 8, 24), this.mat.goldSoft);
      potRim.rotation.x = Math.PI / 2;
      potRim.position.set(2.32, topY + 0.34, -0.36);
      desk.add(potRim);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4;
        const grp = new THREE.Group();
        grp.position.set(2.32 + Math.cos(a) * 0.055, topY + 0.22, -0.36 + Math.sin(a) * 0.055);
        grp.rotation.z = Math.cos(a) * 0.13;
        grp.rotation.x = Math.sin(a) * 0.13;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.023, 0.7, 6), this.mat.goldSoft);
        shaft.position.y = 0.39;
        grp.add(shaft);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 8), this.mat.lacquer);
        tip.position.y = 0.82;
        grp.add(tip);
        desk.add(grp);
      }

      // 家风签筒
      const tube = new THREE.Group();
      tube.position.set(STUDIO_TUBE_X, topY, STUDIO_TUBE_Z);
      g.add(tube);
      const tubeMat = new THREE.MeshStandardMaterial({ color: 0x7d5a35, roughness: 0.62, metalness: 0.04 });
      const tubeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.64, 24, 1, true), tubeMat);
      tubeBody.position.y = 0.32;
      tubeBody.castShadow = true;
      tubeBody.receiveShadow = true;
      tube.add(tubeBody);
      const tubeInner = new THREE.Mesh(
        new THREE.CircleGeometry(0.245, 24),
        new THREE.MeshBasicMaterial({ color: 0x21150e, side: THREE.DoubleSide })
      );
      tubeInner.rotation.x = -Math.PI / 2;
      tubeInner.position.y = 0.641;
      tube.add(tubeInner);
      [0.64, 0.13].forEach((y, i) => {
        const band = new THREE.Mesh(new THREE.TorusGeometry(i === 0 ? 0.26 : 0.292, 0.028, 10, 32), i === 0 ? this.mat.gold : this.mat.redCloth);
        band.rotation.x = Math.PI / 2;
        band.position.y = y;
        tube.add(band);
      });
      const tubeLabel = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.46),
        new THREE.MeshBasicMaterial({ map: textureFrom(this._makeStudioTubeLabel(), { anisotropy: this.anisotropy }), toneMapped: false })
      );
      tubeLabel.position.set(0, 0.33, 0.281);
      tube.add(tubeLabel);
      const srnd = rng(7321);
      for (let i = 0; i < 11; i++) {
        const ang = i / 11 * TAU + 0.2;
        const rad = 0.04 + srnd() * 0.09;
        const stick = new THREE.Group();
        stick.position.set(Math.cos(ang) * rad, 0.2, Math.sin(ang) * rad);
        stick.rotation.x = (srnd() - 0.5) * 0.2;
        stick.rotation.z = (srnd() - 0.5) * 0.2;
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.025, 0.98, 6),
          new THREE.MeshStandardMaterial({ color: 0xdbc093, roughness: 0.8 })
        );
        shaft.position.y = 0.49;
        shaft.castShadow = true;
        stick.add(shaft);
        const redTip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.075, 6), this.mat.redCloth);
        redTip.position.y = 0.965;
        stick.add(redTip);
        tube.add(stick);
      }

      // 签筒的射线拾取代理
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.62, 0.62, 1.85, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(STUDIO_TUBE_X, topY + 0.93, STUDIO_TUBE_Z);
      hit.userData = { kind: 'station', stationId: 'studio-tube' };
      g.add(hit);
      this.studioHit = hit;
      this.studioHits.push(hit);

      // 靠近签筒时的金色宝珠
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffdf99, toneMapped: false }));
      marker.position.set(STUDIO_TUBE_X, topY + 1.58, STUDIO_TUBE_Z);
      marker.visible = false;
      g.add(marker);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeGlowTexture(0.9), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.scale.set(0.82, 0.82, 1);
      halo.position.copy(marker.position);
      halo.position.z += 0.03;
      halo.visible = false;
      g.add(halo);
      marker.userData.halo = halo;
      marker.userData.baseY = topY + 1.58;
      this.stationMarker = marker;
      this.stationMarkers['studio-tube'] = marker;

      // 正壁两幅朱子家训挂轴
      const today = new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
      const zq = (D.calligraphyQuotes || []).find((q) => q.id === 'zhuxi-shicu') || { text: '诗书不可不读，礼义不可不知。', author: '朱熹', source: '《朱子家训》', figureId: 'zhuxi' };
      [['studio-scroll-left', '诗书不可不读', -3.75], ['studio-scroll-right', '礼义不可不知', 3.75]].forEach(([id, text, x]) => {
        const c = makeCanvas(1000, 1500);
        const q = Object.assign({}, zq, { id: id, text: text, signNo: 1 });
        PA.renderCalligraphy(c, q, { font: 'kai', style: 'scroll', signLabel: '朱子家训' }, today);
        const mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(1.68, 2.52),
          new THREE.MeshBasicMaterial({ map: textureFrom(c, { anisotropy: this.anisotropy }), toneMapped: false })
        );
        mesh.position.set(x, 4.35, -9.255);
        g.add(mesh);
      });

      // 家长位：书案后的太师椅
      this._buildStudioChair(g);

      // 长案的碰撞区（只在该区域内生效）
      this.colliders.push({ type: 'box', room: 'studio', minX: -3.0, maxX: 3.0, minZ: -5.5, maxZ: -3.64 });
    }

    _buildStudioChair(g) {
      const chair = new THREE.Group();
      chair.position.set(0, 0, STUDIO_CHAIR_Z);
      g.add(chair);
      const wood = new THREE.MeshStandardMaterial({ color: 0x4d2718, roughness: 0.44, metalness: 0.04 });
      const woodWarm = new THREE.MeshStandardMaterial({ color: 0x764529, roughness: 0.48, metalness: 0.02 });
      const cushion = new THREE.MeshStandardMaterial({ color: 0x8e2c23, roughness: 0.84 });
      const addBox = (w, h, d, mat, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        chair.add(m);
        return m;
      };
      // 四条腿、前后牙板与脚踏
      [-0.46, 0.46].forEach((x) => {
        addBox(0.11, 0.55, 0.11, wood, x, 0.275, 0.36);
        addBox(0.11, 0.55, 0.11, wood, x, 0.275, -0.33);
        addBox(0.07, 0.07, 0.72, woodWarm, x, 0.18, 0.02);
      });
      addBox(1.02, 0.15, 0.07, woodWarm, 0, 0.5, 0.39);
      addBox(1.02, 0.15, 0.07, woodWarm, 0, 0.5, -0.35);
      addBox(0.07, 0.15, 0.72, woodWarm, -0.48, 0.5, 0.02);
      addBox(0.07, 0.15, 0.72, woodWarm, 0.48, 0.5, 0.02);
      addBox(1.07, 0.1, 0.13, wood, 0, 0.1, 0.38);
      // 椅面与红垫
      addBox(1.08, 0.15, 0.86, wood, 0, 0.63, 0.02);
      addBox(0.9, 0.085, 0.7, cushion, 0, 0.746, 0.04);
      addBox(0.92, 0.012, 0.72, this.mat.goldSoft, 0, 0.794, 0.04);
      // 扶手、前扶柱与后立柱
      [-0.54, 0.54].forEach((x) => {
        addBox(0.12, 0.08, 0.76, woodWarm, x, 1.0, 0.02);
        addBox(0.1, 0.34, 0.1, wood, x, 0.82, 0.34);
        addBox(0.11, 1.01, 0.11, wood, x, 1.15, -0.34);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), this.mat.goldSoft);
        cap.position.set(x, 1.04, 0.4);
        chair.add(cap);
      });
      // 靠背搭脑、下枨与背板
      addBox(1.15, 0.16, 0.14, wood, 0, 1.655, -0.34);
      addBox(1.04, 0.022, 0.146, this.mat.goldSoft, 0, 1.63, -0.335);
      addBox(0.99, 0.09, 0.1, woodWarm, 0, 0.86, -0.34);
      addBox(0.64, 0.67, 0.055, woodWarm, 0, 1.21, -0.34);
      const medallion = new THREE.Mesh(
        new THREE.PlaneGeometry(0.43, 0.43),
        new THREE.MeshBasicMaterial({ map: textureFrom(this._makeChairMedallionTexture(), { anisotropy: this.anisotropy }), transparent: true, toneMapped: false })
      );
      medallion.position.set(0, 1.22, -0.307);
      chair.add(medallion);
      // 椅前铜饰与椅脚
      [-0.46, 0.46].forEach((x) => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.04, 0.14), this.mat.goldSoft);
        foot.position.set(x, 0.025, 0.36);
        chair.add(foot);
      });

      // 可点击的代理
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.3, 1.45),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.set(0, 1.2, STUDIO_CHAIR_Z);
      hit.userData = { kind: 'station', stationId: 'studio-chair' };
      g.add(hit);
      this.studioHits.push(hit);

      // 靠近太师椅时的宝珠
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffdf99, toneMapped: false }));
      marker.position.set(0, 2.32, STUDIO_CHAIR_Z);
      marker.visible = false;
      g.add(marker);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeGlowTexture(0.9), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.scale.set(0.82, 0.82, 1);
      halo.position.copy(marker.position);
      halo.position.z += 0.03;
      halo.visible = false;
      g.add(halo);
      marker.userData.halo = halo;
      marker.userData.baseY = 2.32;
      this.stationMarkers['studio-chair'] = marker;

      // 太师椅的碰撞区（只在该区域内生效）
      this.colliders.push({ type: 'box', room: 'studio', minX: -0.63, maxX: 0.63, minZ: STUDIO_CHAIR_Z - 0.47, maxZ: STUDIO_CHAIR_Z + 0.5 });
    }

    _makeChairMedallionTexture() {
      const c = makeCanvas(256, 256);
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = '#2a1710';
      ctx.beginPath();
      ctx.arc(128, 128, 112, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c39a5c';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(128, 128, 104, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(222,190,133,.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(128, 128, 88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e6c68f';
      ctx.font = '700 132px ' + PA.KAI;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('家', 128, 137);
      return c;
    }

    _makeStudioPaperTexture() {
      const c = makeCanvas(1024, 512);
      const ctx = c.getContext('2d');
      const rnd = rng(5128);
      const bg = ctx.createLinearGradient(0, 0, 1024, 512);
      bg.addColorStop(0, '#f6ecd7');
      bg.addColorStop(0.5, '#ece0c7');
      bg.addColorStop(1, '#e2d2b2');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,250,236,.25)' : 'rgba(96,62,34,.045)';
        ctx.fillRect(rnd() * 1024, rnd() * 512, 1 + rnd() * 3, 1);
      }
      // 淡淡的红色界格
      ctx.strokeStyle = 'rgba(158,48,36,.24)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 170.6, 54);
        ctx.lineTo(i * 170.6, 458);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(78, 256);
      ctx.lineTo(946, 256);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(158,48,36,.38)';
      ctx.lineWidth = 4;
      ctx.strokeRect(78, 54, 868, 404);
      ctx.fillStyle = 'rgba(42,30,20,.87)';
      ctx.font = '700 236px ' + PA.KAI;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('家', 330, 252);
      ctx.fillText('风', 696, 252);
      ctx.fillStyle = 'rgba(94,64,39,.72)';
      ctx.font = '500 26px ' + PA.SONG;
      ctx.textAlign = 'left';
      ctx.fillText('八闽家风录 · 翰墨斋试笔', 84, 42);
      PA.drawSeal(ctx, 868, 406, 62, '翰墨', { filled: true, color: '#9e2d23' });
      return c;
    }

    _makeStudioTubeLabel() {
      const c = makeCanvas(256, 320);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f0e2c4';
      ctx.fillRect(0, 0, 256, 320);
      ctx.strokeStyle = '#8f2d22';
      ctx.lineWidth = 7;
      ctx.strokeRect(10, 10, 236, 300);
      ctx.strokeStyle = 'rgba(143,45,34,.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(19, 19, 218, 282);
      ctx.fillStyle = '#332218';
      ctx.font = '700 74px ' + PA.KAI;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ['家', '风', '签', '筒'].forEach((ch, i) => {
        const col = i < 2 ? 1 : 0;
        const row = i % 2;
        ctx.fillText(ch, 88 + col * 80, 88 + row * 92);
      });
      ctx.fillStyle = 'rgba(136,43,33,.8)';
      ctx.font = '500 20px ' + PA.SONG;
      ctx.fillText('抽 一 支', 128, 282);
      return c;
    }

    _makeStudioRugTexture() {
      const c = makeCanvas(1024, 426);
      const ctx = c.getContext('2d');
      const rnd = rng(917);
      ctx.fillStyle = '#2b2018';
      ctx.fillRect(0, 0, 1024, 426);
      ctx.fillStyle = '#4a2b20';
      ctx.fillRect(24, 24, 976, 378);
      ctx.strokeStyle = 'rgba(201,162,96,.58)';
      ctx.lineWidth = 6;
      ctx.strokeRect(42, 42, 940, 342);
      ctx.strokeStyle = 'rgba(201,162,96,.26)';
      ctx.lineWidth = 2;
      ctx.strokeRect(60, 60, 904, 306);
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = 'rgba(202,161,93,.2)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(512, 213, 110 + i * 62, 44 + i * 23, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(236,205,149,.15)' : 'rgba(0,0,0,.16)';
        ctx.fillRect(rnd() * 1024, rnd() * 426, 1 + rnd() * 3, 1);
      }
      PA.drawSeal(ctx, 470, 168, 92, '家风', { filled: true, color: '#8e2e23' });
      return c;
    }

    /* =========================================================
     *  榕荫庭院：老榕、清风亭、坊门与随机来客
     * ========================================================= */
    _buildCourtyard() {
      if (this.courtyardGroup) return;
      const g = new THREE.Group();
      g.name = 'courtyard';
      g.visible = false;
      this.scene.add(g);
      this.courtyardGroup = g;

      const stone = new THREE.MeshStandardMaterial({ color: 0x7d8070, roughness: 0.94 });
      const stoneDark = new THREE.MeshStandardMaterial({ color: 0x4f594f, roughness: 0.95 });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xe7d6b5, roughness: 0.96 });
      const capMat = new THREE.MeshStandardMaterial({ color: 0x30443c, roughness: 0.82 });
      const redWood = new THREE.MeshStandardMaterial({ color: 0x7f2e23, roughness: 0.58 });

      // 院地
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(19.6, 19.6),
        new THREE.MeshStandardMaterial({ map: textureFrom(this._makeCourtyardGroundTexture(), { anisotropy: this.anisotropy }), roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      g.add(ground);

      // 低矮院墙与瓦顶
      const addWall = (w, d, x, z, h) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
        wall.position.set(x, h / 2, z);
        wall.receiveShadow = true;
        wall.castShadow = true;
        g.add(wall);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.13, d + 0.18), capMat);
        cap.position.set(x, h + 0.065, z);
        g.add(cap);
        const line = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d + 0.02), this.mat.goldSoft);
        line.position.set(x, 1.1, z);
        g.add(line);
      };
      addWall(19.8, 0.35, 0, -9.5, 2.55);
      addWall(19.8, 0.35, 0, 9.5, 2.1);
      addWall(0.35, 19.8, -9.5, 0, 2.1);
      addWall(0.35, 19.8, 9.5, 0, 2.1);

      // 老榕树
      const tree = new THREE.Group();
      tree.position.set(-5.1, 0, -5.1);
      g.add(tree);
      const bark = new THREE.MeshStandardMaterial({ color: 0x5e4931, roughness: 0.96 });
      const leafA = new THREE.MeshStandardMaterial({ color: 0x2f513d, roughness: 0.95 });
      const leafB = new THREE.MeshStandardMaterial({ color: 0x3b6146, roughness: 0.94 });
      const leafC = new THREE.MeshStandardMaterial({ color: 0x284634, roughness: 0.96 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.86, 3.7, 10, 2), bark);
      trunk.position.set(0.12, 1.85, 0);
      trunk.rotation.z = -0.055;
      trunk.castShadow = true;
      tree.add(trunk);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * TAU + 0.3;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.31, 1.25, 6), bark);
        root.position.set(Math.cos(a) * 0.48, 0.53, Math.sin(a) * 0.48);
        root.rotation.z = Math.cos(a) * 0.55;
        root.rotation.x = Math.sin(a) * 0.55;
        tree.add(root);
      }
      // 枝干
      [[-0.65, 3.8, 0.15, 0.62], [0.85, 4.0, -0.1, -0.58], [0.15, 4.2, 0.45, 0.16]].forEach(([x, y, z, rz]) => {
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.27, 2.5, 7), bark);
        branch.position.set(x, y, z);
        branch.rotation.z = rz;
        branch.rotation.x = z * 0.55;
        branch.castShadow = true;
        tree.add(branch);
      });
      const leaves = new THREE.Group();
      leaves.position.y = 0.1;
      tree.add(leaves);
      [
        [-1.75, 5.0, 0.1, 1.4, 0.86, 1.25, leafA],
        [0.2, 5.55, -0.65, 1.65, 0.95, 1.3, leafB],
        [1.55, 5.08, 0.2, 1.35, 0.82, 1.15, leafC],
        [-0.7, 4.65, 1.05, 1.35, 0.8, 1.1, leafB],
        [0.9, 4.55, 0.95, 1.2, 0.7, 1.05, leafA],
        [-0.55, 6.0, -0.0, 1.25, 0.85, 1.2, leafA],
        [1.2, 5.7, -0.85, 1.1, 0.75, 1.05, leafB],
        [-1.4, 5.55, -1.0, 1.05, 0.7, 1.0, leafC]
      ].forEach(([x, y, z, sx, sy, sz, mat]) => {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), mat);
        leaf.position.set(x, y, z);
        leaf.scale.set(sx, sy, sz);
        leaf.castShadow = true;
        leaves.add(leaf);
      });
      this.courtyardSway.push({ obj: leaves, phase: 0.6 });
      // 气根
      const vrnd = rng(7007);
      for (let i = 0; i < 16; i++) {
        const a = vrnd() * TAU, r = 0.7 + vrnd() * 1.65;
        const len = 1.15 + vrnd() * 2.2;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, len, 5), bark);
        root.position.set(Math.cos(a) * r, 4.8 - len / 2, Math.sin(a) * r);
        root.rotation.z = Math.sin(a) * 0.035;
        leaves.add(root);
      }
      // 树下的石栏圈
      const planter = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.67, 0.28, 24, 1, true), stoneDark);
      planter.position.y = 0.14;
      planter.castShadow = true;
      planter.receiveShadow = true;
      tree.add(planter);
      const planterTop = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.1, 8, 30), stone);
      planterTop.rotation.x = Math.PI / 2;
      planterTop.position.y = 0.29;
      tree.add(planterTop);
      this.colliders.push({ type: 'box', room: 'courtyard', minX: -6.72, maxX: -3.52, minZ: -6.7, maxZ: -3.55 });

      // 树上的红灯笼
      [[-3.55, 4.15, -4.4, 0.1], [-6.6, 4.4, -5.7, -0.1]].forEach(([x, y, z, ph], i) => {
        const lg = new THREE.Group();
        lg.position.set(x, y, z);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), new THREE.MeshStandardMaterial({ color: 0xc6422d, emissive: 0xff6e3f, emissiveIntensity: 1.3, roughness: 0.55 }));
        bulb.scale.y = 1.12;
        lg.add(bulb);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.07, 12), this.mat.gold);
        cap.position.y = 0.3;
        lg.add(cap);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.28, 8), this.mat.redCloth);
        tassel.position.y = -0.39;
        lg.add(tassel);
        const light = new THREE.PointLight(0xff9a60, 5, 7, 2);
        light.position.set(0, 0, 0.15);
        lg.add(light);
        g.add(lg);
        this.courtyardLanterns.push({ group: lg, phase: ph + i * 1.3, baseY: y, light });
      });

      // 清风亭
      const pav = new THREE.Group();
      pav.position.set(4.55, 0, -4.85);
      g.add(pav);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.18, 0.14, 8), stone);
      base.position.y = 0.07;
      base.receiveShadow = true;
      pav.add(base);
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + Math.PI / 6;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 2.65, 10), redWood);
        col.position.set(Math.cos(a) * 1.62, 1.45, Math.sin(a) * 1.62);
        col.castShadow = true;
        pav.add(col);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.16, 12), stoneDark);
        foot.position.set(Math.cos(a) * 1.62, 0.15, Math.sin(a) * 1.62);
        pav.add(foot);
      }
      const beamRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.075, 6, 36), redWood);
      beamRing.rotation.x = Math.PI / 2;
      beamRing.position.y = 2.72;
      pav.add(beamRing);
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.95, 1.42, 6),
        new THREE.MeshStandardMaterial({ color: 0x2e463e, roughness: 0.82, metalness: 0.05 })
      );
      roof.position.y = 3.48;
      roof.rotation.y = Math.PI / 6;
      roof.castShadow = true;
      pav.add(roof);
      const eave = new THREE.Mesh(new THREE.TorusGeometry(2.92, 0.07, 7, 36), this.mat.goldSoft);
      eave.rotation.x = Math.PI / 2;
      eave.position.y = 2.79;
      pav.add(eave);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), this.mat.gold);
      finial.position.y = 4.32;
      pav.add(finial);
      // 石桌与石凳
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.13, 24), stone);
      tableTop.position.y = 0.8;
      tableTop.castShadow = true;
      pav.add(tableTop);
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.74, 12), stoneDark);
      pedestal.position.y = 0.37;
      pav.add(pedestal);
      [0, 2.1, 4.2].forEach((a) => {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.44, 14), stone);
        stool.position.set(Math.cos(a) * 1.05, 0.22, Math.sin(a) * 1.05);
        pav.add(stool);
      });
      // 亭匾
      const signCanvas = makeCanvas(512, 192);
      const sctx = signCanvas.getContext('2d');
      sctx.fillStyle = '#2d2319';
      sctx.fillRect(0, 0, 512, 192);
      sctx.strokeStyle = '#c29a5c';
      sctx.lineWidth = 8;
      sctx.strokeRect(8, 8, 496, 176);
      sctx.fillStyle = '#ecd29c';
      sctx.font = '700 108px ' + PA.KAI;
      sctx.textAlign = 'center';
      sctx.textBaseline = 'middle';
      sctx.fillText('清风亭', 256, 102);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.49), new THREE.MeshBasicMaterial({ map: textureFrom(signCanvas, { anisotropy: 2 }), toneMapped: false }));
      sign.position.set(0, 2.62, 1.64);
      pav.add(sign);
      this.colliders.push({ type: 'box', room: 'courtyard', minX: 3.72, maxX: 5.38, minZ: -5.66, maxZ: -4.08 });

      // 来客容器与金色宝珠（在 setCourtyardVisitors 中重建）
      this.visitorGroup = new THREE.Group();
      g.add(this.visitorGroup);

      // 院中一盏小石灯
      const lamp = new THREE.Group();
      lamp.position.set(0.45, 0, -7.0);
      const lBase = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.66, 10), stone);
      lBase.position.y = 0.33;
      lamp.add(lBase);
      const lBox = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.56, 0.64), stoneDark);
      lBox.position.y = 0.95;
      lamp.add(lBox);
      const lGlow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), new THREE.MeshBasicMaterial({ color: 0xffdca0 }));
      lGlow.position.y = 0.96;
      lamp.add(lGlow);
      this.courtyardLampGlow = lGlow;
      const lTop = new THREE.Mesh(new THREE.ConeGeometry(0.58, 0.4, 4), stone);
      lTop.position.y = 1.42;
      lTop.rotation.y = Math.PI / 4;
      lamp.add(lTop);
      const lLight = new THREE.PointLight(0xffc987, 3.5, 6, 2);
      lLight.position.y = 1.0;
      lamp.add(lLight);
      this.courtyardLampLight = lLight;
      g.add(lamp);

      // 晴日小景：清风亭石桌上的茶具、墙边的花盆与一角野花。
      const teaSet = new THREE.Group();
      teaSet.position.set(4.55, 0.865, -4.85);
      const porcelainMat = this._toonMat(0xe9e3d4);
      const teaLid = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), porcelainMat);
      teaLid.position.y = 0.235;
      const teaBody = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), porcelainMat);
      teaBody.scale.set(1.08, 0.84, 1.08);
      teaBody.position.y = 0.115;
      const teaSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.052, 0.17, 8), porcelainMat);
      teaSpout.position.set(0.16, 0.15, 0);
      teaSpout.rotation.z = -Math.PI / 3;
      const teaHandle = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.017, 6, 16), porcelainMat);
      teaHandle.position.set(-0.14, 0.13, 0);
      teaSet.add(teaBody, teaLid, teaSpout, teaHandle);
      [[-0.27, 0.06], [0.06, 0.26], [0.2, -0.2]].forEach(([x, z]) => {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.075, 12), porcelainMat);
        cup.position.set(x, 0.04, z);
        teaSet.add(cup);
      });
      g.add(teaSet);

      const potMat = this._toonMat(0xa95540);
      const soilMat = this._toonMat(0x3d2e23);
      const sprigMat = new THREE.MeshStandardMaterial({ color: 0x4e7b4c, roughness: 0.88 });
      const blossomMats = [this._toonMat(0xd9655a), this._toonMat(0xf0c65e), this._toonMat(0xf3e6d1)];
      const addFlowerPot = (x, z, scale) => {
        const pot = new THREE.Group();
        pot.position.set(x, 0, z);
        pot.scale.setScalar(scale || 1);
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.32, 14), potMat);
        jar.position.y = 0.16;
        jar.castShadow = true;
        pot.add(jar);
        const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.2, 0.03, 14), soilMat);
        soil.position.y = 0.322;
        pot.add(soil);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.3 + x * 0.17;
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.35 + (i % 2) * 0.1, 5), sprigMat);
          stem.position.set(Math.cos(a) * 0.07, 0.47, Math.sin(a) * 0.07);
          stem.rotation.z = Math.cos(a) * 0.2;
          pot.add(stem);
          const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), sprigMat);
          leaf.position.set(Math.cos(a) * 0.13, 0.48 + (i % 2) * 0.06, Math.sin(a) * 0.13);
          leaf.scale.set(1, 0.72, 0.7);
          pot.add(leaf);
          const flower = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), blossomMats[i % 3]);
          flower.position.set(Math.cos(a) * 0.15, 0.67 + (i % 2) * 0.08, Math.sin(a) * 0.15);
          pot.add(flower);
        }
        g.add(pot);
      };
      addFlowerPot(-7.7, -8.15, 1.05);
      addFlowerPot(7.55, -8.1, 0.96);
      addFlowerPot(-7.2, 7.25, 0.9);
      // 树圈边的野花
      for (let i = 0; i < 10; i++) {
        const a = i * 0.83 + 0.2;
        const r = 2.1 + (i % 3) * 0.14;
        const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), blossomMats[i % 3]);
        bloom.position.set(-5.1 + Math.cos(a) * r, 0.07 + (i % 2) * 0.03, -5.1 + Math.sin(a) * r);
        g.add(bloom);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.13, 5), sprigMat);
        stem.position.set(bloom.position.x, 0.04, bloom.position.z);
        g.add(stem);
      }
    }

    _makeCourtyardGroundTexture() {
      const c = makeCanvas(1024, 1024);
      const ctx = c.getContext('2d');
      const rnd = rng(6018);
      // 草地与苔藓
      const bg = ctx.createLinearGradient(0, 0, 1024, 1024);
      bg.addColorStop(0, '#31483a');
      bg.addColorStop(0.5, '#3c543b');
      bg.addColorStop(1, '#2c3f35');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 1024);
      for (let i = 0; i < 5200; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(122,147,86,.12)' : 'rgba(17,31,24,.13)';
        ctx.fillRect(rnd() * 1024, rnd() * 1024, 1 + rnd() * 5, 1 + rnd() * 2);
      }
      // 中央石铺圆场
      const cx = 512, cy = 512;
      const yard = ctx.createRadialGradient(cx, cy, 40, cx, cy, 300);
      yard.addColorStop(0, '#8b836d');
      yard.addColorStop(0.7, '#767462');
      yard.addColorStop(1, '#666757');
      ctx.fillStyle = yard;
      ctx.beginPath();
      ctx.arc(cx, cy, 300, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(196,169,114,.58)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(cx, cy, 298, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(32,43,34,.6)';
      ctx.lineWidth = 5;
      for (let r = 86; r < 280; r += 62) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        const count = Math.max(8, Math.round(r / 23));
        for (let i = 0; i < count; i++) {
          const a = i * TAU / count + r * 0.017;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          ctx.lineTo(cx + Math.cos(a) * (r + 62), cy + Math.sin(a) * (r + 62));
          ctx.stroke();
        }
      }
      for (let i = 0; i < 600; i++) {
        const a = rnd() * TAU, r = Math.sqrt(rnd()) * 286;
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(245,232,196,.08)' : 'rgba(26,31,26,.08)';
        ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2 + rnd() * 8, 1 + rnd() * 2);
      }
      // 从南面入口到圆场的石径
      ctx.fillStyle = 'rgba(139,134,112,.88)';
      ctx.beginPath();
      ctx.moveTo(428, 505);
      ctx.lineTo(398, 1024);
      ctx.lineTo(626, 1024);
      ctx.lineTo(598, 505);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(204,181,128,.45)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(428, 505);
      ctx.lineTo(398, 1024);
      ctx.moveTo(598, 505);
      ctx.lineTo(626, 1024);
      ctx.stroke();
      for (let y = 548; y < 1024; y += 66) {
        ctx.strokeStyle = 'rgba(35,41,32,.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(409 - (y - 548) * 0.023, y);
        ctx.lineTo(612 + (y - 548) * 0.021, y);
        ctx.stroke();
      }
      // 北侧小径
      ctx.fillStyle = 'rgba(134,129,107,.72)';
      ctx.fillRect(468, 0, 90, 225);
      // 草地上的小花与落叶
      for (let i = 0; i < 130; i++) {
        const x = rnd() * 1024, y = rnd() * 1024;
        const rr2 = Math.hypot(x - cx, y - cy);
        if (rr2 < 318 || (x > 392 && x < 640)) continue;
        ctx.fillStyle = rnd() > 0.55 ? 'rgba(184,125,73,.5)' : 'rgba(217,187,117,.36)';
        ctx.beginPath();
        ctx.ellipse(x, y, 3 + rnd() * 5, 1.3 + rnd() * 2, rnd() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // 圆场中央题字
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#efe0b7';
      ctx.font = '700 158px ' + PA.KAI;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('清风', 0, -8);
      ctx.restore();
      return c;
    }

    _makeVisitorNameplateTexture(v) {
      const c = makeCanvas(640, 184);
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, 640, 184);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.34)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = 'rgba(245,234,211,.95)';
      rr(ctx, 8, 14, 624, 152, 16);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,83,47,.65)';
      ctx.lineWidth = 4;
      rr(ctx, 8, 14, 624, 152, 16);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(173,62,44,.42)';
      ctx.lineWidth = 2;
      rr(ctx, 22, 28, 596, 124, 10);
      ctx.stroke();
      ctx.fillStyle = '#2d1d14';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 68px ' + PA.KAI;
      ctx.fillText(v.name, 320, 75);
      ctx.fillStyle = '#8e3b2d';
      ctx.font = '500 35px ' + PA.KAI;
      ctx.fillText(v.era + ' · ' + v.theme, 320, 132);
      return textureFrom(c, { anisotropy: 2 });
    }

    _buildVisitorFigure(v) {
      const root = new THREE.Group();
      const modern = isModernVisitor(v);
      const robeColor = new THREE.Color(v.robeColor || '#4f5b55');
      const robeMat = new THREE.MeshStandardMaterial({ color: robeColor, roughness: 0.8 });
      const robeDarkMat = new THREE.MeshStandardMaterial({ color: robeColor.clone().multiplyScalar(0.68), roughness: 0.85 });
      const skinMat = this._toonMat(0xf1c29b);
      const hairMat = this._toonMat(0x231a16);
      const creamMat = this._toonMat(0xeedbb7);
      const goldMat = this._toonMat(0xcda861);
      const bootMat = this._toonMat(0x2f211a);

      [-1, 1].forEach((s) => {
        const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 9), bootMat);
        shoe.scale.set(1, 0.5, 1.45);
        shoe.position.set(s * 0.15, 0.08, 0.08);
        shoe.castShadow = true;
        root.add(shoe);
      });
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.5, 1.08, 22), robeMat);
      skirt.position.y = 0.66;
      skirt.castShadow = true;
      root.add(skirt);
      this._outline(skirt, 1.032);
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.032, 8, 28), goldMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.2;
      root.add(hem);
      const hemBand = new THREE.Mesh(new THREE.CylinderGeometry(0.474, 0.5, 0.075, 24, 1, true), creamMat);
      hemBand.position.y = 0.165;
      root.add(hemBand);
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.345, 0.1, 22, 1, true), robeDarkMat);
      sash.position.y = 0.91;
      root.add(sash);
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.032, 7, 30), goldMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.y = 0.91;
      root.add(belt);
      // 交领
      const ancientCollars = [];
      [-1, 1].forEach((s) => {
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.035), creamMat);
        collar.position.set(s * 0.08, 1.29, 0.29);
        collar.rotation.z = s * 0.42;
        root.add(collar);
        ancientCollars.push(collar);
      });
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.22, 16), skinMat);
      neck.position.y = 1.39;
      root.add(neck);
      // 袖子与手
      [-1, 1].forEach((s) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.68, 12), robeMat);
        arm.position.set(s * 0.38, 1.08, 0.02);
        arm.rotation.z = s * -0.24;
        arm.rotation.x = -0.2;
        arm.castShadow = true;
        root.add(arm);
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14, 1, true), creamMat);
        cuff.position.set(s * 0.45, 0.78, 0.09);
        cuff.rotation.z = s * -0.24;
        root.add(cuff);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 9), skinMat);
        hand.position.set(s * 0.48, 0.72, 0.13);
        root.add(hand);
      });
      // 一卷书
      const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.52, 10), creamMat);
      scroll.rotation.z = 0.35;
      scroll.rotation.x = 0.35;
      scroll.position.set(-0.43, 0.77, 0.2);
      root.add(scroll);
      const scrollBand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), this.mat.redCloth);
      scrollBand.rotation.copy(scroll.rotation);
      scrollBand.position.copy(scroll.position);
      root.add(scrollBand);

      if (modern) {
        // 近现代来客：换上西式外套、衬衫领口与长裤，和古代的长衫冠帽一眼区分。
        [skirt, hem, hemBand, sash, belt].forEach((m) => { m.visible = false; });
        ancientCollars.forEach((c) => { c.visible = false; });
        scroll.visible = false;
        scrollBand.visible = false;
        [-1, 1].forEach((s) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.14, 0.62, 12), robeDarkMat);
          leg.position.set(s * 0.145, 0.43, 0.025);
          leg.castShadow = true;
          root.add(leg);
          this._outline(leg, 1.045);
          const trouserCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.055, 12, 1, true), creamMat);
          trouserCuff.position.set(s * 0.145, 0.13, 0.025);
          root.add(trouserCuff);
        });
        const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.292, 0.335, 0.69, 22), robeMat);
        jacket.position.y = 1.05;
        jacket.castShadow = true;
        root.add(jacket);
        this._outline(jacket, 1.03);
        const jacketHem = new THREE.Mesh(new THREE.CylinderGeometry(0.333, 0.342, 0.07, 22, 1, true), robeDarkMat);
        jacketHem.position.y = 0.72;
        root.add(jacketHem);
        const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.4, 0.03), creamMat);
        shirtFront.position.set(0, 1.18, 0.287);
        root.add(shirtFront);
        const neckline = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 8, 20), creamMat);
        neckline.rotation.x = Math.PI / 2;
        neckline.position.y = 1.365;
        root.add(neckline);
        [-1, 1].forEach((s) => {
          const collar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.23, 0.03), creamMat);
          collar.position.set(s * 0.075, 1.3, 0.29);
          collar.rotation.z = s * 0.55;
          root.add(collar);
        });
        [1.18, 1.03, 0.88].forEach((y) => {
          const button = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 6), goldMat);
          button.position.set(0, y, 0.305);
          root.add(button);
        });
        const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.018), robeDarkMat);
        pocket.position.set(0.17, 1.14, 0.267);
        pocket.rotation.y = 0.24;
        root.add(pocket);
      }

      const head = new THREE.Group();
      head.position.y = 1.64;
      root.add(head);
      const face = new THREE.Mesh(new THREE.SphereGeometry(0.315, 28, 20), skinMat);
      face.scale.set(1, 0.96, 0.9);
      face.position.z = 0.07;
      face.castShadow = true;
      head.add(face);
      this._outline(face, 1.036);
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.337, 24, 18), hairMat);
      hairBack.scale.set(1.05, 0.99, 0.92);
      hairBack.position.set(0, 0.035, -0.075);
      head.add(hairBack);
      // 眼睛（小墨点）与眉
      [-1, 1].forEach((s) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), this.mat.black);
        eye.position.set(s * 0.11, 0.035, 0.345);
        head.add(eye);
        const brow = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.025, 0.025), hairMat);
        brow.position.set(s * 0.11, 0.115, 0.328);
        brow.rotation.z = s * -0.12;
        head.add(brow);
      });
      // 胡须或短须
      if (v.beard) {
        const m1 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.35, 8), hairMat);
        m1.rotation.x = Math.PI;
        m1.position.set(0, -0.28, 0.265);
        head.add(m1);
        [-1, 1].forEach((s) => {
          const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.035), hairMat);
          moustache.position.set(s * 0.085, -0.095, 0.335);
          moustache.rotation.z = s * 0.25;
          head.add(moustache);
        });
      } else if (v.moustache) {
        [-1, 1].forEach((s) => {
          const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.032, 0.04), hairMat);
          moustache.position.set(s * 0.085, -0.075, 0.335);
          moustache.rotation.z = s * 0.22;
          head.add(moustache);
        });
      }
      // 帽式
      if (v.female) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), hairMat);
        bun.position.set(0, 0.38, -0.06);
        head.add(bun);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6), this.mat.goldSoft);
        pin.rotation.z = Math.PI / 2;
        pin.rotation.y = 0.25;
        pin.position.set(0, 0.4, -0.06);
        if (!modern) head.add(pin);
      } else if (v.hat === 'wings') {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.47, 0.2, 0.38), this._toonMat(0x1c1815));
        cap.position.set(0, 0.32, -0.02);
        head.add(cap);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.3), this._toonMat(0x26201a));
        top.position.set(0, 0.43, -0.07);
        head.add(top);
        [-1, 1].forEach((s) => {
          const wing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.09), this._toonMat(0x1c1815));
          wing.position.set(s * 0.43, 0.34, -0.02);
          head.add(wing);
        });
      } else if (v.hat === 'scholar') {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.29, 0.35), this._toonMat(0x201b18));
        cap.position.set(0, 0.36, -0.06);
        head.add(cap);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.455, 0.035, 0.385), this.mat.goldSoft);
        strip.position.set(0, 0.25, -0.06);
        head.add(strip);
      } else if (v.hat === 'qing') {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), this._toonMat(0x211917));
        cap.scale.set(1.02, 0.62, 1.02);
        cap.position.set(0, 0.26, -0.02);
        head.add(cap);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), this.mat.gold);
        knob.position.set(0, 0.45, -0.02);
        head.add(knob);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.13, 8), this.mat.redCloth);
        tassel.position.set(0, 0.53, -0.02);
        head.add(tassel);
      } else {
        // 近代长衫：短发、无须
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), hairMat);
        top.scale.set(1.02, 0.72, 0.9);
        top.position.set(0, 0.2, -0.07);
        head.add(top);
      }
      // 名牌
      const plate = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeVisitorNameplateTexture(v), transparent: true, depthWrite: false, toneMapped: false }));
      plate.position.set(0, this.isMobileLayout ? 2.16 : 2.24, 0.02);
      plate.scale.set(this.isMobileLayout ? 1.74 : 2.05, this.isMobileLayout ? 0.5 : 0.59, 1);
      root.add(plate);
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.52), new THREE.MeshBasicMaterial({ color: 0x09100c, transparent: true, opacity: 0.24, depthWrite: false }));
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.015;
      root.add(shadow);
      return root;
    }

    setCourtyardVisitors(ids) {
      if (!this.visitorGroup) return false;
      const V = D.courtyardVisitors || [];
      Object.keys(this.stationMarkers).forEach((key) => {
        if (key.indexOf('visitor:') === 0) {
          const marker = this.stationMarkers[key];
          if (marker.parent) marker.parent.remove(marker);
          if (marker.userData.halo && marker.userData.halo.parent) marker.userData.halo.parent.remove(marker.userData.halo);
          delete this.stationMarkers[key];
        }
      });
      this.visitorGroup.traverse((obj) => {
        if (obj.isMesh && obj.geometry) obj.geometry.dispose();
        if (obj.isSprite && obj.material && obj.material.map) obj.material.map.dispose();
      });
      while (this.visitorGroup.children.length) this.visitorGroup.remove(this.visitorGroup.children[0]);
      this.visitorStations = [];
      const chosen = (ids || []).slice(0, 3);
      chosen.forEach((id, i) => {
        const v = V.find((x) => x.id === id);
        if (!v) return;
        const spot = COURT_VISITOR_SPOTS[i];
        const figure = this._buildVisitorFigure(v);
        figure.position.set(spot[0], 0, spot[1]);
        figure.rotation.y = Math.atan2(0 - spot[0], 2.0 - spot[1]);
        this.visitorGroup.add(figure);
        const sid = 'visitor:' + v.id;
        const hit = new THREE.Mesh(
          new THREE.CylinderGeometry(0.64, 0.64, 2.05, 12),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
        );
        hit.position.set(spot[0], 1.08, spot[1]);
        hit.userData = { kind: 'station', stationId: sid };
        this.visitorGroup.add(hit);
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xffdf99, toneMapped: false }));
        marker.position.set(spot[0], 2.8, spot[1]);
        marker.visible = false;
        this.visitorGroup.add(marker);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeGlowTexture(0.9), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        halo.scale.set(0.8, 0.8, 1);
        halo.position.copy(marker.position);
        halo.position.z += 0.03;
        halo.visible = false;
        this.visitorGroup.add(halo);
        marker.userData.halo = halo;
        marker.userData.baseY = 2.8;
        this.stationMarkers[sid] = marker;
        this.visitorStations.push({ id: sid, visitorId: v.id, x: spot[0], z: spot[1], near: 2.85, hit, marker });
      });
      this._applyRoomVisuals(this.roomId);
      return true;
    }

    _addWallBrackets(g) {
      const geoA = new THREE.BoxGeometry(0.42, 0.17, 0.42);
      const geoB = new THREE.BoxGeometry(0.3, 0.15, 0.3);
      for (let x = -8; x <= 8; x += 2) {
        const a = new THREE.Mesh(geoA, this.mat.wood);
        a.position.set(x, WALL_H - 1.02, 0.22);
        a.castShadow = true;
        g.add(a);
        const b = new THREE.Mesh(geoB, this.mat.goldSoft);
        b.position.set(x, WALL_H - 1.15, 0.26);
        g.add(b);
      }
    }

    _addWallColumns(g) {
      // 每面墙中柱
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.39, 0.22, 20), this.mat.stone);
      base.position.set(0, 0.11, 0.34);
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 20), this.mat.goldSoft);
      base2.position.set(0, 0.28, 0.34);
      g.add(base2);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 5.55, 18), this.mat.woodRed);
      col.position.set(0, 3.17, 0.34);
      col.castShadow = true;
      col.receiveShadow = true;
      g.add(col);
      [1.1, 5.8].forEach((y) => {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.263, 0.263, 0.09, 20), this.mat.gold);
        ring.position.set(0, y, 0.34);
        g.add(ring);
      });
      // 柱顶斗拱
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.17, 0.55), this.mat.wood);
      cap.position.set(0, 6.02, 0.3);
      g.add(cap);
      const cap2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.44), this.mat.goldSoft);
      cap2.position.set(0, 6.14, 0.3);
      g.add(cap2);
    }

    _addColumnAt(x, z, corner) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.43, 0.24, 20), this.mat.stone);
      base.position.set(x, 0.12, z);
      base.castShadow = true;
      base.receiveShadow = true;
      this.scene.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.28, 5.85, 18), this.mat.woodRed);
      col.position.set(x, 3.16, z);
      col.castShadow = true;
      col.receiveShadow = true;
      this.scene.add(col);
      [1.1, 5.9].forEach((y) => {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.293, 0.293, 0.095, 20), this.mat.gold);
        ring.position.set(x, y, z);
        this.scene.add(ring);
      });
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.17, 0.68), this.mat.wood);
      cap.position.set(x, 6.14, z);
      this.scene.add(cap);
    }

    _addWallRidge(g) {
      // 闽南燕尾脊：中段平缓，两端反翘分叉
      const pts = [
        [-10.45, 8.52], [-9.86, 8.16], [-8.85, 7.87], [-5.6, 7.73], [0, 7.74], [5.6, 7.73], [8.85, 7.87], [9.86, 8.16], [10.45, 8.52]
      ].map(([x, y]) => new THREE.Vector3(x, y, 0.02));
      const curve = new THREE.CatmullRomCurve3(pts);
      const ridgeMat = new THREE.MeshStandardMaterial({
        color: 0xb75a3d, roughness: 0.72, metalness: 0.03,
        emissive: 0x4d2115, emissiveIntensity: 0.55
      });
      const ridge = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.135, 8, false), ridgeMat);
      ridge.castShadow = true;
      g.add(ridge);
      const pts2 = [
        [-10.32, 8.36], [-9.82, 8.06], [-8.83, 7.76], [-5.6, 7.61], [0, 7.62], [5.6, 7.61], [8.83, 7.76], [9.82, 8.06], [10.32, 8.36]
      ].map(([x, y]) => new THREE.Vector3(x, y, 0.02));
      const ridge2 = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 96, 0.065, 6, false),
        new THREE.MeshStandardMaterial({ color: 0xe3d2ae, roughness: 0.82, emissive: 0x8f7e5f, emissiveIntensity: 0.32 })
      );
      g.add(ridge2);
      // 脊端叉饰
      [[-10.45, 8.52], [10.45, 8.52]].forEach(([x, y]) => {
        const fin = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), ridgeMat);
        fin.position.set(x, y + 0.05, 0.02);
        fin.scale.set(0.8, 1.35, 0.8);
        g.add(fin);
        const fork = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 8), ridgeMat);
        fork.position.set(x + Math.sign(x) * 0.18, y + 0.27, 0.02);
        fork.rotation.z = -Math.sign(x) * 0.5;
        g.add(fork);
      });
      // 屋瓦斜带，藏于脊后
      const eaveMat = new THREE.MeshStandardMaterial({ map: this.textures.eave, roughness: 0.86, side: THREE.DoubleSide });
      const eave = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 0.7, 1.45), eaveMat);
      eave.position.set(0, 7.9, -0.7);
      eave.rotation.x = -Math.PI / 2 - 0.42;
      eave.rotation.z = Math.PI;
      g.add(eave);
    }

    _addWindow(g, wx) {
      const w = 2.12, h = 3.35;
      const glass = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: this.textures.window, toneMapped: false })
      );
      glass.position.set(wx, 4.02, 0.035);
      g.add(glass);
      const frameMat = this.mat.woodDark;
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.17, 0.16), frameMat);
      top.position.set(wx, 4.02 + h / 2 + 0.08, 0.1);
      g.add(top);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.42, 0.15, 0.24), frameMat);
      sill.position.set(wx, 4.02 - h / 2 - 0.08, 0.13);
      g.add(sill);
      [-1, 1].forEach((s) => {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.15, h + 0.12, 0.16), frameMat);
        side.position.set(wx + s * (w / 2 + 0.07), 4.02, 0.1);
        g.add(side);
      });
      // 金线
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.035, h + 0.04, 0.04), this.mat.gold);
      [-1, 1].forEach((s) => {
        const line = gl.clone();
        line.position.set(wx + s * (w / 2 + 0.16), 4.02, 0.2);
        g.add(line);
      });
      // 窗上小披檐
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.12, 0.34), this.mat.woodDark);
      roof.position.set(wx, 4.02 + h / 2 + 0.27, 0.17);
      g.add(roof);
      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.64, 0.035, 0.35), this.mat.goldSoft);
      roofTrim.position.set(wx, 4.02 + h / 2 + 0.2, 0.175);
      g.add(roofTrim);
    }

    _room() {
      return AREAS.find((r) => r.id === this.roomId) || AREAS[0];
    }

    _plaqueSpec(wallKey, room) {
      if (room.type === 'studio') {
        if (wallKey === 'north') return { text: room.title, small: '翰墨', main: true };
        if (wallKey === 'east') return { text: room.signs[0], small: '家风', main: false };
        if (wallKey === 'south') return { text: room.signs[1], small: '家训', main: false };
        return { text: room.signs[2], small: '家训', main: false };
      }
      if (wallKey === 'north') return { text: room.title, small: '清风', main: true };
      if (wallKey === 'east') return { text: room.name, small: '家风', main: false };
      if (wallKey === 'south') return { text: room.placeShort, small: '家训', main: false };
      return { text: room.short, small: '家训', main: false };
    }

    _addPlaque(g, wallKey) {
      const spec = this._plaqueSpec(wallKey, this._room());
      const text = spec.text, smallText = spec.small, isMain = spec.main;
      const w = isMain ? 3.65 : 2.95, h = isMain ? 0.91 : 0.74;
      const c = this._makePlaqueTexture(text, smallText, isMain);
      const tex = textureFrom(c, { anisotropy: this.anisotropy });
      const board = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.12), this.mat.lacquer);
      board.position.set(0, WALL_H - 0.46, 0.27);
      board.castShadow = true;
      g.add(board);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      face.position.set(0, WALL_H - 0.46, 0.336);
      g.add(face);
      // 金边
      [[0, h / 2 + 0.065, w + 0.16, 0.055], [0, -h / 2 - 0.065, w + 0.16, 0.055], [-w / 2 - 0.065, 0, 0.055, h + 0.14], [w / 2 + 0.065, 0, 0.055, h + 0.14]].forEach(([x, y, bw, bh]) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.07), this.mat.gold);
        bar.position.set(x, WALL_H - 0.46 + y, 0.35);
        g.add(bar);
      });
      // 两侧吊牌小饰
      [-1, 1].forEach((s) => {
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.075, 0.32, 8), this.mat.redCloth);
        tassel.position.set(s * (w / 2 + 0.02), WALL_H - 1.07, 0.3);
        g.add(tassel);
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), this.mat.gold);
        knot.position.set(s * (w / 2 + 0.02), WALL_H - 0.88, 0.3);
        g.add(knot);
      });
      return { face, board, key: wallKey };
    }

    _updatePlaque(wallKey, room) {
      const p = this.plaques[wallKey];
      if (!p) return;
      const spec = this._plaqueSpec(wallKey, room);
      const tex = textureFrom(this._makePlaqueTexture(spec.text, spec.small, spec.main), { anisotropy: this.anisotropy });
      const old = p.face.material.map;
      p.face.material.map = tex;
      p.face.material.needsUpdate = true;
      if (old) old.dispose();
    }

    _setCourtyardDaylight(day) {
      const on = !!day;
      if (this.skyMaterial) {
        const u = this.skyMaterial.uniforms;
        if (on) {
          u.topColor.value.set('#4e96c8');
          u.midColor.value.set('#9ccfe4');
          u.bottomColor.value.set('#f8efd8');
        } else {
          u.topColor.value.set('#07121d');
          u.midColor.value.set('#16262c');
          u.bottomColor.value.set('#51392b');
        }
      }
      if (this.moonSprite) this.moonSprite.visible = !on;
      if (this.stars) this.stars.visible = !on;
      if (this.daySkyGroup) this.daySkyGroup.visible = on;
      if (this.scene) {
        this.scene.background.set(on ? 0x8cc6dc : 0x0b1114);
        this.scene.fog.color.set(on ? 0xccdfd5 : 0x0e1112);
        this.scene.fog.near = on ? 33 : 22;
        this.scene.fog.far = on ? 72 : 48;
      }
      if (this.hemi) {
        this.hemi.color.set(on ? 0xe4f4ff : 0xffe3ba);
        this.hemi.groundColor.set(on ? 0x7e8268 : 0x33221a);
        this.hemi.intensity = on ? 1.9 : 1.28;
      }
      if (this.sun) {
        this.sun.color.set(on ? 0xfff3cf : 0xffd7a0);
        this.sun.intensity = on ? 3.15 : 2.55;
      }
      if (this.fillLight) {
        this.fillLight.color.set(on ? 0xb3d8ff : 0x7ea7c7);
        this.fillLight.intensity = on ? 0.78 : 0.55;
      }
      if (on) {
        if (this.centerLight) this.centerLight.intensity = 1.6;
        if (this.roomAccentLight) {
          this.roomAccentLight.intensity = 1.25;
          this.roomAccentLight.color.set('#eedbb3');
        }
      }
      if (this.courtyardLanterns) this.courtyardLanterns.forEach((l) => { if (l.light) l.light.intensity = on ? 0.75 : 5; });
      if (this.courtyardLampLight) this.courtyardLampLight.intensity = on ? 0.8 : 3.5;
      if (this.courtyardLampGlow) this.courtyardLampGlow.material.color.set(on ? 0xf0e2bd : 0xffdca0);
    }

    _applyRoomVisuals(roomId) {
      const room = AREAS.find((r) => r.id === roomId) || AREAS[0];
      this.roomId = room.id;
      const hadStation = !!this.stationId;
      this.stationId = null;
      this.stationNear = false;
      if (hadStation && this.onStationChange) this.onStationChange(null);
      F.forEach((f) => {
        const item = this.portraits[f.id];
        if (item) item.group.visible = f.room === room.id;
        const marker = this.markers && this.markers[f.id];
        if (marker) {
          marker.visible = false;
          if (marker.userData.halo) marker.userData.halo.visible = false;
        }
      });
      this.interactables = [];
      F.forEach((f) => {
        if (f.room !== room.id) return;
        const item = this.portraits[f.id];
        if (!item) return;
        this.interactables.push(item.plane);
        if (item.letterMesh) this.interactables.push(item.letterMesh);
      });
      if (this.studioGroup) this.studioGroup.visible = room.type === 'studio';
      if (room.type === 'studio') this.studioHits.forEach((hit) => this.interactables.push(hit));
      if (this.indoorGroup) this.indoorGroup.visible = room.type !== 'courtyard';
      if (this.courtyardGroup) this.courtyardGroup.visible = room.type === 'courtyard';
      if (room.type === 'courtyard') this.visitorStations.forEach((st) => this.interactables.push(st.hit));
      Object.keys(this.stationMarkers || {}).forEach((id) => {
        const m = this.stationMarkers[id];
        m.visible = false;
        if (m.userData.halo) m.userData.halo.visible = false;
      });
      Object.keys(this.plaques || {}).forEach((key) => this._updatePlaque(key, room));
      if (this.centerLight) this.centerLight.color.set(room.tint || '#ffc17c');
      if (this.roomAccentLight) {
        this.roomAccentLight.color.set(room.color || '#8b5a33');
        this.roomAccentLight.intensity = room.type === 'courtyard' ? 4.5 : 10;
      }
      this._setCourtyardDaylight(room.type === 'courtyard');
      Object.keys(this.portalGroupsByRoom || {}).forEach((id) => {
        (this.portalGroupsByRoom[id] || []).forEach((group) => { group.visible = id === room.id; });
      });
      const portalSlots = new Set((D.areaPortals || []).filter((p) => p.from === room.id).map((p) => p.wall + '|' + p.localX));
      Object.keys(this.windowsByWall || {}).forEach((wall) => {
        (this.windowsByWall[wall] || []).forEach((win) => {
          const hide = portalSlots.has(wall + '|' + win.x);
          win.objects.forEach((obj) => { obj.visible = !hide; });
        });
      });
      this.portalLock = false;
    }

    _portalWorld(p) {
      if (p.wall === 'north') return { x: p.localX, z: -HALF };
      if (p.wall === 'south') return { x: -p.localX, z: HALF };
      if (p.wall === 'east') return { x: HALF, z: p.localX };
      return { x: -HALF, z: -p.localX };
    }

    _makePortalTexture(area) {
      const c = makeCanvas(512, 704);
      const ctx = c.getContext('2d');
      const col = area.color || '#7b4630';
      const tint = area.tint || '#f0dfc0';
      const g = ctx.createLinearGradient(0, 0, 0, 704);
      g.addColorStop(0, '#f5e8ce');
      g.addColorStop(0.55, tint);
      g.addColorStop(1, '#3a2b20');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 704);
      ctx.fillStyle = 'rgba(38,26,18,.56)';
      ctx.fillRect(0, 560, 512, 144);
      ctx.strokeStyle = 'rgba(240,210,150,.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 560);
      ctx.lineTo(512, 560);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.fillRect(20, 210, 52, 350);
      ctx.fillRect(440, 210, 52, 350);
      ctx.fillStyle = 'rgba(248,222,168,.35)';
      ctx.fillRect(30, 222, 8, 326);
      ctx.fillRect(474, 222, 8, 326);
      // 门额写着这一坊自己的题名，色调取自目标坊
      ctx.fillStyle = 'rgba(37,26,19,.92)';
      ctx.fillRect(58, 28, 396, 158);
      ctx.strokeStyle = '#d4ac67';
      ctx.lineWidth = 7;
      ctx.strokeRect(62, 32, 388, 150);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f2e0bb';
      ctx.font = '600 27px Kaiti SC, STKaiti, KaiTi, serif';
      ctx.fillText(area.name, 256, 68);
      ctx.fillStyle = '#e3c181';
      ctx.font = '700 61px Kaiti SC, STKaiti, KaiTi, serif';
      ctx.fillText(area.title, 256, 132);
      if (area.type === 'courtyard') {
        ctx.fillStyle = '#6b4b2f';
        ctx.fillRect(247, 300, 18, 260);
        [[180, 305, 84], [332, 300, 82], [256, 246, 96], [172, 396, 63], [345, 391, 65], [256, 365, 75]].forEach(([x, y, rad]) => {
          ctx.fillStyle = 'rgba(50,99,70,.92)';
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(99,139,88,.45)';
          ctx.beginPath();
          ctx.arc(x - rad * 0.2, y - rad * 0.2, rad * 0.55, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#e5c889';
        ctx.beginPath();
        ctx.arc(405, 235, 34, 0, Math.PI * 2);
        ctx.fill();
      } else if (area.type === 'studio') {
        ctx.fillStyle = '#f2e8d1';
        ctx.fillRect(137, 258, 238, 287);
        ctx.strokeStyle = '#b58b4d';
        ctx.lineWidth = 4;
        ctx.strokeRect(137, 258, 238, 287);
        ctx.fillStyle = '#30241b';
        ctx.font = '700 105px Kaiti SC, STKaiti, KaiTi, serif';
        ctx.fillText('家', 256, 345);
        ctx.font = '700 70px Kaiti SC, STKaiti, KaiTi, serif';
        ctx.fillText('风', 256, 443);
        ctx.fillStyle = 'rgba(63,45,30,.62)';
        ctx.fillRect(105, 535, 302, 22);
        ctx.fillRect(125, 557, 16, 70);
        ctx.fillRect(371, 557, 16, 70);
      } else {
        // 两侧挂轴：缩略成两幅有暖光的小像，表示另一坊的大厅
        [92, 330].forEach((x, i) => {
          ctx.fillStyle = '#1f2f2b';
          ctx.fillRect(x, 262, 90, 218);
          ctx.strokeStyle = '#c8a25b';
          ctx.lineWidth = 5;
          ctx.strokeRect(x, 262, 90, 218);
          ctx.fillStyle = '#d6b77c';
          ctx.fillRect(x + 16, 282, 58, 4);
          ctx.fillStyle = i ? '#7aa091' : '#a27055';
          ctx.beginPath();
          ctx.ellipse(x + 45, 376, 22, 16, 0, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#d6b17d';
          ctx.beginPath();
          ctx.arc(x + 45, 379, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = i ? '#37594e' : '#7a392d';
          ctx.beginPath();
          ctx.moveTo(x + 24, 454);
          ctx.quadraticCurveTo(x + 45, 417, x + 66, 454);
          ctx.lineTo(x + 70, 477);
          ctx.lineTo(x + 20, 477);
          ctx.closePath();
          ctx.fill();
        });
        ctx.fillStyle = '#59371f';
        ctx.fillRect(178, 515, 156, 18);
        ctx.fillRect(192, 533, 10, 57);
        ctx.fillRect(310, 533, 10, 57);
        ctx.fillStyle = '#4a7c59';
        ctx.beginPath();
        ctx.arc(256, 503, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#c45641';
        ctx.beginPath();
        ctx.arc(256, 482, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(34,23,15,.72)';
      ctx.fillRect(70, 610, 372, 54);
      ctx.fillStyle = '#f0d8a9';
      ctx.font = '500 27px Kaiti SC, STKaiti, KaiTi, serif';
      const sub = area.type === 'courtyard' ? '榕荫 · 来客' : (area.type === 'studio' ? '题签 · 挥毫' : (area.placeShort || area.place || ''));
      ctx.fillText(sub, 256, 639);
      const tex = textureFrom(c, { anisotropy: this.anisotropy });
      tex.needsUpdate = true;
      return tex;
    }

    _buildPortals() {
      this.portalGroupsByRoom = {};
      this.portalZonesByRoom = {};
      this.portalLock = false;
      const list = D.areaPortals || [];
      const areaMap = {};
      AREAS.forEach((a) => { areaMap[a.id] = a; });
      const inward = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] };
      const rots = { north: 0, east: -Math.PI / 2, south: Math.PI, west: Math.PI / 2 };
      const texCache = {};
      list.forEach((p) => {
        const from = areaMap[p.from], to = areaMap[p.to];
        if (!from || !to) return;
        const isCourt = from.type === 'courtyard';
        const w = this._portalWorld(p);
        const gate = new THREE.Group();
        gate.name = 'portal-' + p.id;
        if (isCourt) {
          gate.position.set(w.x + inward[p.wall][0] * 0.18, 0, w.z + inward[p.wall][1] * 0.18);
          gate.rotation.y = rots[p.wall];
          this.courtyardGroup.add(gate);
        } else {
          this.walls[p.wall].add(gate);
          gate.position.set(p.localX, 0, 0.18);
        }
        if (!texCache[to.id]) texCache[to.id] = this._makePortalTexture(to);
        const gw = isCourt ? 1.32 : 1.44;
        const gh = isCourt ? 1.82 : 2.2;
        const view = new THREE.Mesh(
          new THREE.PlaneGeometry(gw, gh),
          new THREE.MeshBasicMaterial({ map: texCache[to.id], toneMapped: false, side: THREE.DoubleSide })
        );
        view.position.set(0, gh / 2 + 0.02, 0.035);
        gate.add(view);
        // 木门框：两根门柱、上槛与门槛，按 2.2 米（庭院 1.82 米）的真人尺度
        const frameDepth = 0.25;
        [-1, 1].forEach((side) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, gh + 0.15, frameDepth), this.mat.woodDark);
          post.position.set(side * (gw / 2 + 0.06), (gh + 0.15) / 2 + 0.02, 0.13);
          gate.add(post);
          const line = new THREE.Mesh(new THREE.BoxGeometry(0.025, gh + 0.04, frameDepth + 0.02), this.mat.goldSoft);
          line.position.set(side * (gw / 2 + 0.034), gh / 2 + 0.02, 0.15);
          gate.add(line);
        });
        const lintel = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.26, 0.15, frameDepth + 0.04), this.mat.woodDark);
        lintel.position.set(0, gh + 0.09, 0.13);
        gate.add(lintel);
        const lintelTrim = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.28, 0.028, frameDepth + 0.06), this.mat.gold);
        lintelTrim.position.set(0, gh + 0.018, 0.15);
        gate.add(lintelTrim);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.22, 0.055, 0.32), this.mat.stoneDark);
        sill.position.set(0, 0.03, 0.48);
        gate.add(sill);
        // 两扇向堂内打开的木门，门扇背后露出隔壁一坊的题名与内景
        const leafW = (gw - 0.07) / 2;
        const leafH = gh - 0.06;
        const leafGeo = new THREE.BoxGeometry(leafW, leafH, 0.055);
        [-1, 1].forEach((side) => {
          const hinge = new THREE.Group();
          hinge.position.set(side * (gw / 2 - 0.03), 0.04, 0.27);
          hinge.rotation.y = side * 1.18;
          const leaf = new THREE.Mesh(leafGeo, this.mat.woodRed);
          leaf.position.set(-side * (leafW / 2), leafH / 2, 0);
          leaf.castShadow = true;
          hinge.add(leaf);
          const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.62, leafH * 0.55, 0.06), this.mat.woodDark);
          panel.position.set(-side * (leafW / 2), leafH * 0.56, 0.005);
          hinge.add(panel);
          const handle = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 18), this.mat.gold);
          handle.position.set(-side * (leafW * 0.16), leafH * 0.47, 0.045);
          hinge.add(handle);
          gate.add(hinge);
        });
        (this.portalGroupsByRoom[from.id] = this.portalGroupsByRoom[from.id] || []).push(gate);
        (this.portalZonesByRoom[from.id] = this.portalZonesByRoom[from.id] || []).push({ to: p.to, x: w.x, z: w.z, r: 1.34 });
      });
    }

    _checkPortal() {
      if (this.portalLock) return false;
      const zones = this.portalZonesByRoom && this.portalZonesByRoom[this.roomId];
      if (!zones) return false;
      const p = this.player;
      for (const z of zones) {
        if (Math.hypot(p.x - z.x, p.z - z.z) < z.r) {
          this.portalLock = true;
          if (this.onPortal) this.onPortal(z.to);
          else this.portalLock = false;
          return true;
        }
      }
      return false;
    }

    _addConsole(g, wallKey) {
      const topY = 0.95;
      const table = new THREE.Group();
      table.position.set(0, 0, 0.72);
      g.add(table);
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.11, 0.68), this.mat.woodDark);
      top.position.y = topY - 0.055;
      top.castShadow = true;
      top.receiveShadow = true;
      table.add(top);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.035, 0.73), this.mat.goldSoft);
      topTrim.position.y = topY + 0.012;
      table.add(topTrim);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.5), this.mat.woodRed);
      apron.position.y = topY - 0.21;
      table.add(apron);
      // 回纹牙板
      for (let i = -2; i <= 2; i++) {
        const inset = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.02), this.mat.gold);
        inset.position.set(i * 0.5, topY - 0.2, 0.262);
        table.add(inset);
      }
      [-1.34, 1.34].forEach((x) => {
        [-0.22, 0.22].forEach((z) => {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.84, 0.13), this.mat.woodDark);
          leg.position.set(x, 0.42, z);
          leg.castShadow = true;
          table.add(leg);
        });
      });
      // 脚踏枨
      [-1.34, 1.34].forEach((x) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.48), this.mat.woodDark);
        bar.position.set(x, 0.2, 0);
        table.add(bar);
      });
      const footRail = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.07, 0.07), this.mat.woodDark);
      footRail.position.set(0, 0.16, 0.22);
      table.add(footRail);

      // 案上陈设
      const props = new THREE.Group();
      props.position.set(0, topY + 0.03, 0.72);
      g.add(props);
      if (wallKey === 'north') this._propPineBonsai(props);
      else if (wallKey === 'east') this._propBrushes(props);
      else if (wallKey === 'south') this._propVase(props);
      else this._propBooks(props);

      // 碰撞区（供桌在本地坐标 z ≈ .38–1.06）
      // 由 world 碰撞列表单独处理：在场内位置见 _build colliders
      const cos = (wallKey === 'east' || wallKey === 'west') ? 0 : 1;
      if (cos) {
        const zSign = wallKey === 'north' ? -1 : 1;
        this.colliders.push({
          type: 'box', indoorOnly: true,
          minX: -1.74, maxX: 1.74,
          minZ: zSign < 0 ? -9.5 : 8.36,
          maxZ: zSign < 0 ? -8.36 : 9.5
        });
      } else {
        const xSign = wallKey === 'east' ? 1 : -1;
        this.colliders.push({
          type: 'box', indoorOnly: true,
          minX: xSign < 0 ? -9.5 : 8.36,
          maxX: xSign < 0 ? -8.36 : 9.5,
          minZ: -1.74, maxZ: 1.74
        });
      }
    }

    _propPineBonsai(parent) {
      // 青釉松桩盆景：以松迎客，以清立身。
      const celadon = new THREE.MeshStandardMaterial({ color: 0x8aa998, roughness: 0.34, metalness: 0.04 });
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x3d2d21, roughness: 0.96 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a24, roughness: 0.9 });
      const pineMat = new THREE.MeshStandardMaterial({ color: 0x3f6546, roughness: 0.84 });
      const pineLightMat = new THREE.MeshStandardMaterial({ color: 0x64865d, roughness: 0.84 });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.37, 0.29, 6), celadon);
      pot.position.y = 0.145;
      pot.rotation.y = Math.PI / 6;
      pot.castShadow = true;
      parent.add(pot);
      const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.035, 8, 6), celadon);
      potRim.rotation.x = Math.PI / 2;
      potRim.rotation.z = Math.PI / 6;
      potRim.position.y = 0.29;
      parent.add(potRim);
      const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.025, 20), soilMat);
      soil.position.y = 0.292;
      parent.add(soil);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), this.mat.stone);
      rock.scale.set(1.35, 0.8, 0.72);
      rock.position.set(0.06, 0.4, 0.04);
      rock.rotation.y = 0.4;
      rock.castShadow = true;
      parent.add(rock);

      function branch(a, b, rTop, rBottom) {
        const dir = b.clone().sub(a);
        const len = dir.length();
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, len, 8), trunkMat);
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        parent.add(mesh);
        return mesh;
      }
      const nodes = [
        new THREE.Vector3(-0.17, 0.3, 0.02),
        new THREE.Vector3(-0.12, 0.54, -0.02),
        new THREE.Vector3(-0.25, 0.79, 0.04),
        new THREE.Vector3(-0.07, 1.03, -0.02),
        new THREE.Vector3(0.1, 1.27, 0.01)
      ];
      for (let i = 0; i < nodes.length - 1; i++) {
        branch(nodes[i], nodes[i + 1], 0.052 - i * 0.008, 0.075 - i * 0.008);
      }
      branch(nodes[2], new THREE.Vector3(-0.5, 0.97, 0.06), 0.028, 0.045);
      branch(nodes[3], new THREE.Vector3(0.39, 1.06, 0.04), 0.025, 0.04);
      branch(nodes[3], new THREE.Vector3(0.2, 0.86, 0.14), 0.022, 0.032);
      branch(nodes[1], new THREE.Vector3(-0.38, 0.68, 0.12), 0.02, 0.03);
      // 五片层叠的松云，深浅两色作针叶的着力点
      const pads = [
        [-0.5, 1.0, 0.06, 0.29, 0.42, 0.23],
        [-0.08, 1.3, 0.0, 0.38, 0.5, 0.3],
        [0.43, 1.08, 0.04, 0.31, 0.42, 0.22],
        [0.22, 0.88, 0.14, 0.24, 0.3, 0.18],
        [-0.38, 0.68, 0.12, 0.23, 0.28, 0.17]
      ];
      pads.forEach(([x, y, z, sx, sy, sz], i) => {
        const base = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), i % 2 ? pineLightMat : pineMat);
        base.scale.set(sx * 0.78, sy * 0.43, sz * 0.78);
        base.position.set(x, y - sy * 0.2, z);
        parent.add(base);
        for (let j = 0; j < 7; j++) {
          const a = j * TAU / 7 + i * 0.67;
          const rr = j === 0 ? 0 : 0.55;
          const blob = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), j % 3 === 0 ? pineLightMat : pineMat);
          blob.scale.set(sx * 0.46, sy * 0.3, sz * 0.46);
          blob.position.set(x + Math.cos(a) * sx * rr, y + sy * (j === 0 ? 0.28 : Math.sin(a * 1.5) * 0.1), z + Math.sin(a) * sz * rr);
          parent.add(blob);
        }
      });
    }

    _propBrushes(parent) {
      // 青花笔筒、毛笔、砚台与卷轴
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.44, 24), new THREE.MeshStandardMaterial({ map: this.textures.porcelain, roughness: 0.28 }));
      pot.position.set(-0.55, 0.22, 0);
      pot.castShadow = true;
      parent.add(pot);
      const potRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 24), this.mat.gold);
      potRim.rotation.x = Math.PI / 2;
      potRim.position.set(-0.55, 0.44, 0);
      parent.add(potRim);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.3;
        const px = -0.55 + Math.sin(a) * 0.07, pz = Math.cos(a) * 0.06;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.021, 0.6, 8), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x6a3d28 : 0x947144, roughness: 0.7 }));
        rod.position.set(px, 0.66, pz);
        rod.rotation.z = Math.sin(a) * (0.18 + i * 0.03);
        rod.rotation.x = Math.cos(a) * 0.13;
        parent.add(rod);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.15, 10), new THREE.MeshStandardMaterial({ color: 0x221712, roughness: 0.9 }));
        tip.position.set(px + Math.sin(a) * 0.08, 0.36, pz + Math.cos(a) * 0.06);
        tip.rotation.z = Math.sin(a) * 0.2;
        parent.add(tip);
      }
      // 砚台
      const ink = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.38), new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.5 }));
      ink.position.set(0.58, 0.065, 0.02);
      ink.rotation.y = 0.15;
      ink.castShadow = true;
      parent.add(ink);
      const inkPool = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), new THREE.MeshStandardMaterial({ color: 0x0c0d0d, roughness: 0.18, metalness: 0.2 }));
      inkPool.rotation.x = -Math.PI / 2;
      inkPool.position.set(0.53, 0.103, 0.02);
      parent.add(inkPool);
      // 两卷书轴
      [-0.08, 0.08].forEach((z, i) => {
        const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.72, 16), new THREE.MeshStandardMaterial({ color: i ? 0xd6c39d : 0xbfa77f, roughness: 0.9 }));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0.02, 0.1 + i * 0.14, -0.04 + z * 0.2);
        roll.castShadow = true;
        parent.add(roll);
        [-0.3, 0.3].forEach((cx) => {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 12), this.mat.woodDark);
          cap.rotation.z = Math.PI / 2;
          cap.position.set(0.02 + cx, 0.1 + i * 0.14, -0.04 + z * 0.2);
          parent.add(cap);
        });
      });
    }

    _propVase(parent) {
      // 青花瓶与折枝梅
      const pts = [
        new THREE.Vector2(0.03, 0), new THREE.Vector2(0.2, 0), new THREE.Vector2(0.25, 0.12),
        new THREE.Vector2(0.31, 0.4), new THREE.Vector2(0.29, 0.6), new THREE.Vector2(0.19, 0.78),
        new THREE.Vector2(0.12, 0.9), new THREE.Vector2(0.125, 1.04), new THREE.Vector2(0.19, 1.12), new THREE.Vector2(0.18, 1.16)
      ];
      const vase = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ map: this.textures.porcelain, roughness: 0.24, metalness: 0.02 }));
      vase.position.set(-0.25, 0, 0);
      vase.castShadow = true;
      parent.add(vase);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 10, 32), this.mat.gold);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(-0.25, 1.16, 0);
      parent.add(rim);
      // 枝干
      const branchMat = new THREE.MeshStandardMaterial({ color: 0x3b271e, roughness: 0.9 });
      const branches = [
        [0.12, 0.95, 0.12, 0.02, 0.18, 0.86, 0.035],
        [-0.15, 0.94, -0.08, -0.34, 0.82, 0.05, 0.028],
        [0.02, 0.99, 0.02, 0.22, 0.76, -0.2, 0.026],
        [-0.05, 0.96, 0.03, -0.12, 0.7, 0.26, 0.025]
      ];
      branches.forEach(([x, y, z, dx, dy, dz, r]) => {
        const from = new THREE.Vector3(x - 0.25, y, z);
        const to = new THREE.Vector3(x - 0.25 + dx, y + dy, z + dz);
        const dir = to.clone().sub(from);
        const len = dir.length();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, len, 7), branchMat);
        cyl.position.copy(from).add(to).multiplyScalar(0.5);
        cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        parent.add(cyl);
        // 顶端与枝梢花苞
        [0.55, 1.0].forEach((t, k) => {
          const p = from.clone().lerp(to, t);
          for (let m = 0; m < 5; m++) {
            const a = m * TAU / 5 + k;
            const petal = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshStandardMaterial({ color: k ? 0xf2c1b4 : 0xe5979c, roughness: 0.8, emissive: 0x40201c, emissiveIntensity: 0.15 }));
            petal.position.set(p.x + Math.cos(a) * 0.045, p.y + 0.02 + Math.sin(a) * 0.035, p.z + Math.sin(a + 1.2) * 0.036);
            petal.scale.set(1, 0.55, 1);
            parent.add(petal);
          }
          const core = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 6), this.mat.gold);
          core.position.copy(p);
          parent.add(core);
        });
      });
      // 青瓷小茶盏与茶托
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.02, 24), this.mat.porcelain);
      saucer.position.set(0.6, 0.012, 0.06);
      saucer.castShadow = true;
      parent.add(saucer);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.07, 0.14, 20), new THREE.MeshStandardMaterial({ color: 0x8aa998, roughness: 0.32, metalness: 0.03 }));
      cup.position.set(0.6, 0.092, 0.06);
      cup.castShadow = true;
      parent.add(cup);
      const tea = new THREE.Mesh(new THREE.CircleGeometry(0.089, 20), new THREE.MeshStandardMaterial({ color: 0x8a4a23, roughness: 0.18 }));
      tea.rotation.x = -Math.PI / 2;
      tea.position.set(0.6, 0.163, 0.06);
      parent.add(tea);
    }

    _propBooks(parent) {
      // 一函线装书、镇纸、茶盏
      const covers = [0x2c455e, 0x35536b, 0x7e342b, 0x2f4a45];
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Group();
        b.position.set(-0.45 + (i % 2) * 0.05, 0.04 + i * 0.075, 0.0 + (i % 2) * 0.03);
        b.rotation.y = (i % 2 ? -1 : 1) * 0.05 + 0.08;
        const pages = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.055, 0.44), new THREE.MeshStandardMaterial({ color: 0xd5c5a6, roughness: 0.92 }));
        b.add(pages);
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.016, 0.46), new THREE.MeshStandardMaterial({ color: covers[i], roughness: 0.82 }));
        cover.position.y = 0.035;
        b.add(cover);
        const title = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.25), new THREE.MeshStandardMaterial({ color: 0xe5d2aa, roughness: 0.9 }));
        title.rotation.x = -Math.PI / 2;
        title.position.set(0.22, 0.045, 0);
        b.add(title);
        parent.add(b);
      }
      // 镇纸
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), this.mat.gold);
      bar.position.set(-0.45, 0.37, 0.14);
      bar.rotation.y = 0.12;
      parent.add(bar);
      // 茶盏两只
      [0.42, 0.63].forEach((x, i) => {
        const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.03, 20), this.mat.porcelain);
        saucer.position.set(x, 0.03, 0.08 + i * 0.07);
        parent.add(saucer);
        const gai = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 10, 0, TAU, 0, Math.PI / 2), this.mat.porcelain);
        gai.scale.y = 0.72;
        gai.position.set(x, 0.06, 0.08 + i * 0.07);
        parent.add(gai);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), this.mat.gold);
        knob.position.set(x, 0.138, 0.08 + i * 0.07);
        parent.add(knob);
      });
    }

    _addCeilingRopes() {
      // 四条横跨大厅的细绳，增加上方层次，不阻挡视线
      const ropeMat = new THREE.LineBasicMaterial({ color: 0x8a6d47, transparent: true, opacity: 0.4 });
      [[-9.2, 9.2, -3.8, -3.8], [-9.2, 9.2, 3.8, 3.8], [-3.8, -3.8, -9.2, 9.2], [3.8, 3.8, -9.2, 9.2]].forEach(([x1, x2, z1, z2]) => {
        for (let k = 0; k < 3; k++) {
          const pts = [];
          for (let i = 0; i <= 20; i++) {
            const t = i / 20;
            pts.push(new THREE.Vector3(lerp(x1, x2, t), 6.72 - Math.sin(t * Math.PI) * (0.28 + k * 0.08), lerp(z1, z2, t)));
          }
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          this.scene.add(new THREE.Line(geo, ropeMat));
        }
      });
    }

    /* =========================================================
     *  画像挂轴
     * ========================================================= */
    _makeLetterTexture(f) {
      const c = makeCanvas(384, 256), ctx = c.getContext('2d');
      const bg = ctx.createLinearGradient(0, 0, 384, 256);
      bg.addColorStop(0, '#f8ecd5');
      bg.addColorStop(1, '#d8be96');
      ctx.fillStyle = bg;
      rr(ctx, 6, 6, 372, 244, 18);
      ctx.fill();
      ctx.strokeStyle = '#805a38';
      ctx.lineWidth = 6;
      ctx.stroke();
      // 信封折线
      ctx.strokeStyle = 'rgba(120,85,50,.26)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(12, 19); ctx.lineTo(192, 137); ctx.lineTo(372, 19);
      ctx.moveTo(12, 238); ctx.lineTo(136, 136);
      ctx.moveTo(372, 238); ctx.lineTo(248, 136);
      ctx.stroke();
      PA.drawSeal(ctx, 292, 40, 56, '信', { filled: true, color: '#9d2c22' });
      ctx.fillStyle = '#432a1b';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 74px ' + PA.KAI;
      ctx.fillText('家书', 32, 112);
      ctx.fillStyle = '#765438';
      ctx.font = '500 25px ' + PA.SONG;
      ctx.fillText(f.letters.length > 1 ? '共 ' + f.letters.length + ' 封 · 点击翻阅' : '一封家书 · 点击翻阅', 36, 180);
      ctx.fillStyle = 'rgba(86,56,34,.72)';
      ctx.font = '400 20px ' + PA.SONG;
      ctx.fillText(f.letters[0].title, 36, 218);
      return c;
    }

    _addLetterObject(grp, f) {
      const holder = new THREE.Group();
      holder.position.set(0.78, -1.2, 0.17);
      holder.rotation.z = -0.085;
      grp.add(holder);
      const mat = new THREE.MeshBasicMaterial({
        map: textureFrom(this._makeLetterTexture(f), { anisotropy: this.anisotropy }),
        toneMapped: false
      });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.63, 0.42), mat);
      plane.userData.kind = 'letter';
      plane.userData.figureId = f.id;
      plane.userData.room = f.room;
      holder.add(plane);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.45, 0.03), this.mat.lacquer);
      back.position.z = -0.022;
      holder.add(back);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._makeGlowTexture(0.6), transparent: true, opacity: 0.28,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      }));
      halo.scale.set(0.98, 0.8, 1);
      halo.position.set(0, -0.01, -0.045);
      holder.add(halo);
      this.letterMeshes[f.id] = plane;
      return plane;
    }

    _addPortrait(g, f) {
      const grp = new THREE.Group();
      grp.position.set(f.localX, 4.3, 0.085);
      g.add(grp);

      const tex = textureFrom(PA.renderPortrait(f, 768, 1152), { anisotropy: this.anisotropy });
      const material = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color(0xffd37b),
        emissiveIntensity: this.collected.has(f.id) ? 0.08 : 0.0,
        roughness: 0.88,
        metalness: 0.0
      });
      this.portraitMaterials[f.id] = material;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 3.075), material);
      plane.castShadow = false;
      plane.receiveShadow = false;
      plane.userData.figureId = f.id;
      plane.userData.kind = 'portrait';
      plane.userData.room = f.room;
      grp.add(plane);

      // 上下木轴与轴头
      [-1, 1].forEach((s) => {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 2.36, 14), this.mat.woodDark);
        rod.rotation.z = Math.PI / 2;
        rod.position.set(0, s * 1.59, 0.05);
        rod.castShadow = true;
        grp.add(rod);
        [-1, 1].forEach((k) => {
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.077, 0.12, 14), this.mat.gold);
          cap.rotation.z = Math.PI / 2;
          cap.position.set(k * 1.22, s * 1.59, 0.05);
          grp.add(cap);
        });
      });
      // 挂绳与墙钉
      const cordMat = new THREE.LineBasicMaterial({ color: 0x39261d });
      [-1, 1].forEach((s) => {
        const pts = [new THREE.Vector3(s * 0.95, 1.57, 0.05), new THREE.Vector3(s * 0.18, 2.14, 0.025), new THREE.Vector3(0, 2.22, 0.02)];
        grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cordMat));
        const peg = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), this.mat.gold);
        peg.position.set(0, 2.22, 0.025);
        grp.add(peg);
      });
      // 画轴上方小横题
      const tagCanvas = makeCanvas(512, 84), tctx = tagCanvas.getContext('2d');
      const tg = tctx.createLinearGradient(0, 0, 0, 84);
      tg.addColorStop(0, '#382319');
      tg.addColorStop(1, '#20130e');
      tctx.fillStyle = tg;
      tctx.fillRect(0, 0, 512, 84);
      tctx.strokeStyle = '#a58753';
      tctx.lineWidth = 4;
      tctx.strokeRect(4, 4, 504, 76);
      tctx.fillStyle = '#eed59e';
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      tctx.font = '600 34px ' + PA.KAI;
      tctx.fillText('卷' + CN_NUM[f.volume - 1] + '  ·  ' + f.theme, 256, 43);
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.235), new THREE.MeshBasicMaterial({ map: textureFrom(tagCanvas), toneMapped: false }));
      tag.position.set(0, 1.84, 0.045);
      grp.add(tag);

      // 画像下的铭牌
      const labelCanvas = this._makeLabelCanvas(f, this.collected.has(f.id));
      const labelTex = textureFrom(labelCanvas, { anisotropy: this.anisotropy });
      this.labelTextures[f.id] = { canvas: labelCanvas, texture: labelTex };
      const label = new THREE.Mesh(new THREE.PlaneGeometry(2.22, 0.625), new THREE.MeshBasicMaterial({ map: labelTex, toneMapped: false }));
      label.position.set(0, -1.95, 0.085);
      grp.add(label);
      const labelBack = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.72, 0.055), this.mat.lacquer);
      labelBack.position.set(0, -1.95, 0.045);
      grp.add(labelBack);

      // 有家书的先贤，卷轴右下角会多出一封可以点击的小信
      const letterMesh = (f.letters && f.letters.length) ? this._addLetterObject(grp, f) : null;

      return { group: grp, plane, material, label, labelBack, letterMesh, f };
    }

    _buildMarkers() {
      // 靠近画像时头顶上方的金色宝珠提示
      this.markers = {};
      F.forEach((f) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0xffdf99, toneMapped: false });
        const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat);
        marker.position.set(f.localX, 2.76, 0.36);
        marker.visible = false;
        this.walls[f.wall].add(marker);
        this.markers[f.id] = marker;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeGlowTexture(0.9), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        halo.scale.set(0.75, 0.75, 1);
        halo.position.copy(marker.position);
        halo.position.z += 0.03;
        halo.visible = false;
        this.walls[f.wall].add(halo);
        marker.userData.halo = halo;
      });
    }

    /* =========================================================
     *  灯具、尘埃、人物
     * ========================================================= */
    _buildLanterns() {
      const spots = [
        [-5.5, 5.25, -5.0], [5.5, 5.25, -5.0], [-5.5, 5.25, 5.0], [5.5, 5.25, 5.0],
        [-5.7, 5.65, 0], [5.7, 5.65, 0]
      ];
      const fuTex = (() => {
        const c = makeCanvas(128, 128), ctx = c.getContext('2d');
        ctx.clearRect(0, 0, 128, 128);
        ctx.fillStyle = '#f8d992';
        ctx.font = '700 96px ' + PA.KAI;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('福', 64, 68);
        return textureFrom(c, { anisotropy: 1 });
      })();
      spots.forEach(([x, y, z], i) => {
        const grp = new THREE.Group();
        grp.position.set(x, y, z);
        // 吊绳
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 6), this.mat.goldSoft);
        cord.position.y = 0.9;
        grp.add(cord);
        const body = new THREE.Mesh(
          new THREE.SphereGeometry(0.4, 28, 20),
          new THREE.MeshStandardMaterial({ color: 0xca3b29, emissive: 0xff5426, emissiveIntensity: 1.35, roughness: 0.58 })
        );
        body.scale.set(1, 1.06, 1);
        body.castShadow = true;
        grp.add(body);
        // 上下金口
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.085, 20), this.mat.gold);
        top.position.y = 0.41;
        grp.add(top);
        const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.09, 20), this.mat.gold);
        bottom.position.y = -0.41;
        grp.add(bottom);
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 0.36, 10), this.mat.redCloth);
        tassel.position.y = -0.65;
        grp.add(tassel);
        // 福字
        [-1, 1].forEach((s) => {
          const ch = new THREE.Sprite(new THREE.SpriteMaterial({ map: fuTex, transparent: true, depthWrite: false, toneMapped: false }));
          ch.position.set(0.325 * s, 0, 0.22 * s);
          ch.scale.set(0.36, 0.36, 1);
          grp.add(ch);
        });
        // 光晕
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this._makeGlowTexture(0.8), transparent: true, opacity: 0.48, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        halo.scale.set(2.6, 2.6, 1);
        grp.add(halo);
        this.scene.add(grp);
        const light = new THREE.PointLight(0xff8d54, i < 4 ? 21 : 14, 11, 2);
        light.position.set(0, -0.05, 0.2);
        grp.add(light);
        this.lanterns.push({ group: grp, phase: i * 1.37, baseX: 0, speed: 0.55 + (i % 3) * 0.09, light });
      });
    }

    _buildDust() {
      const count = 220;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(count * 3);
      const rnd = rng(924);
      this.dustSeed = [];
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (rnd() - 0.5) * 18;
        pos[i * 3 + 1] = 0.3 + rnd() * 6.3;
        pos[i * 3 + 2] = (rnd() - 0.5) * 18;
        this.dustSeed.push({ phase: rnd() * TAU, speed: 0.1 + rnd() * 0.22, amp: 0.1 + rnd() * 0.35 });
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: this._makeGlowTexture(0.55),
        color: 0xffd59a,
        size: 0.085,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        toneMapped: false
      });
      const dust = new THREE.Points(geo, mat);
      dust.frustumCulled = false;
      this.scene.add(dust);
      this.dust = dust;
    }

    _toonMat(hex) {
      return new THREE.MeshToonMaterial({ color: hex, gradientMap: this.toonGradient });
    }

    _outline(mesh, scale) {
      const m = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x2a1813, side: THREE.BackSide }));
      m.scale.setScalar(scale || 1.045);
      mesh.add(m);
      return m;
    }

    _buildPlayer() {
      const root = new THREE.Group();
      root.position.set(this.player.x, 0, this.player.z);
      root.rotation.y = this.player.facing;
      this.scene.add(root);

      const body = new THREE.Group();
      body.position.y = 0;
      root.add(body);
      this.playerBody = body;

      const skinMat = this._toonMat(0xf2c39d);
      const hairMat = this._toonMat(0x211916);
      const robeMat = this._toonMat(0xad3b30);
      const robeDarkMat = this._toonMat(0x7e2a23);
      const creamMat = this._toonMat(0xefd8af);
      const goldMat = this._toonMat(0xd5ae68);
      const bootMat = this._toonMat(0x32211a);
      const shaftMat = this._toonMat(0x6f4a2d);

      // 鞋
      [-1, 1].forEach((s) => {
        const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), bootMat);
        shoe.scale.set(1, 0.52, 1.45);
        shoe.position.set(s * 0.13, 0.075, 0.08);
        shoe.castShadow = true;
        body.add(shoe);
        this._outline(shoe, 1.06);
        if (s < 0) this.footL = shoe; else this.footR = shoe;
      });

      // 下摆
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.4, 0.8, 26, 1, false), robeMat);
      skirt.position.y = 0.6;
      skirt.castShadow = true;
      body.add(skirt);
      this._outline(skirt, 1.035);
      this.robeMesh = skirt;
      // 下摆金边
      const hem = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.035, 8, 32), goldMat);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = 0.225;
      body.add(hem);
      // 下摆暗纹
      const hemBand = new THREE.Mesh(new THREE.CylinderGeometry(0.385, 0.4, 0.07, 26, 1, true), creamMat);
      hemBand.position.y = 0.185;
      body.add(hemBand);

      // 脖颈，填在衣领与头部之间
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.16, 0.22, 18), skinMat);
      neck.position.y = 1.08;
      body.add(neck);

      const ancientGear = new THREE.Group();
      ancientGear.name = 'ancientGear';
      body.add(ancientGear);
      this.ancientGear = ancientGear;
      const modernCollar = new THREE.Group();
      modernCollar.name = 'modernCollar';
      modernCollar.visible = false;
      body.add(modernCollar);
      this.modernCollar = modernCollar;
      const modernRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.036, 8, 24), creamMat);
      modernRing.rotation.x = Math.PI / 2;
      modernRing.position.y = 1.015;
      modernCollar.add(modernRing);
      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.028), creamMat);
      placket.position.set(0, 0.7, 0.211);
      modernCollar.add(placket);
      [0.46, 0.62, 0.78].forEach((y) => {
        const button = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), goldMat);
        button.position.set(0, y, 0.227);
        modernCollar.add(button);
      });

      // 腰带
      const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.3, 0.1, 24, 1, true), goldMat);
      sash.position.y = 0.67;
      ancientGear.add(sash);
      const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), goldMat);
      sashKnot.position.set(0, 0.66, 0.275);
      sashKnot.scale.set(1.2, 0.9, 0.65);
      ancientGear.add(sashKnot);
      // 腰间小印绶
      const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.24, 8), goldMat);
      pendant.position.set(0.17, 0.48, 0.26);
      ancientGear.add(pendant);
      const pendantStone = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), this._toonMat(0x789d86));
      pendantStone.position.set(0.17, 0.35, 0.26);
      pendantStone.scale.set(1, 1.25, 0.7);
      ancientGear.add(pendantStone);

      // 交领与系带
      [-1, 1].forEach((s) => {
        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.035), creamMat);
        collar.position.set(s * 0.065, 0.9, 0.19);
        collar.rotation.z = s * 0.46;
        collar.rotation.x = -0.12;
        ancientGear.add(collar);
      });
      const collarBack = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 8, 24), creamMat);
      collarBack.rotation.x = Math.PI / 2;
      collarBack.position.y = 1.015;
      ancientGear.add(collarBack);

      // 手臂
      const arms = [];
      [-1, 1].forEach((s) => {
        const pivot = new THREE.Group();
        pivot.position.set(s * 0.265, 0.95, 0.01);
        const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.145, 0.4, 16, 1, false), robeMat);
        sleeve.position.y = -0.19;
        sleeve.castShadow = true;
        pivot.add(sleeve);
        this._outline(sleeve, 1.055);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.028, 8, 20), creamMat);
        cuff.rotation.x = Math.PI / 2;
        cuff.position.y = -0.385;
        pivot.add(cuff);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), skinMat);
        hand.position.y = -0.45;
        hand.castShadow = true;
        pivot.add(hand);
        this._outline(hand, 1.06);
        pivot.rotation.z = s * 0.13;
        body.add(pivot);
        arms.push(pivot);
        if (s < 0) this.armL = pivot; else this.armR = pivot;
      });

      // 书卷背包
      const backRoll = new THREE.Group();
      backRoll.position.set(0.03, 0.85, -0.27);
      backRoll.rotation.z = 0.78;
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.72, 18), creamMat);
      roll.rotation.z = Math.PI / 2;
      roll.castShadow = true;
      backRoll.add(roll);
      [-1, 1].forEach((s) => {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.07, 18), goldMat);
        band.rotation.z = Math.PI / 2;
        band.position.x = s * 0.28;
        backRoll.add(band);
        const end = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), bootMat);
        end.rotation.z = Math.PI / 2;
        end.position.x = s * 0.39;
        backRoll.add(end);
      });
      ancientGear.add(backRoll);
      this.backRoll = backRoll;
      // 背带
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.86, 0.035), shaftMat);
      strap.position.set(-0.04, 0.85, -0.2);
      strap.rotation.z = 0.75;
      ancientGear.add(strap);
      const strapFront = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.82, 0.03), shaftMat);
      strapFront.position.set(-0.03, 0.85, 0.2);
      strapFront.rotation.z = -0.72;
      ancientGear.add(strapFront);

      // 现代斜挎包：和古装书卷、腰带作一眼能认出的区别。
      const modernGear = new THREE.Group();
      modernGear.name = 'modernGear';
      modernGear.visible = false;
      body.add(modernGear);
      this.modernGear = modernGear;
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.3, 0.14), this._toonMat(0x64513d));
      bag.position.set(0.26, 0.68, 0.09);
      bag.rotation.z = -0.1;
      bag.castShadow = true;
      modernGear.add(bag);
      const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.018), this._toonMat(0x8b7052));
      bagFlap.position.set(0.26, 0.8, 0.165);
      modernGear.add(bagFlap);
      const bagStrap = new THREE.Mesh(new THREE.BoxGeometry(0.052, 1.02, 0.03), this._toonMat(0x5a4634));
      bagStrap.position.set(0.06, 0.87, 0.17);
      bagStrap.rotation.z = -0.4;
      modernGear.add(bagStrap);

      // 头
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.42, 0);
      body.add(headGroup);
      this.headGroup = headGroup;

      const face = new THREE.Mesh(new THREE.SphereGeometry(0.335, 32, 24), skinMat);
      face.scale.set(1, 0.94, 0.9);
      face.position.z = 0.075;
      face.castShadow = true;
      headGroup.add(face);
      this._outline(face, 1.04);

      // 后脑与头顶的头发
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 24), hairMat);
      hairBack.scale.set(1.07, 1.0, 0.93);
      hairBack.position.set(0, 0.035, -0.08);
      hairBack.castShadow = true;
      headGroup.add(hairBack);
      this._outline(hairBack, 1.035);

      // 刘海
      [[-0.22, 0.235, 0.2, 0.125, 0.34], [-0.11, 0.255, 0.27, 0.14, 0.32], [0, 0.265, 0.31, 0.15, 0.3], [0.11, 0.255, 0.27, 0.14, 0.32], [0.22, 0.235, 0.2, 0.125, 0.34]].forEach(([x, y, z, sx, sy]) => {
        const bang = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), hairMat);
        bang.position.set(x, y, z);
        bang.scale.set(sx * 5.1, 0.52, 0.7);
        bang.rotation.z = x * 0.65;
        headGroup.add(bang);
      });

      // 长发发髻、发簪与发带（可随开场形象选择显隐）
      this.playerMats = { robeMat, robeDarkMat, creamMat, goldMat, hairMat, skinMat, bootMat };
      const longHair = new THREE.Group();
      headGroup.add(longHair);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), hairMat);
      bun.position.set(0, 0.46, -0.035);
      bun.castShadow = true;
      longHair.add(bun);
      this._outline(bun, 1.055);
      const bunBand = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 8, 24), this._toonMat(0xbf392d));
      bunBand.rotation.x = Math.PI / 2;
      bunBand.position.set(0, 0.385, -0.035);
      longHair.add(bunBand);
      const hairPinGroup = new THREE.Group();
      longHair.add(hairPinGroup);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), goldMat);
      pin.rotation.z = Math.PI / 2;
      pin.rotation.y = 0.25;
      pin.position.set(0.02, 0.45, -0.035);
      hairPinGroup.add(pin);
      [-1, 1].forEach((s) => {
        const pinEnd = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), goldMat);
        pinEnd.position.set(s * 0.24, 0.45 + s * 0.01, -0.035 + s * 0.06);
        hairPinGroup.add(pinEnd);
      });
      const hairRibbonGroup = new THREE.Group();
      longHair.add(hairRibbonGroup);
      [-1, 1].forEach((s) => {
        const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.34, 0.025), this._toonMat(0xb8382c));
        ribbon.position.set(s * 0.12, 0.22, -0.3);
        ribbon.rotation.z = s * 0.4;
        ribbon.rotation.x = 0.12;
        hairRibbonGroup.add(ribbon);
      });
      this.longHairGroup = longHair;
      this.hairPinGroup = hairPinGroup;
      this.hairRibbonGroup = hairRibbonGroup;

      // 脸部贴花：眼睛、腮红与笑容
      const faceTex = textureFrom(PA.renderPlayerFace(), { anisotropy: 2 });
      const faceDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.58, 0.58),
        new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, toneMapped: false })
      );
      faceDecal.position.set(0, -0.01, 0.382);
      headGroup.add(faceDecal);
      this.faceDecal = faceDecal;

      // 可选圆框眼镜
      const glasses = new THREE.Group();
      const frameMat = new THREE.MeshBasicMaterial({ color: 0x2a1a12 });
      [-1, 1].forEach((s) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.013, 8, 24), frameMat);
        ring.position.set(s * 0.112, 0.035, 0.404);
        glasses.add(ring);
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.28), frameMat);
        temple.position.set(s * 0.318, 0.04, 0.25);
        glasses.add(temple);
      });
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.02), frameMat);
      bridge.position.set(0, 0.045, 0.41);
      glasses.add(bridge);
      glasses.visible = false;
      headGroup.add(glasses);
      this.glassesGroup = glasses;

      // 耳
      [-1, 1].forEach((s) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), skinMat);
        ear.scale.set(0.62, 1, 0.8);
        ear.position.set(s * 0.335, -0.02, 0.07);
        headGroup.add(ear);
      });

      // 随身暖光
      const glow = new THREE.PointLight(0xffcf8d, 4.5, 4.2, 2);
      glow.position.set(0, 1.65, 0.25);
      root.add(glow);
      this.playerGlow = glow;

      // 脚下柔影（避免强光下人物悬空）
      const shadowTex = (() => {
        const c = makeCanvas(128, 128), ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(64, 64, 5, 64, 64, 60);
        g.addColorStop(0, 'rgba(8,5,3,.55)');
        g.addColorStop(1, 'rgba(8,5,3,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
        return textureFrom(c, { anisotropy: 1 });
      })();
      const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.7 }));
      blob.rotation.x = -Math.PI / 2;
      blob.position.y = 0.025;
      root.add(blob);

      this.playerRoot = root;
      this.setAvatar(this.avatar);
    }

    /* =========================================================
     *  输入与指针
     * ========================================================= */
    _bindPointer() {
      const el = this.canvas;
      el.addEventListener('pointerdown', (e) => {
        if (this.mode !== 'play' || this.paused) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (this.drag) return;
        this.drag = {
          id: e.pointerId,
          startX: e.clientX, startY: e.clientY,
          lastX: e.clientX, lastY: e.clientY,
          moved: 0, button: e.button
        };
        this.pointers.set(e.pointerId, this.drag);
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        el.style.cursor = 'grabbing';
      });
      el.addEventListener('pointermove', (e) => {
        if (this.mode !== 'play' || this.paused) return;
        const d = this.drag;
        if (d && d.id === e.pointerId) {
          const dx = e.clientX - d.lastX, dy = e.clientY - d.lastY;
          d.lastX = e.clientX; d.lastY = e.clientY;
          d.moved += Math.abs(dx) + Math.abs(dy);
          if (d.moved > 4) {
            this.cam.targetYaw -= dx * 0.0058;
            this.cam.targetPitch = clamp(this.cam.targetPitch + dy * 0.0035, 0.18, 1.08);
          }
          return;
        }
        if (e.pointerType === 'mouse') this._updateHover(e.clientX, e.clientY);
      });
      const endDrag = (e) => {
        const d = this.drag;
        if (!d || d.id !== e.pointerId) return;
        this.drag = null;
        this.pointers.delete(e.pointerId);
        el.style.cursor = this.hoverId ? 'pointer' : 'grab';
        if (d.moved <= 7 && this.mode === 'play' && !this.paused) {
          this._handleClick(e.clientX, e.clientY);
        }
      };
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', (e) => {
        if (this.drag && this.drag.id === e.pointerId) {
          this.drag = null;
          this.pointers.delete(e.pointerId);
          el.style.cursor = 'grab';
        }
      });
      el.addEventListener('pointerleave', () => {
        if (!this.drag) {
          this.hoverId = null;
          el.style.cursor = 'grab';
        }
      });
      el.addEventListener('wheel', (e) => {
        if (this.mode !== 'play' || this.paused) return;
        e.preventDefault();
        this.cam.targetDist = clamp(this.cam.targetDist + e.deltaY * 0.0026, 5.2, 9.2);
      }, { passive: false });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    _ndcFromClient(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      this._ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
      this._ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
      return this._ndc;
    }

    _pick(clientX, clientY) {
      this._ray.setFromCamera(this._ndcFromClient(clientX, clientY), this.camera);
      const hits = this._ray.intersectObjects(this.interactables, false);
      if (!hits.length) return null;
      const obj = hits[0].object;
      return {
        type: obj.userData.kind || 'portrait',
        figureId: obj.userData.figureId || null,
        stationId: obj.userData.stationId || null,
        object: obj
      };
    }

    _updateHover(clientX, clientY) {
      const hit = this._pick(clientX, clientY);
      this.hoverId = hit ? hit.figureId : null;
      this.canvas.style.cursor = hit ? 'pointer' : 'grab';
    }

    _handleClick(clientX, clientY) {
      const hit = this._pick(clientX, clientY);
      if (!hit) return;
      const id = hit.figureId;
      if (hit.type === 'station') {
        if (hit.stationId && hit.stationId === this.stationId) {
          if (this.onStationClick) this.onStationClick(hit.stationId);
        } else if (this.onStationFar) {
          this.onStationFar(hit.stationId);
        }
        return;
      }
      if (hit.type === 'letter') {
        if (id === this.nearId) {
          if (this.onLetterClick) this.onLetterClick(id);
        } else if (this.onLetterFar) {
          this.onLetterFar(id);
        }
        return;
      }
      if (id === this.nearId) {
        if (this.onPortraitClick) this.onPortraitClick(id);
      } else if (this.onPortraitFar) {
        this.onPortraitFar(id);
      }
    }

    _bindResize() {
      this._onResize = () => {
        this._setSize();
        if (this.isMobileLayout !== this._wasMobile) {
          this._wasMobile = this.isMobileLayout;
        }
        this.cam.dist = Math.min(this.cam.dist, this.cam.targetDist);
      };
      window.addEventListener('resize', this._onResize);
    }

    /* =========================================================
     *  公共 API
     * ========================================================= */
    setMode(mode) {
      this.mode = mode;
      this.canvas.style.cursor = mode === 'play' ? 'grab' : 'default';
      if (mode === 'play') {
        // 从开场镜头平滑转入跟随镜头
        this.cam.targetYaw = 0;
        this.cam.targetPitch = 0.34;
        this.cam.targetDist = this.isMobileLayout ? 7.8 : 7.3;
        this.cam.yaw = 0;
        this.cam.pitch = this.cam.targetPitch;
      }
    }

    setInputEnabled(enabled) {
      this.paused = !enabled;
      if (!enabled) {
        Object.keys(this.keys).forEach((k) => { this.keys[k] = false; });
        this.joy.x = 0; this.joy.y = 0;
        if (this.drag) {
          this.pointers.delete(this.drag.id);
          this.drag = null;
        }
        this.canvas.style.cursor = 'default';
      } else {
        this.canvas.style.cursor = 'grab';
      }
    }

    setKey(code, down) {
      if (code in this.keys) this.keys[code] = down;
    }
    clearKeys() {
      Object.keys(this.keys).forEach((k) => { this.keys[k] = false; });
    }
    setJoystick(x, y) {
      this.joy.x = x; this.joy.y = y;
    }
    teleport(x, z, facing) {
      this.player.x = clamp(x, -HALF + 0.62, HALF - 0.62);
      this.player.z = clamp(z, -HALF + 0.62, HALF - 0.62);
      this.player.vx = 0; this.player.vz = 0;
      if (typeof facing === 'number') this.player.facing = facing;
      this.playerRoot.position.set(this.player.x, 0, this.player.z);
      this._resolveCollisions();
    }
    setCollected(set) {
      this.collected = new Set(set || []);
      F.forEach((f) => {
        const isCollected = this.collected.has(f.id);
        const m = this.portraitMaterials[f.id];
        if (m) m.emissiveIntensity = isCollected ? 0.08 : 0.0;
        const lt = this.labelTextures[f.id];
        if (lt) {
          const ctx = lt.canvas.getContext('2d');
          ctx.clearRect(0, 0, 512, 144);
          const nc = this._makeLabelCanvas(f, isCollected);
          ctx.drawImage(nc, 0, 0);
          lt.texture.needsUpdate = true;
        }
      });
    }
    refreshLocation() {
      // 给开场/继续游戏复位到厅中
      this.teleport(0, this.isMobileLayout ? 1.25 : 2.0, Math.PI);
    }
    setAvatar(avatar) {
      this.avatar = normalizeAvatar(avatar);
      const girl = this.avatar.gender === 'girl';
      const ancient = this.avatar.era !== 'modern';
      const list = ((D.avatarStyles && D.avatarStyles.outfits && D.avatarStyles.outfits[this.avatar.era]) || []);
      const style = list.find((o) => o.id === this.avatar.outfit) || list[0] || {};
      if (this.playerMats) {
        this.playerMats.robeMat.color.set(style.robe || (this.avatar.era === 'modern' ? '#395d78' : '#ad3b30'));
        this.playerMats.robeDarkMat.color.set(style.robeDark || (this.avatar.era === 'modern' ? '#284357' : '#7e2a23'));
        this.playerMats.creamMat.color.set(style.trim || '#ead5b0');
        this.playerMats.goldMat.color.set(style.accent || '#d5ae68');
        this.playerMats.bootMat.color.set(style.robeDark || '#2b2019');
      }
      if (this.ancientGear) this.ancientGear.visible = ancient;
      if (this.modernGear) this.modernGear.visible = !ancient;
      if (this.modernCollar) this.modernCollar.visible = !ancient;
      if (this.longHairGroup) this.longHairGroup.visible = this.avatar.hair === 'long';
      if (this.hairPinGroup) this.hairPinGroup.visible = girl && ancient;
      if (this.hairRibbonGroup) this.hairRibbonGroup.visible = girl;
      if (this.glassesGroup) this.glassesGroup.visible = !!this.avatar.glasses;
      return this.avatar;
    }
    setRoom(roomId) {
      const room = AREAS.find((r) => r.id === roomId);
      if (!room || room.id === this.roomId) return false;
      const prevNear = this.nearId;
      this.nearId = null;
      this.hoverId = null;
      this._applyRoomVisuals(room.id);
      if (prevNear !== null && this.onNearChange) this.onNearChange(null);
      return true;
    }
    getNearTag() {
      if (!this.nearId) return null;
      const marker = this.markers[this.nearId];
      if (!marker) return null;
      const v = new THREE.Vector3();
      marker.getWorldPosition(v);
      v.y += 0.3;
      v.project(this.camera);
      if (v.z > 1) return null;
      return {
        id: this.nearId,
        x: (v.x * 0.5 + 0.5) * window.innerWidth,
        y: (-v.y * 0.5 + 0.5) * window.innerHeight
      };
    }
    getStationTag() {
      const marker = this.stationId ? this.stationMarkers[this.stationId] : null;
      if (!marker) return null;
      const v = new THREE.Vector3();
      marker.getWorldPosition(v);
      v.y += 0.3;
      v.project(this.camera);
      if (v.z > 1) return null;
      return {
        id: this.stationId,
        x: (v.x * 0.5 + 0.5) * window.innerWidth,
        y: (-v.y * 0.5 + 0.5) * window.innerHeight
      };
    }

    /**
     * 把此刻的巡堂画面截成 JPEG dataURL，供分享图使用；不改动镜头与场景。
     */
    captureViewShot() {
      try {
        this.renderer.render(this.scene, this.camera);
        return this.renderer.domElement.toDataURL('image/jpeg', 0.92);
      } catch (err) {
        return null;
      }
    }

    /**
     * 在画像前摆好“巡堂小使”的姿势，以 3:4 相纸比例渲染一帧并返回 PNG dataURL。
     * 渲染后立即恢复场景、镜头与角色状态，不改变玩家实际位置。
     */
    captureSelfie(figureId) {
      const f = F.find((x) => x.id === figureId);
      if (!f || f.room !== this.roomId) return null;
      const wall = this.walls[f.wall];
      const cameraLocal = new THREE.Vector3(f.localX + 0.68, 1.95, 4.62);
      const lookLocal = new THREE.Vector3(f.localX - 0.12, 2.6, 0.2);
      const standLocal = new THREE.Vector3(f.localX - 0.04, 0, 2.15);
      const cameraPos = wall.localToWorld(cameraLocal.clone());
      const lookPos = wall.localToWorld(lookLocal.clone());
      const standPos = wall.localToWorld(standLocal.clone());
      const faceAngle = Math.atan2(cameraPos.x - standPos.x, cameraPos.z - standPos.z);

      const saved = {
        playerPos: this.playerRoot.position.clone(),
        playerRot: this.playerRoot.rotation.y,
        facing: this.player.facing,
        bodyY: this.playerBody.position.y,
        bodyRot: this.playerBody.rotation.clone(),
        armL: this.armL.rotation.clone(),
        armR: this.armR.rotation.clone(),
        headZ: this.headGroup.rotation.z,
        camPos: this.camera.position.clone(),
        camQuat: this.camera.quaternion.clone(),
        camFov: this.camera.fov,
        camAspect: this.camera.aspect,
        pr: this.renderer.getPixelRatio(),
        size: new THREE.Vector2()
      };
      this.renderer.getSize(saved.size);
      const savedLook = this._lookTarget ? this._lookTarget.clone() : null;
      const item = this.portraits[f.id];
      const toHide = [];
      if (item) {
        [item.label, item.labelBack, item.letterMesh && item.letterMesh.parent].forEach((obj) => {
          if (obj) { toHide.push([obj, obj.visible]); obj.visible = false; }
        });
      }

      // 摆姿势：站到画像前，面向镜头挥手
      this.playerRoot.position.set(standPos.x, 0, standPos.z);
      this.playerRoot.rotation.y = faceAngle;
      this.playerBody.position.y = 0;
      this.playerBody.rotation.set(0, 0, -0.04);
      this.armL.rotation.set(0.05, 0, 0.13);
      this.armR.rotation.set(0.06, 0, 2.28);
      this.headGroup.rotation.z = 0.045;
      this.playerRoot.updateMatrixWorld(true);

      // 临时切到 3:4 竖幅自拍镜头
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(900, 1200, false);
      this.camera.aspect = 0.75;
      this.camera.fov = 66;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(cameraPos);
      this.camera.lookAt(lookPos);
      this.camera.updateMatrixWorld();
      this.scene.updateMatrixWorld(true);
      this.renderer.render(this.scene, this.camera);
      let data = null;
      try { data = this.renderer.domElement.toDataURL('image/png'); } catch (err) { data = null; }

      // 原样恢复
      this.renderer.setPixelRatio(saved.pr);
      this.renderer.setSize(saved.size.x, saved.size.y, false);
      this.camera.fov = saved.camFov;
      this.camera.aspect = saved.camAspect;
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(saved.camPos);
      this.camera.quaternion.copy(saved.camQuat);
      if (savedLook && this._lookTarget) this._lookTarget.copy(savedLook);
      this.playerRoot.position.copy(saved.playerPos);
      this.playerRoot.rotation.y = saved.playerRot;
      this.player.facing = saved.facing;
      this.playerBody.position.y = saved.bodyY;
      this.playerBody.rotation.copy(saved.bodyRot);
      this.armL.rotation.copy(saved.armL);
      this.armR.rotation.copy(saved.armR);
      this.headGroup.rotation.z = saved.headZ;
      toHide.forEach(([obj, visible]) => { obj.visible = visible; });
      this.playerRoot.updateMatrixWorld(true);
      return data;
    }

    getDebugState() {
      return {
        mode: this.mode,
        player: { x: +this.player.x.toFixed(2), z: +this.player.z.toFixed(2), facing: this.player.facing },
        camera: { yaw: this.cam.targetYaw, pitch: this.cam.targetPitch, dist: this.cam.targetDist },
        roomId: this.roomId,
        nearId: this.nearId,
        stationId: this.stationId,
        stationNear: this.stationNear,
        collected: Array.from(this.collected)
      };
    }

    /* =========================================================
     *  主循环
     * ========================================================= */
    _loop(now) {
      if (!this.running) return;
      const dt = Math.min(0.1, (now - (this.lastT || now)) / 1000 || 0.016);
      this.lastT = now;
      this.time += dt;
      const t = this.time;

      if (this.mode === 'entry') {
        this._updateEntryCamera(t);
      } else {
        if (!this.paused) this._updatePlayer(dt);
        else this._idlePlayer(dt);
        this._updateCameraFollow(dt);
        this._updateNear();
        this._updatePortraitGlow(dt);
        this._updateMarkers(t);
      }

      this._animateScene(t, dt);
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(this._loop);
    }

    _updateEntryCamera(t) {
      const orbit = 0.55 + Math.sin(t * 0.055) * 0.16;
      const radius = 5.85;
      const tx = Math.sin(orbit) * radius;
      const tz = Math.cos(orbit) * radius + 1.0;
      const ty = 4.35 + Math.sin(t * 0.09) * 0.12;
      this.camera.position.set(tx, ty, tz);
      this.camera.lookAt(-0.8 + Math.sin(t * 0.07) * 0.4, 3.1, -4.4);
    }

    _setCameraEntry(first) {
      if (first) {
        this.camera.position.set(Math.sin(0.55) * 5.85, 4.35, Math.cos(0.55) * 5.85 + 1.0);
        this.camera.lookAt(-0.8, 3.1, -4.4);
      }
    }

    _resolveCollisions() {
      const p = this.player;
      const margin = 0.58;
      p.x = clamp(p.x, -HALF + margin, HALF - margin);
      p.z = clamp(p.z, -HALF + margin, HALF - margin);
      const r = 0.42;
      for (const c of this.colliders) {
        if (c.type !== 'box') continue;
        if (c.room && c.room !== this.roomId) continue;
        if (c.indoorOnly && this._room().type === 'courtyard') continue;
        const nx = clamp(p.x, c.minX, c.maxX);
        const nz = clamp(p.z, c.minZ, c.maxZ);
        const dx = p.x - nx, dz = p.z - nz;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          if (d2 > 0.00001) {
            const d = Math.sqrt(d2);
            p.x = nx + dx / d * r;
            p.z = nz + dz / d * r;
          } else {
            // 圆心在矩形内，推向最近边
            const dl = p.x - c.minX, dr = c.maxX - p.x, dt2 = p.z - c.minZ, db = c.maxZ - p.z;
            const m = Math.min(dl, dr, dt2, db);
            if (m === dl) p.x = c.minX - r;
            else if (m === dr) p.x = c.maxX + r;
            else if (m === dt2) p.z = c.minZ - r;
            else p.z = c.maxZ + r;
          }
        }
      }
      p.x = clamp(p.x, -HALF + margin, HALF - margin);
      p.z = clamp(p.z, -HALF + margin, HALF - margin);
    }

    _updatePlayer(dt) {
      const p = this.player;
      let ix = 0, iz = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) iz += 1;
      if (this.keys.KeyS || this.keys.ArrowDown) iz -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
      ix += this.joy.x;
      iz += this.joy.y;
      const mag = Math.hypot(ix, iz);
      if (mag > 1) { ix /= mag; iz /= mag; }

      // 以镜头朝向为基准移动
      const yaw = this.cam.targetYaw;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const wx = fx * iz + rx * ix;
      const wz = fz * iz + rz * ix;
      const wantX = wx * PLAYER_SPEED, wantZ = wz * PLAYER_SPEED;
      const accel = mag > 0.02 ? 12 : 15;
      p.vx = damp(p.vx, wantX, accel, dt);
      p.vz = damp(p.vz, wantZ, accel, dt);
      const oldX = p.x, oldZ = p.z;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      this._resolveCollisions();
      if (this._checkPortal()) return;
      // 碰撞后速度清零（避免贴墙继续积累）
      if (Math.abs(p.x - oldX) < 0.0001 && mag > 0.02) p.vx = 0;
      if (Math.abs(p.z - oldZ) < 0.0001 && mag > 0.02) p.vz = 0;

      const speed = Math.hypot(p.vx, p.vz);
      p.moving = speed > 0.2;
      if (p.moving) {
        const targetFacing = Math.atan2(p.vx, p.vz);
        let delta = targetFacing - p.facing;
        while (delta > Math.PI) delta -= TAU;
        while (delta < -Math.PI) delta += TAU;
        p.facing += delta * (1 - Math.exp(-14 * dt));
        p.phase += dt * (6.8 + speed * 0.75);
        if (!this._firstMoved) {
          this._firstMoved = true;
          if (this.onFirstMove) this.onFirstMove();
        }
      } else {
        p.phase += dt * 1.3;
      }

      // 角色动画
      const bob = p.moving ? Math.abs(Math.sin(p.phase)) * 0.048 : Math.sin(tPhase(this.time)) * 0.008;
      const rb = this.playerRoot;
      rb.position.set(p.x, 0, p.z);
      rb.rotation.y = p.facing;
      this.playerBody.position.y = bob;
      const swing = p.moving ? Math.sin(p.phase) * 0.55 : 0;
      const breathe = p.moving ? 0 : Math.sin(this.time * 1.9) * 0.025;
      this.armL.rotation.x = damp(this.armL.rotation.x, swing + breathe * 0.4, 14, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, -swing - breathe * 0.4, 14, dt);
      this.armL.rotation.z = 0.13 + (p.moving ? Math.sin(p.phase) * 0.04 : 0);
      this.armR.rotation.z = -0.13 - (p.moving ? Math.sin(p.phase) * 0.04 : 0);
      this.playerBody.rotation.z = damp(this.playerBody.rotation.z, p.moving ? Math.sin(p.phase) * 0.028 : 0, 12, dt);
      this.playerBody.rotation.x = damp(this.playerBody.rotation.x, p.moving ? -0.035 : 0, 10, dt);
      this.footL.position.z = 0.08 + (p.moving ? Math.sin(p.phase) * 0.085 : 0);
      this.footR.position.z = 0.08 - (p.moving ? Math.sin(p.phase) * 0.085 : 0);
      this.footL.position.y = 0.075 + (p.moving ? Math.max(0, Math.sin(p.phase)) * 0.035 : 0);
      this.footR.position.y = 0.075 + (p.moving ? Math.max(0, -Math.sin(p.phase)) * 0.035 : 0);
      this.headGroup.rotation.z = damp(this.headGroup.rotation.z, p.moving ? -Math.sin(p.phase) * 0.024 : 0, 10, dt);
      this.backRoll.rotation.z = 0.78 + (p.moving ? Math.sin(p.phase) * 0.03 : 0);
      this.playerGlow.intensity = 4.5 + Math.sin(this.time * 2.1) * 0.35;
    }

    _idlePlayer(dt) {
      this.playerBody.position.y = damp(this.playerBody.position.y, 0, 8, dt);
      this.armL.rotation.x = damp(this.armL.rotation.x, 0, 8, dt);
      this.armR.rotation.x = damp(this.armR.rotation.x, 0, 8, dt);
      this.playerBody.rotation.z = damp(this.playerBody.rotation.z, 0, 8, dt);
      this.playerBody.rotation.x = damp(this.playerBody.rotation.x, 0, 8, dt);
    }

    _updateCameraFollow(dt) {
      const c = this.cam;
      c.yaw = damp(c.yaw, c.targetYaw, 9, dt);
      c.pitch = damp(c.pitch, c.targetPitch, 9, dt);
      c.dist = damp(c.dist, c.targetDist, 7, dt);
      const target = new THREE.Vector3(this.player.x, EYE_TARGET, this.player.z);
      const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      const offset = new THREE.Vector3(Math.sin(c.yaw) * cp * c.dist, sp * c.dist + 0.2, Math.cos(c.yaw) * cp * c.dist);
      // 镜头不能穿墙：按偏移方向把距离限制在厅内
      let tt = 1;
      const limXZ = HALF - 0.42, limY = 6.82;
      if (Math.abs(offset.x) > 1e-5) {
        tt = Math.min(tt, offset.x > 0 ? (limXZ - target.x) / offset.x : (-limXZ - target.x) / offset.x);
      }
      if (Math.abs(offset.z) > 1e-5) {
        tt = Math.min(tt, offset.z > 0 ? (limXZ - target.z) / offset.z : (-limXZ - target.z) / offset.z);
      }
      if (offset.y > 1e-5) {
        tt = Math.min(tt, (limY - target.y) / offset.y);
      }
      tt = clamp(tt, 0.3, 1);
      const desired = target.clone().add(offset.clone().multiplyScalar(tt));
      // 平滑跟随，开场过渡时阻尼略小一些
      const k = this._cameraSettled ? 7.5 : 3.4;
      if (!this._cameraSettled) {
        if (this.camera.position.distanceTo(desired) < 0.55) this._cameraSettled = true;
      }
      this.camera.position.lerp(desired, 1 - Math.exp(-k * dt));
      const look = new THREE.Vector3(this.player.x, EYE_TARGET + 0.92, this.player.z);
      this._lookTarget = this._lookTarget || look.clone();
      this._lookTarget.lerp(look, 1 - Math.exp(-9 * dt));
      this.camera.lookAt(this._lookTarget);
    }

    _updateNear() {
      let best = null, bestD = Infinity;
      for (const f of F) {
        if (f.room !== this.roomId) continue;
        const dx = this.player.x - f.world.x, dz = this.player.z - f.world.z;
        const d = Math.hypot(dx, dz);
        if (d < NEAR_DIST && d < bestD) { bestD = d; best = f; }
      }
      const newId = best ? best.id : null;
      if (newId !== this.nearId) {
        this.nearId = newId;
        if (this.onNearChange) this.onNearChange(newId);
      }
      let bestStation = null, bestStationD = Infinity;
      const roomType = this._room().type;
      const stationList = roomType === 'studio' ? STUDIO_STATIONS : (roomType === 'courtyard' ? this.visitorStations : null);
      if (stationList) {
        for (const st of stationList) {
          const d = Math.hypot(this.player.x - st.x, this.player.z - st.z);
          if (d < st.near && d < bestStationD) { bestStationD = d; bestStation = st; }
        }
      }
      const newStationId = bestStation ? bestStation.id : null;
      if (newStationId !== this.stationId) {
        this.stationId = newStationId;
        this.stationNear = !!newStationId;
        if (this.onStationChange) this.onStationChange(newStationId);
      }
    }

    _updatePortraitGlow(dt) {
      for (const f of F) {
        const m = this.portraitMaterials[f.id];
        if (!m) continue;
        const base = this.collected.has(f.id) ? 0.08 : 0;
        let target = base;
        if (f.id === this.nearId) target = 0.34;
        if (f.id === this.hoverId) target = Math.max(target, 0.26);
        m.emissiveIntensity = damp(m.emissiveIntensity, target, 9, dt);
      }
    }

    _updateMarkers(t) {
      for (const f of F) {
        const marker = this.markers[f.id];
        const show = f.id === this.nearId;
        marker.visible = show;
        const b = show ? 1 + Math.sin(t * 3.2) * 0.13 : 1;
        marker.scale.setScalar(b);
        marker.rotation.y = t * 1.1;
        marker.position.y = 2.76 + Math.sin(t * 2.6) * 0.07;
        const halo = marker.userData.halo;
        if (halo) {
          halo.visible = show;
          halo.position.y = marker.position.y;
          halo.scale.setScalar(0.72 + Math.sin(t * 3.1) * 0.08);
          halo.material.opacity = 0.55 + Math.sin(t * 3.1) * 0.12;
        }
      }
      Object.keys(this.stationMarkers || {}).forEach((id) => {
        const marker = this.stationMarkers[id];
        const showStation = id === this.stationId;
        marker.visible = showStation;
        const halo = marker.userData.halo;
        if (showStation) {
          const b = 1 + Math.sin(t * 3.2) * 0.13;
          marker.scale.setScalar(b);
          marker.rotation.y = t * 1.1;
          marker.position.y = (marker.userData.baseY || 2.58) + Math.sin(t * 2.6) * 0.07;
          if (halo) {
            halo.visible = true;
            halo.position.y = marker.position.y;
            halo.scale.setScalar(0.78 + Math.sin(t * 3.1) * 0.08);
            halo.material.opacity = 0.55 + Math.sin(t * 3.1) * 0.12;
          }
        } else if (halo) {
          halo.visible = false;
        }
      });
    }

    _animateScene(t, dt) {
      // 宫灯轻摇
      for (const l of this.lanterns) {
        l.group.rotation.z = Math.sin(t * l.speed + l.phase) * 0.035;
        l.group.rotation.x = Math.cos(t * l.speed * 0.8 + l.phase) * 0.022;
        if (l.light) l.light.intensity = (l.phase < 2 ? 21 : 14) * (0.94 + Math.sin(t * 2.3 + l.phase) * 0.06);
      }
      // 浮尘缓慢游动
      if (this.dust) {
        const pos = this.dust.geometry.attributes.position;
        for (let i = 0; i < this.dustSeed.length; i++) {
          const s = this.dustSeed[i];
          const ix = i * 3;
          pos.array[ix] += Math.sin(t * s.speed + s.phase) * 0.00075;
          pos.array[ix + 1] += Math.cos(t * s.speed * 0.8 + s.phase) * 0.00065;
          pos.array[ix + 2] += Math.sin(t * s.speed * 0.7 + s.phase * 1.4) * 0.0007;
        }
        pos.needsUpdate = true;
      }
      // 宫灯之后的暖光轻微呼吸
      const outCourt = this._room().type === 'courtyard';
      if (this.centerLight) this.centerLight.intensity = (outCourt ? 1.6 : 14) + Math.sin(t * 0.9) * (outCourt ? 0.2 : 1.2);
      if (this.courtyardGroup && this.courtyardGroup.visible) {
        this.courtyardSway.forEach((s) => {
          s.obj.rotation.z = Math.sin(t * 0.5 + s.phase) * 0.016;
          s.obj.rotation.x = Math.cos(t * 0.4 + s.phase) * 0.012;
        });
        this.courtyardLanterns.forEach((l) => {
          l.group.rotation.z = Math.sin(t * 0.8 + l.phase) * 0.07;
          l.group.position.y = l.baseY + Math.sin(t * 0.7 + l.phase) * 0.035;
        });
      }
      if (this.stars) this.stars.rotation.y = t * 0.004;
    }
  }

  function tPhase(t) {
    return t * 1.1;
  }

  window.BaminHall = HallScene;
})();
