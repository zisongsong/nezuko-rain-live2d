import { SoundEngine } from "./audio.js";
import { SceneRenderer } from "./scene.js";

// 6-angle 360° turntable definitions
const ANGLES = [
  { id: "front",   label: "正面",     rainKey: "rain_front",   normalKey: "normal_front", mirror: false, splash: { x: 0.500, y: 0.395 }, graft: { scale: 0.49, dx: 0,   bottomY: 402 } },
  { id: "left45",  label: "左前45°",  rainKey: "rain_left45",  normalKey: "normal_front", mirror: false, splash: { x: 0.268, y: 0.415 }, graft: { scale: 0.48, dx: -14, bottomY: 404 } },
  { id: "left",    label: "左侧面",   rainKey: "rain_side",    normalKey: "normal_side",  mirror: false, splash: { x: 0.280, y: 0.410 }, graft: { scale: 0.44, dx: -22, bottomY: 392 } },
  { id: "back",    label: "背面",     rainKey: "rain_back",    normalKey: "normal_back",  mirror: false, splash: { x: 0.500, y: 0.250 }, graft: { scale: 0.49, dx: 0,   bottomY: 405 } },
  { id: "right",   label: "右侧面",   rainKey: "rain_side",    normalKey: "normal_side",  mirror: true,  splash: { x: 0.720, y: 0.410 }, graft: { scale: 0.44, dx: -22, bottomY: 392 } },
  { id: "right45", label: "右前45°",  rainKey: "rain_right45", normalKey: "normal_front", mirror: false, splash: { x: 0.732, y: 0.415 }, graft: { scale: 0.48, dx: 14,  bottomY: 404 } },
];

const BG_MODES = [
  { id: "bamboo", label: "背景：竹林" },
  { id: "dark",   label: "背景：深色" },
  { id: "studio", label: "背景：浅灰" },
  { id: "green",  label: "背景：绿幕" },
];

const ASSET_KEYS = [
  "normal_front", "normal_front_body", "normal_front_head", "normal_front_head_bare",
  "normal_side",  "normal_side_body",  "normal_side_head",
  "normal_back",  "normal_back_body",  "normal_back_head",
  "rain_front",   "rain_front_graft",
  "rain_side",    "rain_side_graft",
  "rain_back",    "rain_back_graft",
  "rain_left45",  "rain_left45_graft",
  "rain_right45", "rain_right45_graft",
  "layer_bow",    "layer_bamboo",      "layer_torso", "layer_legs",
];

// 12 toggleable rig layers shown in the right-hand checklist
const LAYER_DEFS = [
  { id: "rainStream",  label: "雨滴水柱 (前层)",  mesh: "12×24", explode: { x: 0,    y: -95 } },
  { id: "tongueSplash",label: "舌尖水花粒子",     mesh: "16×16", explode: { x: -45,  y: -70 } },
  { id: "bow",         label: "粉色蝴蝶结头饰",   mesh: "12×12", explode: { x: 85,   y: -75 } },
  { id: "bamboo",      label: "绿色竹筒口衔",     mesh: "14×10", explode: { x: 70,   y: -25 } },
  { id: "eyes",        label: "眼睑与视线层",     mesh: "16×12", explode: { x: -75,  y: -45 } },
  { id: "blush",       label: "害羞腮红层",       mesh: "12×10", explode: { x: -85,  y: -12 } },
  { id: "head",        label: "头部与波浪长发",   mesh: "24×24", explode: { x: 0,    y: -38 } },
  { id: "torso",       label: "和服与深棕羽织",   mesh: "20×22", explode: { x: 0,    y: 12  } },
  { id: "legs",        label: "绑腿与草履双脚",   mesh: "16×14", explode: { x: 0,    y: 68  } },
  { id: "ambientRain", label: "竹林雨丝氛围",     mesh: "32×32", explode: { x: 110,  y: 25  } },
  { id: "shadow",      label: "脚底接触投影",     mesh: "10×6",  explode: { x: 0,    y: 95  } },
  { id: "background",  label: "场景背景层",       mesh: "28×20", explode: { x: -115, y: 40  } },
];

const DEFAULT_PARAMS = {
  headX: 0,
  headY: 0,
  headZ: 0,
  eyeL: 1,
  eyeR: 1,
  gazeX: 0,
  gazeY: 0,
  rainOpen: 0,
  blush: 0.2,
  bodyX: 0,
  bodyZ: 0,
  breathe: 0.5,
  physics: 1.0,
  rainAmt: 1.0,
  wind: 0.2,
};

class NezukoRigViewer {
  constructor() {
    this.canvas = document.getElementById("stage");
    this.ctx = this.canvas.getContext("2d");
    this.appEl = document.getElementById("app");
    this.fpsBadge = document.getElementById("fps-badge");
    this.feedbackPill = document.getElementById("feedback-pill");

    this.sound = new SoundEngine();
    this.scene = new SceneRenderer();
    this.images = {};
    this.loaded = false;

    // Live2D Parameters (controlled by right-sidebar sliders + live expressions/tracking)
    this.params = { ...DEFAULT_PARAMS };
    this.targetParams = { ...DEFAULT_PARAMS };
    this.manualLock = {}; // Tracks sliders the user is actively dragging

    // Feature toggles
    this.toggles = {
      mouseFollow: true,
      autoBlink: true,
      autoBreathe: true,
      physics: true,
      showMesh: false,
      explodeLayers: false,
      muted: false,
      isPortrait: false,
      uiHidden: false,
    };

    // Layer visibility map
    this.layers = {};
    for (const l of LAYER_DEFS) this.layers[l.id] = true;

    // Scene & state
    this.state = {
      expr: "default",
      isRaining: false,
      isWalking: false,
      isCloseup: false,
      angleIdx: 0,
      bgIdx: 0,
      activeMotion: null,
      motionTimer: 0,
      turn360Timer: 0,
    };

    // Camera (wheel zoom + right-drag pan)
    this.camera = {
      zoom: 1.0,
      targetZoom: 1.0,
      panX: 0,
      panY: 0,
      targetPanX: 0,
      targetPanY: 0,
    };

    // Smooth animation scalars
    this.anim = {
      rainMix: 0,
      closeupMix: 0,
      explodeMix: 0,
      walkPhase: 0,
      scrollX: 0,
      snapSpring: 0,
      snapVel: 0,
      squishSpring: 0,
      squishVel: 0,
      tongueJiggle: 0,
      mouseX: 0,
      mouseY: 0,
      smoothMX: 0,
      smoothMY: 0,
      blinkTimer: 2.6,
      blinkProgress: 0,
      lastStepSign: 1,
      fpsFrames: 0,
      fpsLast: performance.now(),
    };

    // Particles
    this.bgRain = [];
    this.streamDrops = [];
    this.splashes = [];
    this.ripples = [];
    this.streamCooldown = 0;

    // Pointer tracking
    this.leftDown = false;
    this.rightDown = false;
    this.dragStartX = 0;
    this.dragStartY = 0;
    this.dragMoved = false;

    this.charRect = { x: 0, y: 0, w: 300, h: 400 };
    this.lastSplashScreen = { x: 0, y: 0 };

    this._initParticles();
    this._buildLayerList();
    this._bindTopBar();
    this._bindLeftSidebar();
    this._bindRightSliders();
    this._bindCanvas();
    this._bindKeyboard();
    this._resize();
    window.addEventListener("resize", () => this._resize());

    this._loadAssets().then(() => {
      this.loaded = true;
      this.lastTime = performance.now();
      requestAnimationFrame((t) => this._loop(t));
    });
  }

  async _loadAssets() {
    await Promise.all(
      ASSET_KEYS.map(
        (key) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              this.images[key] = img;
              resolve();
            };
            img.onerror = () => resolve();
            img.src = `./assets/${key}.png`;
          })
      )
    );
  }

  _initParticles() {
    for (let i = 0; i < 110; i++) {
      this.bgRain.push({
        x: Math.random(),
        y: Math.random(),
        len: 18 + Math.random() * 28,
        speed: 0.9 + Math.random() * 0.9,
        depth: Math.random(),
      });
    }
  }

  _resize() {
    const frame = document.getElementById("viewport-frame");
    const rect = frame.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setFeedback(text) {
    if (this.feedbackPill) this.feedbackPill.textContent = text;
  }

  // ---------- Expressions & Motions ----------
  setExpression(expr) {
    this.sound.unlock();
    this.state.expr = expr;

    document.querySelectorAll("#expr-list .list-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.expr === expr);
    });

    if (expr === "rain") {
      this.state.isRaining = true;
      this.state.isWalking = false;
      this.targetParams.rainOpen = 1;
      this.targetParams.blush = 0.35;
      this.anim.snapVel = 15;
      this.sound.playSnapRain(true);
      this.sound.setRainIntensity(this.params.rainAmt * (this.state.isCloseup ? 1.0 : 0.78));
      this.setFeedback(`表情切换 · 仰头接雨 (${ANGLES[this.state.angleIdx].label})`);
    } else {
      if (this.state.isRaining) {
        this.state.isRaining = false;
        this.state.isCloseup = false;
        this.sound.setRainIntensity(0);
      }
      this.targetParams.rainOpen = 0;

      if (expr === "default") {
        this.targetParams.eyeL = 1;
        this.targetParams.eyeR = 1;
        this.targetParams.blush = 0.2;
        this.targetParams.headZ = 0;
        this.setFeedback("表情切换 · 默认常态");
      } else if (expr === "happy") {
        this.targetParams.eyeL = 0.08;
        this.targetParams.eyeR = 0.08;
        this.targetParams.blush = 0.72;
        this.targetParams.headZ = 4;
        this.anim.squishVel = -8;
        this.setFeedback("表情切换 · 开心眯眼");
      } else if (expr === "shy") {
        this.targetParams.eyeL = 0.45;
        this.targetParams.eyeR = 0.45;
        this.targetParams.blush = 1.0;
        this.targetParams.headY = -10;
        this.targetParams.headZ = -5;
        this.setFeedback("表情切换 · 害羞脸红");
      } else if (expr === "wink") {
        this.targetParams.eyeL = 1.0;
        this.targetParams.eyeR = 0.04;
        this.targetParams.blush = 0.48;
        this.targetParams.headZ = 6;
        this.setFeedback("表情切换 · 俏皮单眼眨");
      } else if (expr === "surprise") {
        this.targetParams.eyeL = 1.0;
        this.targetParams.eyeR = 1.0;
        this.targetParams.blush = 0.12;
        this.targetParams.headY = 12;
        this.anim.squishVel = 12;
        this.setFeedback("表情切换 · 吃惊呆住");
      }
      this.sound.playClick(540);
    }
    this._syncMotionButtons();
  }

  triggerMotion(motion) {
    this.sound.unlock();
    if (motion === "walk") {
      this.state.isWalking = !this.state.isWalking;
      if (this.state.isWalking) {
        this.setExpression("default");
        this.state.isCloseup = false;
        if (this.state.angleIdx === 1 || this.state.angleIdx === 5) {
          this.state.angleIdx = 2; // 左侧面经典漫步视角
        }
        this.setFeedback("动作 · 竹林里走着走着...");
      } else {
        this.setFeedback("动作 · 停下脚步");
      }
      this._syncAngleUI();
      this._syncMotionButtons();
      return;
    }

    if (motion === "sudden_rain") {
      const nextRain = !this.state.isRaining;
      this.setExpression(nextRain ? "rain" : "default");
      if (nextRain) this.setFeedback("动作 · 走着走着突然仰头接雨！");
      return;
    }

    if (motion === "closeup") {
      this.state.isCloseup = !this.state.isCloseup;
      if (this.state.isCloseup && !this.state.isRaining) {
        this.setExpression("rain");
      }
      this.sound.setRainIntensity(this.state.isRaining ? this.params.rainAmt * (this.state.isCloseup ? 1.0 : 0.78) : 0);
      this.setFeedback(this.state.isCloseup ? "镜头 · 接雨高清特写" : "镜头 · 恢复全身视角");
      this._syncMotionButtons();
      return;
    }

    if (motion === "turn360") {
      if (this.state.activeMotion === "turn360") {
        this.state.activeMotion = null;
        this.setFeedback("动作 · 停止 360° 旋转");
      } else {
        this.state.activeMotion = "turn360";
        this.state.turn360Timer = 0;
        this.toggles.mouseFollow = false;
        document.getElementById("tog-follow").classList.remove("active");
        this.setFeedback("动作 · 360° 全视角展示中");
      }
      this._syncMotionButtons();
      return;
    }

    // One-shot animated motions: nod, tilt, sway, jump
    this.state.activeMotion = motion;
    this.state.motionTimer = 1.35;
    if (motion === "jump") {
      this.anim.squishVel = 16;
      this.sound.playClick(680);
      this.setFeedback("动作 · Q 弹跳一跳");
    } else if (motion === "nod") {
      this.sound.playClick(520);
      this.setFeedback("动作 · 乖巧点头");
    } else if (motion === "tilt") {
      this.sound.playClick(580);
      this.setFeedback("动作 · 俏皮歪头杀");
    } else if (motion === "sway") {
      this.state.motionTimer = 2.4;
      this.sound.playClick(460);
      this.setFeedback("动作 · 开心左右摇摆");
    }
    this._syncMotionButtons();
  }

  rotateAngle(dir) {
    this.sound.unlock();
    this.toggles.mouseFollow = false;
    document.getElementById("tog-follow").classList.remove("active");
    this.state.angleIdx = (this.state.angleIdx + dir + ANGLES.length) % ANGLES.length;
    this.anim.squishVel = 6;
    this.sound.playClick(500 + this.state.angleIdx * 25);
    this._syncAngleUI();
    this.setFeedback(`视角切换 · ${ANGLES[this.state.angleIdx].label}`);
  }

  resetAll() {
    this.sound.unlock();
    Object.assign(this.params, DEFAULT_PARAMS);
    Object.assign(this.targetParams, DEFAULT_PARAMS);
    this.camera.targetZoom = 1.0;
    this.camera.targetPanX = 0;
    this.camera.targetPanY = 0;
    this.state.angleIdx = 0;
    this.state.isWalking = false;
    this.state.isCloseup = false;
    this.state.activeMotion = null;
    this.toggles.explodeLayers = false;
    document.getElementById("tog-explode").classList.remove("active");
    this.setExpression("default");
    this._syncAllSliders();
    this._syncAngleUI();
    this._syncMotionButtons();
    this.setFeedback("已重置全部参数与镜头视角");
  }

  // ---------- UI Bindings ----------
  _buildLayerList() {
    const container = document.getElementById("layer-list");
    container.innerHTML = "";
    for (const l of LAYER_DEFS) {
      const row = document.createElement("label");
      row.className = "layer-item";
      row.dataset.layerId = l.id;

      const left = document.createElement("span");
      left.className = "layer-item-left";

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = true;
      cb.addEventListener("change", () => {
        this.layers[l.id] = cb.checked;
        row.classList.toggle("off", !cb.checked);
        this.sound.playClick(cb.checked ? 580 : 380);
        this.setFeedback(`${cb.checked ? "显示" : "隐藏"}图层 · ${l.label}`);
      });

      const name = document.createElement("span");
      name.textContent = l.label;

      left.appendChild(cb);
      left.appendChild(name);

      const tag = document.createElement("span");
      tag.className = "layer-mesh-tag";
      tag.textContent = l.mesh;

      row.appendChild(left);
      row.appendChild(tag);
      container.appendChild(row);
    }

    document.getElementById("btn-show-all-layers").addEventListener("click", () => {
      for (const l of LAYER_DEFS) this.layers[l.id] = true;
      container.querySelectorAll(".layer-item").forEach((row) => {
        row.classList.remove("off");
        row.querySelector("input").checked = true;
      });
      this.sound.playClick(620);
      this.setFeedback("已显示全部 12 个部件图层");
    });
  }

  _bindTopBar() {
    const bindToggle = (id, key, onText, offText) => {
      const btn = document.getElementById(id);
      btn.addEventListener("click", () => {
        this.sound.unlock();
        this.toggles[key] = !this.toggles[key];
        btn.classList.toggle("active", this.toggles[key]);
        this.sound.playClick(this.toggles[key] ? 580 : 420);
        this.setFeedback(this.toggles[key] ? onText : offText);
      });
    };

    bindToggle("tog-follow", "mouseFollow", "已开启 · 鼠标视线与转角追踪", "已关闭 · 鼠标追踪（可手动拖滑块）");
    bindToggle("tog-blink", "autoBlink", "已开启 · 自动自然眨眼", "已关闭 · 自动眨眼");
    bindToggle("tog-breathe", "autoBreathe", "已开启 · 自动呼吸起伏", "已关闭 · 自动呼吸");
    bindToggle("tog-physics", "physics", "已开启 · 物理弹性晃动", "已关闭 · 物理晃动");
    bindToggle("tog-mesh", "showMesh", "已开启 · Live2D 网格线叠加", "已关闭 · 网格线显示");
    bindToggle("tog-explode", "explodeLayers", "已开启 · 部件图层拆解视图", "已恢复 · 完整合成视图");

    document.getElementById("btn-bg").addEventListener("click", () => {
      this.sound.unlock();
      this.state.bgIdx = (this.state.bgIdx + 1) % BG_MODES.length;
      const bg = BG_MODES[this.state.bgIdx];
      document.getElementById("btn-bg").textContent = bg.label;
      this.sound.playClick(540);
      this.setFeedback(`切换场景 · ${bg.label}`);
    });

    document.getElementById("btn-aspect").addEventListener("click", () => {
      this.sound.unlock();
      this.toggles.isPortrait = !this.toggles.isPortrait;
      this.appEl.classList.toggle("mode-portrait", this.toggles.isPortrait);
      document.getElementById("btn-aspect").classList.toggle("active", this.toggles.isPortrait);
      this.sound.playClick(500);
      setTimeout(() => this._resize(), 60);
      setTimeout(() => this._resize(), 380);
      this.setFeedback(this.toggles.isPortrait ? "画幅 · 9:16 竖屏录屏模式" : "画幅 · 自适应宽屏模式");
    });

    document.getElementById("btn-mute").addEventListener("click", () => {
      this.sound.unlock();
      this.toggles.muted = !this.toggles.muted;
      this.sound.setMuted(this.toggles.muted);
      const btn = document.getElementById("btn-mute");
      btn.classList.toggle("active", !this.toggles.muted);
      btn.textContent = this.toggles.muted ? "音效：关" : "音效：开";
      if (!this.toggles.muted) this.sound.playClick(580);
    });

    document.getElementById("btn-reset-view").addEventListener("click", () => this.resetAll());
    document.getElementById("btn-hide-ui").addEventListener("click", () => this.toggleHideUI());
    document.getElementById("btn-show-ui").addEventListener("click", () => this.toggleHideUI());
  }

  toggleHideUI() {
    this.toggles.uiHidden = !this.toggles.uiHidden;
    document.body.classList.toggle("ui-hidden", this.toggles.uiHidden);
  }

  _bindLeftSidebar() {
    document.querySelectorAll("#expr-list .list-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.setExpression(btn.dataset.expr));
    });
    document.querySelectorAll("#motion-list .list-btn").forEach((btn) => {
      btn.addEventListener("click", () => this.triggerMotion(btn.dataset.motion));
    });
  }

  _syncMotionButtons() {
    document.querySelectorAll("#motion-list .list-btn").forEach((btn) => {
      const m = btn.dataset.motion;
      let active = false;
      if (m === "walk") active = this.state.isWalking;
      else if (m === "sudden_rain") active = this.state.isRaining;
      else if (m === "closeup") active = this.state.isCloseup;
      else active = this.state.activeMotion === m;
      btn.classList.toggle("active", active);
    });
  }

  _syncAngleUI() {
    const el = document.getElementById("angle-readout");
    if (el) el.textContent = `视角：${ANGLES[this.state.angleIdx].label}`;
  }

  _bindRightSliders() {
    const sliderMap = [
      ["p-headX", "headX", 1],
      ["p-headY", "headY", 1],
      ["p-headZ", "headZ", 1],
      ["p-eyeL", "eyeL", 2],
      ["p-eyeR", "eyeR", 2],
      ["p-gazeX", "gazeX", 2],
      ["p-gazeY", "gazeY", 2],
      ["p-rainOpen", "rainOpen", 2],
      ["p-blush", "blush", 2],
      ["p-bodyX", "bodyX", 1],
      ["p-bodyZ", "bodyZ", 1],
      ["p-breathe", "breathe", 2],
      ["p-physics", "physics", 2],
      ["p-rainAmt", "rainAmt", 2],
      ["p-wind", "wind", 2],
    ];
    this.sliderMap = sliderMap;

    for (const [elId, key, digits] of sliderMap) {
      const input = document.getElementById(elId);
      const valEl = document.querySelector(`.val[data-for="${elId}"]`);
      if (!input) continue;

      input.addEventListener("pointerdown", () => {
        this.manualLock[key] = true;
        if (key === "headX" || key === "headY" || key === "gazeX" || key === "gazeY") {
          this.toggles.mouseFollow = false;
          document.getElementById("tog-follow").classList.remove("active");
        }
      });

      input.addEventListener("input", () => {
        const v = parseFloat(input.value);
        this.params[key] = v;
        this.targetParams[key] = v;
        if (valEl) valEl.textContent = v.toFixed(digits);

        // Live sync rainOpen slider with rain state
        if (key === "rainOpen") {
          const shouldRain = v > 0.35;
          if (shouldRain !== this.state.isRaining) {
            this.state.isRaining = shouldRain;
            this.state.expr = shouldRain ? "rain" : "default";
            document.querySelectorAll("#expr-list .list-btn").forEach((b) => {
              b.classList.toggle("active", b.dataset.expr === this.state.expr);
            });
            this._syncMotionButtons();
          }
          this.sound.setRainIntensity(shouldRain ? v * this.params.rainAmt : 0);
        }
        if (key === "rainAmt" && this.state.isRaining) {
          this.sound.setRainIntensity(v * (this.state.isCloseup ? 1.0 : 0.78));
        }
        // Steering headX manually in rain mode also switches 5 angles smoothly!
        if (key === "headX" && this.state.isRaining) {
          this._mapRatioToAngle(v / 30);
        }
      });

      window.addEventListener("pointerup", () => {
        this.manualLock[key] = false;
      });
    }

    document.getElementById("btn-reset-params").addEventListener("click", () => {
      Object.assign(this.params, DEFAULT_PARAMS);
      Object.assign(this.targetParams, DEFAULT_PARAMS);
      this._syncAllSliders();
      this.sound.playClick(520);
      this.setFeedback("已重置全部参数滑块");
    });

    document.getElementById("btn-angle-prev").addEventListener("click", () => this.rotateAngle(1));
    document.getElementById("btn-angle-next").addEventListener("click", () => this.rotateAngle(-1));
  }

  _syncAllSliders() {
    for (const [elId, key, digits] of this.sliderMap) {
      if (this.manualLock[key]) continue;
      const input = document.getElementById(elId);
      const valEl = document.querySelector(`.val[data-for="${elId}"]`);
      if (input) input.value = this.params[key];
      if (valEl) valEl.textContent = Number(this.params[key]).toFixed(digits);
    }
  }

  _mapRatioToAngle(normX) {
    let desired = 0;
    if (normX < -0.58) desired = 2;       // 左侧面
    else if (normX < -0.18) desired = 1;  // 左前45°
    else if (normX <= 0.18) desired = 0;  // 正面
    else if (normX <= 0.58) desired = 5;  // 右前45°
    else desired = 4;                     // 右侧面

    if (desired !== this.state.angleIdx && this.state.angleIdx !== 3) {
      this.state.angleIdx = desired;
      this._syncAngleUI();
    }
  }

  _bindCanvas() {
    const getPos = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());

    // Mouse wheel smooth zoom
    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.08 : 0.92;
        this.camera.targetZoom = Math.min(2.6, Math.max(0.55, this.camera.targetZoom * factor));
      },
      { passive: false }
    );

    this.canvas.addEventListener("pointermove", (e) => {
      const { x, y } = getPos(e);
      this.anim.mouseX = (x / this.w) * 2 - 1;
      this.anim.mouseY = (y / this.h) * 2 - 1;

      if (this.rightDown) {
        this.camera.targetPanX += x - this.dragStartX;
        this.camera.targetPanY += y - this.dragStartY;
        this.dragStartX = x;
        this.dragStartY = y;
        this.dragMoved = true;
      } else if (this.leftDown) {
        const dx = x - this.dragStartX;
        if (Math.abs(dx) > 48) {
          this.dragMoved = true;
          this.dragStartX = x;
          this.rotateAngle(dx > 0 ? -1 : 1);
        }
      }
    });

    this.canvas.addEventListener("pointerdown", (e) => {
      const { x, y } = getPos(e);
      this.dragStartX = x;
      this.dragStartY = y;
      this.dragMoved = false;
      if (e.button === 2) this.rightDown = true;
      else if (e.button === 0) this.leftDown = true;
    });

    window.addEventListener("pointerup", () => {
      this.leftDown = false;
      this.rightDown = false;
    });

    this.canvas.addEventListener("click", (e) => {
      if (this.dragMoved) return;
      this.sound.unlock();
      const { x, y } = getPos(e);
      this.ripples.push({ x, y, r: 4, alpha: 0.78 });

      const r = this.charRect;
      const inX = x >= r.x && x <= r.x + r.w;
      const inY = y >= r.y && y <= r.y + r.h;

      if (!inX || !inY) {
        this.setExpression(this.state.isRaining ? "default" : "rain");
        return;
      }

      const relY = (y - r.y) / Math.max(1, r.h);

      if (this.state.isCloseup) {
        if (relY < 0.72) {
          this.setExpression("default");
        } else {
          this.triggerMotion("closeup");
        }
        return;
      }

      if (relY < 0.14) {
        // Head-pat: shy + happy squish!
        this.anim.squishVel = -12;
        this.setExpression("happy");
        this.setFeedback("摸了摸头 · 害羞眯眼");
      } else if (relY < 0.39) {
        // Mouth / bamboo zone: snap into or out of rain-catching!
        this.triggerMotion("sudden_rain");
      } else {
        // Body zone: walk or jump or zoom closeup if raining
        if (this.state.isRaining) {
          this.triggerMotion("closeup");
        } else {
          this.triggerMotion("walk");
        }
      }
    });
  }

  _bindKeyboard() {
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      switch (e.code) {
        case "Space":
          e.preventDefault();
          this.triggerMotion("sudden_rain");
          break;
        case "KeyW":
          this.triggerMotion("walk");
          break;
        case "KeyZ":
          this.triggerMotion("closeup");
          break;
        case "ArrowLeft":
          this.rotateAngle(1);
          break;
        case "ArrowRight":
          this.rotateAngle(-1);
          break;
        case "KeyB":
          document.getElementById("btn-bg").click();
          break;
        case "KeyP":
          document.getElementById("btn-aspect").click();
          break;
        case "KeyM":
          document.getElementById("btn-mute").click();
          break;
        case "KeyR":
          this.resetAll();
          break;
        case "KeyH":
          this.toggleHideUI();
          break;
      }
    });
  }

  // ---------- Main Update & Render Loop ----------
  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const t = now / 1000;

    // Live FPS readout
    this.anim.fpsFrames++;
    if (now - this.anim.fpsLast >= 450) {
      const fps = Math.round((this.anim.fpsFrames * 1000) / (now - this.anim.fpsLast));
      if (this.fpsBadge) this.fpsBadge.textContent = `${Math.min(60, fps)} FPS`;
      this.anim.fpsFrames = 0;
      this.anim.fpsLast = now;
    }

    this._update(dt, t);
    this._render(t);
    requestAnimationFrame((next) => this._loop(next));
  }

  _update(dt, t) {
    const a = this.anim;
    const p = this.params;
    const tp = this.targetParams;

    // Smooth camera zoom & pan
    this.camera.zoom += (this.camera.targetZoom - this.camera.zoom) * Math.min(1, dt * 9);
    this.camera.panX += (this.camera.targetPanX - this.camera.panX) * Math.min(1, dt * 10);
    this.camera.panY += (this.camera.targetPanY - this.camera.panY) * Math.min(1, dt * 10);

    // Smooth mouse
    a.smoothMX += (a.mouseX - a.smoothMX) * Math.min(1, dt * 8);
    a.smoothMY += (a.mouseY - a.smoothMY) * Math.min(1, dt * 8);

    // Mouse tracking drives Live2D Angle & Gaze parameters live!
    if (this.toggles.mouseFollow) {
      tp.headX = a.smoothMX * 26;
      tp.headY = -a.smoothMY * 18;
      tp.headZ = a.smoothMX * 7;
      tp.gazeX = a.smoothMX;
      tp.gazeY = -a.smoothMY;
      tp.bodyX = a.smoothMX * 12;
      tp.bodyZ = a.smoothMX * 6;

      if (this.state.isRaining && !this.leftDown) {
        this._mapRatioToAngle(a.smoothMX);
      }
    }

    // Active scripted motions overlay
    if (this.state.activeMotion === "turn360") {
      this.state.turn360Timer += dt;
      if (this.state.turn360Timer >= 0.65) {
        this.state.turn360Timer = 0;
        this.state.angleIdx = (this.state.angleIdx + 1) % ANGLES.length;
        this._syncAngleUI();
      }
    } else if (this.state.activeMotion && this.state.motionTimer > 0) {
      this.state.motionTimer -= dt;
      const m = this.state.activeMotion;
      if (m === "nod") {
        tp.headY = Math.sin(this.state.motionTimer * 15) * 28;
      } else if (m === "tilt") {
        tp.headZ = Math.sin(this.state.motionTimer * 6.5) * 22;
      } else if (m === "sway") {
        tp.bodyZ = Math.sin(this.state.motionTimer * 7) * 14;
        tp.headZ = Math.sin(this.state.motionTimer * 7 - 0.5) * 14;
      }
      if (this.state.motionTimer <= 0) {
        this.state.activeMotion = null;
        if (!this.toggles.mouseFollow) {
          tp.headY = 0;
          tp.headZ = 0;
          tp.bodyZ = 0;
        }
        this._syncMotionButtons();
      }
    }

    // Smoothly interpolate all non-locked parameters
    for (const key of Object.keys(p)) {
      if (!this.manualLock[key]) {
        p[key] += (tp[key] - p[key]) * Math.min(1, dt * 8.5);
      }
    }

    // Smoothly reflect live tracking values in right-hand sliders
    this._syncAllSliders();

    // Smooth state transitions
    const targetRain = this.state.isRaining ? Math.max(0.4, p.rainOpen || 1) : 0;
    a.rainMix += (targetRain - a.rainMix) * Math.min(1, dt * 7);
    a.closeupMix += ((this.state.isCloseup ? 1 : 0) - a.closeupMix) * Math.min(1, dt * 6.5);
    a.explodeMix += ((this.toggles.explodeLayers ? 1 : 0) - a.explodeMix) * Math.min(1, dt * 7);

    // Physics springs
    const physMult = this.toggles.physics ? p.physics : 0;
    a.snapVel += (-180 * a.snapSpring - 14 * a.snapVel) * dt;
    a.snapSpring += a.snapVel * dt * (0.4 + 0.6 * Math.min(1.5, physMult));

    a.squishVel += (-210 * a.squishSpring - 15 * a.squishVel) * dt;
    a.squishSpring += a.squishVel * dt;

    a.tongueJiggle *= Math.pow(0.001, dt);

    // Walking cycle + parallax bamboo scroll
    if (this.state.isWalking && !this.state.isRaining) {
      a.walkPhase += dt * 7.2;
      const walkDir = ANGLES[this.state.angleIdx].id === "right" ? -1 : 1;
      a.scrollX += dt * 0.22 * walkDir;
      const s = Math.sin(a.walkPhase);
      if (s < -0.85 && a.lastStepSign >= -0.85) this.sound.playStep();
      a.lastStepSign = s;
    }

    // Auto blink
    if (this.toggles.autoBlink && !this.state.isRaining && this.state.expr === "default") {
      a.blinkTimer -= dt;
      if (a.blinkTimer <= 0) {
        a.blinkProgress += dt * 11;
        if (a.blinkProgress >= 2) {
          a.blinkProgress = 0;
          a.blinkTimer = 2.4 + Math.random() * 3.4;
        }
      }
    } else {
      a.blinkProgress = 0;
    }

    // Rain & tongue splash particles
    const rainStrength = a.rainMix * p.rainAmt;
    if (rainStrength > 0.02) {
      for (const drop of this.bgRain) {
        drop.y += dt * drop.speed * (0.85 + drop.depth * 0.9) * (0.6 + p.rainAmt * 0.5);
        drop.x -= dt * (0.04 + p.wind * 0.14);
        if (drop.y > 1.08) {
          drop.y = -0.08;
          drop.x = Math.random() * 1.15;
        }
      }

      this.streamCooldown -= dt;
      if (this.streamCooldown <= 0 && this.layers.rainStream) {
        this.streamCooldown = (0.11 / Math.max(0.35, p.rainAmt)) + Math.random() * 0.04;
        this.streamDrops.push({
          y: -16,
          vy: 620 + Math.random() * 140,
          size: this.state.isCloseup ? (5.5 + Math.random() * 3.2) : (3.2 + Math.random() * 1.8),
        });
      }
    }

    const targetY = this.lastSplashScreen.y;
    const targetX = this.lastSplashScreen.x;
    for (let i = this.streamDrops.length - 1; i >= 0; i--) {
      const d = this.streamDrops[i];
      d.vy += 980 * dt;
      d.y += d.vy * dt;
      if (d.y >= targetY && targetY > 0) {
        this.streamDrops.splice(i, 1);
        if (this.state.isRaining && this.layers.tongueSplash) {
          this._spawnTongueSplash(targetX, targetY);
          a.tongueJiggle = Math.min(1, a.tongueJiggle + 0.45 * physMult);
          if (Math.random() < 0.65) this.sound.playDropSplash(this.state.isCloseup);
        }
      }
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 680 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.splashes.splice(i, 1);
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += dt * 110;
      rp.alpha -= dt * 2.2;
      if (rp.alpha <= 0) this.ripples.splice(i, 1);
    }
  }

  _spawnTongueSplash(x, y) {
    const count = this.state.isCloseup ? 9 : 6;
    const speedScale = this.state.isCloseup ? 1.35 : 0.85;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI * (0.12 + Math.random() * 0.76);
      const spd = (90 + Math.random() * 165) * speedScale;
      this.splashes.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        r: (this.state.isCloseup ? 2.4 : 1.6) + Math.random() * 2.2,
        life: 0.28 + Math.random() * 0.24,
        maxLife: 0.52,
      });
    }
  }

  // ---------- Rendering ----------
  _render(t) {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const a = this.anim;
    const p = this.params;
    const bgMode = BG_MODES[this.state.bgIdx].id;

    // 1. Background
    if (this.layers.background) {
      this.scene.draw(ctx, w, h, t, {
        bgMode,
        rainMix: a.rainMix,
        scrollX: a.scrollX,
        mouseX: p.headX / 30,
        mouseY: -p.headY / 30,
        closeupMix: a.closeupMix,
      });
    } else {
      ctx.fillStyle = "#0e1118";
      ctx.fillRect(0, 0, w, h);
    }

    if (!this.loaded) {
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = "14px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("正在加载 Live2D 拆解图层...", w * 0.5, h * 0.5);
      return;
    }

    // 2. Back rain layer
    if (this.layers.ambientRain && a.rainMix * p.rainAmt > 0.02) {
      this._drawAmbientRain(ctx, w, h, a.rainMix * p.rainAmt, 0, 0.55);
    }

    // 3. Character with camera pan & zoom
    ctx.save();
    ctx.translate(w * 0.5 + this.camera.panX, h * 0.5 + this.camera.panY);
    ctx.scale(this.camera.zoom, this.camera.zoom);
    ctx.translate(-w * 0.5, -h * 0.5);

    if (a.closeupMix < 0.99) {
      this._drawFullBodyRig(ctx, w, h, t, 1 - a.closeupMix);
    }
    if (a.closeupMix > 0.01) {
      this._drawCloseupRain(ctx, w, h, t, a.closeupMix);
    }

    ctx.restore();

    // 4. Targeted tongue stream & splashes
    if (a.rainMix * p.rainAmt > 0.05) {
      this._drawTongueStreamAndSplashes(ctx, Math.min(1, a.rainMix * p.rainAmt));
    }

    // 5. Foreground rain streaks
    if (this.layers.ambientRain && a.rainMix * p.rainAmt > 0.02) {
      this._drawAmbientRain(ctx, w, h, a.rainMix * p.rainAmt, 0.55, 1.0);
    }

    // 6. Click ripples
    for (const rp of this.ripples) {
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${Math.max(0, rp.alpha)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _getExplodeOffset(layerId) {
    const m = this.anim.explodeMix;
    if (m < 0.005) return { x: 0, y: 0 };
    const def = LAYER_DEFS.find((d) => d.id === layerId);
    if (!def) return { x: 0, y: 0 };
    return { x: def.explode.x * m, y: def.explode.y * m };
  }

  _drawFullBodyRig(ctx, w, h, t, opacity) {
    const a = this.anim;
    const p = this.params;
    const angle = ANGLES[this.state.angleIdx];
    const isRain = this.state.isRaining;
    const phys = this.toggles.physics ? p.physics : 0;

    const baseHeight = Math.min(h * 0.80, w * 0.92);
    const camScale = 1 + a.closeupMix * 0.55;
    const drawH = baseHeight * camScale;
    const drawW = drawH * 0.75;

    const breatheWave = this.toggles.autoBreathe ? Math.sin(t * 2.4) * p.breathe : 0;
    const windWave = Math.sin(t * 1.65) * p.wind * phys;
    const walkBob = this.state.isWalking ? Math.abs(Math.sin(a.walkPhase)) * -14 : 0;
    const walkSway = this.state.isWalking ? Math.sin(a.walkPhase) * 0.032 : 0;
    const jumpY = this.state.activeMotion === "jump" ? -Math.abs(Math.sin(this.state.motionTimer * 7)) * 42 : 0;

    const squishY = 1 + a.squishSpring * 0.026 + breatheWave * 0.014;
    const squishX = 1 - a.squishSpring * 0.020 - breatheWave * 0.006;

    const cx = w * 0.5 + p.bodyX * 1.4;
    const footY = h * 0.89 + a.closeupMix * h * 0.32;

    // Ground contact shadow
    if (this.layers.shadow && BG_MODES[this.state.bgIdx].id !== "green") {
      const ex = this._getExplodeOffset("shadow");
      ctx.save();
      ctx.globalAlpha = opacity * 0.36;
      const shW = drawW * (0.31 - Math.abs(walkBob + jumpY) * 0.002);
      const shH = drawW * 0.055;
      const shGrad = ctx.createRadialGradient(cx + ex.x, footY - 4 + ex.y, 2, cx + ex.x, footY - 4 + ex.y, shW);
      shGrad.addColorStop(0, "rgba(6, 10, 14, 0.9)");
      shGrad.addColorStop(1, "rgba(6, 10, 14, 0)");
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx + ex.x, footY - 4 + ex.y, shW, shH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(cx, footY + walkBob + jumpY);
    ctx.rotate(walkSway + (p.bodyZ * Math.PI) / 180 * 0.38 + windWave * 0.025);
    ctx.scale(squishX, squishY);

    // Record screen-space hitbox
    if (a.closeupMix < 0.5) {
      const tl = this._transformPoint(ctx, -drawW * 0.42, -drawH);
      const br = this._transformPoint(ctx, drawW * 0.42, 0);
      this.charRect = { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };
    }

    const unitScale = drawH / 1000;
    ctx.scale(unitScale, unitScale);
    ctx.translate(-375, -1000);

    if (angle.mirror) {
      ctx.translate(750, 0);
      ctx.scale(-1, 1);
    }

    const isExploding = a.explodeMix > 0.02;
    const useLayeredNormal = !isRain && angle.normalKey === "normal_front" && (isExploding || !this.layers.torso || !this.layers.legs || !this.layers.head || !this.layers.bow || !this.layers.bamboo);

    if (isRain) {
      // Legs & Torso body layer
      if (this.layers.torso || this.layers.legs) {
        const exB = this._getExplodeOffset("torso");
        const bodyImg = this.images[`${angle.normalKey}_body`] || this.images[angle.normalKey];
        if (bodyImg) {
          ctx.drawImage(bodyImg, exB.x, exB.y, 750, 1000);
          if (this.toggles.showMesh) this._drawMeshGrid(ctx, 180 + exB.x, 320 + exB.y, 390, 660, 8, 12);
        }
      }

      // Rain-catching head graft
      if (this.layers.head) {
        const exH = this._getExplodeOffset("head");
        ctx.save();
        ctx.translate(375 + exH.x + p.headX * 0.55, 315 + exH.y - p.headY * 0.45);

        const headTilt = ((p.headZ * Math.PI) / 180) * 0.55 + Math.sin(t * 1.9) * 0.014 * phys;
        const headBobY = breatheWave * -5 + a.tongueJiggle * 5;
        const snapTilt = a.snapSpring * -0.018;
        const snapScale = 1 + a.snapSpring * 0.016;

        ctx.translate(0, headBobY);
        ctx.rotate((angle.mirror ? -headTilt : headTilt) + snapTilt);
        ctx.scale(snapScale, snapScale);

        const graftImg = this.images[`${angle.rainKey}_graft`];
        if (graftImg) {
          const g = angle.graft;
          const gw = 900 * g.scale;
          const gh = 900 * g.scale;
          const gx = -gw * 0.5 + g.dx;
          const gy = (g.bottomY - 315) - gh;
          ctx.drawImage(graftImg, gx, gy, gw, gh);
          if (this.toggles.showMesh) this._drawMeshGrid(ctx, gx + 40, gy + 25, gw - 80, gh - 70, 10, 10);

          if (a.closeupMix < 0.5) {
            const localSplashX = angle.mirror ? (1 - angle.splash.x) : angle.splash.x;
            this.lastSplashScreen = this._transformPoint(ctx, gx + localSplashX * gw, gy + angle.splash.y * gh);
          }
        }
        ctx.restore();
      }
    } else if (useLayeredNormal) {
      // Exploded or selectively-hidden layered mode on normal_front!
      if (this.layers.legs && this.images.layer_legs) {
        const ex = this._getExplodeOffset("legs");
        ctx.drawImage(this.images.layer_legs, ex.x, ex.y, 750, 1000);
        if (this.toggles.showMesh) this._drawMeshGrid(ctx, 240 + ex.x, 780 + ex.y, 270, 210, 6, 5);
      }
      if (this.layers.torso && this.images.layer_torso) {
        const ex = this._getExplodeOffset("torso");
        ctx.drawImage(this.images.layer_torso, ex.x, ex.y, 750, 1000);
        if (this.toggles.showMesh) this._drawMeshGrid(ctx, 160 + ex.x, 320 + ex.y, 430, 460, 8, 9);
      }
      if (this.layers.head) {
        const ex = this._getExplodeOffset("head");
        const bareHead = this.images.normal_front_head_bare || this.images.normal_front_head;
        ctx.save();
        ctx.translate(375 + ex.x + p.headX * 0.7, 315 + ex.y - p.headY * 0.9);
        ctx.rotate(((p.headZ * Math.PI) / 180) * 0.85);
        if (bareHead) ctx.drawImage(bareHead, -375, -315, 750, 1000);
        if (this.toggles.showMesh) this._drawMeshGrid(ctx, -200, -300, 400, 310, 9, 8);
        this._drawFaceOverlays(ctx, t);
        if (this.layers.bamboo && this.images.layer_bamboo) {
          const exB = this._getExplodeOffset("bamboo");
          ctx.drawImage(this.images.layer_bamboo, -375 + exB.x, -315 + exB.y, 750, 1000);
        }
        if (this.layers.bow && this.images.layer_bow) {
          const exW = this._getExplodeOffset("bow");
          ctx.drawImage(this.images.layer_bow, -375 + exW.x, -315 + exW.y, 750, 1000);
        }
        ctx.restore();
      }
    } else {
      // Intact full-body normal render WITH real visible nod (headY) & tilt (headZ)!
      const fullImg = this.images[angle.normalKey];
      const nodOffsetY = -p.headY * 1.15;
      const tiltRad = ((p.headZ * Math.PI) / 180) * 0.72;
      const nodScaleY = 1 + (p.headY / 30) * 0.032;

      ctx.save();
      ctx.translate(375, 520);
      ctx.rotate(tiltRad);
      ctx.translate(0, nodOffsetY);
      ctx.scale(1, nodScaleY);
      ctx.translate(-375, -520);

      if (fullImg) {
        ctx.drawImage(fullImg, 0, 0, 750, 1000);
        if (this.toggles.showMesh) this._drawMeshGrid(ctx, 145, 25, 460, 960, 10, 18);
      }

      if (angle.normalKey === "normal_front") {
        ctx.save();
        ctx.translate(375, 315);
        this._drawFaceOverlays(ctx, t);

        if (this.layers.bow && this.images.layer_bow && phys > 0.05) {
          ctx.save();
          const bowPivotX = 460 - 375;
          const bowPivotY = 95 - 315;
          ctx.translate(bowPivotX, bowPivotY);
          ctx.rotate(Math.sin(t * 3.1) * 0.05 * phys * (0.4 + p.wind));
          ctx.drawImage(this.images.layer_bow, -460, -95, 750, 1000);
          ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _drawFaceOverlays(ctx, t) {
    const p = this.params;
    const a = this.anim;
    // Eye centers in head-pivot space (origin = 375, 315)
    // Measured exact centers on 750x1000: Left=(312, 222), Right=(422, 221)
    const eyes = [
      { cx: 312 - 375, cy: 222 - 315, open: p.eyeL },
      { cx: 422 - 375, cy: 221 - 315, open: p.eyeR },
    ];

    // 1. Rosy cheek blush layer (driven by p.blush slider!)
    if (this.layers.blush && p.blush > 0.02) {
      const ex = this._getExplodeOffset("blush");
      ctx.save();
      ctx.translate(ex.x * 0.4, ex.y * 0.4);
      const cheeks = [
        { cx: 282 - 375, cy: 256 - 315 },
        { cx: 452 - 375, cy: 256 - 315 },
      ];
      for (const ch of cheeks) {
        const g = ctx.createRadialGradient(ch.cx, ch.cy, 2, ch.cx, ch.cy, 28);
        g.addColorStop(0, `rgba(244, 114, 146, ${p.blush * 0.52})`);
        g.addColorStop(1, "rgba(244, 114, 146, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(ch.cx, ch.cy, 28, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Eye gaze highlight & independent left/right eyelid blinking
    if (this.layers.eyes) {
      const autoClose = a.blinkProgress > 0 ? (a.blinkProgress <= 1 ? a.blinkProgress : 2 - a.blinkProgress) : 0;
      const rx = 31;
      const ry = 27;

      for (const e of eyes) {
        const closed = Math.min(1, Math.max(autoClose, 1 - e.open));

        // Subtle live eye sparkle shifting with gazeX / gazeY
        if (closed < 0.65) {
          ctx.save();
          const gx = e.cx + p.gazeX * 7;
          const gy = e.cy - p.gazeY * 6;
          ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
          ctx.beginPath();
          ctx.arc(gx - 6, gy - 7, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (closed > 0.02) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(e.cx, e.cy, rx + 2, ry + 3, 0, 0, Math.PI * 2);
          ctx.clip();

          const lidH = ry * 2.2 * closed;
          ctx.fillStyle = "#f4d7c8";
          ctx.fillRect(e.cx - rx - 4, e.cy - ry - 4, (rx + 4) * 2, lidH);

          if (closed > 0.12) {
            ctx.strokeStyle = "#3a2420";
            ctx.lineWidth = 4.4;
            ctx.lineCap = "round";
            ctx.beginPath();
            const lashY = e.cy - ry - 2 + lidH;
            // Happy smile arc when closed in happy/shy expression!
            const curve = (this.state.expr === "happy" || this.state.expr === "shy") ? -10 * closed : 5 * closed;
            ctx.moveTo(e.cx - rx * 0.88, lashY - 2);
            ctx.quadraticCurveTo(e.cx, lashY + curve, e.cx + rx * 0.88, lashY - 2);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }
  }

  _drawCloseupRain(ctx, w, h, t, opacity) {
    if (!this.layers.head) return;
    const a = this.anim;
    const p = this.params;
    const angle = ANGLES[this.state.angleIdx];
    const img = this.images[angle.rainKey];
    if (!img) return;

    const phys = this.toggles.physics ? p.physics : 0;
    const size = Math.min(w * 0.86, h * 0.86);
    const scaleIn = 0.86 + 0.14 * opacity + a.snapSpring * 0.014;
    const drawSize = size * scaleIn;

    const breatheY = this.toggles.autoBreathe ? Math.sin(t * 2.6) * 5 * p.breathe : 0;
    const parallaxX = p.headX * 0.8;
    const parallaxY = -p.headY * 0.6;
    const tilt = ((p.headZ * Math.PI) / 180) * 0.35 + Math.sin(t * 1.8) * 0.008 * phys;

    const cx = w * 0.5 + parallaxX;
    const bottomY = h + 18 + breatheY + a.tongueJiggle * 4 + parallaxY;

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(cx, bottomY);
    ctx.rotate(tilt);

    const tl = this._transformPoint(ctx, -drawSize * 0.45, -drawSize);
    const br = this._transformPoint(ctx, drawSize * 0.45, 0);
    this.charRect = { x: tl.x, y: tl.y, w: br.x - tl.x, h: br.y - tl.y };

    if (angle.mirror) ctx.scale(-1, 1);

    ctx.drawImage(img, -drawSize * 0.5, -drawSize, drawSize, drawSize);
    if (this.toggles.showMesh) {
      this._drawMeshGrid(ctx, -drawSize * 0.44, -drawSize * 0.94, drawSize * 0.88, drawSize * 0.92, 12, 12);
    }

    if (opacity >= 0.5) {
      const localSplashX = angle.mirror ? (1 - angle.splash.x) : angle.splash.x;
      this.lastSplashScreen = this._transformPoint(
        ctx,
        -drawSize * 0.5 + localSplashX * drawSize,
        -drawSize + angle.splash.y * drawSize
      );
    }

    ctx.restore();
  }

  _drawMeshGrid(ctx, x, y, w, h, cols, rows) {
    // Crisp Live2D-style triangulated wireframe overlay
    ctx.save();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.34)";
    ctx.lineWidth = 1.1;
    const dx = w / cols;
    const dy = h / rows;

    ctx.beginPath();
    for (let i = 0; i <= cols; i++) {
      const px = x + i * dx;
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
    }
    for (let j = 0; j <= rows; j++) {
      const py = y + j * dy;
      ctx.moveTo(x, py);
      ctx.lineTo(x + w, py);
    }
    // Diagonals for authentic triangular Live2D mesh look
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        ctx.moveTo(x + i * dx, y + j * dy);
        ctx.lineTo(x + (i + 1) * dx, y + (j + 1) * dy);
      }
    }
    ctx.stroke();

    // Mesh vertices
    ctx.fillStyle = "rgba(253, 224, 71, 0.65)";
    for (let i = 0; i <= cols; i += 2) {
      for (let j = 0; j <= rows; j += 2) {
        ctx.fillRect(x + i * dx - 1.5, y + j * dy - 1.5, 3, 3);
      }
    }
    ctx.restore();
  }

  _transformPoint(ctx, x, y) {
    const m = ctx.getTransform();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return {
      x: (m.a * x + m.c * y + m.e) / dpr,
      y: (m.b * x + m.d * y + m.f) / dpr,
    };
  }

  _drawAmbientRain(ctx, w, h, rainMix, minDepth, maxDepth) {
    ctx.save();
    ctx.lineCap = "round";
    for (const d of this.bgRain) {
      if (d.depth < minDepth || d.depth >= maxDepth) continue;
      const alpha = Math.min(0.65, rainMix * (0.14 + d.depth * 0.28));
      ctx.strokeStyle = `rgba(218, 240, 255, ${alpha})`;
      ctx.lineWidth = 0.8 + d.depth * 1.15;
      const x = d.x * w;
      const y = d.y * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - d.len * (0.06 + this.params.wind * 0.14), y + d.len);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawTongueStreamAndSplashes(ctx, rainMix) {
    const sx = this.lastSplashScreen.x;
    const sy = this.lastSplashScreen.y;
    if (!sx || !sy) return;

    ctx.save();
    ctx.globalAlpha = rainMix;

    if (this.layers.rainStream) {
      const threadGrad = ctx.createLinearGradient(sx, 0, sx, sy);
      threadGrad.addColorStop(0, "rgba(220, 244, 255, 0.08)");
      threadGrad.addColorStop(0.6, "rgba(235, 250, 255, 0.34)");
      threadGrad.addColorStop(1, "rgba(255, 255, 255, 0.55)");
      ctx.strokeStyle = threadGrad;
      ctx.lineWidth = this.state.isCloseup ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, sy);
      ctx.stroke();

      for (const d of this.streamDrops) {
        if (d.y > sy) continue;
        const rx = d.size * 0.55;
        const ry = d.size * 1.35;
        const grad = ctx.createRadialGradient(sx - rx * 0.3, d.y - ry * 0.25, 0.5, sx, d.y, ry);
        grad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
        grad.addColorStop(0.55, "rgba(195, 232, 255, 0.72)");
        grad.addColorStop(1, "rgba(120, 175, 215, 0.35)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(sx, d.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (this.layers.tongueSplash) {
      for (const sp of this.splashes) {
        const ratio = Math.max(0, sp.life / sp.maxLife);
        ctx.fillStyle = `rgba(240, 252, 255, ${ratio * 0.92})`;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.r * (0.5 + 0.5 * ratio), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }
}

window.addEventListener("DOMContentLoaded", () => {
  window.nezukoApp = new NezukoRigViewer();
});
