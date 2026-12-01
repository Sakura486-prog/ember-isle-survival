// Ember Isle — The Last Signal
// World state: the island, resource nodes and player buildings.
// Plain classic script; loaded after data.js. No randomness in layout:
// every node sits at a fixed hand-placed spot so each run plays the same.
'use strict';

// Fixed node layout. All spots sit on the grass interior of the island
// (well inside the ellipse, clear of the beach ring) and are spread so
// no two nodes crowd each other. kind -> resource: tree -> wood,
// rock -> stone, bush -> berry.
const NODE_SPOTS = [
  // Trees (10) — wood
  { kind: 'tree', x: 350, y: 240 },
  { kind: 'tree', x: 480, y: 180 },
  { kind: 'tree', x: 700, y: 170 },
  { kind: 'tree', x: 880, y: 210 },
  { kind: 'tree', x: 980, y: 330 },
  { kind: 'tree', x: 250, y: 420 },
  { kind: 'tree', x: 420, y: 520 },
  { kind: 'tree', x: 620, y: 540 },
  { kind: 'tree', x: 820, y: 500 },
  { kind: 'tree', x: 1020, y: 470 },
  // Rocks (8) — stone
  { kind: 'rock', x: 380, y: 300 },
  { kind: 'rock', x: 560, y: 260 },
  { kind: 'rock', x: 760, y: 250 },
  { kind: 'rock', x: 920, y: 380 },
  { kind: 'rock', x: 300, y: 520 },
  { kind: 'rock', x: 520, y: 430 },
  { kind: 'rock', x: 760, y: 430 },
  { kind: 'rock', x: 940, y: 560 },
  // Bushes (6) — berries
  { kind: 'bush', x: 450, y: 330 },
  { kind: 'bush', x: 660, y: 320 },
  { kind: 'bush', x: 860, y: 300 },
  { kind: 'bush', x: 380, y: 450 },
  { kind: 'bush', x: 600, y: 430 },
  { kind: 'bush', x: 900, y: 440 },
];

// Resource handed out when a node of this kind is harvested.
const NODE_RESOURCE = { tree: 'wood', rock: 'stone', bush: 'berry' };

const World = {
  nodes: [],      // {id, kind, x, y, amount, max}
  buildings: [],  // {type:'bonfire'|'shelter', x, y, fuel}

  init() {
    this.reset();
  },

  reset() {
    this.nodes = NODE_SPOTS.map((spot, i) => {
      const max = CFG.nodeYield[spot.kind];
      return { id: i, kind: spot.kind, x: spot.x, y: spot.y, amount: max, max };
    });
    this.buildings = [];
  },

  // True when (x, y) lies on land (inside the island ellipse).
  isLand(x, y) {
    const isl = CFG.island;
    const dx = (x - isl.cx) / isl.rx;
    const dy = (y - isl.cy) / isl.ry;
    return dx * dx + dy * dy <= 1;
  },

  // Nearest node within r px of (x, y), or null when none is close.
  nodeNear(x, y, r) {
    let best = null;
    let bestD = r;
    for (const node of this.nodes) {
      const dx = node.x - x;
      const dy = node.y - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= bestD) {
        best = node;
        bestD = d;
      }
    }
    return best;
  },

  // Take one unit from a node. Returns the resource name ('wood',
  // 'stone' or 'berry') or null when the node is already depleted.
  harvest(node) {
    if (!node || node.amount <= 0) return null;
    node.amount -= 1;
    return NODE_RESOURCE[node.kind];
  },

  // A building fits here when the spot is on land, at least 40px from
  // every resource node and at least 70px from every other building.
  canPlace(type, x, y) {
    if (!this.isLand(x, y)) return false;
    for (const node of this.nodes) {
      const dx = node.x - x;
      const dy = node.y - y;
      if (dx * dx + dy * dy < 40 * 40) return false;
    }
    for (const b of this.buildings) {
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < 70 * 70) return false;
    }
    return true;
  },

  // Build at (x, y). Returns the new building, or null when the spot
  // is not allowed (see canPlace).
  placeBuilding(type, x, y) {
    if (!this.canPlace(type, x, y)) return null;
    const building = { type, x, y };
    if (type === 'bonfire') building.fuel = CFG.bonfireFuelMax;
    this.buildings.push(building);
    return building;
  },

  // Per-frame world upkeep: lit bonfires burn fuel down to zero.
  update(dt) {
    for (const b of this.buildings) {
      if (b.type === 'bonfire' && b.fuel > 0) {
        b.fuel = Math.max(0, b.fuel - CFG.bonfireBurn * dt);
      }
    }
  },
};
