// Listens to the app and puts what it says on the screen.
"use strict";

(async () => {
  const $ = id => document.getElementById(id);
  const wands = new Map();
  let shapes = {}, before = "";

  function say(title, turn, note, win) {
    $("title").textContent = title;
    $("title").className = title.length > 16 ? "long" : "";
    $("turn").textContent = turn ? turn.name : "";
    $("turn").style.color = turn ? Magic.bright(turn.color, .35) : "";
    $("note").textContent = note;
    $("note").className = win ? "win" : "";
  }

  function tries(left, all) {
    $("tries").replaceChildren(...Array.from({ length: all }, (_, i) => {
      const gem = document.createElement("i");
      if (i < left) gem.className = "left";
      return gem;
    }));
  }

  function listWands(list) {
    wands.clear();
    $("wands").replaceChildren(...list.map(w => {
      wands.set(w.id, w);
      const item = document.createElement("li");
      item.textContent = w.name + (w.connected ? "" : " (slumbering)");
      item.className = w.connected ? "on" : "";
      item.style.setProperty("--wand", Magic.bright(w.color, .12));
      return item;
    }));
  }

  function practice(v, state, isNew) {
    const wand = wands.get(v.wand);
    tries(v.phase === "turn" ? v.tries - v.attempt + 1 : 0, v.phase === "turn" ? v.tries : 0);
    if (v.phase === "idle") say("The Practice Hall", null, state.wands.some(w => w.connected) ? "Cast any spell, and let thy lessons begin" : "Awaken a wand, and let thy lessons begin");
    else if (v.phase === "watch") say(v.title, null, "Behold the wandering light");
    else if (v.phase === "turn") say(v.title, wand, v.note ? v.note + " Try once more!" : "Thy turn hath come!");
    else say(v.title, wand, v.note, v.result === "win");
    if (v.result === "win" && isNew && wand) Magic.celebrate(wand.color);
  }

  function banner(wand) {
    const box = $("banner");
    if (!wand || !box.hidden) return;
    const shade = part => `rgb(${wand.color.map(v => Math.round(v * part + 18))})`;
    box.style.setProperty("--light", shade(.5));
    box.style.setProperty("--dark", shade(.24));
    box.style.setProperty("--glow", Magic.bright(wand.color, .1));
    $("champion").textContent = wand.name;
    box.style.setProperty("--size", "15vmin");
    box.hidden = false;
    // A long name shrinks to fit the ribbon.
    const room = box.clientWidth * .86, wide = $("champion").scrollWidth;
    const range = document.createRange();
    range.selectNodeContents($("champion"));
    const text = Math.max(range.getBoundingClientRect().width, wide > box.clientWidth ? wide : 0);
    if (text > room) box.style.setProperty("--size", `${15 * room / text}vmin`);
  }

  const NAMES = { battle: "Wizards' Duel", blitz: "Spellstorm" };

  function battle(v, state) {
    const game = NAMES[v.game], wand = wands.get(v.wand), by = wands.get(v.by), name = wand ? wand.name : "";
    for (const side of ["left", "right"]) {
      const w = wands.get(v[side]);
      $(side).textContent = w ? w.name : "?";
      $(side).style.color = w ? Magic.bright(w.color, .35) : "";
    }
    $("duel").hidden = v.phase === "over" || !v.left;
    if (v.phase === "idle") {
      const enough = state.wands.filter(w => w.connected).length > 1;
      say(game, null, v.left ? "Who dares answer the challenge? Cast any spell!" : enough ? "The first two to cast a spell shall duel" : "Awaken two wands, and let the duel begin");
    } else if (v.phase === "ready") say(game, null, v.note);
    else if (v.phase === "round") say(v.title, null, by ? `${by.name} ${v.note}` : "Be thou the first to conjure it!");
    else if (v.phase === "won") say(v.title, null, `${name} hath bested the foe!`, true);
    else if (v.phase === "nobody") say(v.title, null, v.note);
    else if (v.phase === "play") say(game, null, "");
    else if (v.phase === "paused") say(v.title || game, null, `${name} hath fallen silent. Awaken thy wand!`);
    else {
      say("Victory!", null, "");
      banner(wand);
    }
    $("duel").hidden ||= Boolean(v.spells);
    for (const [i, side] of ["left", "right"].entries()) {
      const box = $(`${side}-spell`), w = wands.get(v[side]);
      box.hidden = !v.spells;
      if (box.hidden) continue;
      const [spell, name, note] = box.children;
      spell.textContent = v.titles[i];
      name.textContent = w ? w.name : "";
      name.style.color = w ? Magic.bright(w.color, .35) : "";
      note.textContent = v.notes[i];
    }
  }

  // What to show in the background, and where.
  function examples(v) {
    const two = v.game === "blitz";
    const list = v.spells ? v.spells.map((name, i) => ({ name, path: shapes[name], wand: v[["left", "right"][i]] }))
      : v.spell ? [{ name: v.spell, path: shapes[v.spell] }] : [];
    Magic.examples(list, two ? "blitz" : v.game === "battle" ? "battle" : "one", ["turn", "round", "play"].includes(v.phase));
  }

  function show(state) {
    listWands(state.wands);
    const v = state.view, now = JSON.stringify(v), first = before === "";
    const fighting = v.game in NAMES, last = JSON.parse(before || "{}");
    document.body.classList.toggle("battle", fighting);
    Duel.set(fighting && state.online ? v : null, wands, first);
    if (fighting && !first && v.wins > (last.wins || 0) && wands.has(v.wand)) Magic.celebrate(wands.get(v.wand).color, v.wand);
    examples(v);
    $("left-spell").hidden = $("right-spell").hidden = true;
    $("duel").hidden = true;
    if (v.phase !== "over") $("banner").hidden = true;
    tries(0, 0);
    if (!state.online) say("Wand Games", null, "Summoning the spirits of Home Assistant...");
    else if (!state.wands.length) say("Wand Games", null, "Alas, no wands dwell in Home Assistant");
    else ({ practice, battle, blitz: battle })[v.game](v, state, now !== before);
    before = now;
  }

  function cast(message) {
    const view = JSON.parse(before || "{}");
    if (view.phase !== "idle" || view.game !== "practice") return;
    const wand = wands.get(message.wand);
    if (wand) say(message.title || "Fizzled!", wand, "Let the lessons begin!");
  }

  function drawn(message) {
    if (message.new && wands.has(message.wand)) Magic.begin(wands.get(message.wand));
    if (message.points) Magic.draw(message.wand, message.points);
    if (message.done) Magic.end(message.wand);
  }

  // Relative addresses, so the page also works inside Home Assistant.
  shapes = await (await fetch("web/shapes.json")).json();
  const source = new EventSource("events");
  source.onmessage = event => {
    const message = JSON.parse(event.data);
    ({ state: show, ink: drawn, cast })[message.type](message);
  };
  source.onerror = () => {
    say("Wand Games", null, "The enchantment is broken. Weaving it anew...");
    if (source.readyState === EventSource.CLOSED) setTimeout(() => location.reload(), 5000);
  };
})();
