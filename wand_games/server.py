"""Wand Games: listens to wands in Home Assistant and runs games on a web page."""

import asyncio
import itertools
import json
import logging
import os
import time
from pathlib import Path

from aiohttp import ClientError, ClientSession, ClientTimeout, web

import battle
import gate
import house
import ink
import menu
import practice
from game import BackToMenu, title

HA_URL = os.environ.get("HA_WS_URL", "ws://supervisor/core/websocket")
API_URL = os.environ.get("HA_API_URL", "http://supervisor/core/api")
HA_TOKEN = os.environ.get("SUPERVISOR_TOKEN", "")
PORT = int(os.environ.get("PORT", "8098"))
OPTIONS_FILE = Path(os.environ.get("OPTIONS_FILE", "/data/options.json"))
WEB = Path(__file__).parent / "web"
RETRY_SECONDS = 5
KEEPALIVE_SECONDS = 15
EMPTY_SECONDS = 30  # Without any screen for this long, the games close.
GONE_SECONDS = 60  # The games also close when every wand has been gone for this long...
NEVER_SECONDS = 300  # ...or when none has connected this long after opening.
CAST_TYPES = {"recognized", "not_recognized"}
CAST_SUFFIX = "_cast_result"
LONGEST_CAST_SECONDS = 40
SHAPE_SIZE = 80  # Longest side of the shapes in shapes.json.
USUAL_DRAWING = 240  # Longest side of a usual drawing, in millimeters.
DEFAULTS = {"names": [], "tries": 3, "seconds_per_try": 20, "skip_with_line": True, "wand_effects": True,
            "start_with": "menu", "battle_steps": 5, "battle_seconds": 30, "gate_speed": "normal", "gate_streak": 5,
            "pause_automations": [], "close_player": "", "sound_volume": 60}
GAMES = {game.name: game for game in (menu.Closed, menu.Menu, practice.Practice, battle.Battle, battle.Blitz, gate.Gate)}
COMMAND_EVENT = "wand_games_command"
COLORS = {
    "white": (255, 255, 255), "red": (255, 0, 0), "green": (0, 255, 0), "blue": (0, 0, 255),
    "yellow": (255, 255, 0), "cyan": (0, 255, 255), "magenta": (255, 0, 255),
    "orange": (255, 165, 0), "purple": (128, 0, 128),
}  # fmt: skip

log = logging.getLogger("wand_games")


def is_wand(state):
    """A wand is an event entity that reports recognized and not recognized casts."""
    return (
        state["entity_id"].startswith("event.")
        and state["entity_id"].endswith(CAST_SUFFIX)
        and CAST_TYPES <= set(state["attributes"].get("event_types") or [])
    )


def wand_name(state):
    """The wand's own name: "Wand 1 - Wand Cast result" becomes "Wand 1"."""
    name = state["attributes"].get("friendly_name") or state["entity_id"]
    for ending in ("cast result", "- wand"):
        name = name.strip()
        if name.lower().endswith(ending):
            name = name[: -len(ending)]
    return name.strip(" -") or state["entity_id"]


class Wand:
    def __init__(self, number, state, names):
        self.id = f"w{number}"
        self.base = state["entity_id"].removeprefix("event.").removesuffix(CAST_SUFFIX)
        own = wand_name(state)
        self.name = names.get(own.casefold(), own)
        self.stamp = state["state"]
        self.connected = False
        self.color = COLORS["white"]
        self.buttons = [False] * 4
        self.scale = USUAL_DRAWING / SHAPE_SIZE  # Millimeters for each unit of a shape.
        self.size = 0.0  # Longest side of the last drawing.
        self.drawing = None  # The task that follows a cast.
        self.released = 0.0  # When the grip was last let go.

    @property
    def pressed(self):
        return all(self.buttons)

    def update(self, state):
        """Take in the state of one of the wand's other entities. True if a screen should change."""
        entity_id, value = state["entity_id"], state["state"]
        if entity_id == f"binary_sensor.{self.base}_connected":
            before, self.connected = self.connected, value == "on"
            if not self.connected:
                self.buttons = [False] * 4
            return before != self.connected
        if entity_id == f"select.{self.base}_casting_led_color":
            before, self.color = self.color, COLORS.get(value.lower(), self.color)
            return before != self.color
        for number in range(4):
            if entity_id == f"binary_sensor.{self.base}_button_{number + 1}":
                before = self.pressed
                self.buttons[number] = value == "on"
                if before and not self.pressed:
                    self.released = time.monotonic()
        return False

    def public(self):
        return {"id": self.id, "name": self.name, "color": self.color,
                "connected": self.connected, "scale": round(self.scale, 3)}


class Hub:
    """Knows the wands and the game, and tells every open screen what changes."""

    def __init__(self, options, shapes):
        self.options = options
        self.names = {n["wand"].strip().casefold(): n["name"].strip() for n in options["names"]}
        self.online = False
        self.wands = {}
        self.view = {"game": menu.CLOSED, "phase": "idle"}
        self.shown = time.monotonic()  # When the view last changed.
        self.screens = set()
        self.requests = asyncio.Queue()
        self.session = None
        self.shapes = shapes
        self.game = None
        self.playing = None  # The task that runs the game.
        self.awake = None  # Whether the house listens to spells in all games. None: only in Practice.
        self.house = house.House(options["pause_automations"], OPTIONS_FILE.with_name("paused.json"), API_URL, HA_TOKEN)

    # Which game is on

    def play(self, name):
        self.stop()
        self.game = GAMES[name](self, self.shapes, self.options)
        self.playing = asyncio.create_task(self.game.run())
        self.playing.add_done_callback(self._game_ended)
        if name == menu.CLOSED:
            self.awake = None
        self._settle_house()
        log.info("Playing %s", name)

    def has_house(self):
        return bool(self.options["pause_automations"])

    def listening(self):
        """Practice is for learning to control the house, so there it listens unless someone hushed it."""
        if self.game.name == menu.CLOSED:
            return True
        return self.game.name == practice.Practice.name if self.awake is None else self.awake

    def _settle_house(self):
        self.house.play(not self.listening())

    def wake_house(self, wanted):
        """For all games. Wanted is on, off or toggle. It lasts until the games close."""
        self.awake = not self.awake if wanted == "toggle" else wanted == "on"
        self._settle_house()
        self.publish()

    def open(self):
        """Someone loaded the page."""
        if self.game.name == menu.CLOSED:
            self.play(self.options["start_with"])
        self.check_screens_later()

    def check_screens_later(self):
        asyncio.get_running_loop().call_later(EMPTY_SECONDS, self._check_screens)

    def _check_screens(self):
        if not self.screens and self.game.name != menu.CLOSED and not self.house.session.closed:
            self.play(menu.CLOSED)

    def _choose(self, name):
        """The menu's choice."""
        if name == menu.CLOSED:
            self.exit()
        else:
            self.play(name)

    async def watch_wands(self):
        """Exit when all the wands are gone. A short drop is normal, so they get time to come back."""
        seen, alone = False, None
        while True:
            await asyncio.sleep(min(1, GONE_SECONDS / 4))
            now = time.monotonic()
            if self.game.name == menu.CLOSED:
                seen, alone = False, None
            elif self.connected() or not self.online:  # Without Home Assistant, nobody knows.
                seen, alone = seen or self.online, None
            else:
                alone = alone or now
                if now - alone > (GONE_SECONDS if seen else NEVER_SECONDS):
                    log.info("All the wands are gone")
                    self.exit()

    def exit(self):
        """Close the games, and the TV if it's still showing them."""
        self.play(menu.CLOSED)
        player = self.options["close_player"]
        if player and self.screens:
            self.requests.put_nowait({"type": "call_service", "domain": "media_player", "service": "turn_off",
                                      "target": {"entity_id": player}})

    def stop(self):
        if self.playing:
            self.playing.cancel()

    def _game_ended(self, task):
        if task.cancelled() or self.playing is not task:
            return
        if isinstance(task.exception(), BackToMenu):
            self.play("menu")
        elif not task.exception():
            self._choose(task.result())
        else:
            log.error("The game stopped", exc_info=task.exception())
            asyncio.get_running_loop().call_later(5, self._restart, task)

    def _restart(self, task):
        if self.playing is task:
            self.play(self.game.name)

    def command(self, data):
        """An automation asked for something."""
        # Home Assistant's YAML turns a bare on or off into true or false.
        wanted = {True: "on", False: "off"}.get(data.get("house"), data.get("house"))
        if wanted in ("on", "off", "toggle"):
            self.wake_house(wanted)
            if "game" not in data:
                return
        if data.get("game") in GAMES:
            self.play(data["game"])
        elif data.get("game") == "next":
            self.play("menu")  # What a button did before there was a menu.
        else:
            log.warning("Unknown command: %s", data)

    # What the screens show

    def snapshot(self):
        return {"type": "state", "online": self.online, "view": self.view,
                "age": round(time.monotonic() - self.shown, 3),
                "volume": self.options["sound_volume"],
                "house": self.has_house() and self.game is not None and self.listening(),
                "wands": [w.public() for w in self.wands.values()]}

    def send(self, message):
        text = json.dumps(message, separators=(",", ":"))
        for queue in self.screens:
            if queue.full():  # A screen that can't keep up starts over from the current picture.
                while not queue.empty():
                    queue.get_nowait()
                queue.put_nowait(json.dumps(self.snapshot()))
            queue.put_nowait(text)

    def publish(self):
        self.send(self.snapshot())

    def set_online(self, online):
        self.online = online
        self.publish()

    # What the game can do

    def _by_id(self, wand_id):
        return next((w for w in self.wands.values() if w.id == wand_id), None)

    def connected(self):
        return [w.id for w in self.wands.values() if w.connected]

    def drawing(self, wand_id):
        wand = self._by_id(wand_id)
        return bool(wand and wand.pressed)

    def released(self, wand_id):
        wand = self._by_id(wand_id)
        return wand.released if wand else 0.0

    def show(self, view):
        self.view, self.shown = view, time.monotonic()
        self.publish()

    def record(self, game, score=0):
        """The best score ever in a game, after counting this one."""
        file = OPTIONS_FILE.with_name("records.json")
        try:
            records = json.loads(file.read_text())
        except (OSError, ValueError):
            records = {}
        if score > records.get(game, 0):
            records[game] = score
            try:
                file.write_text(json.dumps(records))
            except OSError as err:
                log.warning("Couldn't save the record: %s", err)
        return records.get(game, 0)

    def learn_size(self, wand_id, _spell):
        """Fit the wand's next drawing to the example, going by this good one."""
        wand = self._by_id(wand_id)
        if wand and wand.size > 60:
            fits = min(8.0, max(1.2, wand.size / SHAPE_SIZE))
            wand.scale += (fits - wand.scale) / 2
            self.publish()

    def effect(self, wand_id, name):
        """Play an effect: a sound on the screens, and lights on the wand itself."""
        self.send({"type": "effect", "wand": wand_id, "name": name})
        wand = self._by_id(wand_id)
        if wand and self.options["wand_effects"]:
            commands = EFFECTS[name](wand.color)
            self.requests.put_nowait({
                "type": "call_service", "domain": "magic_caster_wand", "service": "send_macro",
                "service_data": {"commands": commands},
                "target": {"entity_id": f"sensor.{wand.base}_spell"},
            })  # fmt: skip

    # What Home Assistant tells us

    def load(self, states):
        for state in sorted(states, key=lambda s: s["entity_id"]):
            if is_wand(state):
                known = self.wands.get(state["entity_id"])
                if known:
                    known.stamp = state["state"]
                else:
                    self.wands[state["entity_id"]] = Wand(len(self.wands) + 1, state, self.names)
        for state in states:
            for wand in self.wands.values():
                wand.update(state)
        self.online = True
        self.publish()

    def state_changed(self, state):
        if is_wand(state):
            self._cast(state)
            return
        for wand in self.wands.values():
            if wand.update(state):
                self.publish()
            if wand.pressed and wand.drawing is None:
                wand.drawing = asyncio.create_task(self._follow(wand))

    def _cast(self, state):
        wand = self.wands.get(state["entity_id"])
        if wand is None:  # A wand added while the app is running.
            wand = self.wands[state["entity_id"]] = Wand(len(self.wands) + 1, state, self.names)
            wand.connected = True
            self.publish()
            return
        stamp = state["state"]
        if stamp in ("unavailable", "unknown") or stamp == wand.stamp:
            return  # Not a new cast.
        wand.stamp = stamp
        spell = None
        if state["attributes"].get("event_type") == "recognized":
            spell = str(state["attributes"].get("spell") or "").lower().replace(" ", "_") or None
        self.send({"type": "cast", "wand": wand.id, "title": title(spell) if spell else None})
        self.game.cast(wand.id, spell)

    async def _follow(self, wand):
        """Send the wand's drawing to the screens while its grip is held."""
        self.send({"type": "ink", "wand": wand.id, "new": True, "points": [[0, 0]]})
        pen = ink.Pen()
        try:
            async with asyncio.timeout(LONGEST_CAST_SECONDS):
                held = True
                while held:
                    held = wand.pressed  # One more picture after the release has the whole line.
                    picture = await self._picture(wand)
                    if picture is None:
                        await asyncio.sleep(0.2)
                        continue
                    points = await asyncio.to_thread(pen.read, picture)
                    if points:
                        self.send({"type": "ink", "wand": wand.id, "points": points})
        except TimeoutError:
            pass
        except Exception:
            log.exception("Couldn't follow a drawing")
        finally:
            wand.size = pen.size()
            wand.drawing = None
            self.send({"type": "ink", "wand": wand.id, "done": True})

    async def _picture(self, wand):
        try:
            async with self.session.get(
                f"{API_URL}/camera_proxy/camera.{wand.base}_spell_canvas",
                headers={"Authorization": f"Bearer {HA_TOKEN}"}, timeout=ClientTimeout(total=5),
            ) as response:
                if response.status == 200:
                    return await response.read()
                log.warning("No drawing from a wand: Home Assistant answered %s", response.status)
        except (ClientError, TimeoutError) as err:
            log.warning("No drawing from a wand: %s", err or "no answer in time")
        return None


def light(group, color, fade):
    return {"changeled": {"group": group, "rgb": list(color), "duration": fade}}


GROUPS = ["POMMEL", "MID_LOWER", "MID_UPPER", "TIP"]
OFF, WHITE, RED = (0, 0, 0), (255, 255, 255), (255, 0, 0)


def whole(color, duration):
    return [light(group, color, duration) for group in GROUPS]


def body(color):
    return [light(group, color, 300) for group in GROUPS[:3]]


def turn_lights(color):
    """The wand's color runs up from the handle, then the body stays lit."""
    steps = ["clear", {"set_loops": 3}]
    for before, group in zip([None, *GROUPS], GROUPS, strict=False):
        steps.append(light(group, color, 80))
        if before:
            steps.append(light(before, OFF, 150))
        steps.append({"delay": 100})
    return [*steps, light("TIP", OFF, 150), {"delay": 150}, "loop", *body(color)]


def good_lights(color):
    """A good spell: the color shoots up the wand, bursts white and fades out."""
    steps = [{"delay": 200}, "clear"]
    for group in GROUPS:
        steps += [light(group, color, 60), {"delay": 80}]
    steps += [*whole(WHITE, 60), {"delay": 140}, *whole(color, 200), {"delay": 450}]
    return [*steps, *whole(OFF, 500), {"delay": 500}, "clear"]


def miss_lights(color=None):
    """A failed spell: three quick red flashes. With a color, the body lights up again after."""
    steps = [{"delay": 200}, {"set_loops": 3}, *whole(RED, 40), {"delay": 170}, *whole(OFF, 40), {"delay": 170}, "loop"]
    return [*steps, *(body(color) if color else ["clear"])]


def champion_lights(color):
    """The winner: a long rainbow along the whole wand, a buzz, then flashes of white and its own color."""
    rainbow = [(255, 0, 0), (255, 200, 0), (0, 255, 0), (0, 80, 255)]
    steps = ["clear", {"buzz": 500}, {"set_loops": 5}]
    for shift in range(4):
        steps += [light(group, rainbow[(place - shift) % 4], 90) for place, group in enumerate(GROUPS)]
        steps.append({"delay": 130})
    steps += ["loop", {"set_loops": 3}, *whole(WHITE, 100), {"delay": 200}, *whole(color, 250), {"delay": 350}, "loop"]
    return [*steps, *whole(OFF, 800), {"delay": 800}, "clear"]


def beam_lights(color):
    """The white beam: the wand fills with its own color, then blazes white and buzzes."""
    steps = ["clear"]
    for group in GROUPS:
        steps += [light(group, color, 100), {"delay": 110}]
    return [*steps, {"buzz": 400}, *whole(WHITE, 80), {"delay": 1100}, *whole(OFF, 700), {"delay": 700}, "clear"]


EFFECTS = {
    "turn": turn_lights,
    "good": good_lights,
    "miss": lambda color: miss_lights(),
    "miss, try again": miss_lights,
    "champion": champion_lights,
    "beam": beam_lights,
    "push": good_lights,
    "charge": good_lights,
    "ready": turn_lights,
}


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
        await ws.send_json({"id": 3, "type": "subscribe_events", "event_type": COMMAND_EVENT})
        while not hub.requests.empty():
            hub.requests.get_nowait()

        async def send_requests():
            for number in itertools.count(4):
                await ws.send_json({"id": number, **await hub.requests.get()})

        sender = asyncio.create_task(send_requests())
        try:
            async for message in ws:
                data = message.json()
                if data["type"] == "result":
                    if not data["success"]:
                        if data["id"] < 4:
                            raise PermissionError(f"Home Assistant refused a request: {data['error']['message']}")
                        log.warning("Home Assistant couldn't do something: %s", data["error"]["message"])
                    elif data["id"] == 2:
                        hub.load(data["result"])
                        log.info("Connected to Home Assistant, %d wands found", len(hub.wands))
                elif data["type"] == "event" and data["id"] == 3:
                    hub.command(data["event"]["data"])
                elif data["type"] == "event" and hub.online:
                    state = data["event"]["data"]["new_state"]
                    if state:
                        hub.state_changed(state)
        finally:
            sender.cancel()


async def keep_listening(hub):
    async with ClientSession() as session:
        hub.session = session
        while True:
            try:
                await listen(hub, session)
                log.warning("Home Assistant closed the connection")
            except (ClientError, OSError, TypeError, ValueError, PermissionError) as err:
                log.warning("Not connected to Home Assistant: %s", err)
            hub.set_online(False)
            await asyncio.sleep(RETRY_SECONDS)


async def page(request):
    request.app[HUB].open()
    return web.FileResponse(WEB / "index.html", headers={"Cache-Control": "no-cache"})


async def health(request):
    return web.json_response({"online": request.app[HUB].online})


async def events(request):
    """Server-sent events: the current picture now, then every change."""
    hub = request.app[HUB]
    response = web.StreamResponse(
        headers={"Content-Type": "text/event-stream", "Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )
    await response.prepare(request)
    queue = asyncio.Queue(maxsize=200)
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
        hub.check_screens_later()
    return response


HUB = web.AppKey("hub", Hub)


def read_options():
    try:
        return DEFAULTS | json.loads(OPTIONS_FILE.read_text())
    except FileNotFoundError:
        return dict(DEFAULTS)


def make_app():
    app = web.Application()
    hub = app[HUB] = Hub(read_options(), json.loads((WEB / "shapes.json").read_text()))
    app.router.add_get("/", page)
    app.router.add_get("/events", events)
    app.router.add_get("/health", health)
    app.router.add_static("/web", WEB)

    async def background(_app):
        hub.play(menu.CLOSED)
        hub.house.session = ClientSession()
        tasks = [asyncio.create_task(keep_listening(hub)), asyncio.create_task(hub.house.keep()),
                 asyncio.create_task(hub.watch_wands())]
        yield
        hub.stop()
        tasks += [w.drawing for w in hub.wands.values() if w.drawing]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        hub.house.play(False)
        try:
            async with asyncio.timeout(3):
                await hub.house.settle()
        except (ClientError, OSError, ValueError):
            pass  # The next start turns them back on.
        await hub.house.session.close()

    app.cleanup_ctx.append(background)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
    web.run_app(make_app(), port=PORT, print=None, shutdown_timeout=2)
