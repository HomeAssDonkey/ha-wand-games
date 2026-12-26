"""Runs the app against a small stand-in for Home Assistant."""

import asyncio
import io
import json
import sys
from pathlib import Path

import pytest
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).parents[1] / "wand_games"))
import ink  # noqa: E402
import practice  # noqa: E402
import server  # noqa: E402


def entity(entity_id, state, **attributes):
    return {"entity_id": entity_id, "state": state, "attributes": attributes}


def cast(n, stamp, spell=None):
    more = {"event_type": "recognized", "spell": spell} if spell else {"event_type": "not_recognized"}
    return entity(f"event.wand_{n}_wand_cast_result", stamp, event_types=["recognized", "not_recognized"],
                  friendly_name=f"Wand {n} - Wand Cast result", **more)


def link(n, state):
    return entity(f"binary_sensor.wand_{n}_wand_connected", state)


def canvas(points, held=True, spell="WINGARDIUM LEVIOSA"):
    """The picture that the wand integration draws."""
    image = Image.new("RGB", (800, 600), "black")
    draw = ImageDraw.Draw(image)
    if not held:
        draw.text((60, 100), spell, fill="gold", font_size=60)
    points = [(x + 400, y + 300) for x, y in points]
    draw.line(points, fill="cyan", width=2)
    x, y = points[-1]
    draw.ellipse([x - 5, y - 5, x + 5, y + 5], fill="yellow")
    out = io.BytesIO()
    image.save(out, format="JPEG")
    return out.getvalue()


class FakeHA:
    def __init__(self):
        self.states = [
            cast(1, "t0", "old"), link(1, "on"), entity("select.wand_1_wand_casting_led_color", "Magenta"),
            cast(2, "t0"), link(2, "off"), entity("event.doorbell", "t0", event_types=["press"]),
        ]  # fmt: skip
        self.ws = None
        self.calls = []
        self.picture = canvas([(0, 0)])
        self.stamp = 0

    async def camera(self, request):
        assert request.headers["Authorization"] == "Bearer good"
        await asyncio.sleep(0.01)
        return web.Response(body=self.picture, content_type="image/jpeg")

    async def handler(self, request):
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        await ws.send_json({"type": "auth_required"})
        ok = (await ws.receive_json())["access_token"] == "good"
        await ws.send_json({"type": "auth_ok" if ok else "auth_invalid"})
        if ok:
            async for message in ws:
                data = message.json()
                if data["type"] == "call_service":
                    self.calls.append(data)
                    await ws.send_json({"id": data["id"], "type": "result", "success": False, "error": {"message": "x"}})
                    continue
                result = self.states if data["type"] == "get_states" else None
                await ws.send_json({"id": data["id"], "type": "result", "success": True, "result": result})
                self.ws = ws
        return ws

    async def change(self, state):
        await self.ws.send_json({"id": 1, "type": "event", "event": {"data": {"new_state": state}}})

    async def cast(self, n, spell=None):
        self.stamp += 1
        await self.change(cast(n, f"new{self.stamp}", spell))

    async def grip(self, n, held):
        for button in range(1, 5):
            await self.change(entity(f"binary_sensor.wand_{n}_wand_button_{button}", "on" if held else "off"))


class Screen:
    def __init__(self, response):
        self.response = response
        self.seen = []

    async def until(self, wanted):
        async with asyncio.timeout(4):
            while True:
                line = await self.response.content.readline()
                if line.startswith(b"data: "):
                    data = json.loads(line[6:])
                    self.seen.append(data)
                    if wanted(data):
                        return data

    async def view(self, **wanted):
        data = await self.until(lambda d: d["type"] == "state" and wanted.items() <= d["view"].items())
        return data["view"]


@pytest.fixture
async def setup(monkeypatch, tmp_path):
    ha = FakeHA()
    app = web.Application()
    app.router.add_get("/ws", ha.handler)
    app.router.add_get("/api/camera_proxy/camera.wand_1_wand_spell_canvas", ha.camera)
    options = tmp_path / "options.json"
    options.write_text(json.dumps({"names": [{"wand": "wand 2", "name": "Merlin"}], "seconds_per_try": 0.6}))
    async with TestServer(app) as ha_server:
        monkeypatch.setattr(server, "HA_URL", str(ha_server.make_url("/ws")))
        monkeypatch.setattr(server, "API_URL", str(ha_server.make_url("/api")))
        monkeypatch.setattr(server, "HA_TOKEN", "good")
        monkeypatch.setattr(server, "OPTIONS_FILE", options)
        monkeypatch.setattr(server, "RETRY_SECONDS", 0.05)
        monkeypatch.setattr(practice, "WATCH_SECONDS", 0.05)
        monkeypatch.setattr(practice, "RESULT_SECONDS", 0.05)
        monkeypatch.setattr(practice, "GONE_SECONDS", 0.1)
        async with TestClient(TestServer(server.make_app())) as client:
            screen = Screen(await client.get("/events"))
            await screen.until(lambda d: d["online"])
            yield ha, client, screen


async def test_finds_wands(setup):
    _, _, screen = setup
    wands = screen.seen[-1]["wands"]
    assert [(w["name"], w["connected"], w["color"]) for w in wands] == [
        ("Wand 1", True, [255, 0, 255]), ("Merlin", False, [255, 255, 255])]  # fmt: skip
    assert "wand_1" not in json.dumps(screen.seen)  # Entity names stay out of the page.


async def test_a_round(setup):
    ha, _, screen = setup
    await ha.change(link(2, "on"))
    await ha.cast(1, "lumos")
    spell = (await screen.view(phase="watch"))["spell"]
    await screen.view(phase="turn", wand="w1", attempt=1)
    await ha.cast(2, spell)  # Not this wand's turn.
    await ha.cast(1, "not_a_spell")
    assert (await screen.view(phase="turn", attempt=2))["note"] == "That was Not A Spell"
    await ha.cast(1)
    assert (await screen.view(phase="turn", attempt=3))["note"] == "Not quite"
    await ha.cast(1, spell)
    await screen.view(phase="result", wand="w1", result="win")
    await screen.view(phase="turn", wand="w2")
    line = next(s for s in sorted(practice.SKIP_SPELLS) if s != spell)
    await ha.cast(2, line)
    assert (await screen.view(phase="result", wand="w2"))["note"] == "Skipped"
    assert (await screen.view(phase="watch"))["spell"] != spell
    await screen.view(phase="idle")  # Nobody cast in the second round.
    assert {c["target"]["entity_id"] for c in ha.calls} == {"sensor.wand_1_wand_spell", "sensor.wand_2_wand_spell"}


async def test_three_tries_and_a_lost_wand(setup):
    ha, _, screen = setup
    await ha.cast(1, "lumos")
    for attempt in (1, 2, 3):
        await screen.view(phase="turn", attempt=attempt)
        await ha.cast(1, "nothing_like_it")
    assert (await screen.view(phase="result"))["note"] == "Good try!"
    await screen.view(phase="turn", attempt=1)
    await ha.change(link(1, "off"))
    assert (await screen.view(phase="result"))["note"] == "Wand lost its connection"


async def test_drawing(setup):
    ha, _, screen = setup
    path = [(-x, 0) for x in range(0, 121, 4)]
    ha.picture = canvas(path[:10])
    await ha.grip(1, True)
    assert (await screen.until(lambda d: d["type"] == "ink"))["new"]
    await screen.until(lambda d: d["type"] == "ink" and d["points"])
    ha.picture = canvas(path)
    await ha.grip(1, False)
    await screen.until(lambda d: d.get("done"))
    points = [p for d in screen.seen if d["type"] == "ink" for p in d.get("points", [])]
    assert points[0] == [0, 0]
    assert abs(points[-1][0] + 120) < 3
    assert all(abs(y) < 4 for _, y in points)


async def test_reconnects(setup):
    ha, client, screen = setup
    await ha.ws.close()
    await screen.until(lambda d: d["type"] == "state" and not d["online"])
    await screen.until(lambda d: d["type"] == "state" and d["online"])
    assert len(screen.seen[-1]["wands"]) == 2
    assert await (await client.get("/health")).json() == {"online": True}


async def test_bad_token_stays_offline(setup, monkeypatch):
    ha, client, _ = setup
    monkeypatch.setattr(server, "HA_TOKEN", "bad")
    await ha.ws.close()
    await asyncio.sleep(0.3)
    assert await (await client.get("/health")).json() == {"online": False}


async def test_page(setup):
    _, client, _ = setup
    assert "Wand Games" in await (await client.get("/")).text()
    assert (await client.get("/web/shapes.json")).status == 200


def test_pen_follows_a_corner_and_ignores_the_spell_name():
    path = [(0, -y) for y in range(0, 101, 5)] + [(x, -100) for x in range(5, 101, 5)]
    pen = ink.Pen()
    for end in (12, 25, len(path)):
        pen.read(canvas(path[:end], held=end < len(path)))
    assert abs(pen.points[-1][0] - 100) < 3 and abs(pen.points[-1][1] + 100) < 3
    assert min(abs(x) + abs(y + 100) for x, y in pen.points) < 12  # Went round the corner.
    assert 95 < pen.size() < 110
