"""Hold the Gate: creatures creep toward the castle, and all the wands defend it together.

Every creature carries a spell, and any wand can banish it by casting that spell.
The screens move the creatures by themselves between two messages, from each one's
place (0 is far away, 1 is at the gate) and the pace of the wave.

Good casts fill a player's streak. A full streak opens a combination of two spells,
and casting both sends a white beam through every creature at once.
"""

import asyncio
import random

from game import SKIP_SPELLS, Game, misfire, title

TICK_SECONDS = 0.2
REST_SECONDS = 5.0  # Between waves.
OVER_SECONDS = 9.0
WAIT_SECONDS = 90.0  # How long the creatures wait if every wand is gone.
HEARTS = 5
MOST_FOES = 4  # At once, so their shapes stay big enough to read.
GAP = 0.3  # How far a creature must have come before the next one follows in its lane.
CROSSING_SECONDS = 28.0  # From far away to the gate, in the first wave.
NEXT_FOE_SECONDS = 9.0  # Between creatures in the first wave, for a single wand.
EMPTY_SECONDS = 1.0  # Before the next one, when the players have cleared them all.
FASTER = 0.93  # Each wave takes this much of the time of the one before.
FASTEST = 0.4
GRACE_SECONDS = 1.5  # At the gate, a creature waits for a drawing to be finished and recognized.
LONGEST_GRACE_SECONDS = 6.0
LATE_SECONDS = 3.0
PUSH = 0.2  # How far a straight line drives them all back.
EASY_SPELLS = 12  # In the first wave. Every wave adds MORE_SPELLS that are harder to draw.
MORE_SPELLS = 5
SPEEDS = {"gentle": 1.35, "normal": 1.0, "fierce": 0.75}


def difficulty(path):
    """How many strokes and curves a shape has."""
    return path.count("L") + path.count("C")


class Gate(Game):
    name = "gate"

    def __init__(self, table, spells, options):
        super().__init__(table, spells, options)
        self.easiest_first = sorted((s for s in spells if s not in SKIP_SPELLS), key=lambda s: difficulty(spells[s]))
        self.count = 0  # Gives every creature its own number.
        self._reset()

    def _reset(self):
        self.players, self.foes = {}, []
        self.hearts, self.wave, self.note, self.by, self.fell = HEARTS, 0, "", None, None
        self.recent, self.banished = [], {}
        self.pace, self.pushed, self.drew = 0.0, False, 0.0

    def _show(self, phase, **more):
        players = [{"wand": wand, "streak": p["streak"], "step": p["step"],
                    "combo": [{"spell": s, "title": title(s)} for s in p["combo"]]} for wand, p in self.players.items()]
        foes = [{"id": f["id"], "spell": f["spell"], "title": title(f["spell"]), "lane": f["lane"],
                 "at": round(f["at"], 4)} for f in self.foes]
        self.show(phase, wave=self.wave, hearts=self.hearts, most=HEARTS, foes=foes, fell=self.fell,
                  players=players, full=self.options["gate_streak"],
                  pace=round(self.pace, 5) if phase == "play" else 0, note=self.note, by=self.by, **more)

    async def run(self):
        while True:
            self._reset()
            self.forget_casts()
            self._show("idle", best=self.table.record(self.name))
            while not (made := await self.opening_cast())[1]:
                self.table.effect(made[0], "miss")
            self._join(made[0])
            while self.hearts and await self._rest() and await self._wave():
                pass
            if self.hearts:
                continue  # Everybody left.
            before = self.table.record(self.name)
            best = self.table.record(self.name, self.wave)
            self.foes = []
            if best > before:
                for wand in self.players:
                    self.table.effect(wand, "champion")
            self._show("over", best=best, record=best > before)
            await asyncio.sleep(OVER_SECONDS)

    def _join(self, wand):
        if wand not in self.players:
            self.players[wand] = {"streak": 0, "combo": [], "step": 0}
            self.table.effect(wand, "turn")

    def _here(self):
        return [w for w in self.table.connected() if w in self.players]

    def _faster(self):
        return max(FASTEST, FASTER ** (self.wave - 1)) * SPEEDS[self.options["gate_speed"]]

    async def _rest(self):
        """A breather before the next wave, when other wands can join."""
        self.wave += 1
        self.pushed, self.note, self.by, self.fell = False, "", None, None
        self._show("rest")
        clock = asyncio.get_running_loop().time
        until = clock() + REST_SECONDS
        while (left := until - clock()) > 0:
            made = await self.next_cast(left)
            if made and made[0] not in self.players:
                self._join(made[0])
                self._show("rest")
        return True

    async def _wave(self):
        """Until every creature is gone or the gate has fallen. False if all the players left."""
        clock = asyncio.get_running_loop().time
        self.pace = 1 / (CROSSING_SECONDS * self._faster())
        coming = 3 + self.wave + 2 * len(self._here())
        last = next_foe = clock()
        away = None
        self._show("play")
        while self.hearts and (coming or self.foes):
            made = await self.next_cast(TICK_SECONDS)
            now = clock()
            if away is None:
                self._advance((now - last) * self.pace)
            step, last, changed = now - last, now, False
            if made:
                self._cast(*made, now)
                changed = True
            if not self._here():
                if away is None:
                    away = now
                    self._show("paused")
                elif now - away > WAIT_SECONDS:
                    return False
                continue
            if away is not None:
                away, step, changed = None, 0, True
            if any(self.table.drawing(w) for w in self._here()):
                self.drew = now
            if not self.foes:
                next_foe = min(next_foe, now + EMPTY_SECONDS)
            if coming and now >= next_foe and self._summon():
                coming -= 1
                next_foe = now + NEXT_FOE_SECONDS * self._faster() / (1 + 0.6 * (len(self._here()) - 1))
                changed = True
            changed |= self._strike(step, now)
            if changed and self.hearts:
                self._show("play")
        return True

    def _advance(self, way):
        for foe in self.foes:
            foe["at"] = min(1.0, foe["at"] + way)

    def _summon(self):
        """One more creature, if there's room. The two lanes keep their shapes apart."""
        if len(self.foes) >= MOST_FOES:
            return False
        room = [min((f["at"] for f in self.foes if f["lane"] == lane), default=2.0) for lane in (0, 1)]
        if max(room) < GAP:
            return False
        lane = random.choice((0, 1)) if room[0] == room[1] else room.index(max(room))
        spell = self._spells(1)[0]
        self.recent = [*self.recent, spell][-MOST_FOES - 3 :]
        self.count += 1
        self.foes.append({"id": self.count, "spell": spell, "lane": lane, "at": 0.0, "waited": 0.0})
        return True

    def _spells(self, count):
        """Random spells that aren't on the screen, and weren't just now if possible."""
        used = {f["spell"] for f in self.foes} | {s for p in self.players.values() for s in p["combo"]}
        known = self.easiest_first[: EASY_SPELLS + MORE_SPELLS * (self.wave - 1)]
        free = [s for s in known if s not in used]
        for choice in ([s for s in free if s not in self.recent], free):
            if len(choice) >= count:
                return random.sample(choice, count)
        return random.sample([s for s in self.easiest_first if s not in used], count)

    def _strike(self, step, now):
        """Creatures at the gate break a heart, but not while someone is still drawing."""
        hit = False
        for foe in self.foes[:]:
            if foe["at"] < 1:
                continue
            foe["waited"] += step
            patient = now - self.drew < GRACE_SECONDS and foe["waited"] < LONGEST_GRACE_SECONDS
            if foe["waited"] > GRACE_SECONDS and not patient and self.hearts:
                self.foes.remove(foe)
                self.hearts -= 1
                self.note, self.by, self.fell, hit = "The gate is struck!", None, None, True
        return hit

    def _banish(self, foes, wand, now, beam=False):
        self.fell = {"ids": [f["id"] for f in foes], "wand": wand, "beam": beam}
        self.banished |= {f["spell"]: now for f in foes}
        self.foes = [f for f in self.foes if f not in foes]

    def _cast(self, wand, spell, now):
        self._join(wand)
        self.by, self.fell = wand, None
        player = self.players[wand]
        foe = next((f for f in self.foes if f["spell"] == spell), None)
        if foe:
            self._banish([foe], wand, now)
            self.note = f"hath banished it with {title(spell)}!"
            self.table.learn_size(wand, spell)
            self.table.effect(wand, "good")
            self._reward(wand, player)
        elif spell and spell in player["combo"][player["step"] : player["step"] + 1]:
            self._combine(wand, player, now)
        elif self.options["skip_with_line"] and spell in SKIP_SPELLS and not self.pushed:
            self.pushed, self.note = True, "hath driven them back!"
            for other in self.foes:
                other["at"] -= PUSH
                other["waited"] = 0.0
            self.table.effect(wand, "push")
        elif now - self.banished.get(spell, -99) < LATE_SECONDS:
            self.note = "was a heartbeat too late!"  # Another wand got there first, so it isn't a miss.
        else:
            self.note, self.by = misfire(spell), None
            if not player["combo"]:
                player["streak"] = max(0, player["streak"] - 1)
            self.table.effect(wand, "miss")

    def _reward(self, wand, player):
        """One step up the streak. A full one opens a combination, which stays until it's used."""
        if player["combo"]:
            return
        player["streak"] += 1
        if player["streak"] >= self.options["gate_streak"]:
            player["combo"], player["step"] = self._spells(2), 0
            self.note = "may now cast the twin spell!"
            self.table.effect(wand, "ready")

    def _combine(self, wand, player, now):
        if player["step"] == 0:
            player["step"], self.note = 1, "hath woken the white fire. One spell more!"
            self.table.effect(wand, "charge")
        elif not self.foes:
            self.note = "must wait for a foe"  # Don't waste it.
        else:
            self._banish(self.foes[:], wand, now, beam=True)
            player.update(streak=0, combo=[], step=0)
            self.note = "hath swept them all away!"
            self.table.effect(wand, "beam")
