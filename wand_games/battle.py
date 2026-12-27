"""Two wands duel, and their beams fight over the screen.

Battle: both race to cast the same spell. Blitz: each has its own spells, one after the other.

Each beam grows one step from its own side for every win. Once the
beams meet, a win pushes the other beam back. The duel is won at the far side.
"""

import asyncio

import game
from game import SKIP_SPELLS, BackToMenu, Game, misfire, title

READY_SECONDS = 3.0
RESULT_SECONDS = 3.2
OVER_SECONDS = 9.0
TIE_SECONDS = 0.4  # A slower answer from the recognizer shouldn't cost anyone the round.
GONE_SECONDS = 5.0
WAIT_SECONDS = 90.0
LAST_WIN_SECONDS = 1.8  # Time for the last win to fly across before the banner.
QUIET_ROUNDS = 2  # The duel ends after this many rounds in a row without a cast.


class Battle(Game):
    name = "battle"

    async def run(self):
        self.wins = 0
        while True:
            self.sides = await self._gather()
            self.reach, self.gone = [0, 0], None
            self._show("ready", note="Raise thy wands!")
            await asyncio.sleep(READY_SECONDS)
            await self._duel()

    def _show(self, phase, **more):
        left, right = [*self.sides, None, None][:2]
        steps = self.options["battle_steps"]
        self.show(phase, left=left, right=right, reach=[r / steps for r in self.reach],
                  met=sum(self.reach) >= steps, wins=self.wins, **more)

    def _win(self, side, spell):
        """One step forward, which pushes the other beam back if it's in the way."""
        steps = self.options["battle_steps"]
        self.reach[side] += 1
        self.reach[1 - side] = min(self.reach[1 - side], steps - self.reach[side])
        self.wins += 1
        self.table.learn_size(self.sides[side], spell)
        self.table.effect(self.sides[side], "good")

    def _away(self):
        """A duelist that isn't connected, and for how many seconds."""
        missing = [w for w in self.sides if w not in self.table.connected()]
        now = asyncio.get_running_loop().time()
        self.gone = (self.gone or now) if missing else None
        return (missing[0], now - self.gone) if missing else (None, 0)

    async def _victory(self):
        champion = self.sides[self.reach.index(max(self.reach))]
        self.table.effect(champion, "champion")
        self._show("over", wand=champion)
        await asyncio.sleep(OVER_SECONDS)

    async def _gather(self):
        """The first two wands to cast a spell will duel."""
        self.sides, self.reach = [], [0, 0]
        self.forget_casts()
        self._show("idle")
        clock = asyncio.get_running_loop().time
        limit = clock() + game.IDLE_SECONDS
        while len(self.sides) < 2:
            made = await self.next_cast(1.0)
            if made:
                limit = clock() + game.IDLE_SECONDS
            if clock() > limit or (made and made[1] in SKIP_SPELLS):
                raise BackToMenu
            still_here = [w for w in self.sides if w in self.table.connected()]
            if still_here != self.sides:
                self.sides = still_here
                self._show("idle")
            if made and not made[1]:
                self.table.effect(made[0], "miss")
            elif made and made[0] not in self.sides:
                self.sides.append(made[0])
                self.table.effect(made[0], "turn")
                self._show("idle")
        return self.sides

    async def _duel(self):
        steps, quiet = self.options["battle_steps"], 0
        while max(self.reach) < steps:
            spell = self.next_spell()
            winner, tried = await self._round(spell)
            if winner is None:
                quiet = 0 if tried else quiet + 1
                if tried is None or quiet >= QUIET_ROUNDS:
                    return  # Somebody left, or everybody did.
                self._show("nobody", spell=spell, title=title(spell), note="The magic answered no one")
                await asyncio.sleep(RESULT_SECONDS)
                continue
            quiet = 0
            self._win(self.sides.index(winner), spell)
            self._show("won", spell=spell, title=title(spell), wand=winner)
            await asyncio.sleep(RESULT_SECONDS)
        await self._victory()

    async def _round(self, spell):
        """(winner, whether anyone cast). The second is None if a wand stayed away."""
        clock = asyncio.get_running_loop().time
        self.forget_casts()
        self._show("round", spell=spell, title=title(spell), note="")
        limit, tried, paused = clock() + self.options["battle_seconds"], False, False
        while True:
            made = await self.next_cast(0.25)
            if made and made[0] in self.sides:
                tried = True
                if made[1] == spell:
                    return await self._first(made[0], spell), True
                self.table.effect(made[0], "miss")
                note = f"hath conjured {title(made[1])}!" if made[1] else "hath fizzled!"
                self._show("round", spell=spell, title=title(spell), by=made[0], note=note)
            now = clock()
            missing, away = self._away()
            if missing:
                if away > WAIT_SECONDS:
                    return None, None
                if away > GONE_SECONDS and not paused:
                    paused = True
                    self._show("paused", wand=missing, spell=spell, title=title(spell))
                continue
            if paused:
                paused, limit = False, now + self.options["battle_seconds"]
                self._show("round", spell=spell, title=title(spell), note="")
            if any(self.table.drawing(w) for w in self.sides):
                limit = max(limit, now + 3)  # Never cut off a drawing.
            elif now > limit:
                return None, tried

    async def _first(self, wand, spell):
        """Of two good casts close together, the one that let go first wins."""
        other = self.sides[1 - self.sides.index(wand)]
        until = asyncio.get_running_loop().time() + TIE_SECONDS
        while (left := until - asyncio.get_running_loop().time()) > 0:
            made = await self.next_cast(left)
            if made == (other, spell):
                return min(wand, other, key=self.table.released)
        return wand


class Blitz(Battle):
    name = "blitz"

    def _fresh(self, other):
        """A spell that the other wand doesn't have right now."""
        while (spell := self.next_spell()) == other:
            pass
        return spell

    async def _duel(self):
        clock = asyncio.get_running_loop().time
        spells = [self._fresh(None)]
        spells.append(self._fresh(spells[0]))
        notes, paused, active = ["", ""], False, clock()

        def show(phase="play", wand=None):
            self._show(phase, spells=spells[:], titles=[title(s) for s in spells], notes=notes[:], wand=wand)

        self.forget_casts()
        show()
        while max(self.reach) < self.options["battle_steps"]:
            made = await self.next_cast(0.25)
            if made and made[0] in self.sides:
                active = clock()
                wand, cast = made
                side = self.sides.index(wand)
                if cast == spells[side]:
                    notes[side] = ""
                    self._win(side, cast)
                    if self.reach[side] < self.options["battle_steps"]:
                        spells[side] = self._fresh(spells[1 - side])
                    show(wand=wand)
                elif self.options["skip_with_line"] and cast in SKIP_SPELLS:
                    notes[side], spells[side] = "A new spell for thee", self._fresh(spells[1 - side])
                    show()
                else:
                    self.table.effect(wand, "miss")
                    notes[side] = misfire(cast)
                    show()
            missing, away = self._away()
            if missing:
                active = clock()
                if away > WAIT_SECONDS:
                    return
                if away > GONE_SECONDS and not paused:
                    paused = True
                    show("paused", missing)
            elif paused:
                paused = False
                show()
            if any(self.table.drawing(w) for w in self.sides):
                active = clock()
            if clock() - active > QUIET_ROUNDS * self.options["battle_seconds"]:
                return
        await asyncio.sleep(LAST_WIN_SECONDS)
        await self._victory()
