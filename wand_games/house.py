"""Keeps the house's own wand automations quiet while the games are open."""

import asyncio
import json
import logging

from aiohttp import ClientError, ClientTimeout

RETRY_SECONDS = 5

log = logging.getLogger("wand_games")


class House:
    """What was turned off is kept in a file, so it comes back on even after a crash."""

    def __init__(self, entities, file, api, token):
        self.entities, self.file, self.api = entities, file, api
        self.headers = {"Authorization": f"Bearer {token}"}
        self.session = None
        self.playing = False
        self.changed = asyncio.Event()
        self.changed.set()  # Something may still be off from last time.

    def play(self, playing):
        if playing != self.playing:
            self.playing = playing
            self.changed.set()

    async def keep(self):
        while True:
            await self.changed.wait()
            self.changed.clear()
            try:
                await self.settle()
            except (ClientError, OSError, ValueError) as err:
                log.warning("Couldn't switch the automations: %s", err or "no answer in time")
                self.changed.set()
                await asyncio.sleep(RETRY_SECONDS)

    async def settle(self):
        paused = json.loads(self.file.read_text()) if self.file.exists() else []
        if self.playing and not paused:
            paused = [e for e in self.entities if await self._is_on(e)]
            if paused:
                self.file.write_text(json.dumps(paused))
                await self.call("homeassistant", "turn_off", paused)
                log.info("Turned off %d automations while the games are open", len(paused))
        elif paused and not self.playing:
            await self.call("homeassistant", "turn_on", paused)
            self.file.unlink()
            log.info("Turned %d automations back on", len(paused))

    async def _is_on(self, entity):
        async with self.session.get(f"{self.api}/states/{entity}", headers=self.headers,
                                    timeout=ClientTimeout(total=5)) as response:
            if response.status == 404:
                log.warning("There is no %s in Home Assistant", entity)
                return False
            response.raise_for_status()
            return (await response.json())["state"] == "on"

    async def call(self, domain, service, entities):
        async with self.session.post(f"{self.api}/services/{domain}/{service}", json={"entity_id": entities},
                                     headers=self.headers, timeout=ClientTimeout(total=10)) as response:
            response.raise_for_status()
