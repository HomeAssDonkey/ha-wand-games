# Wand Games

The app finds your wands by itself, through the entities that the Magic Caster Wand integration makes.

## Practice

1. Connect your wands, with Spell Tracking on.
2. Cast any spell to begin.
3. Watch the light trace the spell, then draw it when your wand's name comes up.

A wrong or unclear cast uses up a try. Any straight line skips the turn. Practice stops after a round where nobody casts.

Each wand draws in its **Casting LED color**, which you can change on the wand's page in Home Assistant. After a good cast, the app adjusts how big that wand draws, so the next one fits the example better.

## Settings

- **names:** a name to show for a wand, such as a player's. `wand` is the wand's name as the app shows it. Leave the list empty to show the wands' own names.
- **tries:** how many tries each turn has.
- **seconds_per_try:** how long to wait for a cast.
- **skip_with_line:** whether a straight line skips a turn.
- **wand_effects:** whether the wands light up for turns and good casts.

## Show it on a screen

- **In Home Assistant:** click **Open Web UI**.
- **Any browser on your network:** open `http://YOUR-HOME-ASSISTANT-ADDRESS:8137`.
- **On a TV through a cast dashboard:** add a **Webpage** card with the app's address. If you open Home Assistant over `https`, the app's address must be `https` too, or the browser blocks it. Give the app its own `https` address in the same reverse proxy that serves Home Assistant.

The port has no login. Anyone on your network can see the page, which shows wand names and spells, but nobody can control anything from it. To close it, clear the port under the app's **Network** settings. **Open Web UI** keeps working. Don't open the port to the internet.

## If something is wrong

- **Waiting for Home Assistant:** the app can't reach Home Assistant. It retries every 5 seconds. The app's log says why.
- **No wands found:** check that the wand integration is set up and its **Cast result** entities are enabled, then restart the app.
- **Spells work, but there is no glowing ink:** check that the wand's **Spell canvas** camera is enabled.
- **Wands show, but no spells:** check that the wand is connected and its Spell Tracking is on.
