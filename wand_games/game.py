"""What every game shares."""

import asyncio
import random


SKIP_SPELLS = {"impedimenta", "protego", "serpensortia"}  # Straight lines.
IDLE_SECONDS = 120.0  # A game that nobody starts goes back to the menu.


def title(spell):
    return spell.replace("_", " ").title()


def misfire(cast):
    """What the screen says about a wrong or unclear spell."""
    return f"Thou hast conjured {title(cast)}!" if cast else "The spell hath fizzled!"


class BackToMenu(Exception):
    """Ends a game that is waiting to start."""


class Game:
    """The table is the rest of the app: it knows the wands and the screens."""

    name = ""

    def __init__(self, table, spells, options):
        self.table = table
        self.spells = list(spells)
        self.options = options
        self.casts = asyncio.Queue()
        self.bag = []

    def cast(self, wand, spell):
        """A finished cast. The spell is None if it wasn't recognized."""
        self.casts.put_nowait((wand, spell))

    async def run(self):
        raise NotImplementedError

    def show(self, phase, **more):
        self.table.show({"game": self.name, "phase": phase, **more})

    def forget_casts(self):
        while not self.casts.empty():
            self.casts.get_nowait()

    async def next_cast(self, seconds):
        """The next cast as (wand, spell), or None if there was none in time."""
        try:
            return await asyncio.wait_for(self.casts.get(), seconds)
        except TimeoutError:
            return None

    async def opening_cast(self):
        """The next cast while the game waits to start. A straight line, or a long quiet, leaves for the menu."""
        made = await self.next_cast(IDLE_SECONDS)
        if made is None or made[1] in SKIP_SPELLS:
            raise BackToMenu
        return made

    def next_spell(self):
        """Random order, with no repeats until every spell has had a turn."""
        if not self.bag:
            self.bag = random.sample(self.spells, len(self.spells))
        return self.bag.pop()
