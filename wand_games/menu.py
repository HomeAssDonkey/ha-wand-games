"""The menu: every choice has a spell, and any wand can choose by casting it."""

from game import Game, title

CLOSED = "closed"
CHOICES = {"practice": "lumos", "battle": "expelliarmus", "blitz": "confringo", "gate": "ventus", CLOSED: "nox"}
HOUSE, HOUSE_SPELL = "house", "silencio"  # Lets the house listen to spells, or not.


class Menu(Game):
    name = "menu"

    async def run(self):
        """Returns the name of the chosen game."""
        spells = dict(CHOICES)
        if self.table.has_house():
            leave = spells.pop(CLOSED)
            spells |= {HOUSE: HOUSE_SPELL, CLOSED: leave}
        self.show("idle", choices=[{"game": g, "spell": s, "title": title(s)} for g, s in spells.items()])
        chosen = {spell: game for game, spell in CHOICES.items()}
        while True:
            wand, spell = await self.casts.get()
            if spell in chosen:
                self.table.effect(wand, "good")
                return chosen[spell]
            if spell == HOUSE_SPELL and HOUSE in spells:
                self.table.effect(wand, "good")
                self.table.wake_house("toggle")
                continue
            self.table.effect(wand, "miss")


class Closed(Game):
    """Nobody is playing, so spells are free to do other things in the house."""

    name = CLOSED

    async def run(self):
        self.show("idle")
        while True:
            await self.casts.get()
