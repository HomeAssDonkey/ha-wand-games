"""Practice: shows a spell and gives every connected wand a turn at casting it."""

import asyncio
import random

SKIP_SPELLS = {"impedimenta", "protego", "serpensortia"}  # Straight lines.
WATCH_SECONDS = 4.0
RESULT_SECONDS = 2.8
GONE_SECONDS = 5.0


def title(spell):
    return spell.replace("_", " ").title()


class Practice:
    """The table is the rest of the app: it knows the wands and the screens."""

    def __init__(self, table, spells, options):
        self.table = table
        self.spells = list(spells)
        self.tries = options["tries"]
        self.seconds = options["seconds_per_try"]
        self.skip = options["skip_with_line"]
        self.casts = asyncio.Queue()
        self.bag = []

    def cast(self, wand, spell):
        """A finished cast. The spell is None if it wasn't recognized."""
        self.casts.put_nowait((wand, spell))

    def _show(self, phase, **more):
        self.table.show({"phase": phase, **more})

    def _clear(self):
        while not self.casts.empty():
            self.casts.get_nowait()

    def _next_spell(self):
        if not self.bag:
            self.bag = random.sample(self.spells, len(self.spells))
        return self.bag.pop()

    async def run(self):
        while True:
            self._show("idle")
            self._clear()
            await self.casts.get()
            while await self._round(self._next_spell()):
                pass

    async def _round(self, spell):
        """One spell for everyone. False if nobody cast anything."""
        self._show("watch", spell=spell, title=title(spell))
        await asyncio.sleep(WATCH_SECONDS)
        played = False
        for wand in self.table.connected():
            played |= await self._turn(wand, spell)
        return played

    async def _turn(self, wand, spell):
        self._clear()
        self.table.effect(wand, "turn")
        attempt, note, played = 1, "", False
        while True:
            self._show("turn", spell=spell, title=title(spell), wand=wand,
                       attempt=attempt, tries=self.tries, note=note)
            made, cast = await self._wait(wand)
            if not made:
                result, text = "none", cast
                break
            played = True
            if cast == spell:
                result, text = "win", "You got it!"
                break
            if self.skip and cast in SKIP_SPELLS:
                result, text = "none", "Skipped"
                break
            if attempt >= self.tries:
                result, text = "none", "Good try!"
                break
            attempt += 1
            note = f"That was {title(cast)}" if cast else "Not quite"
        self._show("result", spell=spell, title=title(spell), wand=wand, result=result, note=text)
        if result == "win":
            self.table.learn_size(wand, spell)
            self.table.effect(wand, "win")
        await asyncio.sleep(RESULT_SECONDS)
        return played

    async def _wait(self, wand):
        """The wand's next cast as (True, spell), or (False, why there was none)."""
        clock = asyncio.get_running_loop().time
        limit, gone = clock() + self.seconds, None
        while True:
            try:
                who, spell = await asyncio.wait_for(self.casts.get(), 0.25)
                if who == wand:
                    return True, spell
            except TimeoutError:
                pass
            now = clock()
            if wand in self.table.connected():
                gone = None
            else:
                gone = gone or now
                if now - gone > GONE_SECONDS:
                    return False, "Wand lost its connection"
            if self.table.drawing(wand):
                limit = max(limit, now + 3)  # Never cut off a drawing.
            elif now > limit:
                return False, "Time is up"
