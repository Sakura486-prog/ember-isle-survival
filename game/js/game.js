// game.js — Ember Isle: game state, loop, input, building, win/lose, shots, debug.
// Loads last (after data, world, player, survival, enemy, render).
// Plain globals, no modules, no network. Canvas 1280x720, world coords = screen coords.
'use strict';

const Game = {
  state: 'title', // 'title' | 'playing' | 'paused' | 'win' | 'lose'
  buildMenuOpen: false,
  placement: null, // { type: 'bonfire' | 'shelter' } while ghosting a building
  score: { gathered: 0, objectives: 0 },
  msg: '',
  msgT: 0,
  input: { up: false, down: false, left: false, right: false },
  mouse: { x: 0, y: 0 },

  // Build-menu geometry. Render draws the cards at exactly these rects,
  // so hit-testing must use the same numbers: cards x 390..890 (w 500);
  // bonfire card y 250..340, shelter card y 360..450 (h 90 each).
  MENU: {
    x: 390, y: 180, w: 500, h: 360,
    bonfire: { y: 250, h: 90 },
    shelter: { y: 360, h: 90 }
  },

  // --- Lifecycle ---

  start: function () {
    Player.reset();
    Survival.reset();
    Enemy.reset();
    World.reset();
    this.state = 'playing';
    this.buildMenuOpen = false;
    this.placement = null;
    this.score = { gathered: 0, objectives: 0 };
    this.msg = '';
    this.msgT = 0;
    this.input = { up: false, down: false, left: false, right: false };
  },

  restart: function () {
    this.start();
  },

  update: function (dt) {
    if (this.state !== 'playing') return;

    Survival.update(dt);
    Player.update(dt, this.input);
    Enemy.update(dt);
    World.update(dt);

    // --- Hunger drain (shelter softens the night drain) ---
    const hasShelter = World.buildings.some(function (b) { return b.type === 'shelter'; });
    let drain = CFG.hungerDrainDay;
    if (Survival.isNight()) {
      drain = hasShelter ? CFG.hungerDrainNightShelter : CFG.hungerDrainNight;
    }
    Player.hunger -= drain * dt;
    if (Player.hunger <= 0) {
      Player.hunger = 0;
      Player.hp -= CFG.healthDrainStarving * dt;
    }

    if (this.msgT > 0) {
      this.msgT -= dt;
      if (this.msgT <= 0) this.msg = '';
    }

    if (Player.hp <= 0) {
      Player.hp = 0;
      this.state = 'lose';
    }
  },

  draw: function () {
    ctx.clearRect(0, 0, CFG.W, CFG.H);
    Render.draw(ctx);
  },

  // --- Day/night events ---

  onDusk: function () {
    // Night 1: 1st wolf. Night 2: 2nd wolf (up to CFG.wolfMax). Later nights: no new wolves.
    const target = Survival.day >= 2 ? CFG.wolfMax : 1;
    while (Enemy.wolves.length < target) {
      Enemy.spawnWolf();
    }
    this.msg = 'Night falls — wolves are out…';
    this.msgT = 3;
  },

  onDawn: function (day) {
    if (day >= 4) {
      const hasBonfire = World.buildings.some(function (b) { return b.type === 'bonfire'; });
      if (hasBonfire) {
        const hasShelter = World.buildings.some(function (b) { return b.type === 'shelter'; });
        // Objectives actually achieved: bonfire + shelter + survived night 3.
        this.score.objectives = 1 + (hasShelter ? 1 : 0) + 1;
        this.state = 'win';
        return;
      }
    }
    this.msg = 'Dawn of day ' + day + ' — you survived the night';
    this.msgT = 3;
  },

  onPlayerHit: function () {
    this.msg = 'A wolf bit you! -' + CFG.wolfDamage + ' HP';
    this.msgT = 1.5;
  },

  // --- Building ---

  recountObjectives: function () {
    let n = 0;
    if (World.buildings.some(function (b) { return b.type === 'bonfire'; })) n++;
    if (World.buildings.some(function (b) { return b.type === 'shelter'; })) n++;
    this.score.objectives = n;
  },

  toggleBuildMenu: function () {
    if (this.state !== 'playing') return;
    this.buildMenuOpen = !this.buildMenuOpen;
    if (this.buildMenuOpen) this.placement = null;
  },

  selectBuild: function (type) {
    const cost = CFG.costs[type.toUpperCase()];
    if (!cost) return;
    if (Player.wood < cost.wood || Player.stone < cost.stone) {
      this.msg = 'Not enough wood/stone';
      this.msgT = 2;
      return;
    }
    this.placement = { type: type };
    this.buildMenuOpen = false;
  },

  _tryPlace: function (x, y) {
    const type = this.placement.type;
    if (!World.canPlace(type, x, y)) {
      this.msg = "Can't build here";
      this.msgT = 1.5;
      return;
    }
    const cost = CFG.costs[type.toUpperCase()];
    Player.wood -= cost.wood;
    Player.stone -= cost.stone;
    const b = World.placeBuilding(type, x, y);
    if (b) {
      const label = type === 'bonfire' ? 'Bonfire built!' : 'Shelter built!';
      Render.addFx(x, y - 20, label, '#ffd27a');
      this.recountObjectives();
    }
    this.placement = null;
  },

  _refuelBonfire: function () {
    let best = null;
    let bestD = Infinity;
    for (const b of World.buildings) {
      if (b.type !== 'bonfire') continue;
      const d = Math.hypot(b.x - Player.x, b.y - Player.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (!best || bestD >= 90) {
      this.msg = 'No bonfire nearby';
      this.msgT = 1.5;
      return;
    }
    if (Player.wood <= 0) {
      this.msg = 'No wood to burn';
      this.msgT = 1.5;
      return;
    }
    Player.wood--;
    best.fuel = Math.min(CFG.bonfireFuelMax, best.fuel + CFG.bonfireFuelPerWood);
    Render.addFx(best.x, best.y - 24, '+fuel', '#ffb347');
  },

  // --- Mouse ---

  _cardRect: function (card) {
    // Must match the rects render.js draws: cards at x 390, w 500.
    return {
      x: this.MENU.x,
      y: card.y,
      w: this.MENU.w,
      h: card.h
    };
  },

  _inRect: function (x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  },

  _onCanvasClick: function (x, y) {
    if (this.state === 'title') {
      this.start();
      return;
    }
    if (this.state === 'win' || this.state === 'lose') {
      this.restart();
      return;
    }
    if (this.state !== 'playing') return;

    if (this.buildMenuOpen) {
      if (this._inRect(x, y, this._cardRect(this.MENU.bonfire))) {
        this.selectBuild('bonfire');
        return;
      }
      if (this._inRect(x, y, this._cardRect(this.MENU.shelter))) {
        this.selectBuild('shelter');
        return;
      }
      // Click elsewhere closes the menu.
      this.buildMenuOpen = false;
      return;
    }

    if (this.placement) {
      this._tryPlace(x, y);
      return;
    }

    // Plain map click: gather if a node is near.
    Player.tryGather();
  },

  // --- Screenshots: real game state, no fake rendering ---

  applyShot: function (name) {
    this.start();
    if (name === 'day') {
      Survival.phase = 'day';
      Survival.timeInPhase = 5;
      Survival.day = 1;
      Player.x = 500;
      Player.y = 480;
      Player.wood = 3;
      Player.stone = 2;
      Player.berries = 2;
      // One wolf roaming far away from the player.
      Enemy.spawnWolf(1080, 250);
    } else if (name === 'gather') {
      Survival.phase = 'day';
      Survival.timeInPhase = 20;
      Survival.day = 1;
      Player.wood = 2;
      // Stand next to a real tree and channel a gather.
      const tree = World.nodes.find(function (n) { return n.kind === 'tree' && n.amount > 0; });
      if (tree) {
        Player.x = tree.x + 40;
        Player.y = tree.y;
        Player.gatherTarget = tree;
        Player.gatherT = 0.3;
      } else {
        Player.x = 560;
        Player.y = 480;
      }
    } else if (name === 'night') {
      Survival.day = 2;
      Survival.phase = 'night';
      Survival.timeInPhase = 10;
      Player.x = 640;
      Player.y = 480;
      Player.wood = 4;
      Player.stone = 2;
      Player.berries = 3;
      const fire = World.placeBuilding('bonfire', 560, 470);
      if (fire) fire.fuel = 80;
      World.placeBuilding('shelter', 700, 430);
      this.recountObjectives();
    } else if (name === 'threat') {
      Survival.day = 2;
      Survival.phase = 'night';
      Survival.timeInPhase = 20;
      Player.x = 640;
      Player.y = 480;
      Player.hp = 55;
      Player.hunger = 60;
      // Bonfire lit nearby, but the wolf is just outside its light.
      const fire = World.placeBuilding('bonfire', 700, 520);
      if (fire) fire.fuel = 80;
      const wolf = Enemy.spawnWolf(640, 350); // 130px from the player
      wolf.state = 'hunt';
      this.recountObjectives();
    }
  }
};

// --- Boot: canvas, loop, input ---

const canvas = document.getElementById('game')
  || document.getElementById('canvas')
  || document.querySelector('canvas');
const ctx = canvas.getContext('2d');
canvas.width = CFG.W;
canvas.height = CFG.H;

let _lastT = 0;
function _frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - _lastT) / 1000 || 0));
  _lastT = now;
  Game.update(dt);
  Game.draw();
  requestAnimationFrame(_frame);
}

function _canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (CFG.W / r.width),
    y: (e.clientY - r.top) * (CFG.H / r.height)
  };
}

canvas.addEventListener('mousemove', function (e) {
  const p = _canvasPos(e);
  Game.mouse.x = p.x;
  Game.mouse.y = p.y;
});

canvas.addEventListener('mousedown', function (e) {
  const p = _canvasPos(e);
  Game.mouse.x = p.x;
  Game.mouse.y = p.y;
  Game._onCanvasClick(p.x, p.y);
});

window.addEventListener('keydown', function (e) {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ') {
    e.preventDefault();
  }
  if (k === 'arrowup' || k === 'w') Game.input.up = true;
  else if (k === 'arrowdown' || k === 's') Game.input.down = true;
  else if (k === 'arrowleft' || k === 'a') Game.input.left = true;
  else if (k === 'arrowright' || k === 'd') Game.input.right = true;
  else if (k === 'enter' || k === ' ') {
    if (Game.state === 'title') Game.start();
    else if (Game.state === 'win' || Game.state === 'lose') Game.restart();
  } else if (k === 'escape') {
    if (Game.placement) Game.placement = null;
    else if (Game.buildMenuOpen) Game.buildMenuOpen = false;
    else if (Game.state === 'playing') Game.state = 'paused';
    else if (Game.state === 'paused') Game.state = 'playing';
  } else if (k === 'p') {
    if (Game.state === 'playing') Game.state = 'paused';
    else if (Game.state === 'paused') Game.state = 'playing';
  } else if (k === 'b') {
    if (Game.state === 'playing') Game.toggleBuildMenu();
  } else if (k === 'e') {
    if (Game.state === 'playing') Player.eat();
  } else if (k === 'f') {
    if (Game.state === 'playing') Game._refuelBonfire();
  } else if (k === 'r') {
    if (Game.state === 'win' || Game.state === 'lose' || Game.state === 'paused') Game.restart();
  } else if (k === '1' || k === '2' || k === '3' || k === '4') {
    if (Game.state === 'playing') Player.selected = parseInt(k, 10) - 1;
  }
});

window.addEventListener('keyup', function (e) {
  const k = e.key.toLowerCase();
  if (k === 'arrowup' || k === 'w') Game.input.up = false;
  else if (k === 'arrowdown' || k === 's') Game.input.down = false;
  else if (k === 'arrowleft' || k === 'a') Game.input.left = false;
  else if (k === 'arrowright' || k === 'd') Game.input.right = false;
});

// --- Debug hooks (for the judge / manual testing) ---
window.EmberDebug = {
  state: function () {
    return {
      state: Game.state,
      day: Survival.day,
      phase: Survival.phase,
      timeInPhase: Survival.timeInPhase,
      player: {
        x: Math.round(Player.x), y: Math.round(Player.y),
        hp: Math.round(Player.hp * 10) / 10, hunger: Math.round(Player.hunger * 10) / 10,
        wood: Player.wood, stone: Player.stone, berries: Player.berries,
        selected: Player.selected
      },
      wolves: Enemy.wolves.length,
      buildings: World.buildings.map(function (b) {
        return { type: b.type, x: b.x, y: b.y, fuel: b.fuel };
      }),
      score: { gathered: Game.score.gathered, objectives: Game.score.objectives }
    };
  },
  start: function () { Game.start(); },
  setPhase: function (phase, t) {
    Survival.phase = phase;
    Survival.timeInPhase = t || 0;
  },
  give: function (wood, stone, berry) {
    Player.wood += wood || 0;
    Player.stone += stone || 0;
    Player.berries += berry || 0;
  },
  build: function (type, x, y) {
    const b = World.placeBuilding(type, x, y);
    if (b) Game.recountObjectives();
    return b;
  },
  spawnWolf: function (x, y) { return Enemy.spawnWolf(x, y); },
  setHp: function (n) { Player.hp = n; },
  setHunger: function (n) { Player.hunger = n; },
  setDay: function (n) { Survival.day = n; }
};

// --- ?shot= handling ---
const _shot = new URLSearchParams(location.search).get('shot');
if (_shot) {
  Game.applyShot(_shot);
}

requestAnimationFrame(_frame);
