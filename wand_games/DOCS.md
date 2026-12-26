# Wand Games

The app finds your wands by itself, so there is nothing to set up. It looks for the **Cast result** entities that the Magic Caster Wand integration makes.

## Show it on a screen

- **In Home Assistant:** click **Open Web UI**.
- **Any browser on your network:** open `http://YOUR-HOME-ASSISTANT-ADDRESS:8098`.
- **On a TV through a cast dashboard:** add a **Webpage** card with the app's address. If you open Home Assistant over `https`, the app's address must be `https` too, or the browser blocks it. Give the app its own `https` address in the same reverse proxy that serves Home Assistant.

Port 8098 has no login. Anyone on your network can see the page, which shows wand names and spells, but nobody can control anything from it. To close it, clear the port under the app's **Network** settings. **Open Web UI** keeps working. Don't open the port to the internet.

## If something is wrong

- **Waiting for Home Assistant:** the app can't reach Home Assistant. It retries every 5 seconds. The app's log says why.
- **No wands found:** check that the wand integration is set up and its **Cast result** entities are enabled, then restart the app.
- **Wands show, but no spells:** check that the wand is connected and its Spell Tracking is on.
