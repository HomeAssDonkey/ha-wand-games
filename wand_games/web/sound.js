// Every sound is made here from tones and noise, so there are no sound files.
"use strict";

const Sound = (() => {
  const LOUD = 1.5;      // At full volume.
  const AGAIN = .06;     // Seconds before the same sound may start again.
  const last = new Map();
  let context = null, studio = null, volume = 0, glimmer = 0, onBlocked = () => {};

  // What the sounds go through: a hall's echo, and a limiter so that many at once don't crackle.
  function build(c) {
    const out = c.createGain(), dry = c.createGain(), wet = c.createGain(), hall = c.createConvolver(), limiter = c.createDynamicsCompressor();
    const echo = c.createBuffer(2, Math.floor(c.sampleRate * 1.5), c.sampleRate);
    for (const side of [0, 1]) {
      const data = echo.getChannelData(side);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3.2;
    }
    hall.buffer = echo; wet.gain.value = .32;
    limiter.threshold.value = -14; limiter.ratio.value = 12; limiter.attack.value = .003; limiter.release.value = .2;
    dry.connect(limiter); dry.connect(hall); hall.connect(wet); wet.connect(limiter); limiter.connect(out); out.connect(c.destination);
    const hiss = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return { c, out, into: dry, hiss };
  }

  function swell(gain, at, attack, length, strong) {
    gain.setValueAtTime(.0001, at);
    gain.exponentialRampToValueAtTime(strong, at + attack);
    gain.exponentialRampToValueAtTime(.0001, at + length);
  }

  function tone(s, at, from, length, { to = from, type = "sine", strong = .2, attack = .008 } = {}) {
    const o = s.c.createOscillator(), g = s.c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + length);
    swell(g.gain, at, attack, length, strong);
    o.connect(g); g.connect(s.into); o.start(at); o.stop(at + length + .02);
  }

  function noise(s, at, from, length, { to = from, sharp = 1, strong = .3, attack = .01, type = "bandpass" } = {}) {
    const n = s.c.createBufferSource(), f = s.c.createBiquadFilter(), g = s.c.createGain();
    n.buffer = s.hiss; n.loop = true;
    f.type = type; f.Q.value = sharp;
    f.frequency.setValueAtTime(from, at);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + length);
    swell(g.gain, at, attack, length, strong * 1.9);  // The filter takes most of it away.
    n.connect(f); f.connect(g); g.connect(s.into); n.start(at, Math.random()); n.stop(at + length + .02);
  }

  // A small bell: a note with two quieter ones that don't quite fit above it.
  function bell(s, at, note, length = .9, strong = .16) {
    tone(s, at, note, length, { strong });
    tone(s, at, note * 2.01, length * .6, { strong: strong * .35 });
    tone(s, at, note * 3.03, length * .3, { strong: strong * .18 });
  }

  const brass = (s, at, note, length, strong = .11) => {
    for (const off of [1, 1.004, .5]) tone(s, at, note * off, length, { type: "sawtooth", strong: strong * (off === .5 ? .5 : .7), attack: .05 });
  };
  const run = (notes, step, play) => notes.forEach((n, i) => play(n, i * step));

  const EFFECTS = {
    // Every game
    draw: (s, t) => noise(s, t, 700, .45, { to: 2600, sharp: 2.5, strong: .12, attack: .12 }),
    miss(s, t) {
      tone(s, t, 330, .5, { to: 90, type: "triangle", strong: .22 });
      noise(s, t, 1600, .4, { to: 200, strong: .16 });
      tone(s, t + .16, 150, .3, { to: 62, type: "square", strong: .05 });
    },
    good: (s, t) => run([659, 784, 988, 1319], .075, (n, d) => bell(s, t + d, n, .9, .15)),
    turn: (s, t) => run([523, 784], .13, (n, d) => bell(s, t + d, n, .8, .17)),
    spell(s, t) {
      noise(s, t, 3000, .7, { to: 7000, sharp: 3, strong: .07, attack: .3 });
      run([784, 1175], .11, (n, d) => bell(s, t + .1 + d, n, 1.1, .11));
    },
    pass: (s, t) => run([494, 392, 330], .17, (n, d) => bell(s, t + d, n, .7, .12)),
    fanfare(s, t) {
      run([392, 392, 523], .15, (n, d) => brass(s, t + d, n, .2));
      for (const n of [523, 659, 784]) brass(s, t + .5, n, 1.5, .075);
      run([1047, 1319, 1568, 2093, 1568, 2093], .11, (n, d) => bell(s, t + .6 + d, n, 1, .08));
    },
    horn(s, t) { brass(s, t, 196, .45, .14); brass(s, t + .42, 294, 1.1, .14); },
    // The menu
    choose: (s, t) => run([392, 523, 659, 784, 1047], .06, (n, d) => bell(s, t + d, n, 1.1, .14)),
    wake: (s, t) => run([294, 440, 587, 880], .1, (n, d) => tone(s, t + d, n, .6, { type: "triangle", strong: .17, attack: .03 })),
    hush: (s, t) => run([880, 587, 440, 294], .1, (n, d) => tone(s, t + d, n, .6, { type: "triangle", strong: .13, attack: .03 })),
    farewell: (s, t) => run([1047, 784, 659, 523, 392], .2, (n, d) => bell(s, t + d, n, 1.5, .13)),
    // The beams of a battle
    fire(s, t) {
      noise(s, t, 300, 1, { to: 1500, sharp: .7, strong: .5, attack: .1 });
      noise(s, t + .05, 90, .9, { type: "lowpass", strong: .5, attack: .08 });
      for (let i = 0; i < 9; i++) noise(s, t + .1 + Math.random() * .8, 1800 + Math.random() * 2500, .04, { sharp: 4, strong: .3, attack: .002 });
    },
    frost(s, t) {
      noise(s, t, 5200, .9, { to: 8500, sharp: 2, strong: .13, attack: .15 });
      for (let i = 0; i < 9; i++) bell(s, t + i * .055, 1500 + Math.random() * 2300, .5, .07);
      tone(s, t, 180, .8, { to: 420, strong: .12, attack: .1 });
    },
    energy(s, t) {
      for (let i = 0; i < 12; i++) noise(s, t + i * .055 + Math.random() * .03, 1200 + Math.random() * 4500, .05, { sharp: 1.4, strong: .4, attack: .002 });
      tone(s, t, 75, .8, { to: 130, type: "sawtooth", strong: .13, attack: .03 });
      tone(s, t, 1900, .35, { to: 160, type: "square", strong: .05 });
    },
    clash(s, t) {
      tone(s, t, 130, 1.3, { to: 32, strong: .6 });
      noise(s, t, 2600, 1.1, { to: 160, sharp: .5, strong: .6, attack: .004 });
      run([330, 494, 740], 0, n => bell(s, t, n, 1.6, .1));
    },
    // Hold the Gate
    creature(s, t) {
      const deep = 85 + Math.random() * 70;
      tone(s, t, deep * 1.5, .5, { to: deep, type: "sawtooth", strong: .07, attack: .07 });
      noise(s, t, 380, .45, { to: 200, sharp: 3, strong: .14, attack: .08 });
    },
    bolt(s, t) {
      tone(s, t, 420, .38, { to: 1700, type: "triangle", strong: .16, attack: .03 });
      noise(s, t, 900, .4, { to: 5200, sharp: 2, strong: .2, attack: .06 });
    },
    banish(s, t) {
      noise(s, t, 2400, .5, { to: 280, sharp: .8, strong: .36, attack: .004 });
      tone(s, t, 520, .35, { to: 70, strong: .24 });
      run([988, 1319, 1760], .05, (n, d) => bell(s, t + d, n, .5, .08));
    },
    gem: (s, t, step = 0) => bell(s, t + .3, 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24][Math.min(10, step)] / 12), .7, .13),
    ready(s, t) {
      for (const n of [262, 392, 523, 659]) tone(s, t, n, 1.7, { type: "triangle", strong: .09, attack: .45 });
      run([784, 988, 1175, 1568], .1, (n, d) => bell(s, t + .3 + d, n, 1.2, .12));
    },
    charge(s, t) {
      tone(s, t, 110, 1.1, { to: 660, type: "sawtooth", strong: .08, attack: .5 });
      noise(s, t, 400, 1.1, { to: 6000, sharp: 2, strong: .18, attack: .7 });
    },
    beam(s, t) {
      tone(s, t, 65, 2, { to: 48, type: "sawtooth", strong: .3, attack: .05 });
      noise(s, t, 700, 2, { to: 3600, sharp: .6, strong: .5, attack: .12 });
      for (const n of [262, 392, 523, 784, 1047]) tone(s, t, n, 2.2, { type: "triangle", strong: .085, attack: .1 });
      tone(s, t, 110, .8, { to: 30, strong: .5 });
    },
    push(s, t) {
      noise(s, t, 260, 1, { to: 1900, sharp: .8, strong: .55, attack: .22 });
      tone(s, t, 95, .8, { to: 190, strong: .22, attack: .15 });
    },
    struck(s, t) {
      tone(s, t, 105, .7, { to: 36, strong: .75 });
      noise(s, t, 900, .3, { to: 160, sharp: .8, strong: .5, attack: .003 });
      tone(s, t, 210, .16, { to: 95, type: "square", strong: .12 });
    },
    fall(s, t) {
      for (let i = 0; i < 11; i++) {
        const at = t + i * .12 + Math.random() * .08;
        noise(s, at, 260 + Math.random() * 900, .34, { to: 110, sharp: .8, strong: .42, attack: .004 });
        tone(s, at, 60 + Math.random() * 60, .32, { to: 32, strong: .3 });
      }
      run([392, 330, 294, 220], .34, (n, d) => brass(s, t + .8 + d, n, .7, .09));
    },
  };

  function blocked() { return Boolean(context) && volume > 0 && context.state !== "running"; }

  function play(name, more) {
    if (!context || !volume || context.state !== "running") return;
    const now = context.currentTime;
    if (now - (last.get(name) ?? -9) < AGAIN) return;
    last.set(name, now);
    EFFECTS[name](studio, now + .01, more);
  }

  return {
    play, build, blocked, names: Object.keys(EFFECTS), effects: EFFECTS,
    // From 0 to 100. The first call starts the sound, if the browser lets it.
    setVolume(wanted) {
      if (wanted === volume && context) return;
      volume = wanted;
      if (!context && volume) {
        try { context = new AudioContext(); } catch { return; }
        studio = build(context);
        context.addEventListener("statechange", () => onBlocked());
        for (const kind of ["pointerdown", "keydown"]) addEventListener(kind, () => context.resume());
        context.resume().catch(() => {});
      }
      if (studio) studio.out.gain.value = LOUD * volume / 100;
    },
    // Small notes while the ink flows, higher when the wand is.
    ink(points) {
      if (!context || context.state !== "running" || !volume || !points.length || context.currentTime - glimmer < .11) return;
      glimmer = context.currentTime;
      const high = Math.max(-1, Math.min(1, -points[points.length - 1][1] / 250)), scale = [0, 2, 4, 7, 9];
      const step = Math.round((high + 1) * 5);
      tone(studio, glimmer + .01, 880 * 2 ** ((scale[step % 5] + 12 * Math.floor(step / 5)) / 12), .28, { strong: .045 });
    },
    set onBlocked(does) { onBlocked = does; },
  };
})();
