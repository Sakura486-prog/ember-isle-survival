// Ember Isle — The Last Signal
// Renderer: every pixel is drawn with canvas primitives — no images,
// no fonts, no network. Reads the shared globals World, Player, Enemy,
// Survival and Game (written by the gameplay modules) and draws the
// island, the actors, the night and the HUD. Plain classic script.
'use strict';

// Deterministic 0..1 hash from an integer — stable visual variety
// (rock shapes, canopy offsets) without Math.random at draw time.
function hash(n) {
  const h = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const Render = {
  fx: [], // floating texts: {x, y, text, color, t, life}
  _t: 0, // accumulated animation time (seconds)
  _last: 0, // last performance.now() seen by draw()
  _terrain: null, // offscreen canvas: sea + beach + grass
  _night: null, // offscreen canvas: night darkness with light holes

  addFx(x, y, text, color) {
    this.fx.push({ x, y, text, color: color || '#ffffff', t: 0, life: 1.1 });
    if (this.fx.length > 24) this.fx.shift();
  },

  draw(ctx) {
    const now = performance.now();
    const dt = this._last ? Math.min(0.05, (now - this._last) / 1000) : 0.016;
    this._last = now;
    this._t += dt;

    const W = CFG.W;
    const H = CFG.H;
    const state = typeof Game !== 'undefined' ? Game.state : 'title';
    const night =
      typeof Survival !== 'undefined' && Survival.phase === 'night';

    if (!this._terrain) this._terrain = this._buildTerrain();
    ctx.drawImage(this._terrain, 0, 0);

    this._drawRipples(ctx);
    this._drawNodes(ctx);
    this._drawBuildings(ctx);
    this._drawWolves(ctx);
    this._drawPlayer(ctx);
    this._drawFx(ctx, dt);
    this._drawGatherRing(ctx);
    if (night) this._drawNight(ctx);

    this._drawHud(ctx);
    if (typeof Game !== 'undefined') {
      if (Game.buildMenuOpen) this._drawBuildMenu(ctx);
      if (Game.placement) this._drawPlacementGhost(ctx);
      if (Game.msg && Game.msgT > 0) this._drawToast(ctx);
    }
    this._drawStateOverlay(ctx, state);
  },

  // ---- static terrain (sea, beach ring, grass) -------------------------
  _buildTerrain() {
    const cv = document.createElement('canvas');
    cv.width = CFG.W;
    cv.height = CFG.H;
    const c = cv.getContext('2d');
    const isl = CFG.island;
    const rnd = mulberry32(20261201);

    // Sea: deep teal gradient, darker toward the bottom.
    const sea = c.createLinearGradient(0, 0, 0, CFG.H);
    sea.addColorStop(0, '#15616e');
    sea.addColorStop(0.55, '#0f4f5c');
    sea.addColorStop(1, '#0a3a45');
    c.fillStyle = sea;
    c.fillRect(0, 0, CFG.W, CFG.H);

    // Beach ring: outer ~30px of the land ellipse.
    c.fillStyle = '#d9c184';
    ellipse(c, isl.cx, isl.cy, isl.rx, isl.ry);
    c.fill();

    // Grass interior.
    c.fillStyle = '#5d9b47';
    ellipse(c, isl.cx, isl.cy, isl.rx - isl.beach, isl.ry - isl.beach);
    c.fill();

    // Varied green patches inside the grass.
    const patchColors = ['#548c41', '#67a854', '#4e8540', '#6fb25a'];
    const inGrass = (x, y) => {
      const dx = (x - isl.cx) / (isl.rx - isl.beach);
      const dy = (y - isl.cy) / (isl.ry - isl.beach);
      return dx * dx + dy * dy < 0.92;
    };
    for (let i = 0; i < 90; i++) {
      const x = isl.cx - isl.rx + rnd() * isl.rx * 2;
      const y = isl.cy - isl.ry + rnd() * isl.ry * 2;
      if (!inGrass(x, y)) continue;
      c.fillStyle = patchColors[i % patchColors.length];
      c.globalAlpha = 0.45;
      ellipse(c, x, y, 12 + rnd() * 26, 8 + rnd() * 16);
      c.fill();
    }
    // Speckles and tiny tufts for texture.
    c.globalAlpha = 1;
    for (let i = 0; i < 420; i++) {
      const x = isl.cx - isl.rx + rnd() * isl.rx * 2;
      const y = isl.cy - isl.ry + rnd() * isl.ry * 2;
      if (!inGrass(x, y)) continue;
      c.fillStyle = rnd() < 0.5 ? '#4a7d38' : '#77b863';
      c.globalAlpha = 0.5;
      c.fillRect(x, y, 2, 2);
    }
    c.globalAlpha = 1;
    c.strokeStyle = '#4a7d38';
    c.lineWidth = 1.5;
    for (let i = 0; i < 130; i++) {
      const x = isl.cx - isl.rx + rnd() * isl.rx * 2;
      const y = isl.cy - isl.ry + rnd() * isl.ry * 2;
      if (!inGrass(x, y)) continue;
      c.beginPath();
      c.moveTo(x - 3, y);
      c.lineTo(x - 4, y - 5);
      c.moveTo(x, y);
      c.lineTo(x, y - 6);
      c.moveTo(x + 3, y);
      c.lineTo(x + 4, y - 5);
      c.stroke();
    }
    // A few pale wildflowers.
    for (let i = 0; i < 26; i++) {
      const x = isl.cx - isl.rx + rnd() * isl.rx * 2;
      const y = isl.cy - isl.ry + rnd() * isl.ry * 2;
      if (!inGrass(x, y)) continue;
      c.fillStyle = rnd() < 0.5 ? '#f2e6a0' : '#f6f6f6';
      c.beginPath();
      c.arc(x, y, 2, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    return cv;
  },

  // ---- animated sea ripples (fixed spots, all in open water) ------------
  _ripples: [
    [80, 80], [300, 60], [600, 50], [900, 70], [1150, 90],
    [60, 300], [1220, 320], [90, 620], [350, 680], [700, 690],
    [1000, 670], [1200, 600], [120, 540], [1180, 180], [480, 690],
    [200, 120],
  ],

  _drawRipples(ctx) {
    ctx.save();
    ctx.strokeStyle = '#bfe6ea';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < this._ripples.length; i++) {
      const rx = this._ripples[i][0];
      const ry = this._ripples[i][1];
      const frac = (this._t * 0.25 + i * 0.37) % 1;
      ctx.globalAlpha = 0.28 * (1 - frac);
      ctx.beginPath();
      ctx.arc(rx + Math.sin(this._t * 0.7 + i) * 5, ry, 10 + frac * 16, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    }
    ctx.restore();
  },

  // ---- resource nodes ---------------------------------------------------
  _drawNodes(ctx) {
    for (const node of World.nodes) this._drawNode(ctx, node);
  },

  _drawNode(ctx, node) {
    const x = node.x;
    const y = node.y;
    const h1 = hash(node.id * 3 + 1);
    const h2 = hash(node.id * 3 + 2);

    // Soft ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ellipse(ctx, x, y + 8, 18, 6);
    ctx.fill();

    if (node.kind === 'tree') {
      if (node.amount <= 0) {
        // Stump: all the wood is gone.
        ctx.fillStyle = '#6b4423';
        ctx.fillRect(x - 6, y - 4, 12, 10);
        ctx.fillStyle = '#a97c50';
        ellipse(ctx, x, y - 4, 6, 3);
        ctx.fill();
        ctx.strokeStyle = '#7d5a35';
        ctx.lineWidth = 1;
        ellipse(ctx, x, y - 4, 3, 1.5);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#6b4423';
        ctx.fillRect(x - 3.5, y - 8, 7, 16);
        ctx.fillStyle = '#2f7a33';
        ctx.beginPath();
        ctx.arc(x - 9 - h1 * 3, y - 14, 10, 0, Math.PI * 2);
        ctx.arc(x + 9 + h2 * 3, y - 14, 10, 0, Math.PI * 2);
        ctx.arc(x, y - 24 - h1 * 4, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f9a44';
        ctx.beginPath();
        ctx.arc(x - 4, y - 26, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (node.kind === 'rock') {
      // Irregular grey boulder, shape fixed per node id.
      ctx.fillStyle = '#8d9299';
      ctx.beginPath();
      const pts = 6;
      for (let i = 0; i < pts; i++) {
        const ang = (i / pts) * Math.PI * 2 - Math.PI / 2;
        const r = 12 + hash(node.id * 7 + i) * 7;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r * 0.75;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b9bec4';
      ctx.beginPath();
      ctx.arc(x - 4, y - 5, 5, 0, Math.PI * 2);
      ctx.fill();
      if (node.amount <= 0) {
        // Mined out: smaller, flatter rubble.
        ctx.fillStyle = 'rgba(0,0,0,0.15)';
        ellipse(ctx, x, y + 2, 12, 4);
        ctx.fill();
      }
    } else if (node.kind === 'bush') {
      if (node.amount <= 0) {
        // Bare twigs, berries picked clean.
        ctx.strokeStyle = '#6b4a2a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 10, y + 4);
        ctx.lineTo(x - 4, y - 10);
        ctx.moveTo(x, y + 4);
        ctx.lineTo(x + 1, y - 12);
        ctx.moveTo(x + 10, y + 4);
        ctx.lineTo(x + 5, y - 9);
        ctx.stroke();
        ctx.fillStyle = '#4a7d38';
        ctx.beginPath();
        ctx.arc(x - 6, y - 2, 4, 0, Math.PI * 2);
        ctx.arc(x + 6, y - 2, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#3e8f3e';
        ctx.beginPath();
        ctx.arc(x - 8, y, 10, 0, Math.PI * 2);
        ctx.arc(x + 8, y, 10, 0, Math.PI * 2);
        ctx.arc(x, y - 7, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#57b357';
        ctx.beginPath();
        ctx.arc(x - 3, y - 9, 4, 0, Math.PI * 2);
        ctx.fill();
        // One red berry per remaining unit.
        const spots = [[-8, -8], [4, -12], [8, -2]];
        ctx.fillStyle = '#e5484d';
        for (let i = 0; i < node.amount && i < spots.length; i++) {
          ctx.beginPath();
          ctx.arc(x + spots[i][0], y + spots[i][1], 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Remaining-yield pips under the node.
    const colors = { tree: '#b07a3f', rock: '#9aa0a6', bush: '#e5484d' };
    for (let i = 0; i < node.max; i++) {
      const px = x + (i - (node.max - 1) / 2) * 8;
      ctx.fillStyle = i < node.amount ? colors[node.kind] : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(px, y + 17, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // ---- buildings ---------------------------------------------------------
  _drawBuildings(ctx) {
    for (const b of World.buildings) {
      if (b.type === 'bonfire') this._drawBonfire(ctx, b.x, b.y, b.fuel > 0, 1);
      else this._drawShelter(ctx, b.x, b.y, 1);
    }
  },

  _drawBonfire(ctx, x, y, lit, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ellipse(ctx, x, y + 10, 24, 7);
    ctx.fill();

    if (lit) {
      // Warm glow on the ground.
      const glow = ctx.createRadialGradient(x, y, 4, x, y, CFG.bonfireLight * 0.8);
      glow.addColorStop(0, 'rgba(255,150,50,0.28)');
      glow.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = glow;
      ellipse(ctx, x, y, CFG.bonfireLight * 0.8, CFG.bonfireLight * 0.8);
      ctx.fill();
    }

    // Stone ring.
    ctx.fillStyle = '#8d9299';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * 16, y + Math.sin(ang) * 10, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs.
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 4);
    ctx.lineTo(x + 9, y - 4);
    ctx.moveTo(x + 9, y + 4);
    ctx.lineTo(x - 9, y - 4);
    ctx.stroke();

    if (lit) {
      // Flickering flame: two layered teardrops.
      const fl = 1 + Math.sin(this._t * 11 + x * 0.1) * 0.12 + Math.sin(this._t * 23) * 0.08;
      const fh = 20 * fl;
      ctx.fillStyle = '#f5761f';
      ctx.beginPath();
      ctx.moveTo(x, y - 6 - fh);
      ctx.quadraticCurveTo(x + 9, y - 8, x + 5, y + 2);
      ctx.quadraticCurveTo(x, y + 6, x - 5, y + 2);
      ctx.quadraticCurveTo(x - 9, y - 8, x, y - 6 - fh);
      ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(x, y - 4 - fh * 0.55);
      ctx.quadraticCurveTo(x + 5, y - 6, x + 3, y + 2);
      ctx.quadraticCurveTo(x, y + 4, x - 3, y + 2);
      ctx.quadraticCurveTo(x - 5, y - 6, x, y - 4 - fh * 0.55);
      ctx.fill();
    }
    ctx.restore();
  },

  _drawShelter(ctx, x, y, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ellipse(ctx, x, y + 10, 26, 7);
    ctx.fill();
    // A-frame: thatch-coloured back triangle, wooden front beams.
    ctx.fillStyle = '#9c6b3f';
    ctx.beginPath();
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x - 22, y + 8);
    ctx.lineTo(x + 22, y + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x - 22, y + 8);
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x + 22, y + 8);
    ctx.stroke();
    // Dark entrance.
    ctx.fillStyle = '#2b1d12';
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x - 9, y + 8);
    ctx.lineTo(x + 9, y + 8);
    ctx.closePath();
    ctx.fill();
    // Crossbar.
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 15, y - 8);
    ctx.lineTo(x + 15, y - 8);
    ctx.stroke();
    ctx.restore();
  },

  // ---- wolves -------------------------------------------------------------
  _drawWolves(ctx) {
    if (typeof Enemy === 'undefined') return;
    Enemy.wolves.forEach((w, i) => this._drawWolf(ctx, w, i));
  },

  _drawWolf(ctx, w, i) {
    const x = w.x;
    const y = w.y;
    let dir = 1;
    if (typeof Player !== 'undefined' && w.state === 'hunt') {
      dir = Player.x >= x ? 1 : -1;
    } else {
      dir = Math.sin(this._t * 0.3 + w.y * 0.05 + i * 2.1) >= 0 ? 1 : -1;
    }
    const hunting = w.state === 'hunt';
    // Drawn 1.5x life size, in a lighter grey with a pale rim, so the
    // silhouette still reads at a glance on dark night grass under the
    // night tint. Bite range and movement are unchanged.
    const body = hunting ? '#8b98a8' : '#a7b1bd';
    const dark = hunting ? '#5b6675' : '#707c8a';
    const rim = '#e6ebf2';

    // Ground shadow, unscaled.
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ellipse(ctx, x, y + 12, 26, 7);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.5, 1.5);

    // Tail (tucked when repelled).
    ctx.strokeStyle = dark;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-dir * 15, -2);
    if (w.state === 'repel') ctx.lineTo(-dir * 22, 5);
    else ctx.lineTo(-dir * 23, -7);
    ctx.stroke();

    // Body and head, rimmed so the outline holds at night.
    ctx.fillStyle = body;
    ellipse(ctx, 0, 0, 16, 9);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.6;
    ellipse(ctx, 0, 0, 16, 9);
    ctx.stroke();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(dir * 13, -5, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.beginPath();
    ctx.arc(dir * 13, -5, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    // Ears.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(dir * 9, -10);
    ctx.lineTo(dir * 11, -17);
    ctx.lineTo(dir * 14, -10);
    ctx.closePath();
    ctx.moveTo(dir * 15, -10);
    ctx.lineTo(dir * 18, -16);
    ctx.lineTo(dir * 19, -9);
    ctx.closePath();
    ctx.fill();
    // Snout.
    ctx.fillStyle = dark;
    ellipse(ctx, dir * 19, -3, 4, 3);
    ctx.fill();
    // Legs.
    ctx.strokeStyle = dark;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, 5);
    ctx.lineTo(-9, 11);
    ctx.moveTo(-2, 6);
    ctx.lineTo(-2, 11);
    ctx.moveTo(5, 6);
    ctx.lineTo(5, 11);
    ctx.moveTo(11, 5);
    ctx.lineTo(11, 11);
    ctx.stroke();
    // Eyes: red while hunting.
    ctx.fillStyle = hunting ? '#ff4444' : '#ffd23f';
    ctx.beginPath();
    ctx.arc(dir * 15, -7, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    if (hunting) {
      ctx.fillStyle = '#ff4444';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 36);
    }
  },

  // ---- player --------------------------------------------------------------
  _drawPlayer(ctx) {
    if (typeof Player === 'undefined') return;
    const P = Player;
    const x = P.x;
    const y = P.y;
    const dir = P.facing === 'left' || P.facing === -1 ? -1 : 1;
    const step = P.moving ? Math.sin(this._t * 12) * 3 : 0;

    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ellipse(ctx, x, y + 13, 14, 5);
    ctx.fill();

    // Backpack, on the side away from the facing direction.
    ctx.fillStyle = '#8a5a2e';
    roundRect(ctx, x - dir * 12 - 5, y - 8, 10, 15, 3);
    ctx.fill();
    ctx.fillStyle = '#6e4520';
    ctx.fillRect(x - dir * 12 - 5, y - 3, 10, 3);

    // Legs.
    ctx.fillStyle = '#3a3f4a';
    ctx.fillRect(x - 7, y + 4 + Math.max(0, step), 5, 9 - Math.max(0, step));
    ctx.fillRect(x + 2, y + 4 + Math.max(0, -step), 5, 9 - Math.max(0, -step));

    // Body: teal jacket.
    ctx.fillStyle = '#2e7f86';
    roundRect(ctx, x - 9, y - 14, 18, 20, 6);
    ctx.fill();
    ctx.fillStyle = '#25666c';
    ctx.fillRect(x - 9, y + 2, 18, 4);

    // Head, hair and eye.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x + dir * 2, y - 21, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3220';
    ctx.beginPath();
    ctx.arc(x + dir * 2, y - 23, 9, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(x + dir * 6, y - 21, 1.6, 0, Math.PI * 2);
    ctx.fill();
  },

  // ---- floating fx texts ----------------------------------------------------
  _drawFx(ctx, dt) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px system-ui, sans-serif';
    this.fx = this.fx.filter((f) => {
      f.t += dt;
      return f.t < f.life;
    });
    for (const f of this.fx) {
      const a = 1 - f.t / f.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.t * 34);
    }
    ctx.globalAlpha = 1;
  },

  // ---- gather progress ring ---------------------------------------------------
  _drawGatherRing(ctx) {
    if (typeof Player === 'undefined') return;
    const target = Player.gatherTarget;
    if (!target || !Player.gatherT) return;
    const frac = clamp(Player.gatherT / CFG.gatherTime, 0, 1);
    const cx = target.x;
    const cy = target.y - 12;
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd23f';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  },

  // ---- night overlay -----------------------------------------------------------
  _drawNight(ctx) {
    if (!this._night) {
      this._night = document.createElement('canvas');
      this._night.width = CFG.W;
      this._night.height = CFG.H;
    }
    const c = this._night.getContext('2d');
    c.clearRect(0, 0, CFG.W, CFG.H);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(7,11,38,0.58)';
    c.fillRect(0, 0, CFG.W, CFG.H);
    // Punch a light hole around every lit bonfire.
    c.globalCompositeOperation = 'destination-out';
    for (const b of World.buildings) {
      if (b.type !== 'bonfire' || !(b.fuel > 0)) continue;
      const g = c.createRadialGradient(b.x, b.y, 10, b.x, b.y, CFG.bonfireLight);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath();
      c.arc(b.x, b.y, CFG.bonfireLight, 0, Math.PI * 2);
      c.fill();
    }
    c.globalCompositeOperation = 'source-over';
    ctx.drawImage(this._night, 0, 0);
  },

  // ---- HUD ----------------------------------------------------------------------
  _bar(ctx, x, y, w, h, frac, fill, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x, y, w, h, 4);
    ctx.fill();
    ctx.fillStyle = fill;
    if (frac > 0) {
      roundRect(ctx, x + 1.5, y + 1.5, (w - 3) * clamp(frac, 0, 1), h - 3, 3);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x - 34, y + h - 2);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), x + w - 5, y + h - 2);
    ctx.textAlign = 'left';
  },

  _objectiveText() {
    const hasBonfire = World.buildings.some((b) => b.type === 'bonfire');
    if (!hasBonfire) return 'Objective: gather wood & stone — build a Signal Bonfire (build menu)';
    const day = typeof Survival !== 'undefined' ? Survival.day : 1;
    if (day <= 3) return 'Objective: keep the beacon burning — survive night ' + day + ' of 3';
    return 'Objective: hold out until rescue!';
  },

  _drawHud(ctx) {
    if (typeof Player === 'undefined' || typeof Survival === 'undefined') return;
    const W = CFG.W;
    const H = CFG.H;

    // Top bar.
    ctx.fillStyle = 'rgba(8,14,22,0.55)';
    ctx.fillRect(0, 0, W, 56);
    this._bar(ctx, 52, 12, 190, 14, Player.hp / CFG.healthMax, '#e5484d', 'HP', Math.ceil(Player.hp));
    this._bar(ctx, 52, 34, 190, 14, Player.hunger / CFG.hungerMax, '#f5a623', 'FOOD', Math.ceil(Player.hunger));

    // Day counter + phase clock dial.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Day ' + Survival.day, W - 100, 24);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = Survival.phase === 'night' ? '#aebfff' : '#ffd23f';
    ctx.fillText(Survival.phase === 'night' ? 'Night' : 'Daytime', W - 100, 43);
    ctx.textAlign = 'left';

    const cx = W - 64;
    const cy = 28;
    const phaseLen = Survival.phase === 'night' ? CFG.nightLen : CFG.dayLen;
    const frac = clamp(Survival.timeInPhase / phaseLen, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = Survival.phase === 'night' ? '#aebfff' : '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 15, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
    if (Survival.phase === 'night') {
      ctx.fillStyle = '#dfe6ff';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(cx + 3, cy - 2, 6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
        ctx.lineTo(cx + Math.cos(a) * 13, cy + Math.sin(a) * 13);
        ctx.stroke();
      }
    }

    // Objective line, pill under the top bar.
    const obj = this._objectiveText();
    ctx.font = '14px system-ui, sans-serif';
    const ow = ctx.measureText(obj).width + 24;
    ctx.fillStyle = 'rgba(8,14,22,0.5)';
    roundRect(ctx, (W - ow) / 2, 64, ow, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(obj, W / 2, 81);
    ctx.textAlign = 'left';

    // Hotbar: 4 slots, bottom centre.
    const slot = 58;
    const gap = 10;
    const total = slot * 4 + gap * 3;
    const hx = (W - total) / 2;
    const hy = H - 76;
    const counts = [Player.wood, Player.stone, Player.berries, null];
    const names = ['Wood', 'Stone', 'Berry', '—'];
    for (let i = 0; i < 4; i++) {
      const sx = hx + i * (slot + gap);
      const sel = Player.selected === i;
      ctx.fillStyle = sel ? 'rgba(255,210,63,0.25)' : 'rgba(8,14,22,0.6)';
      roundRect(ctx, sx, hy, slot, slot, 8);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffd23f' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = sel ? 3 : 1.5;
      roundRect(ctx, sx, hy, slot, slot, 8);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(String(i + 1), sx + 6, hy + 14);
      this._drawHotbarIcon(ctx, CFG.hotbar[i], sx + slot / 2, hy + 26);
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(names[i], sx + slot / 2, hy + 48);
      ctx.textAlign = 'left';
      if (counts[i] !== null && counts[i] !== undefined) {
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(String(counts[i]), sx + slot - 6, hy + 15);
        ctx.textAlign = 'left';
      }
    }

    // Controls hint line.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / Arrows — move · Click — gather · E — eat berry · B — build · F — feed fire · 1–4 — hotbar · Esc — pause', W / 2, H - 6);
    ctx.textAlign = 'left';
  },

  _drawHotbarIcon(ctx, kind, x, y) {
    if (kind === 'wood') {
      ctx.fillStyle = '#8a5a2e';
      roundRect(ctx, x - 11, y - 5, 22, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#c9a06a';
      ctx.beginPath();
      ctx.arc(x + 11, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a5a2e';
      ctx.beginPath();
      ctx.arc(x + 11, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'stone') {
      ctx.fillStyle = '#8d9299';
      ctx.beginPath();
      ctx.moveTo(x - 9, y + 5);
      ctx.lineTo(x - 6, y - 6);
      ctx.lineTo(x + 4, y - 8);
      ctx.lineTo(x + 10, y + 2);
      ctx.lineTo(x + 5, y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c6cacf';
      ctx.beginPath();
      ctx.arc(x - 2, y - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'berry') {
      ctx.fillStyle = '#3e8f3e';
      ctx.beginPath();
      ctx.arc(x - 4, y + 2, 6, 0, Math.PI * 2);
      ctx.arc(x + 5, y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e5484d';
      ctx.beginPath();
      ctx.arc(x - 5, y - 2, 3.4, 0, Math.PI * 2);
      ctx.arc(x + 4, y - 5, 3.4, 0, Math.PI * 2);
      ctx.arc(x + 7, y + 3, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // ---- toast -------------------------------------------------------------------
  _drawToast(ctx) {
    const a = clamp(Game.msgT, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = '15px system-ui, sans-serif';
    const w = ctx.measureText(Game.msg).width + 28;
    ctx.fillStyle = 'rgba(8,14,22,0.75)';
    roundRect(ctx, (CFG.W - w) / 2, 100, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(Game.msg, CFG.W / 2, 120);
    ctx.restore();
  },

  // ---- build menu ----------------------------------------------------------------
  // Card rects match Game.MENU (Worker B hit targets): cards at x=390,
  // w=500; bonfire card y=250, shelter card y=360, h=90 each.
  _drawBuildMenu(ctx) {
    const W = CFG.W;
    ctx.fillStyle = 'rgba(4,8,16,0.55)';
    ctx.fillRect(0, 0, W, CFG.H);
    const px = 370;
    const pw = 540;
    const py = 200;
    const ph = 290;
    ctx.fillStyle = '#16222e';
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, px, py, pw, ph, 14);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Build', W / 2, py + 38);

    const cards = [
      { type: 'bonfire', name: 'Signal Bonfire', desc: 'Light the beacon. Scares off wolves at night.', cost: CFG.costs.BONFIRE, y: 250 },
      { type: 'shelter', name: 'Lean-to Shelter', desc: 'Rest here. Hunger drains slower at night.', cost: CFG.costs.SHELTER, y: 360 },
    ];
    for (const card of cards) {
      const cx = 390;
      const cw = 500;
      const ch = 90;
      const cy = card.y;
      const afford =
        Player.wood >= card.cost.wood && Player.stone >= card.cost.stone;
      ctx.fillStyle = afford ? '#1f303f' : '#1a242e';
      roundRect(ctx, cx, cy, cw, ch, 10);
      ctx.fill();
      ctx.strokeStyle = afford ? '#ffd23f' : 'rgba(255,255,255,0.15)';
      ctx.lineWidth = afford ? 2 : 1;
      roundRect(ctx, cx, cy, cw, ch, 10);
      ctx.stroke();
      ctx.globalAlpha = afford ? 1 : 0.45;
      if (card.type === 'bonfire') this._drawBonfire(ctx, cx + 48, cy + 54, true, 1);
      else this._drawShelter(ctx, cx + 48, cy + 54, 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(card.name, cx + 96, cy + 32);
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillStyle = '#c8d4dc';
      this._wrapText(ctx, card.desc, cx + 96, cy + 54, 250, 16);
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillStyle = afford ? '#ffd23f' : '#ff8080';
      ctx.textAlign = 'right';
      ctx.fillText(
        'Wood ' + Player.wood + '/' + card.cost.wood + '   Stone ' + Player.stone + '/' + card.cost.stone,
        cx + cw - 18,
        cy + 32
      );
      if (!afford) {
        ctx.fillStyle = '#ff8080';
        ctx.font = '12px system-ui, sans-serif';
        ctx.fillText('Not enough resources', cx + cw - 18, cy + 56);
      }
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Select a card to place it · Esc to close', W / 2, py + ph - 18);
    ctx.textAlign = 'left';
  },

  _wrapText(ctx, text, x, y, maxW, lh) {
    const words = text.split(' ');
    let line = '';
    let yy = y;
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, yy);
        line = word;
        yy += lh;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, yy);
  },

  // ---- placement ghost -------------------------------------------------------------
  _drawPlacementGhost(ctx) {
    if (typeof Player === 'undefined') return;
    const type = Game.placement.type;
    // The ghost follows the mouse: a click places the building exactly
    // where the ghost is shown, so the green/red validity ring must be
    // evaluated at the mouse position, not at the player.
    const x = Game.mouse.x;
    const y = Game.mouse.y;
    const ok = World.canPlace(type, x, y);
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = ok ? '#7dff8a' : '#ff8080';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (type === 'bonfire') this._drawBonfire(ctx, x, y, false, 0.55);
    else this._drawShelter(ctx, x, y, 0.55);
    ctx.fillStyle = ok ? '#7dff8a' : '#ff8080';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      ok ? 'Move to a clear spot — confirm to place · Esc to cancel' : 'Too close to something — move away',
      x,
      y - 48
    );
    ctx.restore();
  },

  // ---- state overlays ------------------------------------------------------------------
  _drawStateOverlay(ctx, state) {
    if (state === 'title') this._drawTitle(ctx);
    else if (state === 'paused') this._drawCentered(ctx, 'Paused', 'Esc to resume');
    else if (state === 'win') this._drawEnd(ctx, true);
    else if (state === 'lose') this._drawEnd(ctx, false);
  },

  _drawTitle(ctx) {
    const W = CFG.W;
    const H = CFG.H;
    ctx.fillStyle = 'rgba(4,10,20,0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText('EMBER ISLE', W / 2, 208);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('— THE LAST SIGNAL —', W / 2, 252);
    ctx.fillStyle = '#c8d4dc';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText('Survive three nights. Light the beacon.', W / 2, 296);

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 180, 322);
    ctx.lineTo(W / 2 + 180, 322);
    ctx.stroke();

    const lines = [
      'WASD / Arrows — move',
      'Click a tree, rock or bush — gather wood, stone & berries',
      'E — eat a berry (select the Berry slot with 3)',
      'B — build menu: Signal Bonfire & Lean-to Shelter',
      '1–4 — select a hotbar slot · Berries restore hunger',
      'Wolves hunt at night — a lit bonfire keeps them away',
      'Esc — pause',
    ];
    ctx.fillStyle = '#e8eef2';
    ctx.font = '16px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 356 + i * 28));

    const pulse = 0.65 + Math.sin(this._t * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Click or press Enter to start', W / 2, 566);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  },

  _drawCentered(ctx, title, sub) {
    ctx.fillStyle = 'rgba(4,10,20,0.6)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(title, CFG.W / 2, 340);
    ctx.fillStyle = '#c8d4dc';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(sub, CFG.W / 2, 382);
    ctx.textAlign = 'left';
  },

  _drawEnd(ctx, won) {
    ctx.fillStyle = won ? 'rgba(6,20,12,0.72)' : 'rgba(20,6,8,0.72)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#7dff8a' : '#ff8080';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText(won ? 'RESCUED!' : 'You did not survive...', CFG.W / 2, 290);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px system-ui, sans-serif';
    const score = Game.score || {};
    const gathered = score.gathered || 0;
    const objectives = Array.isArray(score.objectives)
      ? score.objectives.length
      : score.objectives || 0;
    ctx.fillText('Resources gathered: ' + gathered, CFG.W / 2, 344);
    ctx.fillText('Objectives completed: ' + objectives, CFG.W / 2, 378);
    if (typeof Survival !== 'undefined') {
      ctx.fillText(
        'You reached Day ' + Survival.day + (Survival.phase === 'night' ? ' (night)' : ' (day)'),
        CFG.W / 2,
        412
      );
    }
    const pulse = 0.65 + Math.sin(this._t * 3) * 0.35;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(won ? 'Press R to play again' : 'Press R to try again', CFG.W / 2, 480);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  },
};
