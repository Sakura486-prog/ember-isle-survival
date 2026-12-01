// Ember Isle — The Last Signal
// Shared tuning data (Worker A). Plain classic script; loaded first.
// All numbers here are the contract Worker B builds against — do not
// rename keys: render.js and the gameplay modules read them by name.
'use strict';

const CFG = {
  W: 1280,
  H: 720,

  playerSpeed: 175,          // px per second

  dayLen: 75,                // seconds of daylight per day
  nightLen: 45,              // seconds of darkness per night

  hungerMax: 100,
  healthMax: 100,
  hungerDrainDay: 0.35,     // hunger per second, daytime
  hungerDrainNight: 0.55,    // hunger per second, night, no shelter
  hungerDrainNightShelter: 0.30, // hunger per second, night, near shelter
  berryRestore: 35,          // hunger restored by eating one berry
  healthDrainStarving: 2,    // hp per second while hunger is 0

  wolfDamage: 12,            // hp per wolf bite
  wolfAttackCd: 1.2,         // seconds between bites
  wolfSpeedDay: 42,          // px/s, roaming wolves by day
  wolfSpeedNight: 98,        // px/s, hunting wolves by night
  wolfContact: 26,           // px, bite range
  wolfMax: 2,                // wolves out at once

  bonfireLight: 175,         // px radius of the bonfire's night light
  bonfireFuelMax: 100,
  bonfireBurn: 0.667,        // fuel burned per second while lit
  bonfireFuelPerWood: 40,    // fuel added per wood fed

  costs: {
    BONFIRE: { wood: 5, stone: 3 },
    SHELTER: { wood: 4, stone: 2 },
  },

  gatherRange: 78,           // px, how close you must be to gather
  gatherTime: 0.6,           // seconds holding E on a node
  gatherCooldown: 0.25,      // seconds between gathers

  island: { cx: 640, cy: 390, rx: 540, ry: 290, beach: 30 },

  nodeCounts: { trees: 10, rocks: 8, bushes: 6 },
  nodeYield: { tree: 3, rock: 3, bush: 3 }, // units per node

  // Hotbar slot contents, bound to keys 1-4 (null = empty slot).
  hotbar: ['wood', 'stone', 'berry', null],
};
