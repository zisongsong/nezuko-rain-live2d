// Multi-layer Bamboo Forest / Studio / Greenscreen Background Renderer

export class SceneRenderer {
  constructor() {
    this.stalks = [];
    this.leaves = [];
    this.bokeh = [];
    this._initForest();
  }

  _initForest() {
    // Layered bamboo stalks with depth (0 = far, 1 = near)
    const count = 26;
    for (let i = 0; i < count; i++) {
      const depth = (i / count);
      this.stalks.push({
        baseX: (i / count) * 1.35 - 0.17 + (Math.random() - 0.5) * 0.05,
        depth,
        width: 10 + depth * 32 + Math.random() * 8,
        tilt: (Math.random() - 0.5) * 0.07,
        swayPhase: Math.random() * Math.PI * 2,
        nodeSpacing: 72 + depth * 95 + Math.random() * 25,
        hueShift: (Math.random() - 0.5) * 14,
      });
    }

    // Soft floating bamboo leaves
    for (let i = 0; i < 18; i++) {
      this.leaves.push({
        x: Math.random(),
        y: Math.random(),
        size: 8 + Math.random() * 14,
        speedX: 0.012 + Math.random() * 0.025,
        speedY: 0.015 + Math.random() * 0.025,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.4,
        alpha: 0.25 + Math.random() * 0.35,
      });
    }

    // Dappled bokeh circles matching 接雨00-竹林原图.png atmospheric depth
    for (let i = 0; i < 24; i++) {
      this.bokeh.push({
        x: Math.random(),
        y: Math.random() * 0.72,
        r: 22 + Math.random() * 75,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.05 + Math.random() * 0.1,
      });
    }
  }

  draw(ctx, w, h, time, { bgMode, rainMix, scrollX, mouseX, mouseY, closeupMix }) {
    if (bgMode === "green") {
      ctx.fillStyle = "#00b140";
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (bgMode === "dark") {
      this._drawDarkStudio(ctx, w, h, rainMix);
      return;
    }

    if (bgMode === "studio") {
      this._drawStudio(ctx, w, h, rainMix, closeupMix);
      return;
    }

    this._drawBamboo(ctx, w, h, time, rainMix, scrollX, mouseX, mouseY, closeupMix);
  }

  _drawDarkStudio(ctx, w, h, rainMix) {
    // Sleek dark Live2D Rig Viewer background matching professional studio viewer
    const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    g.addColorStop(0, lerpRGB([30, 34, 48], [22, 30, 44], rainMix));
    g.addColorStop(0.65, "#141722");
    g.addColorStop(1, "#0b0d14");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle studio floor grid/vignette
    const floorGrad = ctx.createLinearGradient(0, h * 0.78, 0, h);
    floorGrad.addColorStop(0, "rgba(0,0,0,0)");
    floorGrad.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h * 0.78, w, h * 0.22);
  }

  _drawStudio(ctx, w, h, rainMix, closeupMix) {
    // Clean gallery figurine backdrop (subtle cool shift when raining)
    const topL = lerp(242, 214, rainMix);
    const botL = lerp(224, 194, rainMix);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `rgb(${topL - 3}, ${topL}, ${topL + 4})`);
    g.addColorStop(1, `rgb(${botL - 6}, ${botL - 2}, ${botL + 5})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft studio radial spotlight
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.42, Math.max(w, h) * 0.58);
    rad.addColorStop(0, "rgba(255, 255, 255, 0.55)");
    rad.addColorStop(1, "rgba(180, 192, 200, 0)");
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Subtle floor horizon line when in full-body mode
    if (closeupMix < 0.95) {
      ctx.save();
      ctx.globalAlpha = 1 - closeupMix;
      const floorY = h * 0.87;
      const fg = ctx.createLinearGradient(0, floorY - 12, 0, h);
      fg.addColorStop(0, "rgba(0,0,0,0)");
      fg.addColorStop(0.25, "rgba(0,0,0,0.045)");
      fg.addColorStop(1, "rgba(0,0,0,0.09)");
      ctx.fillStyle = fg;
      ctx.fillRect(0, floorY - 12, w, h - floorY + 12);
      ctx.restore();
    }
  }

  _drawBamboo(ctx, w, h, time, rainMix, scrollX, mouseX, mouseY, closeupMix) {
    // Sky / forest mist gradient transitioning from sunny jade to moody rainy bamboo forest
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, lerpRGB([194, 216, 198], [78, 102, 92], rainMix));
    sky.addColorStop(0.45, lerpRGB([116, 152, 118], [46, 68, 56], rainMix));
    sky.addColorStop(1, lerpRGB([56, 84, 58], [24, 38, 30], rainMix));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft bokeh light spots in upper canopy
    ctx.save();
    for (const b of this.bokeh) {
      const bx = ((b.x + scrollX * 0.04) % 1.2 + 1.2) % 1.2 - 0.1;
      const pulse = 0.85 + 0.15 * Math.sin(time * 0.7 + b.phase);
      const px = bx * w - mouseX * 18;
      const py = b.y * h - mouseY * 12;
      const r = b.r * (1 + closeupMix * 0.35);
      const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
      const alpha = b.alpha * pulse * lerp(1.1, 0.55, rainMix);
      grad.addColorStop(0, `rgba(225, 245, 222, ${alpha})`);
      grad.addColorStop(1, "rgba(225, 245, 222, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Draw bamboo stalks from far to near
    const zoomScale = 1 + closeupMix * 0.25;
    for (const s of this.stalks) {
      const parallax = 0.08 + s.depth * 0.42;
      const wrapped = ((s.baseX + scrollX * parallax) % 1.35 + 1.35) % 1.35 - 0.175;
      const x = w * 0.5 + (wrapped - 0.5) * w * zoomScale - mouseX * (10 + s.depth * 34);
      const sw = s.width * zoomScale * (w < 600 ? 0.75 : 1.0);
      const sway = Math.sin(time * (0.9 + rainMix * 0.9) + s.swayPhase) * (4 + s.depth * 10);

      // Color based on depth & rain mood
      const baseLight = lerp(42, 20, s.depth);
      const rainDark = lerp(0, -10, rainMix);
      const hue = 118 + s.hueShift + rainMix * 8;
      const sat = lerp(24, 34, s.depth) - rainMix * 6;
      const lit = Math.max(10, baseLight + rainDark);
      const alpha = lerp(0.28, 0.82, s.depth) * (s.depth > 0.82 ? 0.52 : 1.0);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, h + 30);
      ctx.rotate(s.tilt + sway * 0.0018);

      // Stalk body with subtle cylindrical shading
      const grad = ctx.createLinearGradient(-sw * 0.5, 0, sw * 0.5, 0);
      grad.addColorStop(0, `hsl(${hue}, ${sat}%, ${lit - 6}%)`);
      grad.addColorStop(0.35, `hsl(${hue}, ${sat + 4}%, ${lit + 9}%)`);
      grad.addColorStop(1, `hsl(${hue}, ${sat}%, ${lit - 8}%)`);
      ctx.fillStyle = grad;
      ctx.fillRect(-sw * 0.5, -h - 80, sw, h + 100);

      // Bamboo segment nodes
      ctx.fillStyle = `hsla(${hue + 6}, ${sat}%, ${lit + 16}%, 0.45)`;
      for (let ny = -s.nodeSpacing * 0.5; ny > -h - 40; ny -= s.nodeSpacing) {
        ctx.fillRect(-sw * 0.55, ny, sw * 1.1, Math.max(2, sw * 0.1));
      }
      ctx.restore();
    }

    // Soft mist layer near ground (hides feet horizon naturally)
    const mist = ctx.createLinearGradient(0, h * 0.62, 0, h);
    mist.addColorStop(0, "rgba(25, 42, 34, 0)");
    mist.addColorStop(0.7, `rgba(${lerp(64, 24, rainMix)}, ${lerp(94, 38, rainMix)}, ${lerp(68, 32, rainMix)}, 0.45)`);
    mist.addColorStop(1, `rgba(${lerp(42, 16, rainMix)}, ${lerp(64, 26, rainMix)}, ${lerp(44, 22, rainMix)}, 0.88)`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);

    // Drifting bamboo leaves
    ctx.save();
    for (const lf of this.leaves) {
      const lx = ((lf.x + time * lf.speedX * (1 + rainMix * 1.5) + scrollX * 0.35) % 1.2 + 1.2) % 1.2 - 0.1;
      const ly = ((lf.y + time * lf.speedY * (1 + rainMix * 1.6)) % 1.2 + 1.2) % 1.2 - 0.1;
      ctx.save();
      ctx.translate(lx * w, ly * h);
      ctx.rotate(lf.angle + Math.sin(time + lf.spin) * 0.7);
      ctx.fillStyle = `rgba(92, 146, 94, ${lf.alpha * lerp(0.95, 0.65, rainMix)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, lf.size, lf.size * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Subtle warm sunbeams when NOT raining
    if (rainMix < 0.9) {
      ctx.save();
      ctx.globalAlpha = (1 - rainMix) * 0.13;
      const beam = ctx.createLinearGradient(w * 0.18, 0, w * 0.55, h * 0.85);
      beam.addColorStop(0, "rgba(255, 252, 224, 0.9)");
      beam.addColorStop(1, "rgba(255, 252, 224, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, 0);
      ctx.lineTo(w * 0.42, 0);
      ctx.lineTo(w * 0.72, h);
      ctx.lineTo(w * 0.34, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRGB(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return `rgb(${r}, ${g}, ${b})`;
}
