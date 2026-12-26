// The night sky and the decorations around the edges. Everything here is drawn once.
"use strict";

const Scenery = (() => {
  const box = document.getElementById("scenery");

  // The same picture every time, so the sky doesn't jump when a screen reloads.
  function dice(seed) {
    return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  }

  const star = (x, y, r, fill = "#ffe9b0") => {
    const s = r * .16;
    return `<path fill="${fill}" d="M${x} ${y - r}Q${x + s} ${y - s} ${x + r} ${y}Q${x + s} ${y + s} ${x} ${y + r}Q${x - s} ${y + s} ${x - r} ${y}Q${x - s} ${y - s} ${x} ${y - r}Z"/>`;
  };

  function sky() {
    const roll = dice(77);
    let dots = "";
    for (let i = 0; i < 150; i++) {
      const size = roll() ** 3 * 1.7 + .45;
      dots += `<circle cx="${(roll() * 1600).toFixed()}" cy="${(roll() * 900).toFixed()}" r="${size.toFixed(1)}" fill="${roll() > .7 ? "#ffe9c9" : "#cfd4ff"}" opacity="${(.25 + roll() * .6).toFixed(2)}"/>`;
    }
    for (let i = 0; i < 9; i++) dots += `<g opacity=".7">${star(Math.round(roll() * 1500 + 50), Math.round(roll() * 520 + 40), 6 + roll() * 7, "#e8e4ff")}</g>`;
    return `<svg style="inset:0;width:100%;height:100%" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="night" cx=".5" cy=".42" r=".8"><stop offset="0" stop-color="#231a55"/><stop offset=".5" stop-color="#130f38"/><stop offset="1" stop-color="#070518"/></radialGradient>
        <radialGradient id="violet"><stop offset="0" stop-color="#8a3fd1" stop-opacity=".34"/><stop offset="1" stop-color="#8a3fd1" stop-opacity="0"/></radialGradient>
        <radialGradient id="teal"><stop offset="0" stop-color="#1f9fb8" stop-opacity=".3"/><stop offset="1" stop-color="#1f9fb8" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#night)"/>
      <ellipse cx="230" cy="250" rx="520" ry="260" fill="url(#violet)" transform="rotate(-24 230 250)"/>
      <ellipse cx="1390" cy="620" rx="560" ry="280" fill="url(#violet)" transform="rotate(-24 1390 620)"/>
      <ellipse cx="1330" cy="180" rx="460" ry="220" fill="url(#teal)" transform="rotate(-20 1330 180)"/>
      <ellipse cx="260" cy="740" rx="480" ry="230" fill="url(#teal)" transform="rotate(-20 260 740)"/>${dots}</svg>`;
  }

  const defs = `<svg width="0" height="0"><defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset=".45" stop-color="#e0a94a"/><stop offset="1" stop-color="#8c5a22"/></linearGradient>
    <linearGradient id="wax" x1="0" x2="1"><stop offset="0" stop-color="#b9a07c"/><stop offset=".4" stop-color="#fbf0d3"/><stop offset="1" stop-color="#a88b67"/></linearGradient>
    <radialGradient id="flame" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#ffd257"/><stop offset="1" stop-color="#f0711c"/></radialGradient>
    <radialGradient id="glow"><stop offset="0" stop-color="#ffc760" stop-opacity=".6"/><stop offset=".4" stop-color="#ff9d3a" stop-opacity=".2"/><stop offset="1" stop-color="#ff9d3a" stop-opacity="0"/></radialGradient>
    <radialGradient id="aqua"><stop offset="0" stop-color="#5ff2e4" stop-opacity=".5"/><stop offset="1" stop-color="#5ff2e4" stop-opacity="0"/></radialGradient>
    <linearGradient id="crystalA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9d5ff"/><stop offset="1" stop-color="#6a35c9"/></linearGradient>
    <linearGradient id="crystalB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a77bf0"/><stop offset="1" stop-color="#341a7c"/></linearGradient>
    <linearGradient id="cap" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8afff0"/><stop offset="1" stop-color="#1b7f9c"/></linearGradient>
  </defs></svg>`;

  // A leafy gold vine that curls in from a corner. The corner is at 0, 0.
  const leaf = (x, y, turn, size = 1) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${size})" d="M0 0C7 -11 21 -12 31 -3C22 7 8 9 0 0ZM3 -1L23 -3" fill="url(#gold)" stroke="#7a4c1c" stroke-width=".8"/>`;
  const vine = `
    <g fill="none" stroke="url(#gold)" stroke-linecap="round">
      <path stroke-width="3" d="M18 420V74C18 40 40 18 74 18H560"/>
      <path stroke-width="1.3" d="M29 392V84C29 50 50 29 84 29H524"/>
      <path stroke-width="5" d="M29 330C36 262 62 232 98 226C134 221 152 250 138 272C126 290 101 283 104 265C106 255 117 254 120 261"/>
      <path stroke-width="5" d="M330 29C262 36 232 62 226 98C221 134 250 152 272 138C290 126 283 101 265 104C255 106 254 117 261 120"/>
      <path stroke-width="3" d="M29 250C40 206 60 190 84 176M250 29C206 40 190 60 176 84M430 29C410 52 384 58 366 48C352 38 362 24 374 32M29 392C50 380 58 356 48 340C40 330 27 338 33 348"/>
    </g>
    ${leaf(46, 268, -58)}${leaf(66, 240, -12, .9)}${leaf(140, 246, -44, .9)}${leaf(268, 46, 142)}${leaf(240, 66, 100, .9)}${leaf(246, 140, 128, .9)}${leaf(52, 212, -86, .8)}${leaf(212, 52, 172, .8)}${leaf(410, 40, 40, .7)}${leaf(40, 372, 48, .7)}
    <g fill="url(#gold)"><circle cx="560" cy="18" r="5"/><circle cx="18" cy="420" r="5"/><circle cx="524" cy="29" r="3"/><circle cx="29" cy="392" r="3"/></g>`;
  const moon = `<circle class="halo" cx="104" cy="104" r="88" fill="url(#glow)" opacity=".8"/>
    <path fill="url(#gold)" stroke="#7a4c1c" d="M126 58A50 50 0 1 0 152 122A40 40 0 1 1 126 58Z"/>${star(128, 96, 17)}${star(160, 74, 8)}${star(74, 166, 7)}`;
  const hanging = [[322, 96, 11], [392, 150, 15], [462, 84, 9]].map(([x, y, r]) => `<path stroke="#e0a94a" stroke-width="1.2" opacity=".75" d="M${x} 29V${y - r}"/>${star(x, y, r)}`).join("");

  const crystal = (x, w, h, lean) => `<g transform="translate(${x} 0) rotate(${lean})"><path fill="url(#crystalB)" d="M${-w} 0V${-h * .72}L0 ${-h}V0Z"/><path fill="url(#crystalA)" d="M0 0V${-h}L${w} ${-h * .68}V0Z"/><path stroke="#f5ebff" stroke-width="1" opacity=".7" fill="none" d="M0 0V${-h}"/></g>`;
  const mushroom = (x, h, r, lean) => `<g transform="translate(${x} 0) rotate(${lean})"><circle class="halo" cy="${-h}" r="${r * 2.5}" fill="url(#aqua)"/><path fill="#cdeef0" d="M${-r * .2} 0Q${-r * .05} ${-h / 2} ${-r * .16} ${-h}H${r * .16}Q${r * .08} ${-h / 2} ${r * .24} 0Z"/><path fill="url(#cap)" d="M${-r} ${-h + 2}C${-r * .9} ${-h - r * 1.25} ${r * .9} ${-h - r * 1.25} ${r} ${-h + 2}Q0 ${-h + r * .42} ${-r} ${-h + 2}Z"/><g fill="#eafffb" opacity=".85"><circle cx="${-r * .4}" cy="${-h - r * .32}" r="${r * .13}"/><circle cx="${r * .15}" cy="${-h - r * .58}" r="${r * .1}"/><circle cx="${r * .5}" cy="${-h - r * .22}" r="${r * .09}"/></g></g>`;
  // The bottom left corner, with the corner at 0, 0 and up being negative.
  const garden = `<g transform="translate(66 -34)">
      <ellipse cx="90" cy="-50" rx="200" ry="130" fill="url(#violet)"/>
      ${crystal(20, 19, 172, -9)}${crystal(62, 24, 226, 3)}${crystal(108, 17, 138, 13)}${crystal(-8, 13, 96, -20)}${crystal(142, 12, 82, 24)}
      ${mushroom(196, 92, 34, 5)}${mushroom(246, 56, 23, -5)}${mushroom(284, 34, 15, 8)}
      <path fill="#1a1046" d="M-66 34V4C-20 -18 30 -10 74 -14C130 -20 170 0 226 -8C280 -14 330 12 392 34Z"/>
      <path fill="none" stroke="#5b3fb0" stroke-width="2" opacity=".8" d="M-66 4C-20 -18 30 -10 74 -14C130 -20 170 0 226 -8C280 -14 330 12 392 34"/>
    </g>`;

  const candle = (side, x, y, height, delay) => `<svg class="candle" style="${side}:${x}vmin;top:${y}%;width:5vmin;height:${height}vmin;animation-delay:${delay}s" viewBox="0 0 50 ${height * 10}" >
      <circle class="halo" cx="25" cy="6" r="86" fill="url(#glow)" style="animation-delay:${delay / 2}s"/>
      <path fill="url(#wax)" d="M10 44Q25 36 40 44V${height * 10 - 6}Q25 ${height * 10 + 4} 10 ${height * 10 - 6}Z"/>
      <path fill="#fff7de" d="M10 44Q25 36 40 44Q41 62 36 66Q33 58 30 60Q29 84 25 86Q21 82 21 62Q16 58 14 74Q9 70 10 44Z"/>
      <path stroke="#4a2f1a" stroke-width="2.4" d="M25 42V30"/>
      <path class="flame" fill="url(#flame)" style="animation-delay:${delay * 1.3}s" d="M25 -14C31 4 38 12 36 23C34 34 16 34 14 23C12 12 20 6 25 -14Z"/></svg>`;

  const corner = (style, flip, inside) => `<svg style="${style};width:62vmin;height:46vmin" viewBox="0 0 620 460"><g transform="${flip}">${inside}</g></svg>`;

  box.innerHTML = sky() + defs
    + corner("left:1.5vmin;top:1.5vmin", "", vine + moon + hanging)
    + corner("right:1.5vmin;top:1.5vmin", "translate(620 0) scale(-1 1)", vine + moon + hanging)
    + corner("left:1.5vmin;bottom:1.5vmin", "translate(0 460)", `<g transform="scale(1 -1)">${vine}</g>${garden}`)
    + corner("right:1.5vmin;bottom:1.5vmin", "translate(620 460) scale(-1 1)", `<g transform="scale(1 -1)">${vine}</g>${garden}`)
    + candle("left", 9, 40, 13, -1) + candle("left", 19, 47, 9, -3) + candle("left", 12, 57, 8, -5)
    + candle("right", 9, 42, 11, -2) + candle("right", 19, 38, 9, -4.4) + candle("right", 13, 58, 9, -6);
  return { dice };
})();
