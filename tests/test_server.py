"""Runs the app against a small stand-in for Home Assistant."""

import asyncio
import json
import sys
from pathlib import Path

import pytest
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer

sys.path.insert(0, str(Path(__file__).parents[1] / "wand_games"))
import server  # noqa: E402


def cast(n, stamp, kind="recognized", **extra):
    return {
        "entity_id": f"event.wand_{n}_cast_result",
        "state": stamp,
        "attributes": {
            "event_types": ["recognized", "not_recognized"],
            "event_type": kind,
            "friendly_name": f"Wand {n} - Wand Cast result",
            **extra,
        },
    }


def link(n, state):
    return {"entity_id": f"binary_sensor.wand_{n}_connected", "state": state, "attributes": {}}


class FakeHA:
    def __init__(self):
        self.states = [cast(1, "t0", spell="old"), link(1, "on"), cast(2, "t0"), link(2, "off"),
                       {"entity_id": "event.doorbell", "state": "t0", "attributes": {"event_types": ["press"]}}]
        self.ws = None

    async def handler(self, request):
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        await ws.send_json({"type": "auth_required"})
        ok = (await ws.receive_json())["access_token"] == "good"
        await ws.send_json({"type": "auth_ok" if ok else "auth_invalid"})
        if ok:
            async for message in ws:
                data = message.json()
                result = self.states if data["type"] == "get_states" else None
                await ws.send_json({"id": data["id"], "type": "result", "success": True, "result": result})
                self.ws = ws
        return ws

    async def change(self, state):
        await self.ws.send_json({"id": 1, "type": "event", "event": {"data": {"new_state": state}}})


async def picture(response, wanted):
    """Read the stream until a picture matches."""
    async with asyncio.timeout(3):
        while True:
            line = await response.content.readline()
            if line.startswith(b"data: "):
                data = json.loads(line[6:])
                if wanted(data):
                    return data


@pytest.fixture
async def setup(monkeypatch):
    ha = FakeHA()
    app = web.Application()
    app.router.add_get("/ws", ha.handler)
    async with TestServer(app) as ha_server:
        monkeypatch.setattr(server, "HA_URL", str(ha_server.make_url("/ws")))
        monkeypatch.setattr(server, "HA_TOKEN", "good")
        monkeypatch.setattr(server, "RETRY_SECONDS", 0.05)
        async with TestClient(TestServer(server.make_app())) as client:
            yield ha, client


async def test_finds_wands_and_shows_casts(setup):
    ha, client = setup
    stream = await client.get("/events")
    data = await picture(stream, lambda d: d["online"])
    assert data["wands"] == [{"name": "Wand 1", "connected": True}, {"name": "Wand 2", "connected": False}]
    assert data["last"] is None  # An old cast is not shown as new.

    await ha.change(cast(1, "t1", spell="wingardium_leviosa"))
    data = await picture(stream, lambda d: d["last"])
    assert data["last"] == {"id": 1, "wand": "Wand 1", "spell": "Wingardium Leviosa"}

    await ha.change(cast(1, "t2", spell="wingardium_leviosa"))  # The same spell again counts.
    await picture(stream, lambda d: d["last"]["id"] == 2)

    await ha.change(cast(2, "t3", "not_recognized"))
    assert (await picture(stream, lambda d: d["last"]["id"] == 3))["last"]["spell"] is None

    await ha.change(cast(1, "unavailable"))
    await ha.change(cast(1, "t2", spell="wingardium_leviosa"))  # Coming back is not a cast.
    await ha.change(link(2, "on"))
    data = await picture(stream, lambda d: d["wands"][1]["connected"])
    assert data["last"]["id"] == 3


async def test_reconnects(setup):
    ha, client = setup
    stream = await client.get("/events")
    await picture(stream, lambda d: d["online"])
    await ha.ws.close()
    await picture(stream, lambda d: not d["online"])
    await picture(stream, lambda d: d["online"])


async def test_bad_token_stays_offline(setup, monkeypatch):
    ha, client = setup
    await picture(await client.get("/events"), lambda d: d["online"])
    monkeypatch.setattr(server, "HA_TOKEN", "bad")
    await ha.ws.close()
    await asyncio.sleep(0.3)
    assert await (await client.get("/health")).json() == {"online": False}


async def test_page(setup):
    _, client = setup
    assert "Wand Games" in await (await client.get("/")).text()
