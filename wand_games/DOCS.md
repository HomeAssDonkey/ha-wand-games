# Wand Games

The app finds your wands by itself, through the entities that the Magic Caster Wand integration makes.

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

## Choose the game

The app starts with the game in its **start_with** setting. To change it while it runs, fire a `wand_games_command` event from an automation, for example when a button is pressed:

```yaml
actions:
  - event: wand_games_command
    event_data:
      game: next
```

`game` can be `practice`, `battle`, `blitz`, or `next` to go to the next one. Changing the game ends the one being played.

## Settings

- **names:** a name to show for a wand, such as a player's. `wand` is the wand's name as the app shows it. Leave the list empty to show the wands' own names.
- **start_with:** the game that is on when the app starts.
- **tries:** how many tries each Practice turn has.
- **seconds_per_try:** how long Practice waits for a cast.
- **skip_with_line:** whether a straight line skips a turn in Practice, or a spell in Blitz.
- **battle_steps:** how many rounds it takes one beam to cross the whole screen. Fewer makes shorter battles.
- **battle_seconds:** how long a Battle round lasts if nobody casts the spell. Blitz ends after twice this long with no drawing.
- **wand_effects:** whether the wands light up. A good spell shoots up the wand in its own color, a failed one flashes red three times, and the winner of a battle gets a rainbow and a buzz.

## Show it on a screen

- **In Home Assistant:** click **Open Web UI**.
- **Any browser on your network:** open `http://YOUR-HOME-ASSISTANT-ADDRESS:8137`.
- **On a TV through a cast dashboard:** add a **Webpage** card with the app's address. If you open Home Assistant over `https`, the app's address must be `https` too, or the browser blocks it. Give the app its own `https` address in the same reverse proxy that serves Home Assistant.

The port has no login. Anyone on your network can see the page, which shows wand names and spells, but nobody can control anything from it. To close it, clear the port under the app's **Network** settings. **Open Web UI** keeps working. Don't open the port to the internet.

## If something is wrong

- **"Summoning the spirits of Home Assistant":** the app can't reach Home Assistant. It retries every 5 seconds. The app's log says why.
- **"No wands dwell in Home Assistant":** check that the wand integration is set up and its **Cast result** entities are enabled, then restart the app.
- **Spells work, but there is no glowing ink:** check that the wand's **Spell canvas** camera is enabled.
- **A wand is "slumbering" or "silent":** it isn't connected.
- **Wands show, but no spells:** check that the wand is connected and its Spell Tracking is on.
