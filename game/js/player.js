// player.js — Ember Isle: player movement, gathering, eating, resources.
// Loads after data.js / world.js. Plain globals, no modules, no network.
'use strict';

const Player = {
  x: 640,
  y: 480,
  hp: 100,
  hunger: 100,
  wood: 0,
  stone: 0,
  berries: 0,
  selected: 0,
  facing: 1,
  moving: false,
  gatherTarget: null,
  gatherT: 0,
  gatherCd: 0,

  reset: function () {
    this.x = 640;
    this.y = 480;
    this.hp = CFG.healthMax;
    this.hunger = CFG.hungerMax;
    this.wood = 0;
    this.stone = 0;
    this.berries = 0;
    this.selected = 0;
    this.facing = 1;
    this.moving = false;
    this.gatherTarget = null;
    this.gatherT = 0;
    this.gatherCd = 0;
  },

  update: function (dt, input) {
    if (this.gatherCd > 0) this.gatherCd -= dt;

    // --- Movement (slide along the island edge: try x, then y) ---
    let dx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let dy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    this.moving = (dx !== 0 || dy !== 0);
    if (this.moving) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      if (dx !== 0) this.facing = dx > 0 ? 1 : -1;
      const step = CFG.playerSpeed * dt;
      const nx = this.x + dx * step;
      if (World.isLand(nx, this.y)) this.x = nx;
      const ny = this.y + dy * step;
      if (World.isLand(this.x, ny)) this.y = ny;
      // Moving breaks the gather channel.
      this.gatherTarget = null;
      this.gatherT = 0;
    }

    // --- Gather channel ---
    if (this.gatherTarget) {
      const node = this.gatherTarget;
      const d = Math.hypot(node.x - this.x, node.y - this.y);
      if (d > CFG.gatherRange || node.amount <= 0) {
        this.gatherTarget = null;
        this.gatherT = 0;
      } else {
        this.gatherT += dt;
        if (this.gatherT >= CFG.gatherTime) {
          const kind = World.harvest(node);
          if (kind) {
            this.addResource(kind, 1);
            Game.score.gathered++;
            const label = kind === 'wood' ? 'Wood' : kind === 'stone' ? 'Stone' : 'Berry';
            Render.addFx(node.x, node.y - 18, '+1 ' + label, '#ffffff');
          }
          this.gatherTarget = null;
          this.gatherT = 0;
          this.gatherCd = CFG.gatherCooldown;
        }
      }
    }
  },

  tryGather: function () {
    if (this.gatherCd > 0) return;
    const node = World.nodeNear(this.x, this.y, CFG.gatherRange);
    if (node && node.amount > 0) {
      this.gatherTarget = node;
      this.gatherT = 0;
    }
  },

  eat: function () {
    // Berries live in hotbar slot 2 (index 2, CFG.hotbar[2] === 'berry').
    if (CFG.hotbar[this.selected] !== 'berry') return;
    if (this.berries <= 0) {
      Game.msg = 'No berries — gather some from bushes';
      Game.msgT = 1.5;
      return;
    }
    this.berries--;
    this.hunger = Math.min(CFG.hungerMax, this.hunger + CFG.berryRestore);
    Render.addFx(this.x, this.y - 24, 'Ate berry +35', '#ff9ecf');
  },

  addResource: function (kind, n) {
    if (kind === 'wood') this.wood += n;
    else if (kind === 'stone') this.stone += n;
    else if (kind === 'berry') this.berries += n;
  }
};
