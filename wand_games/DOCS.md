# Wand Games

The app finds your wands by itself, through the entities that the Magic Caster Wand integration makes.

## The menu

Every game on the menu has a spell. Cast it with any wand to choose that game. **Exit** closes the games.

A straight line on a game's opening screen goes back to the menu. To leave in the middle of a game, use a button (see "Choose the game").

The games open when a screen loads the page. They close with Exit, when every wand has been disconnected for a minute (five minutes if none ever connected), or when no screen has shown them for 30 seconds. After that, load the page again to play.

## Spells in the house

If you listed automations in **pause_automations**, the app turns them off for the menu and the games, so that a duel doesn't switch your lights. In **Practice** they stay on, so you can learn to control the house.

Cast Silencio on the menu to turn them on for all games. Cast it again to turn them off for all games, Practice too. This lasts until the games close. The screen says when the house is listening.

To switch it in the middle of a game, fire the `wand_games_command` event with `house: "toggle"` (or `"on"` or `"off"`) from an automation or a button.

## Practice

The screen calls it The Practice Hall.

1. Connect your wands, with Spell Tracking on.
2. Cast any spell to begin.
3. Watch the light trace the spell, then draw it when your wand's name comes up.

A wrong or unclear cast uses up a try. Any straight line skips the turn. Practice stops after a round where nobody casts.

Each wand draws in its **Casting LED color**, which you can change on the wand's page in Home Assistant. After a good cast, the app adjusts how big that wand draws, so the next one fits the example better.

## Battle

The screen calls it Wizards' Duel: two wands race to cast the same spell.

1. Cast any spell to join. The first two wands to do it are in.
2. The screen shows a spell. The first of the two to cast it wins the round. Misses cost nothing, so keep trying.
3. Each win grows that wand's beam from its side of the screen. Once the beams meet, each win pushes the other beam back.
4. Push all the way across to win.

If both casts come in close together, the wand that let go of its grip first wins. If a wand disconnects, the battle waits a minute and a half for it. It ends after two rounds in a row where nobody casts.

A beam's color comes from the wand's Casting LED color: red, orange and yellow are fire, blues and white are frost, and the rest are lightning.

## Blitz

The screen calls it Spellstorm. It's a battle where nobody waits. Each player gets their own spell on their own side of the screen, and every good cast moves their beam and brings up a new spell right away. Joining, beams and winning work the same as in Battle.

A straight line swaps your spell for another one without moving your beam. It ends if nobody draws anything for a minute.

## Hold the Gate

All the wands defend the castle together.

1. Cast any spell to begin. Other wands join by casting.
2. Every creature carries a spell. Cast it with any wand, and the creature is gone.
3. A creature that reaches the gate takes one of its five hearts. It waits while someone is still drawing.
4. After each wave comes a short rest. Then the next wave is faster, with more and harder spells.

**Streaks:** every good cast fills one gem under your name, and a miss takes one away. When all are full, you get a twin spell. Cast its two spells in order, and a white beam goes through every creature at once. It stays yours until you use it, and you can banish other creatures in between.

A straight line drives all the creatures back a little, once in each wave.

## Choose the game

The app starts with the menu, or with the game in its **start_with** setting. To change it without a wand, fire a `wand_games_command` event from an automation, for example when a button is pressed:

```yaml
actions:
  - event: wand_games_command
    event_data:
      game: menu
```

`game` can be `menu`, `practice`, `battle`, `blitz`, `gate`, or `closed` to close the games. Changing the game ends the one being played.

## Settings

- **names:** a name to show for a wand, such as a player's. `wand` is the wand's name as the app shows it. Leave the list empty to show the wands' own names.
- **start_with:** what is on when the games open: the menu, or one game.
- **tries:** how many tries each Practice turn has.
- **seconds_per_try:** how long Practice waits for a cast.
- **skip_with_line:** whether a straight line skips a turn in Practice or a spell in Blitz, or drives the creatures back in Hold the Gate.
- **battle_steps:** how many rounds it takes one beam to cross the whole screen. Fewer makes shorter battles.
- **battle_seconds:** how long a Battle round lasts if nobody casts the spell. Blitz ends after twice this long with no drawing.
- **gate_speed:** how fast the creatures come in Hold the Gate: `gentle`, `normal` or `fierce`.
- **gate_streak:** how many good casts open a twin spell in Hold the Gate.
- **pause_automations:** the entity IDs of automations that react to spells, one on each line. The app turns off the ones that are on, except in Practice, and turns the same ones back on after. See "Spells in the house". Don't list automations that connect the wands.
- **sound_volume:** how loud the sounds are, from 0 (off) to 100. The TV's own volume counts too.
- **close_player:** the media player of the TV that shows the games. Exit on the menu turns it off, and so does closing because every wand is gone. Leave it empty to leave the TV alone.
- **wand_effects:** whether the wands light up. A good spell shoots up the wand in its own color, a failed one flashes red three times, and the winner of a battle gets a rainbow and a buzz.

## Show it on a screen

- **In Home Assistant:** click **Open Web UI**.
- **Any browser on your network:** open `http://YOUR-HOME-ASSISTANT-ADDRESS:8137`.
- **On a TV through a cast dashboard:** add a **Webpage** card with the app's address. If you open Home Assistant over `https`, the app's address must be `https` too, or the browser blocks it. Give the app its own `https` address in the same reverse proxy that serves Home Assistant.

### Sound

Every screen that shows the app plays the sounds. A Webpage card needs permission for that. In the dashboard, edit the card, choose **Show code editor** and add the last line:

```yaml
type: iframe
url: https://YOUR-WAND-GAMES-ADDRESS
allow: autoplay; fullscreen
```

In a normal browser, click the page once. The screen says so if the browser is holding the sound back.

The port has no login. Anyone on your network can see the page, which shows wand names and spells, but nobody can control anything from it. To close it, clear the port under the app's **Network** settings. **Open Web UI** keeps working. Don't open the port to the internet.

## If something is wrong

- **"Summoning the spirits of Home Assistant":** the app can't reach Home Assistant. It retries every 5 seconds. The app's log says why.
- **"No wands dwell in Home Assistant":** check that the wand integration is set up and its **Cast result** entities are enabled, then restart the app.
- **Spells work, but there is no glowing ink:** check that the wand's **Spell canvas** camera is enabled.
- **"The hall sleeps":** the games are closed. Load the page again.
- **Automations stayed off:** the app turns them back on when it starts, so start it again. If you removed the app while the games were open, turn them on by hand.
- **A wand is "slumbering" or "silent":** it isn't connected.
- **Wands show, but no spells:** check that the wand is connected and its Spell Tracking is on.
