// survival.js — Ember Isle: day/night cycle and clock.
// Loads after data.js. Plain globals, no modules, no network.
'use strict';

const Survival = {
  day: 1,
  t: 0,
  phase: 'day', // 'day' | 'night'
  timeInPhase: 0,

  reset: function () {
    this.day = 1;
    this.t = 0;
    this.phase = 'day';
    this.timeInPhase = 0;
  },

  update: function (dt) {
    this.t += dt;
    this.timeInPhase += dt;
    const len = this.phase === 'day' ? CFG.dayLen : CFG.nightLen;
    if (this.timeInPhase >= len) {
      this.timeInPhase -= len;
      if (this.phase === 'day') {
        this.phase = 'night';
        Game.onDusk();
      } else {
        this.phase = 'day';
        this.day++;
        Game.onDawn(this.day);
      }
    }
  },

  isNight: function () {
    return this.phase === 'night';
  },

  clockString: function () {
    const total = Math.floor(this.timeInPhase);
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    const phaseName = this.phase === 'day' ? 'Day' : 'Night';
    return 'Day ' + this.day + ' — ' + phaseName + ' ' + mm + ':' + ss;
  }
};
