// Hold the Gate: the castle, the creatures with their spells, and the magic that banishes them.
"use strict";

const Gate = (() => {
  const LANES = [{ plate: .245, foe: .425 }, { plate: .56, foe: .75 }];  // In the air and on the ground, as parts of the height.
  const FROM = .93, TO = .25;    // Where a creature starts, and where it stands at the gate, as parts of the width.
  const BOLT = .4, BEAM = { grow: .45, hold: .9, fade: .7 };  // Seconds.
  const WHITE = "rgb(255,255,255)", DUST = "rgb(190,150,255)", STONE = "rgb(255,150,110)";
  let view = null, wands = new Map(), shapes = {}, foes = new Map(), setAt = 0, bolts = [], beams = [], shake = 0, dust = 0, plateSize = 0;

  const picture = (wide, high, inside) => {
    const image = new Image();
    image.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${wide * 2}" height="${high * 2}" viewBox="0 0 ${wide} ${high}">${inside}</svg>`);
    return image;
  };
  const eyes = (x1, x2, y, color = "#ffe14d") => `<g fill="${color}"><circle cx="${x1}" cy="${y}" r="5.5"/><circle cx="${x2}" cy="${y}" r="5.5"/></g><g fill="#190a2c"><circle cx="${x1 - 1.6}" cy="${y}" r="2.3"/><circle cx="${x2 - 1.6}" cy="${y}" r="2.3"/></g>`;
  const FLYERS = [
    // A bat
    picture(140, 100, `<path fill="#5b2f9e" stroke="#c9a3ff" stroke-width="2" d="M56 50C40 20 18 16 4 26C14 32 16 42 14 54C24 48 32 52 36 62C42 56 50 58 56 66ZM84 50C100 20 122 16 136 26C126 32 124 42 126 54C116 48 108 52 104 62C98 56 90 58 84 66Z"/><path fill="#7a45c9" stroke="#d9bcff" stroke-width="2" d="M52 40L54 20L64 32H76L86 20L88 40C94 60 84 80 70 80C56 80 46 60 52 40Z"/>${eyes(62, 78, 46)}<path fill="#fff" d="M62 60h5l-2.500 7ZM73 60h5l-2.500 7Z"/>`),
    // A wisp
    picture(110, 110, `<path fill="#2f8f9e" fill-opacity=".85" stroke="#a8fff2" stroke-width="2" d="M22 50C22 20 40 8 56 8C76 8 90 24 90 50V96C84 104 78 90 72 98C66 106 60 90 54 98C48 106 42 90 36 98C28 104 22 100 22 90Z"/><path fill="#cffff8" opacity=".35" d="M32 46C32 28 42 18 54 17C42 24 40 36 40 60Z"/>${eyes(46, 66, 46, "#f4fffd")}<ellipse cx="55" cy="66" rx="6" ry="9" fill="#0d3140"/>`),
  ];
  const WALKERS = [
    // An imp
    picture(120, 120, `<path fill="#a33a2f" stroke="#ffb08a" stroke-width="2" d="M36 40C26 30 24 18 28 8C34 18 42 24 50 26C56 24 64 24 70 26C78 24 86 18 92 8C96 18 94 30 84 40C90 52 88 62 82 70C94 78 96 96 90 112H74L70 102H50L46 112H30C24 96 26 78 38 70C32 62 30 52 36 40Z"/>${eyes(49, 71, 48)}<path fill="none" stroke="#3b0d12" stroke-width="3" stroke-linecap="round" d="M46 64Q60 74 74 62"/><path fill="#fff" d="M52 66l3 7 3-5ZM64 68l3 5 2-7Z"/><path fill="none" stroke="#a33a2f" stroke-width="5" stroke-linecap="round" d="M90 96C106 98 110 86 104 78"/>`),
    // A slime
    picture(130, 100, `<path fill="#3f8f3a" stroke="#c4ff9a" stroke-width="2" d="M10 90C6 66 22 60 28 44C34 24 48 12 66 12C88 12 98 28 104 46C110 62 124 68 120 90C104 98 26 98 10 90Z"/><path fill="#dcffbf" opacity=".4" d="M36 48C40 32 50 22 64 21C52 30 48 40 46 54Z"/>${eyes(56, 78, 46)}<path fill="none" stroke="#123b14" stroke-width="3.500" stroke-linecap="round" d="M50 66Q66 78 84 64"/><g fill="#c4ff9a" opacity=".5"><circle cx="96" cy="74" r="5"/><circle cx="34" cy="78" r="4"/><circle cx="84" cy="84" r="3"/></g>`),
    // A spider
    picture(150, 100, `<g fill="none" stroke="#8d7bd6" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M52 56L28 30L10 92M56 62L36 46L28 94M98 56L122 30L140 92M94 62L114 46L122 94"/></g><ellipse cx="82" cy="52" rx="34" ry="28" fill="#372a78" stroke="#b9a8ff" stroke-width="2"/><path fill="#ff7ab8" d="M82 34l7 10-7 10-7-10Z"/><circle cx="58" cy="64" r="20" fill="#4a3a99" stroke="#b9a8ff" stroke-width="2"/>${eyes(50, 66, 60, "#ff8fa0")}<path fill="#fff" d="M52 74h4l-2 7ZM60 74h4l-2 7Z"/>`),
  ];
  const CASTLE = picture(300, 560, `
    <defs><linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#3a3170"/><stop offset=".5" stop-color="#6d62ad"/><stop offset="1" stop-color="#2c2459"/></linearGradient>
    <linearGradient id="d" x1="0" x2="1"><stop offset="0" stop-color="#5a3216"/><stop offset=".5" stop-color="#96602c"/><stop offset="1" stop-color="#4a2811"/></linearGradient>
    <radialGradient id="w"><stop offset="0" stop-color="#fff2b0"/><stop offset="1" stop-color="#f09a3a"/></radialGradient></defs>
    <g stroke="#15103a" stroke-width="3">
      <path fill="url(#s)" d="M60 200H240V560H60Z"/><path fill="url(#s)" d="M56 200V168H84V184H108V168H136V184H164V168H192V184H216V168H244V200Z"/>
      <path fill="url(#s)" d="M8 110H92V560H8ZM208 110H292V560H208Z"/><path fill="url(#s)" d="M0 110V78H20V94H40V78H60V94H80V78H100V110ZM200 110V78H220V94H240V78H260V94H280V78H300V110Z"/>
      <path fill="#7a2f8f" d="M50 78V20L88 34L50 46M250 78V20L288 34L250 46" stroke="#e0a94a"/>
      <path fill="url(#w)" d="M38 160Q50 138 62 160V192H38ZM238 160Q250 138 262 160V192H238Z"/>
    </g>
    <path fill="#15103a" d="M92 560V380C92 330 118 304 150 304C182 304 208 330 208 380V560Z"/>
    <path fill="url(#d)" stroke="#2b1608" stroke-width="3" d="M100 560V382C100 336 122 312 150 312C178 312 200 336 200 382V560Z"/>
    <path stroke="#2b1608" stroke-width="3" d="M150 312V560M125 322V560M175 322V560"/>
    <g fill="#c98d3c" stroke="#2b1608"><path d="M100 400H200V414H100ZM100 500H200V514H100Z"/><circle cx="141" cy="456" r="6"/><circle cx="159" cy="456" r="6"/></g>
    <g stroke="#1d1647" stroke-width="2" opacity=".6"><path d="M12 240H44M56 280H88M12 330H50M40 390H88M12 440H48M50 500H88M212 230H250M254 290H288M212 340H246M250 400H288M212 460H252M240 520H288M110 230H150M160 262H200M112 282H140"/></g>`);

  const heart = (c, x, y, size) => {
    c.beginPath(); c.moveTo(x, y + size);
    c.bezierCurveTo(x - size * 1.5, y, x - size, y - size, x, y - size * .35);
    c.bezierCurveTo(x + size, y - size, x + size * 1.5, y, x, y + size);
  };

  // The shape and the name that a creature carries. Drawn once, because the canvas is redrawn all the time.
  function makePlate(m, foe) {
    const size = m.height * .21, unit = size / 112, plate = document.createElement("canvas"), c = plate.getContext("2d");
    const wide = plate.width = Math.ceil(size * 1.12), text = m.height * .037;
    c.font = `700 ${text}px Almendra, serif`;
    let lines = [foe.title];
    if (c.measureText(foe.title).width > wide * 1.05 && foe.title.includes(" ")) {
      const words = foe.title.split(" ");
      const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
      const longest = pair => Math.max(...pair.map(l => c.measureText(l).width));
      lines = cuts.sort((a, b) => longest(a) - longest(b))[0];
    }
    const fit = Math.min(1, wide * .96 / Math.max(...lines.map(l => c.measureText(l).width))), row = text * fit;
    const high = plate.height = Math.ceil(size * .9 + row * lines.length + text * .3);
    c.fillStyle = "rgba(12,8,38,.72)"; c.strokeStyle = "rgba(224,169,74,.6)"; c.lineWidth = Math.max(1, unit);
    c.beginPath(); c.roundRect(1, 1, wide - 2, high - 2, size * .09); c.fill(); c.stroke();
    const shape = m.measure(shapes[foe.spell]);
    const at = ([x, y]) => [wide / 2 + (x - shape.x) * unit * .96, size * .46 + (y - shape.y) * unit * .96];
    c.lineCap = c.lineJoin = "round";
    c.beginPath(); shape.points.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...at(p)));
    c.shadowColor = "#a9a4ff"; c.shadowBlur = unit * 7; c.strokeStyle = "#a59fff"; c.lineWidth = unit * 7; c.stroke();
    c.shadowBlur = 0; c.strokeStyle = "#fff"; c.lineWidth = unit * 3; c.stroke();
    c.fillStyle = "#f0c869"; c.beginPath(); c.arc(...at(shape.points[0]), unit * 5.5, 0, 7); c.fill();
    c.font = `700 ${row}px Almendra, serif`; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#ffe9b0";
    lines.forEach((line, i) => c.fillText(line, wide / 2, size * .9 + row * (i + .8)));
    return { plate, at, points: shape.points, length: shape.length };
  }

  function set(next, known, age, all) {
    const was = view;
    view = next; wands = known; shapes = all;
    if (!view) { foes.clear(); bolts = []; beams = []; shake = 0; return; }
    setAt = performance.now() - (age || 0) * 1000;
    const here = new Set(view.foes.map(f => f.id)), fell = view.fell, fight = was && view.phase !== "idle";
    const struck = [];
    for (const [id, foe] of foes) {
      if (here.has(id) || foe.end) continue;
      if (!fight) { foes.delete(id); continue; }
      foe.end = { age: 0, way: "gate" };
      if (fell && fell.ids.includes(id)) { struck.push(foe); foe.end.way = "wait"; }
      else { shake = 1; Sound.play("struck"); }
    }
    if (struck.length) {
      const wand = wands.get(fell.wand), color = wand ? Magic.bright(wand.color, .12) : WHITE;
      if (fell.beam) beams.push({ foes: struck, color, age: 0 });
      else bolts.push({ foe: struck[0], color, age: 0 });
    }
    for (const f of view.foes) {
      const old = foes.get(f.id);
      if (old) old.at = f.at;
      else {
        if (was) Sound.play("creature");
        foes.set(f.id, { ...f, shown: f.at, born: performance.now() });
      }
    }
  }

  function draw(m, now, step) {
    if (!view) return;
    const c = m.ctx, W = m.width, H = m.height, ground = H * .83;
    if (plateSize !== H) { plateSize = H; for (const foe of foes.values()) foe.plate = null; }
    const fallen = view.phase === "over";
    c.globalCompositeOperation = "source-over"; c.globalAlpha = 1;

    // The road
    const road = c.createLinearGradient(0, H * .77, 0, ground + H * .03);
    road.addColorStop(0, "rgba(58,40,110,0)"); road.addColorStop(.5, "rgba(70,50,130,.75)"); road.addColorStop(1, "rgba(30,20,70,0)");
    c.fillStyle = road; c.fillRect(0, H * .77, W, H * .09);

    // The castle, which trembles when it's struck and sinks when it falls
    shake = Math.max(0, shake - step * 1.6);
    dust = fallen ? Math.min(1, dust + step * .8) : 0;
    const high = H * .66, wide = high * 300 / 560, x = W * .012 + Math.sin(now / 28) * shake * W * .006;
    if (CASTLE.complete) {
      c.save();
      c.beginPath(); c.rect(0, 0, W, ground + 2); c.clip();
      c.translate(x + wide / 2, ground + dust * H * .16); c.rotate(-dust * .09);
      c.drawImage(CASTLE, -wide / 2, -high, wide, high);
      c.restore();
    }
    if (shake > 0 || (fallen && dust < 1)) {
      c.globalCompositeOperation = "lighter";
      m.glowAt(x + wide / 2, ground - high * .25, wide * .8, STONE, Math.max(shake, 1 - dust) * .35);
      for (let i = 0; i < 3 * m.detail; i++) m.spark(x + Math.random() * wide, ground - Math.random() * high * .5, STONE, m.unit * 14);
      c.globalCompositeOperation = "source-over";
    }
    for (let i = 0; i < view.most && !fallen; i++) {
      const size = H * .016, hx = W * .012 + wide / 2 + (i - (view.most - 1) / 2) * size * 2.9;
      heart(c, hx, ground - high * .56, size);
      c.globalAlpha = 1; c.fillStyle = i < view.hearts ? "#ff4d6d" : "rgba(10,8,32,.85)"; c.fill();
      c.strokeStyle = i < view.hearts ? "#ffd0d8" : "#7a6fae"; c.lineWidth = Math.max(1, size * .16); c.stroke();
    }

    const since = Math.max(0, now - setAt) / 1000;
    for (const [id, foe] of foes) {
      // The app sends a place and a pace, and the steps in between are made here.
      if (!foe.end) foe.shown += (Math.min(1, foe.at + view.pace * since) - foe.shown) * Math.min(1, step * 7);
      const lane = LANES[foe.lane], kinds = foe.lane ? WALKERS : FLYERS, image = kinds[id % kinds.length];
      const lived = Math.max(0, now - foe.born);  // A frame's clock can be a little behind the message's.
      const fx = W * (FROM + (TO - FROM) * foe.shown), beat = now / 1000 * (foe.lane ? 5 : 3) + id;
      const fy = H * lane.foe + (foe.lane ? -Math.abs(Math.sin(beat)) * H * .012 : Math.sin(beat) * H * .014);
      foe.x = fx; foe.y = fy;
      let alpha = Math.min(1, lived / 500), grow = 1;
      if (foe.end && foe.end.way !== "wait") {
        foe.end.age += step;
        const part = foe.end.age / .45;
        if (part >= 1) { foes.delete(id); continue; }
        alpha = 1 - part; grow = 1 + part * .5;
      }
      const tall = H * .13 * grow, broad = tall * (image.naturalWidth / image.naturalHeight || 1);
      c.globalCompositeOperation = "source-over"; c.globalAlpha = alpha;
      if (image.complete) c.drawImage(image, fx - broad / 2, fy - tall / 2, broad, tall);
      if (foe.end) continue;
      foe.plate = foe.plate || makePlate(m, foe);
      const { plate, at, points, length } = foe.plate, left = fx - plate.width / 2, top = H * lane.plate - plate.height / 2;
      c.drawImage(plate, left, top);
      // A light runs along the shape to show which way to draw it.
      const time = Math.min(4, Math.max(1.8, length / 80)), part = (lived / 1000 % (time + .7)) / time;
      if (part > 1) continue;
      c.globalCompositeOperation = "lighter";
      const [px, py] = at(points[Math.floor(part * (points.length - 1))]);
      m.glowAt(left + px, top + py, H * .017, "rgb(255,217,138)", 1);
    }

    c.globalCompositeOperation = "lighter";
    const tipX = x + wide * .5, tipY = ground - high * .74;
    const burst = (foe, color) => {
      foe.end = { age: 0, way: "gone" };
      Sound.play("banish");
      for (let i = 0; i < 46 * m.detail; i++) m.spark(foe.x, foe.y, i % 3 ? color : DUST, m.unit * 26);
      m.glowAt(foe.x, foe.y, H * .12, color, .8);
    };

    for (const b of bolts) {
      b.age += step;
      const part = Math.min(1, b.age / BOLT);
      for (let i = 0; i < 16; i++) {
        const p = Math.max(0, part - i * .018), arc = Math.sin(p * 3.14) * H * .09;
        m.glowAt(tipX + (b.foe.x - tipX) * p, tipY + (b.foe.y - tipY) * p - arc, H * (.034 - i * .0016), i ? b.color : WHITE, .9 - i * .05);
      }
      if (part >= 1) burst(b.foe, b.color);
    }
    bolts = bolts.filter(b => b.age < BOLT);

    for (const b of beams) {
      // The white beam: one curve from the castle through every creature and out of the picture.
      if (!b.path) {
        const stops = [[tipX, tipY], ...b.foes.map(f => [f.x, f.y]).sort((p, q) => p[0] - q[0]), [W * 1.06, H * .5]];
        b.path = [];
        for (let i = 0; i < stops.length - 1; i++) for (let j = 0; j < 14; j++) {
          const t = j / 14, ease = t * t * (3 - 2 * t), [p, q] = [stops[i], stops[i + 1]];
          b.path.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * ease]);
        }
        b.path.push(stops[stops.length - 1]);
      }
      b.age += step;
      const head = Math.min(1, b.age / BEAM.grow), seen = b.path.slice(0, Math.max(2, Math.ceil(head * b.path.length)));
      const fade = 1 - Math.max(0, Math.min(1, (b.age - BEAM.grow - BEAM.hold) / BEAM.fade)), tip = seen[seen.length - 1];
      const swell = 1 + .12 * Math.sin(now / 90);
      c.lineCap = c.lineJoin = "round";
      c.beginPath(); seen.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...p));
      for (const [size, strong, color] of [[.11, .1, "rgb(200,214,255)"], [.07, .22, "rgb(214,224,255)"], [.04, .6, "rgb(232,238,255)"], [.022, 1, WHITE]]) {
        c.globalAlpha = strong * fade; c.strokeStyle = color; c.lineWidth = H * size * swell * (.4 + .6 * fade); c.stroke();
      }
      m.glowAt(tipX, tipY, H * .1 * swell, WHITE, fade);
      if (head < 1) m.glowAt(tip[0], tip[1], H * .09, WHITE, 1);
      for (let i = 0; i < 4 * m.detail; i++) { const p = seen[Math.floor(Math.random() * seen.length)]; m.spark(p[0], p[1], i % 4 ? WHITE : b.color, m.unit * 20); }
      for (const foe of b.foes) if (foe.end.way === "wait" && (tip[0] >= foe.x || head >= 1)) burst(foe, WHITE);
    }
    beams = beams.filter(b => b.age < BEAM.grow + BEAM.hold + BEAM.fade);
  }

  return { set, draw };
})();
