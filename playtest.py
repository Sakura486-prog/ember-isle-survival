"""Ember Isle full-loop playtest in headless Chromium (Playwright).
Fails loudly (non-zero exit) on any failed assertion.
Usage: ~/workspace/scrapling/.venv/bin/python playtest.py
"""
import json
import sys
import time

from playwright.sync_api import sync_playwright

BASE = "http://localhost:8080"
GAME_FILE = "file:///home/hatch/workspace/makefun/ember-isle-survival/game/index.html"

failures = []


def check(name, cond, detail=""):
    status = "PASS" if cond else "FAIL"
    print(f"[{status}] {name} {detail}")
    if not cond:
        failures.append(name)


def state(page):
    return page.evaluate("() => window.EmberDebug.state()")


def game_click(page, gx, gy):
    """Click at game coords (1280x720 space) on the canvas."""
    box = page.locator("#game").bounding_box()
    assert box, "canvas has no bounding box"
    sx = box["width"] / 1280.0
    sy = box["height"] / 720.0
    page.mouse.click(box["x"] + gx * sx, box["y"] + gy * sy)


def on_land(x, y):
    dx = (x - 640) / 540.0
    dy = (y - 390) / 290.0
    return dx * dx + dy * dy <= 1.0


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        # ---- 1. file:// load: zero network, title screen ----------------
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        reqs_file = []
        errs_file = []
        page.on("request", lambda r: reqs_file.append(r.url))
        page.on("pageerror", lambda e: errs_file.append(str(e)))
        page.on("console", lambda m: errs_file.append(m.text) if m.type == "error" else None)
        page.goto(GAME_FILE)
        page.wait_for_timeout(800)
        st = state(page)
        check("file:// title screen shows", st["state"] == "title", str(st["state"]))
        check("file:// no console errors", not errs_file, str(errs_file))
        ext = [u for u in reqs_file if u.startswith("http://") or u.startswith("https://")]
        check("file:// zero external requests", not ext, str(reqs_file))
        check("file:// only local requests", all(u.startswith("file://") for u in reqs_file),
              str(reqs_file))
        page.close()

        # ---- 2. http load via serve.ts ----------------------------------
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        reqs = []
        errs = []
        page.on("request", lambda r: reqs.append(r.url))
        page.on("pageerror", lambda e: errs.append(str(e)))
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(BASE + "/")
        page.wait_for_timeout(800)
        st = state(page)
        check("http title screen shows", st["state"] == "title", str(st["state"]))
        check("http no console errors", not errs, str(errs))
        ext = [u for u in reqs if not u.startswith("http://localhost:8080")
               and not u.startswith("http://127.0.0.1:8080")]
        check("http zero external requests", not ext, str(reqs))
        check("http requests all local", all(u.startswith("http://localhost:8080") for u in reqs),
              str(reqs))

        # ---- 3. start via click -----------------------------------------
        game_click(page, 640, 360)
        page.wait_for_timeout(300)
        st = state(page)
        check("click starts game", st["state"] == "playing", str(st["state"]))

        # ---- 4. movement -------------------------------------------------
        x0, y0 = st["player"]["x"], st["player"]["y"]
        page.keyboard.down("d")
        page.wait_for_timeout(600)
        page.keyboard.up("d")
        page.keyboard.down("w")
        page.wait_for_timeout(400)
        page.keyboard.up("w")
        st = state(page)
        x1, y1 = st["player"]["x"], st["player"]["y"]
        moved = abs(x1 - x0) + abs(y1 - y0)
        check("movement changes position", moved > 50, f"({x0},{y0}) -> ({x1},{y1})")
        check("player stays on land", on_land(x1, y1), f"({x1},{y1})")

        # ---- 5. click a tree to gather -----------------------------------
        page.evaluate("() => { Player.x = 390; Player.y = 240; }")
        wood0 = state(page)["player"]["wood"]
        game_click(page, 350, 240)  # tree at (350,240)
        page.wait_for_timeout(1200)
        st = state(page)
        check("click tree gathers wood", st["player"]["wood"] == wood0 + 1,
              f"wood {wood0} -> {st['player']['wood']}")
        check("gathered score increments", st["score"]["gathered"] >= 1, str(st["score"]))

        # ---- 6. build menu: bonfire (click near card edge: x=400) -------
        page.evaluate("() => window.EmberDebug.give(10, 10, 3)")
        page.keyboard.press("b")
        page.wait_for_timeout(200)
        menu_open = page.evaluate("() => Game.buildMenuOpen")
        check("B opens build menu", menu_open is True)
        game_click(page, 400, 295)  # bonfire card left edge (drawn 390..890; old hit rect started 410)
        page.wait_for_timeout(200)
        placing = page.evaluate("() => Game.placement && Game.placement.type")
        check("bonfire card click (edge x=400) selects placement", placing == "bonfire",
              str(placing))
        game_click(page, 640, 480)  # clear spot
        page.wait_for_timeout(200)
        st = state(page)
        bonfires = [b for b in st["buildings"] if b["type"] == "bonfire"]
        check("bonfire placed", len(bonfires) == 1, str(st["buildings"]))
        check("bonfire cost deducted (5 wood, 3 stone)",
              st["player"]["wood"] == wood0 + 1 + 10 - 5 and st["player"]["stone"] == 10 - 3,
              str(st["player"]))

        # ---- 7. shelter (click near card right edge: x=880) -------------
        page.keyboard.press("b")
        page.wait_for_timeout(200)
        game_click(page, 880, 405)  # shelter card right edge (old hit rect ended 870)
        page.wait_for_timeout(200)
        placing = page.evaluate("() => Game.placement && Game.placement.type")
        check("shelter card click (edge x=880) selects placement", placing == "shelter",
              str(placing))
        game_click(page, 760, 500)
        page.wait_for_timeout(200)
        st = state(page)
        shelters = [b for b in st["buildings"] if b["type"] == "shelter"]
        check("shelter placed", len(shelters) == 1, str(st["buildings"]))
        check("shelter cost deducted (4 wood, 2 stone)",
              st["player"]["wood"] == wood0 + 1 + 10 - 5 - 4
              and st["player"]["stone"] == 10 - 3 - 2,
              str(st["player"]))

        # ---- 8. day -> night transition, wolf spawns at dusk ------------
        page.evaluate("() => window.EmberDebug.setPhase('day', 74)")
        page.wait_for_timeout(2500)
        st = state(page)
        check("day/night transition to night", st["phase"] == "night",
              f"phase={st['phase']} t={st['timeInPhase']}")
        check("wolf spawns at dusk", st["wolves"] >= 1, str(st["wolves"]))

        # ---- 9. wolf repelled by lit bonfire ----------------------------
        # The repel/hunt hysteresis (light 175, re-hunt past 205) makes the
        # wolf ping-pong: repelled out, hunts back in, repelled again. So
        # sample the state repeatedly and assert 'repel' is observed, the
        # wolf flees the fire, and the player standing at the bonfire is
        # never bitten.
        page.evaluate("() => { Player.x = 640; Player.y = 480; "
                     "window.EmberDebug.setHp(100); }")
        page.evaluate("() => window.EmberDebug.spawnWolf(640, 350)")
        seen_repel = False
        fled = False
        for _ in range(15):
            page.wait_for_timeout(100)
            w = page.evaluate(
                "() => { const w = Enemy.wolves[Enemy.wolves.length-1];"
                " return {state: w.state, dFire: Math.hypot(w.x-639, w.y-479)}; }")
            if w["state"] == "repel":
                seen_repel = True
            if w["dFire"] > 150:
                fled = True
        check("wolf inside bonfire light is repelled (state observed)", seen_repel, str(w))
        check("repelled wolf flees away from the fire", fled, str(w))
        hp_before = state(page)["player"]["hp"]
        page.wait_for_timeout(3000)
        st = state(page)
        check("player at lit bonfire is never bitten", st["player"]["hp"] == hp_before,
              f"hp {hp_before} -> {st['player']['hp']}")

        # ---- 10. wolf bites when it reaches player outside light --------
        page.evaluate("() => { Player.x = 900; Player.y = 300; "
                     "window.EmberDebug.spawnWolf(1000, 200); }")
        hp0 = state(page)["player"]["hp"]
        bit = False
        for _ in range(30):
            page.wait_for_timeout(500)
            st = state(page)
            if st["player"]["hp"] < hp0:
                bit = True
                break
        check("wolf bites player outside bonfire light", bit,
              f"hp {hp0} -> {st['player']['hp']}")
        check("bite damage is 12", hp0 - st["player"]["hp"] >= 12,
              f"hp {hp0} -> {st['player']['hp']}")

        # ---- 11. hunger drains, berry restores ---------------------------
        page.evaluate("() => { window.EmberDebug.setHunger(50); "
                     "window.EmberDebug.setHp(100); }")
        page.wait_for_timeout(2000)
        h_before = state(page)["player"]["hunger"]
        check("hunger drains over time", h_before < 50, f"hunger={h_before}")
        berries0 = state(page)["player"]["berries"]
        page.keyboard.press("3")  # select Berry slot
        page.keyboard.press("e")
        page.wait_for_timeout(300)
        st = state(page)
        check("E eats berry, hunger restored",
              st["player"]["hunger"] > h_before + 20, str(st["player"]))
        check("berry count decreases by 1", st["player"]["berries"] == berries0 - 1,
              str(st["player"]))

        # ---- 12. win path: night 3 with bonfire -> dawn day 4 -----------
        page.evaluate("() => { window.EmberDebug.setHp(100); "
                     "window.EmberDebug.setDay(3); "
                     "window.EmberDebug.setPhase('night', 44); }")
        page.wait_for_timeout(3000)
        st = state(page)
        check("win screen after surviving night 3 with bonfire",
              st["state"] == "win", str(st))
        check("win screen shows score", st["score"]["objectives"] >= 2, str(st["score"]))
        page.keyboard.press("r")
        page.wait_for_timeout(300)
        check("R restarts from win", state(page)["state"] == "playing")

        # ---- 13. lose path: hp 0 -> lose screen -> R restarts -----------
        page.evaluate("() => window.EmberDebug.setHp(0)")
        page.wait_for_timeout(500)
        check("lose screen at hp 0", state(page)["state"] == "lose",
              str(state(page)["state"]))
        page.keyboard.press("r")
        page.wait_for_timeout(300)
        st = state(page)
        check("R restarts from lose", st["state"] == "playing", str(st["state"]))
        check("restart resets player", st["player"]["hp"] == 100
              and st["player"]["wood"] == 0, str(st["player"]))

        check("http no console errors at end", not errs, str(errs))
        ext = [u for u in reqs if not u.startswith("http://localhost:8080")]
        check("http zero external requests at end", not ext, str(reqs))
        print("\nREQUESTS (http):", json.dumps(reqs))
        print("REQUESTS (file):", json.dumps(reqs_file))
        browser.close()

    print()
    if failures:
        print(f"FAILED: {len(failures)} checks: {failures}")
        sys.exit(1)
    print("ALL PLAYTEST CHECKS PASSED")


if __name__ == "__main__":
    main()
