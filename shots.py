"""Take the 4 Ember Isle screenshots via the game's own ?shot= presets.
Real renders, 1280x720 viewport, JPEG under the 256 KiB gate cap.
Usage: ~/workspace/scrapling/.venv/bin/python shots.py [quality]
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = "http://localhost:8080"
OUT = "/home/hatch/workspace/makefun/ember-isle-survival/screenshots"
QUALITY = int(sys.argv[1]) if len(sys.argv) > 1 else 80


def game_click(page, gx, gy):
    box = page.locator("#game").bounding_box()
    sx = box["width"] / 1280.0
    sy = box["height"] / 720.0
    page.mouse.click(box["x"] + gx * sx, box["y"] + gy * sy)


def main():
    os.makedirs(OUT, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1280, "height": 720})

        # 1 — day: full island, player, wolf in the distance, HUD, hotbar
        page.goto(BASE + "/?shot=day")
        page.wait_for_timeout(600)
        page.screenshot(path=f"{OUT}/1-day.jpg", type="jpeg", quality=QUALITY)

        # 2 — gather: real gather click first, so the capture shows a
        # genuine in-progress/completed gather (ring + +1 Wood + pips).
        page.goto(BASE + "/?shot=gather")
        page.wait_for_timeout(300)
        node = page.evaluate(
            "() => { const t = Player.gatherTarget; return t ? {x: t.x, y: t.y} : null; }")
        if node:
            game_click(page, node["x"], node["y"])
            page.wait_for_timeout(800)  # channel (0.6s) completes, +1 Wood fx up
        else:
            page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/2-gather.jpg", type="jpeg", quality=QUALITY)

        # 3 — night: shelter built, bonfire burning with light radius
        page.goto(BASE + "/?shot=night")
        page.wait_for_timeout(600)
        page.screenshot(path=f"{OUT}/3-night.jpg", type="jpeg", quality=QUALITY)

        # 4 — threat: wolf approaching the player at night, hp already low
        page.goto(BASE + "/?shot=threat")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/4-threat.jpg", type="jpeg", quality=QUALITY)

        browser.close()

    for name in ["1-day.jpg", "2-gather.jpg", "3-night.jpg", "4-threat.jpg"]:
        p = os.path.join(OUT, name)
        print(name, os.path.getsize(p), "bytes")


if __name__ == "__main__":
    main()
