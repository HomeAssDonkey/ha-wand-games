"""The menu: every choice has a spell, and any wand can choose by casting it."""

from game import Game, title

CLOSED = "closed"
CHOICES = {"practice": "lumos", "battle": "expelliarmus", "blitz": "confringo", "gate": "ventus", CLOSED: "nox"}


class Menu(Game):
    name = "menu"

    async def run(self):
        """Returns the name of the chosen game."""
        self.show("idle", choices=[{"game": g, "spell": s, "title": title(s)} for g, s in CHOICES.items()])
        chosen = {spell: game for game, spell in CHOICES.items()}
        while True:
            wand, spell = await self.casts.get()
            if spell in chosen:
                self.table.effect(wand, "good")
                return chosen[spell]
            self.table.effect(wand, "miss")


class Closed(Game):
    """Nobody is playing, so spells are free to do other things in the house."""

    name = CLOSED

    async def run(self):
        self.show("idle")
        while True:
            await self.casts.get()
