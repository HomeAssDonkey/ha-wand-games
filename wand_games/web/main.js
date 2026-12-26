// Listens to the app and puts what it says on the screen.
"use strict";

(async () => {
  const $ = id => document.getElementById(id);
  const wands = new Map();
  let shapes = {}, before = "", idleTimer = 0;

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
      item.textContent = w.name + (w.connected ? "" : " (not connected)");
      item.className = w.connected ? "on" : "";
      item.style.setProperty("--wand", Magic.bright(w.color, .12));
      return item;
    }));
  }

  function show(state) {
    listWands(state.wands);
    const v = state.view, wand = wands.get(v.wand);
    clearTimeout(idleTimer);
    Magic.example(v.spell || null, v.spell && shapes[v.spell]);
    Magic.dim(v.phase === "turn");
    tries(v.phase === "turn" ? v.tries - v.attempt + 1 : 0, v.phase === "turn" ? v.tries : 0);
    if (!state.online) say("Wand Games", null, "Waiting for Home Assistant...");
    else if (!state.wands.length) say("Wand Games", null, "No wands found in Home Assistant");
    else if (v.phase === "idle") say("Practice", null, state.wands.some(w => w.connected) ? "Cast any spell to begin" : "Connect a wand to begin");
    else if (v.phase === "watch") say(v.title, null, "Watch the light");
    else if (v.phase === "turn") say(v.title, wand, v.note ? v.note + ". Try again!" : "Your turn!");
    else say(v.title, wand, v.note, v.result === "win");
    const now = JSON.stringify(v);
    if (v.result === "win" && now !== before && wand) Magic.celebrate(wand.color);
    before = now;
  }

  function cast(message) {
    if (JSON.parse(before || "{}").phase !== "idle") return;
    const wand = wands.get(message.wand);
    if (wand) say(message.title || "Not quite", wand, "Here we go!");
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
    say("Wand Games", null, "Connection lost, trying again...");
    if (source.readyState === EventSource.CLOSED) setTimeout(() => location.reload(), 5000);
  };
})();
