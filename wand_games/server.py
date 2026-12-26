"""Wand Games: listens for wand casts in Home Assistant and shows them on a web page."""

import asyncio
import json
import logging
import os
from pathlib import Path

from aiohttp import ClientError, ClientSession, web

HA_URL = os.environ.get("HA_WS_URL", "ws://supervisor/core/websocket")
HA_TOKEN = os.environ.get("SUPERVISOR_TOKEN", "")
PORT = int(os.environ.get("PORT", "8098"))
WEB = Path(__file__).parent / "web"
RETRY_SECONDS = 5
KEEPALIVE_SECONDS = 15
CAST_TYPES = {"recognized", "not_recognized"}
CAST_SUFFIX = "_cast_result"

log = logging.getLogger("wand_games")


def is_wand(state):
    """A wand is an event entity that reports recognized and not recognized casts."""
    return (
        state["entity_id"].startswith("event.")
        and state["entity_id"].endswith(CAST_SUFFIX)
        and CAST_TYPES <= set(state["attributes"].get("event_types") or [])
    )


def connected_id(cast_id):
    """The binary sensor that says whether the wand behind a cast entity is connected."""
    return "binary_sensor." + cast_id.removeprefix("event.").removesuffix(CAST_SUFFIX) + "_connected"


def wand_name(state):
    """The wand's own name: "Wand 1 - Wand Cast result" becomes "Wand 1"."""
    name = state["attributes"].get("friendly_name") or state["entity_id"]
    for ending in ("cast result", "- wand"):
        name = name.strip()
        if name.lower().endswith(ending):
            name = name[: -len(ending)]
    return name.strip(" -") or state["entity_id"]


class Hub:
    """Holds what the screens show and tells every open screen when it changes."""

    def __init__(self):
        self.online = False
        self.wands = {}
        self.last = None
        self.casts = 0
        self.screens = set()

    def snapshot(self):
        return {
            "online": self.online,
            "wands": [{"name": w["name"], "connected": w["connected"]} for w in self.wands.values()],
            "last": self.last,
        }

    def publish(self):
        text = json.dumps(self.snapshot())
        for queue in self.screens:
            if queue.full():
                queue.get_nowait()  # Only the newest picture matters.
            queue.put_nowait(text)

    def set_online(self, online):
        self.online = online
        self.publish()

    def load(self, states):
        by_id = {s["entity_id"]: s for s in states}
        self.wands = {
            s["entity_id"]: {
                "name": wand_name(s),
                "connected": by_id.get(connected_id(s["entity_id"]), {}).get("state") == "on",
                "stamp": s["state"],
            }
            for s in sorted(states, key=lambda s: s["entity_id"])
            if is_wand(s)
        }
        self.online = True
        self.publish()

    def state_changed(self, state):
        entity_id = state["entity_id"]
        if is_wand(state):
            self._cast(entity_id, state)
            return
        for cast_id, wand in self.wands.items():
            if entity_id == connected_id(cast_id):
                connected = state["state"] == "on"
                if connected != wand["connected"]:
                    wand["connected"] = connected
                    self.publish()
                return

    def _cast(self, entity_id, state):
        wand = self.wands.get(entity_id)
        if wand is None:  # A wand added while the app is running.
            self.wands[entity_id] = {"name": wand_name(state), "connected": True, "stamp": state["state"]}
            self.publish()
            return
        stamp = state["state"]
        if stamp in ("unavailable", "unknown") or stamp == wand["stamp"]:
            return  # Not a new cast.
        wand["stamp"] = stamp
        spell = None
        if state["attributes"].get("event_type") == "recognized":
            spell = str(state["attributes"].get("spell") or "").replace("_", " ").title() or None
        self.casts += 1
        self.last = {"id": self.casts, "wand": wand["name"], "spell": spell}
        self.publish()


async def listen(hub, session):
    """One connection to Home Assistant, until it drops."""
    async with session.ws_connect(HA_URL, heartbeat=30, max_msg_size=0) as ws:
        await ws.receive_json()
        await ws.send_json({"type": "auth", "access_token": HA_TOKEN})
        if (await ws.receive_json())["type"] != "auth_ok":
            raise PermissionError("Home Assistant refused the app's token")
        # Subscribe first, so nothing is missed between the two answers.
        await ws.send_json({"id": 1, "type": "subscribe_events", "event_type": "state_changed"})
        await ws.send_json({"id": 2, "type": "get_states"})
        async for message in ws:
            data = message.json()
            if data["type"] == "result":
                if not data["success"]:
                    raise PermissionError(f"Home Assistant refused a request: {data['error']['message']}")
                if data["id"] == 2:
                    hub.load(data["result"])
                    log.info("Connected to Home Assistant, %d wands found", len(hub.wands))
            elif data["type"] == "event" and hub.online:
                state = data["event"]["data"]["new_state"]
                if state:
                    hub.state_changed(state)


async def keep_listening(hub):
    async with ClientSession() as session:
        while True:
            try:
                await listen(hub, session)
                log.warning("Home Assistant closed the connection")
            except (ClientError, OSError, TypeError, ValueError, PermissionError) as err:
                log.warning("Not connected to Home Assistant: %s", err)
            hub.set_online(False)
            await asyncio.sleep(RETRY_SECONDS)


async def page(_request):
    return web.FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})


async def health(request):
    return web.json_response({"online": request.app[HUB].online})


async def events(request):
    """Server-sent events: the current picture now, then again at every change."""
    hub = request.app[HUB]
    response = web.StreamResponse(
        headers={"Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )
    await response.prepare(request)
    queue = asyncio.Queue(maxsize=1)
    queue.put_nowait(json.dumps(hub.snapshot()))
    hub.screens.add(queue)
    try:
        while True:
            try:
                text = await asyncio.wait_for(queue.get(), KEEPALIVE_SECONDS)
                await response.write(f"data: {text}\n\n".encode())
            except TimeoutError:
                await response.write(b": still here\n\n")
    except ConnectionError:
        pass
    finally:
        hub.screens.discard(queue)
    return response


HUB = web.AppKey("hub", Hub)


def make_app():
    app = web.Application()
    app[HUB] = Hub()
    app.router.add_get("/", page)
    app.router.add_get("/events", events)
    app.router.add_get("/health", health)

    async def background(app):
        task = asyncio.create_task(keep_listening(app[HUB]))
        yield
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)

    app.cleanup_ctx.append(background)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
    web.run_app(make_app(), port=PORT, print=None, shutdown_timeout=2)
