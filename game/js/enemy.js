// enemy.js — Ember Isle: wolves. Roam by day, hunt by night, repelled by lit bonfires.
// Loads after data.js / world.js / player.js. Plain globals, no modules, no network.
'use strict';

const Enemy = {
  wolves: [],

  reset: function () {
    this.wolves = [];
  },

  // Spawn a wolf at a random island-edge point, or at (x, y) if given (debug/shots).
  spawnWolf: function (x, y) {
    if (x === undefined || y === undefined) {
      const a = Math.random() * Math.PI * 2;
      const f = 0.93;
      x = CFG.island.cx + Math.cos(a) * CFG.island.rx * f;
      y = CFG.island.cy + Math.sin(a) * CFG.island.ry * f;
    }
    const wolf = {
      x: x,
      y: y,
      state: 'roam', // 'roam' | 'hunt' | 'repel'
      attackCd: 0,
      roamTx: x,
      roamTy: y,
      roamWait: 0
    };
    this._pickRoamTarget(wolf);
    this.wolves.push(wolf);
    return wolf;
  },

  _pickRoamTarget: function (wolf) {
    // Waypoint just inside the island edge.
    const a = Math.random() * Math.PI * 2;
    const f = 0.55 + Math.random() * 0.35; // 0.55–0.90 of the ellipse radii
    wolf.roamTx = CFG.island.cx + Math.cos(a) * CFG.island.rx * f;
    wolf.roamTy = CFG.island.cy + Math.sin(a) * CFG.island.ry * f;
    wolf.roamWait = 0;
  },

  _nearestLitBonfire: function (x, y) {
    let best = null;
    let bestD = Infinity;
    for (const b of World.buildings) {
      if (b.type !== 'bonfire' || !(b.fuel > 0)) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best ? { b: best, d: bestD } : null;
  },

  update: function (dt) {
    const night = Survival.isNight();
    for (const wolf of this.wolves) {
      if (wolf.attackCd > 0) wolf.attackCd -= dt;

      if (!night) {
        // --- Day: roam between waypoints, pausing 1–2s at each. ---
        wolf.state = 'roam';
        if (wolf.roamWait > 0) {
          wolf.roamWait -= dt;
        } else {
          const dx = wolf.roamTx - wolf.x;
          const dy = wolf.roamTy - wolf.y;
          const d = Math.hypot(dx, dy);
          if (d < 8) {
            wolf.roamWait = 1 + Math.random() * 1;
            this._pickRoamTarget(wolf);
          } else {
            const step = CFG.wolfSpeedDay * dt;
            const nx = wolf.x + (dx / d) * step;
            const ny = wolf.y + (dy / d) * step;
            if (World.isLand(nx, wolf.y)) wolf.x = nx;
            if (World.isLand(wolf.x, ny)) wolf.y = ny;
          }
        }
      } else {
        // --- Night: hunt the player, repelled by lit bonfires. ---
        const fire = this._nearestLitBonfire(wolf.x, wolf.y);
        if (fire && fire.d < CFG.bonfireLight) {
          wolf.state = 'repel';
        } else if (wolf.state === 'repel' && fire && fire.d > CFG.bonfireLight + 30) {
          wolf.state = 'hunt';
        } else if (wolf.state !== 'repel') {
          wolf.state = 'hunt';
        }

        if (wolf.state === 'repel' && fire) {
          // Run directly away from the bonfire.
          const dx = wolf.x - fire.b.x;
          const dy = wolf.y - fire.b.y;
          const d = Math.hypot(dx, dy) || 1;
          const step = CFG.wolfSpeedNight * dt;
          const nx = wolf.x + (dx / d) * step;
          const ny = wolf.y + (dy / d) * step;
          if (World.isLand(nx, wolf.y)) wolf.x = nx;
          if (World.isLand(wolf.x, ny)) wolf.y = ny;
        } else {
          // Hunt: move toward the player.
          const dx = Player.x - wolf.x;
          const dy = Player.y - wolf.y;
          const d = Math.hypot(dx, dy) || 1;
          const step = CFG.wolfSpeedNight * dt;
          const nx = wolf.x + (dx / d) * step;
          const ny = wolf.y + (dy / d) * step;
          if (World.isLand(nx, wolf.y)) wolf.x = nx;
          if (World.isLand(wolf.x, ny)) wolf.y = ny;
        }
      }

      // --- Contact: bite the player. ---
      const pd = Math.hypot(Player.x - wolf.x, Player.y - wolf.y);
      if (pd < CFG.wolfContact && wolf.attackCd <= 0) {
        Player.hp -= CFG.wolfDamage;
        wolf.attackCd = CFG.wolfAttackCd;
        // Small knockback on the player, kept on land.
        const kx = Player.x - wolf.x;
        const ky = Player.y - wolf.y;
        const kd = Math.hypot(kx, ky) || 1;
        const nx = Player.x + (kx / kd) * 18;
        const ny = Player.y + (ky / kd) * 18;
        if (World.isLand(nx, Player.y)) Player.x = nx;
        if (World.isLand(Player.x, ny)) Player.y = ny;
        Render.addFx(Player.x, Player.y - 24, '-' + CFG.wolfDamage, '#ff5555');
        Game.onPlayerHit();
      }
    }
  }
};
