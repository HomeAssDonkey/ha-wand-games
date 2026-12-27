# Wand Games

A Home Assistant app that turns Magic Caster Wands into games on a TV or any browser.

**The games:**

- **Practice** shows a spell, traces the motion with a small light, and gives every wand a turn at drawing it in glowing ink.
- **Battle** is a duel. Two wands race to cast the same spell, and beams of fire, frost or lightning push each other across the screen.
- **Blitz** is a faster duel. Each side has its own spells, and the next one comes up as soon as the last one is cast.
- **Hold the Gate** is for everyone together. Creatures creep toward the castle, each with a spell, and any wand can banish any of them. A streak of good casts opens a twin spell that sends a white beam through them all.

The wands choose a game from a menu, and Home Assistant's own spell automations can rest while the games are open.

More games are planned.

## What you need

- Home Assistant with apps (Home Assistant OS)
- The [Magic Caster Wand integration](https://github.com/eigger/hass-magic-caster-wand), with your wands added and Spell Tracking on

## Install

1. In Home Assistant, open the App store, then **⋮ → Repositories**, and add `https://github.com/HomeAssDonkey/ha-wand-games`.
2. Install **Wand Games**, start it and click **Open Web UI**.
3. Cast a spell.

See [wand_games/DOCS.md](wand_games/DOCS.md) for showing it on a TV.

This is an unofficial fan project. It isn't connected to the makers of the wands or the owners of the names.

The fonts are Almendra and Alegreya Sans, under the SIL Open Font License (see `wand_games/web/fonts`).
