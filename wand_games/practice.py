"""Practice: shows a spell and gives every connected wand a turn at casting it."""

import asyncio

from game import SKIP_SPELLS, Game, misfire, title

WATCH_SECONDS = 4.0
RESULT_SECONDS = 2.8
GONE_SECONDS = 5.0


class Practice(Game):
    name = "practice"

    async def run(self):
        while True:
            self.show("idle")
            self.forget_casts()
            await self.opening_cast()
            while await self._round(self.next_spell()):
                pass

    async def _round(self, spell):
        """One spell for everyone. False if nobody cast anything."""
        self.show("watch", spell=spell, title=title(spell))
        await asyncio.sleep(WATCH_SECONDS)
        played = False
        for wand in self.table.connected():
            played |= await self._turn(wand, spell)
        return played

    async def _turn(self, wand, spell):
        self.forget_casts()
        self.table.effect(wand, "turn")
        attempt, note, played, tries = 1, "", False, self.options["tries"]
        while True:
            self.show("turn", spell=spell, title=title(spell), wand=wand,
                       attempt=attempt, tries=tries, note=note)
            made, cast = await self._wait(wand)
            if not made:
                result, text = "none", cast
                break
            played = True
            if cast == spell:
                result, text = "win", "Splendidly conjured!"
                break
            if self.options["skip_with_line"] and cast in SKIP_SPELLS:
                result, text = "none", "Thy turn is passed"
                break
            self.table.effect(wand, "miss" if attempt >= tries else "miss, try again")
            if attempt >= tries:
                result, text = "none", "A valiant effort!"
                break
            attempt += 1
            note = misfire(cast)
        self.show("result", spell=spell, title=title(spell), wand=wand, result=result, note=text)
        if result == "win":
            self.table.learn_size(wand, spell)
            self.table.effect(wand, "good")
        await asyncio.sleep(RESULT_SECONDS)
        return played

    async def _wait(self, wand):
        """The wand's next cast as (True, spell), or (False, why there was none)."""
        clock = asyncio.get_running_loop().time
        limit, gone = clock() + self.options["seconds_per_try"], None
        while True:
            made = await self.next_cast(0.25)
            if made and made[0] == wand:
                return True, made[1]
            now = clock()
            if wand in self.table.connected():
                gone = None
            else:
                gone = gone or now
                if now - gone > GONE_SECONDS:
                    return False, "Alas, thy wand hath fallen silent"
            if self.table.drawing(wand):
                limit = max(limit, now + 3)  # Never cut off a drawing.
            elif now > limit:
                return False, "The sands of time have run out"
