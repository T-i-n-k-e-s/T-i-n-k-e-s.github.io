# tarkistaa onko twitch live ja tallentaa silloin ajan ja pelin live.jsoniin
# sivu näyttää siitä "viimeksi livenä eilen, pelinä ..." kun et oo livenä
# virheessä tai offline-tilassa mitään ei muuteta
import datetime
import json
import os
import re
import urllib.request

CHANNEL = "tinkes_"
BASE = os.environ.get("DECAPI_BASE", "https://decapi.me")


def text(path):
    with urllib.request.urlopen(BASE + path, timeout=20) as res:
        return res.read().decode("utf-8").strip()


def main():
    try:
        uptime = text(f"/twitch/uptime/{CHANNEL}")
    except Exception as e:
        print("live-tilan haku epäonnistui:", e)
        return

    # vain decapin aikamuoto on live, virheet ja rate limit = ei live
    if not re.match(r"^\d+ (day|hour|minute|second)", uptime, re.I):
        print("ei livenä")
        return

    try:
        game = text(f"/twitch/game/{CHANNEL}")[:80] or None
    except Exception:
        game = None

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    with open("live.json", "w", encoding="utf-8") as f:
        f.write(json.dumps({"lastLive": now, "game": game}, ensure_ascii=False, indent=2) + "\n")
    print(f"livenä, peli {game}")


if __name__ == "__main__":
    main()
