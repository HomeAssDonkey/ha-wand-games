# Changelog

Newest first.

## 0.5.0

- **Sound effects in every game,** from the TV or browser that shows them: casts, misses, fire, frost and lightning, creatures, the white beam, wins and more. The new `sound_volume` setting goes from 0 (off) to 100.
- **Practice keeps the automations on,** so you can learn to control the house with it. The other games still turn them off.
- **The House on the menu:** cast Silencio to turn the automations on for all games, and again to turn them off for all games, Practice too. It starts over when the games close. A line on the screen says when the house is listening.
- **For a button or automation:** the `wand_games_command` event takes `house: "on"`, `"off"` or `"toggle"`, also in the middle of a game.
- **The games exit when every wand is disconnected** for a minute, the same as Exit on the menu: the automations come back on and the TV closes. If no wand connects at all, they exit five minutes after opening.
- The TV is now only turned off if it's still showing the games.
  After updating: for sound on a TV that shows the app in a Webpage card, add `allow: autoplay; fullscreen` to that card.

## 0.4.0

- **Hold the Gate.** All the wands defend a castle together. Creatures creep toward the gate, each with a spell, and any wand can banish any of them by casting it. The waves get faster and the spells harder. Five hits and the gate falls. The best wave is remembered.
- **Streaks and the white beam.** Good casts fill a player's streak in Hold the Gate. A full streak opens a twin spell: cast both of its spells, and a white beam goes through every creature at once.
- **A menu.** Every game has a spell, and any wand picks a game by casting it. A straight line on a game's opening screen leads back to the menu, and so do two minutes of quiet.
- **Exit** on the menu closes the games, and can turn off the TV.
- **Automations rest while you play.** List the automations that react to spells, and the app turns them off while the games are open and back on after.
- **`game: next` now opens the menu,** so a button that used to change the game goes to the menu instead.
- **New settings:** `gate_speed`, `gate_streak`, `pause_automations` and `close_player`.
  After updating: set `start_with` to `menu` if it still names a game, fill in `pause_automations` and `close_player`, and reload any screen that shows the app.

## 0.3.0

- **Battle mode.** The first two wands to cast a spell duel. A spell comes up, and the first to cast it wins the round and grows a beam of fire, frost or lightning from their side. When the beams meet they clash in a mix of both colors, and each win pushes the other back. Reach the far side to win, and your name goes up on a banner.
- **Blitz mode.** Both players cast at once, each with their own spell on their own side. Every good cast moves your beam and brings up a new spell, so the fastest caster wins.
- **More light on the wands.** A good spell shoots up the wand in its own color, a failed one flashes red three times, and the winner of a battle gets a long rainbow and a buzz.
- **Every word on the screen now sounds the part.** The games are The Practice Hall, Wizards' Duel and Spellstorm. The settings and these notes stay in plain words.
- **Choose the game** with the new `start_with` setting, or from an automation with the `wand_games_command` event (see the documentation).
- **New settings:** `start_with`, `battle_steps` and `battle_seconds`.
  After updating: reload any screen that shows the app.

## 0.2.0

- **Practice mode.** The app shows a random spell and every connected wand gets a turn at it, with three tries. A straight-line spell skips the turn. Casting any spell starts it, and it stops after a round where nobody casts.
- **One magical canvas.** All wands draw on the same screen in glowing ink, each in its own casting LED color. The example is a faint shape in the background with a small light tracing it, and every drawing starts where the example starts.
- **New look** with a night sky, gold vines, candles, crystals and mushrooms around the edges.
- **Settings:** names to show instead of the wands' own, number of tries, time for each try, skipping, and light effects on the wands.
- New installs use port 8137, because 8098 is often taken. An app that is already installed keeps its port.
  After updating: reload any screen that shows the app. If you run your own practice automations for the wands, turn them off so the two don't play at once.

## 0.1.0

- **First version.** Shows the last spell cast, who cast it and which wands are connected. There are no games yet: this version is for checking that the wands and the TV both work.
  After installing: start the app and open its web page, then cast a spell.
