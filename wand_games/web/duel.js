// The two beams of a battle: lightning, fire or frost, and what happens where they meet.
"use strict";

const Duel = (() => {
  const TRAVEL = .8;  // Seconds that a won round's light takes to fly to the beam.
  const noise = Array.from({ length: 512 }, Scenery.dice(4711));
  const n = i => noise[((Math.floor(i) % 512) + 512) % 512];
  let on = false, sides = [null, null], shown = [0, 0], target = [0, 0], met = false;
  let flash = 0, shock = null, meetColor = "rgb(255,255,255)", flights = [], winner = -1, nextBurst = 0, wins = 0;

  // Warm colors burn, cold colors freeze, and the rest crackle.
  function element([r, g, b]) {
    const most = Math.max(r, g, b), least = Math.min(r, g, b);
    if (most - least < 40 || (b === most && r < b * .6)) return "frost";
    if (r === most && b < r * .5) return "fire";
    return "energy";
  }

  function hue([r, g, b]) {
    const most = Math.max(r, g, b), range = most - Math.min(r, g, b);
    if (range < 40) return null;
    const part = most === r ? (g - b) / range : most === g ? 2 + (b - r) / range : 4 + (r - g) / range;
    return (part * 60 + 360) % 360;
  }

  // The hue halfway between, because averaging the light of opposite colors gives gray.
  function mix(a, b) {
    const [low, high] = [hue(a), hue(b)].sort((x, y) => x - y);
    if (hue(a) === null || hue(b) === null) return a.map((v, i) => Math.round((v + b[i]) / 2));
    const middle = (low + high) / 2 + (high - low > 180.5 ? 180 : 0);
    return [5, 3, 1].map(n => { const k = (n + middle / 60) % 6; return Math.round(255 - 255 * Math.max(0, Math.min(k, 4 - k, 1))); });
  }

  function set(view, wands, instant) {
    const was = on, metBefore = met, won = view && view.wins > wins;
    wins = view ? view.wins : 0;
    on = Boolean(view);
    if (!on) { sides = [null, null]; shown = [0, 0]; target = [0, 0]; met = false; flights = []; winner = -1; return; }
    sides = [view.left, view.right].map(id => {
      const wand = wands.get(id);
      return wand ? { id, color: wand.color, glow: Magic.bright(wand.color, .1), hot: Magic.bright(wand.color, .6), core: Magic.bright(wand.color, .85), element: element(wand.color) } : null;
    });
    if (sides[0] && sides[1]) meetColor = Magic.bright(mix(sides[0].color, sides[1].color), .25);
    met = view.met;
    winner = view.phase === "over" ? sides.findIndex(s => s && s.id === view.wand) : -1;
    if (instant || !was || view.phase === "idle" || view.phase === "ready") { target = [...view.reach]; if (instant || !was) shown = [...target]; }
    else if (won) {
      const side = sides.findIndex(s => s && s.id === view.wand), reach = [...view.reach];
      const spots = Array.from({ length: 26 }, (_, i) => Magic.tools.spot(n(i * 3), side));
      flights.push({ side, spots, age: 0, land() { target = reach; if (met && !metBefore) flights.push({ side: -1, age: 0, wait: .55, land: clash }); } });
    } else if (!flights.length) target = [...view.reach];
  }

  function clash() { Sound.play("clash"); flash = 1; shock = { age: 0 }; }

  function jagged(c, x0, x1, y, high, seed) {
    const count = Math.max(2, Math.round((x1 - x0) / 24));
    c.beginPath(); c.moveTo(x0, y);
    for (let i = 1; i < count; i++) c.lineTo(x0 + (x1 - x0) * i / count, y + (n(seed + i * 7) - .5) * 2 * high);
    c.lineTo(x1, y); c.stroke();
  }

  const beams = {
    energy(m, s, x0, x1, y, t, now) {
      const c = m.ctx, tick = Math.floor(now / 90);
      c.strokeStyle = s.glow;
      for (let i = 0; i < 3; i++) { c.globalAlpha = .75; c.lineWidth = t * .3; jagged(c, x0, x1, y, t * 1.7, tick * 31 + i * 101); }
      c.strokeStyle = s.core; c.globalAlpha = .95; c.lineWidth = t * .13;
      jagged(c, x0, x1, y, t * 1.15, tick * 31 + 57);
      jagged(c, x0, x1, y, t * .7, tick * 17 + 11);
      const count = Math.abs(x1 - x0) / t / 5;
      for (let i = 0; i < count; i++) m.glowAt(x0 + (x1 - x0) * n(tick + i * 13), y + (n(tick * 3 + i) - .5) * t * 3, t * .9, s.glow, .7);
    },
    fire(m, s, x0, x1, y, t, now) {
      const length = Math.abs(x1 - x0), count = Math.min(90, length / t / .5) * (.5 + m.detail / 2);
      for (let i = 0; i < count; i++) {
        const part = (now / 1000 * (.75 + n(i) * .8) + n(i + 99)) % 1;
        const x = x0 + (x1 - x0) * ((i + n(i + 40)) / count) + Math.sin(now / 240 + i * 2) * t * .5 * part;
        const size = t * (2.1 - part * 1.5) * (.75 + n(i + 7) * .5);
        m.glowAt(x, y + t * .3 - part * t * (3 + n(i + 200) * 3), size, part < .28 ? s.hot : s.glow, (1 - part) * .62);
      }
    },
    frost(m, s, x0, x1, y, t, now) {
      const c = m.ctx, way = Math.sign(x1 - x0) || 1, length = Math.abs(x1 - x0), gap = t * .95;
      for (let i = 0; i * gap < length; i++) {
        const x = x0 + way * i * gap, grown = Math.min(1, (length - i * gap) / (t * 3));
        for (const up of [-1, 1]) {
          const high = t * (1 + n(i * 3 + up) * (up < 0 ? 3 : 1.6)) * grown, lean = way * t * (n(i * 5 + up) * 1.5 - .2), wide = t * .42;
          c.globalAlpha = .4 + .2 * Math.sin(now / 500 + i * 1.9);
          c.fillStyle = s.glow; c.beginPath(); c.moveTo(x - wide, y); c.lineTo(x + lean, y + up * high); c.lineTo(x + wide, y); c.fill();
          c.globalAlpha = .75;
          c.fillStyle = s.core; c.beginPath(); c.moveTo(x, y); c.lineTo(x + lean, y + up * high); c.lineTo(x + wide * .5, y); c.fill();
        }
      }
      const mist = Math.min(26, length / t / 1.8);
      for (let i = 0; i < mist; i++) {
        const part = (now / 4200 + n(i + 60)) % 1;
        m.glowAt(x0 + (x1 - x0) * n(i + 300) + way * part * t * 3, y - part * t * 3.6, t * (.35 + n(i) * .5), s.core, Math.sin(part * 3.14) * .8);
      }
    },
  };

  function beam(m, s, x0, x1, y, t, now) {
    const c = m.ctx;
    if (Math.abs(x1 - x0) < 2) return;
    c.lineCap = "round"; c.lineJoin = "round";
    for (const [wide, strong, color] of [[5.5, .1, s.glow], [3, .2, s.glow], [1.5, .55, s.glow], [.6, .95, s.core]]) {
      c.globalAlpha = strong; c.strokeStyle = color; c.lineWidth = t * wide;
      c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
    }
    beams[s.element](m, s, x0, x1, y, t, now);
  }

  function draw(m, now, step) {
    if (!on) return;
    const c = m.ctx, from = m.width * .05, to = m.width * .95, span = to - from, y = m.height - Math.min(m.width, m.height) * .085, t = m.height * .0135;

    // The track, with a mark for every step.
    c.globalCompositeOperation = "source-over"; c.globalAlpha = .4;
    c.strokeStyle = "#e0a94a"; c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(from, y); c.lineTo(to, y); c.stroke();
    c.globalCompositeOperation = "lighter";

    for (const f of [...flights]) {
      f.age += step;
      if (f.side >= 0) {
        // The round's magic flies from the drawing to the tip of the winner's beam.
        const s = sides[f.side], end = f.side ? to - span * shown[1] : from + span * shown[0];
        for (let i = 0; s && i < 26; i++) {
          const part = Math.min(1, Math.max(0, f.age / TRAVEL * 1.35 - i * .013)), ease = part * part;
          if (part <= 0 || part >= 1) continue;
          const [sx, sy] = f.spots[i], arc = Math.sin(part * 3.14) * m.height * (.05 + n(i) * .2);
          m.glowAt(sx + (end - sx) * ease, sy + (y - sy) * ease - arc, t * (1.2 + n(i + 5) * 1.4), i % 4 ? s.glow : s.core, .95);
        }
      }
      if (f.age >= (f.wait || TRAVEL)) { flights.splice(flights.indexOf(f), 1); f.land(); }
    }

    for (const i of [0, 1]) shown[i] += (target[i] - shown[i]) * Math.min(1, step * 5);
    const touching = met && sides[0] && sides[1] && shown[0] + shown[1] > .985;
    let left = from + span * shown[0], right = to - span * shown[1];
    if (touching) left = right = from + span * shown[0] / (shown[0] + shown[1]) + Math.sin(now / 190) * t * .7;

    // Each beam comes out of an orb on its own side.
    [[sides[0], from, left], [sides[1], to, right]].forEach(([s, start, end], i) => {
      if (!s) return;
      beam(m, s, start, end, y, t, now);
      m.glowAt(start, y, t * (5 + Math.sin(now / 420 + i * 2) * .7), s.glow, .9);
      m.glowAt(start, y, t * 2.2, s.core, 1);
      if (!touching && Math.abs(end - start) > 2) {
        m.glowAt(end, y, t * 4, s.glow, 1);
        if (Math.random() < .5) m.spark(end, y, s.glow, m.unit * 14);
      }
    });

    if (touching) {
      // A slow pulse, about two a second: quick flashing can hurt people with epilepsy.
      const pulse = .5 + .5 * Math.sin(now / 80);
      m.glowAt(left, y, t * (11 + pulse * 5), meetColor, .4 + pulse * .25);
      m.glowAt(left, y, t * (5 + pulse * 2), meetColor, 1);
      const tick = Math.floor(now / 90);
      c.strokeStyle = meetColor; c.lineWidth = t * .22; c.globalAlpha = .9;
      for (let i = 0; i < 6; i++) {
        const way = i / 6 * 6.283 + n(tick + i) * .9, far = t * (4 + n(tick * 5 + i) * 6);
        c.beginPath(); c.moveTo(left, y);
        for (let j = 1; j <= 4; j++) { const bend = (n(tick * 7 + i * 9 + j) - .5) * .7; c.lineTo(left + Math.cos(way + bend) * far * j / 4, y + Math.sin(way + bend) * far * j / 4); }
        c.stroke();
      }
      for (let i = 0; i < 3 * m.detail; i++) m.spark(left, y, meetColor, m.unit * 26);
    }

    if (shock) {
      shock.age += step;
      const part = shock.age / .9;
      if (part >= 1) shock = null;
      else {
        c.globalAlpha = (1 - part) * .8; c.strokeStyle = meetColor; c.lineWidth = t * 1.6 * (1 - part) + 1;
        c.beginPath(); c.arc(left, y, m.width * .42 * Math.sqrt(part), 0, 7); c.stroke();
      }
    }
    if (flash > 0) {
      if (flash === 1) for (let i = 0; i < 110 * m.detail; i++) m.spark(left, y, i % 3 ? meetColor : "rgb(255,255,255)", m.unit * 60);
      m.glowAt(left, y, m.width * .5, meetColor, flash * .8);
      flash = flash - step * 1.3;
    }

    if (winner >= 0 && now > nextBurst && sides[winner]) {
      nextBurst = now + 420;
      const x = m.width * (.2 + Math.random() * .6), top = m.height * (.2 + Math.random() * .4);
      m.glowAt(x, top, m.unit * 14, sides[winner].glow, .8);
      for (let i = 0; i < 40 * m.detail; i++) m.spark(x, top, i % 3 ? sides[winner].glow : "rgb(255,224,138)", m.unit * 38);
    }
  }

  return { set, draw, element };
})();
