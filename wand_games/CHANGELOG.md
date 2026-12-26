# Changelog

Newest first.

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
