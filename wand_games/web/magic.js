// The shared canvas: the examples, everyone's glowing ink, and the sparks.
"use strict";

const Magic = (() => {
  const canvas = document.getElementById("ink");
  const ctx = canvas.getContext("2d");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const HOLD = 2.4, FADE = 1.3;       // Seconds a finished drawing stays, then takes to fade.
  const LAG = .11;                    // Seconds that ink trails the wand, to turn 10 pictures a second into a smooth line.
  const small = [5, 14].map(shrink => ({ shrink, canvas: document.createElement("canvas") }));
  let width = 0, height = 0, unit = 1, detail = 1;
  let strokes = [], sparks = [], layout = "one", slots = [], last = performance.now(), slow = 0;

  // Where the examples go. A battle needs room for its beams, and in a blitz each wand has its own side.
  // Ink normally starts where the example does. Where there is none for it, each wand gets its own spot.
  const LAYOUTS = {
    menu: { wide: .105, high: .25, y: .47, x: [], ink: { x: [.38, .5, .62], y: .62, size: 2.2 } },
    gate: { wide: .3, high: .34, y: .5, x: [.5], ink: { x: [.42, .55, .68], y: .5, size: .7 }, hold: .3 },
    one: { wide: .5, high: .54, y: .475, x: [.5] },
    battle: { wide: .5, high: .46, y: .435, x: [.5] },
    blitz: { wide: .27, high: .42, y: .4, x: [.325, .675] },
  };

  for (const s of small) s.ctx = s.canvas.getContext("2d");

  // Shapes and places

  function measure(path) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
    el.setAttribute("d", path);
    const length = el.getTotalLength(), count = Math.ceil(length / 1.5), points = [];
    for (let i = 0; i <= count; i++) { const p = el.getPointAtLength(length * i / count); points.push([p.x, p.y]); }
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return { points, length, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }

  function place() {
    const l = LAYOUTS[layout];
    unit = Math.min(width * l.wide, height * l.high) / 88;
    slots.forEach((slot, i) => {
      const left = width * l.x[i] - slot.x * unit, top = height * l.y - slot.y * unit;
      slot.at = ([x, y]) => [left + x * unit, top + y * unit];
      drawGhost(slot);
    });
  }

  function drawGhost(slot) {
    const size = unit * 124, [x, y] = slot.at([slot.x, slot.y]);
    slot.corner = [x - size / 2, y - size / 2];
    slot.ghost = document.createElement("canvas");
    slot.ghost.width = slot.ghost.height = Math.ceil(size);
    const g = slot.ghost.getContext("2d"), here = p => slot.at(p).map((v, i) => v - slot.corner[i]);
    g.lineCap = g.lineJoin = "round";
    trace(g, slot.points.map(here), 1);
    g.shadowColor = "#a9a4ff"; g.shadowBlur = unit * 5;
    g.strokeStyle = "rgba(150,146,235,.30)"; g.lineWidth = unit * 5.5; g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(205,203,255,.26)"; g.lineWidth = unit * 1.6; g.stroke();
    const [sx, sy] = here(slot.points[0]);
    g.beginPath(); g.arc(sx, sy, unit * 4.6, 0, 7);
    g.strokeStyle = "rgba(255,233,176,.65)"; g.lineWidth = unit * .55; g.stroke();
  }

  function resize() {
    // Never more than 1280 across: a TV stick can't fill more than that quickly.
    const fit = Math.min(1, 1280 / Math.max(innerWidth, innerHeight, 1));
    width = canvas.width = Math.round(innerWidth * fit); height = canvas.height = Math.round(innerHeight * fit);
    for (const s of small) { s.canvas.width = Math.ceil(width / s.shrink); s.canvas.height = Math.ceil(height / s.shrink); }
    place();
  }

  // Drawing

  function trace(c, points, shrink) {
    c.beginPath();
    if (!points.length) return;
    c.moveTo(points[0][0] / shrink, points[0][1] / shrink);
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], [nx, ny] = points[i + 1];
      c.quadraticCurveTo(x / shrink, y / shrink, (x + nx) / 2 / shrink, (y + ny) / 2 / shrink);
    }
    const end = points[points.length - 1];
    c.lineTo(end[0] / shrink, end[1] / shrink);
  }

  // A pure blue or purple is too dark to glow, so every color gets some light mixed in.
  function bright(color, white) {
    const light = (color[0] * .3 + color[1] * .59 + color[2] * .11) / 255;
    const mix = Math.min(1, white + Math.max(0, .42 - light) * .7);
    return `rgb(${color.map(v => Math.round(v + (255 - v) * mix)).join()})`;
  }

  const sprites = new Map();
  function sprite(color) {
    if (!sprites.has(color)) {
      const s = document.createElement("canvas"), c = s.getContext("2d");
      s.width = s.height = 64;
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, "#fff"); g.addColorStop(.16, "#fff"); g.addColorStop(.32, color); g.addColorStop(1, color.replace("rgb(", "rgba(").replace(")", ",0)"));
      c.globalAlpha = .9; c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      sprites.set(color, s);
    }
    return sprites.get(color);
  }

  function glowAt(x, y, size, color, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite(color), x - size, y - size, size * 2, size * 2);
  }

  function spark(x, y, color, speed) {
    if (sparks.length >= 220 * detail || (calm && Math.random() > .2)) return;
    const way = Math.random() * 6.283, force = speed * (.3 + Math.random());
    sparks.push({ x, y, dx: Math.cos(way) * force, dy: Math.sin(way) * force - unit * 2, life: 1, fade: .7 + Math.random() * 1.1, size: unit * (.5 + Math.random() * 1.3), color });
  }

  function drawExample(example, now) {
    const since = (now - example.since) / 1000;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = Math.min(1, since / .8) * (example.dim ? .75 : 1);
    ctx.drawImage(example.ghost, ...example.corner);
    // The guide runs along the shape, then waits a moment before it goes again.
    const time = Math.min(5, Math.max(2.2, example.length / 75)), beat = since % (time + .9);
    if (beat > time) return;
    const part = beat / time, eased = part * part * (3 - 2 * part), points = example.points;
    const strength = Math.min(1, part * 10, (1 - part) * 10) * (example.dim ? .7 : 1);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 9; i >= 0; i--) {
      const index = Math.floor((eased - i * .008) * (points.length - 1));
      if (index < 0) continue;
      const [x, y] = example.at(points[index]);
      glowAt(x, y, unit * (i ? 3.2 - i * .25 : 5), "rgb(207,214,255)", strength * (i ? .22 * (1 - i / 10) : 1));
    }
  }

  function drawInk(now, step) {
    for (const s of small) s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
    const lines = [];
    for (const stroke of strokes) {
      const waiting = stroke.points.length - stroke.shown;
      if (waiting > 0) stroke.shown = Math.min(stroke.points.length, stroke.shown + Math.max(waiting, 4) * step / LAG);
      if (stroke.done && !stroke.doneAt && waiting <= 0) stroke.doneAt = now;
      const age = stroke.doneAt ? (now - stroke.doneAt) / 1000 : 0;
      stroke.alpha = age < stroke.hold ? 1 : Math.max(0, 1 - (age - stroke.hold) / FADE);
      const seen = stroke.points.slice(0, Math.ceil(stroke.shown)).map(p => stroke.at(p));
      if (!seen.length) continue;
      const tip = seen[seen.length - 1];
      if (!stroke.doneAt) for (let i = 0; i < 2 * detail; i++) spark(tip[0], tip[1], stroke.glow, unit * 9);
      if (stroke.alpha < 1) for (let i = 0; i < 3 * detail; i++) { const p = seen[Math.floor(Math.random() * seen.length)]; spark(p[0], p[1], stroke.glow, unit * 6); }
      lines.push([stroke, seen, tip]);
    }
    strokes = strokes.filter(s => s.alpha > 0);
    if (!lines.length) return;
    // Bloom: the ink is drawn again on tiny canvases, and stretching those makes a soft light.
    for (const s of small) {
      s.ctx.globalCompositeOperation = "lighter";
      s.ctx.lineCap = s.ctx.lineJoin = "round";
      for (const [stroke, seen] of lines) {
        trace(s.ctx, seen, s.shrink);
        s.ctx.globalAlpha = stroke.alpha * (s.shrink > 8 ? .55 : .75);
        s.ctx.strokeStyle = stroke.glow;
        s.ctx.lineWidth = Math.max(1.4, unit * (s.shrink > 8 ? 9 : 4.6) / s.shrink);
        s.ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = calm ? .9 : .86 + .14 * Math.sin(now / 260);
    ctx.imageSmoothingQuality = "high";
    for (const s of small) ctx.drawImage(s.canvas, 0, 0, s.canvas.width * s.shrink, s.canvas.height * s.shrink);
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [stroke, seen, tip] of lines) {
      trace(ctx, seen, 1);
      ctx.globalAlpha = stroke.alpha * .9; ctx.strokeStyle = stroke.glow; ctx.lineWidth = unit * 1.9; ctx.stroke();
      ctx.globalAlpha = stroke.alpha; ctx.strokeStyle = stroke.core; ctx.lineWidth = unit * .75; ctx.stroke();
      if (!stroke.doneAt) glowAt(tip[0], tip[1], unit * 6.5, stroke.glow, 1);
    }
  }

  function drawSparks(step) {
    ctx.globalCompositeOperation = "lighter";
    for (const s of sparks) {
      s.x += s.dx * step; s.y += s.dy * step; s.dy += unit * 7 * step; s.life -= step * s.fade;
      if (s.life > 0) glowAt(s.x, s.y, s.size * (.5 + s.life), s.color, s.life);
    }
    sparks = sparks.filter(s => s.life > 0);
  }

  // What the beams of a battle are drawn with.
  const tools = {
    ctx, glowAt, spark, measure,
    get width() { return width; }, get height() { return height; }, get unit() { return unit; }, get detail() { return detail; },
    // A place on a side's example, from 0 at its start to 1 at its end.
    spot(part, side) {
      const slot = slots[side] || slots[0];
      return slot ? slot.at(slot.points[Math.floor(part * (slot.points.length - 1))]) : [width / 2, height * .45];
    },
  };

  function frame(now) {
    const step = Math.min(.1, (now - last) / 1000);
    last = now;
    // A slow TV gets fewer sparks.
    slow = slow * .95 + (step > .03 ? .05 : 0);
    if (slow > .6 && detail > .25) { detail /= 2; slow = 0; }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);
    for (const slot of slots) drawExample(slot, now);
    Gate.draw(tools, now, step);
    drawInk(now, step);
    Duel.draw(tools, now, step);
    drawSparks(step);
    if (!calm && Math.random() < .05 * detail) spark(Math.random() * width, height * (.3 + Math.random() * .6), "rgb(255,217,138)", unit * 3);
    requestAnimationFrame(frame);
  }

  addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return {
    bright, tools,
    // The shapes to show, as [{ name, path, wand }]. Without a wand, a shape is for everyone.
    examples(wanted, where, dim) {
      const moved = where !== layout;
      layout = where;
      // The middle of every card on the menu, which has the same margins in the style sheet.
      const card = (.95 - .014 * (wanted.length - 1)) / wanted.length;
      if (where === "menu") LAYOUTS.menu.x = wanted.map((_, i) => .025 + card / 2 + i * (card + .014));
      const next = wanted.map((w, i) => {
        const old = slots[i];
        if (old && old.name === w.name && old.wand === w.wand) return old;
        // A new shape shouldn't have the last drawing over it for long.
        if (old && old.wand) for (const s of strokes) if (s.wand === old.wand) s.hold = .15;
        return { ...measure(w.path), name: w.name, wand: w.wand, since: performance.now() };
      });
      const same = !moved && next.length === slots.length && next.every((s, i) => s === slots[i]);
      slots = next;
      for (const s of slots) s.dim = dim;
      if (!same) place();
    },
    begin(wand, number = 0) {
      strokes = strokes.filter(s => s.wand !== wand.id);
      const { ink, hold } = LAYOUTS[layout];
      const slot = ink ? null : slots.find(s => !s.wand || s.wand === wand.id);
      if (!ink && slots.length && !slot) return;  // Not in this duel.
      // One millimeter of wand is the same size for the whole stroke, and it starts where the example starts.
      const size = unit * (ink ? ink.size : 1) / wand.scale;
      const [x, y] = slot ? slot.at(slot.points[0]) : ink ? [width * ink.x[number % ink.x.length], height * ink.y] : [width / 2, height * .45];
      strokes.push({ wand: wand.id, points: [], shown: 0, alpha: 1, hold: hold || HOLD, at: p => [x + p[0] * size, y + p[1] * size],
        glow: bright(wand.color, .12), core: bright(wand.color, .82) });
    },
    draw(id, points) { const s = strokes.find(s => s.wand === id && !s.done); if (s) s.points.push(...points); },
    end(id) { const s = strokes.find(s => s.wand === id && !s.done); if (s) s.done = true; },
    celebrate(color, id) {
      const slot = slots.find(s => !s.wand || s.wand === id);
      if (!slot) return;
      const glow = bright(color, .12);
      for (let i = 0; i < 150 * detail; i++) {
        const [x, y] = slot.at(slot.points[Math.floor(Math.random() * slot.points.length)]);
        spark(x, y, i % 3 ? glow : "rgb(255,224,138)", unit * 34);
      }
    },
  };
})();
