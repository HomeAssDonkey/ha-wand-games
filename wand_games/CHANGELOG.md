# Changelog

Newest first.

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
