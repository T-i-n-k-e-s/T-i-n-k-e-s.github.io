# hakee kanavan uusimmat videot youtuben rajapinnasta videos.jsoniin ja lataa puuttuvat pikkukuvat thumbs-kansioon
# selain lukee vain videos.jsonin ja kuvat tältä sivulta, joten kävijän selain ei ota yhteyttä youtubeen
# virheessä mitään ei muuteta, vanha videos.json jää voimaan
import io
import json
import os
import urllib.parse
import urllib.request

CHANNEL = "UCF9sfCh1XxTRhh9iUNnGYiQ"
MAX_VIDEOS = 12
THUMB_WIDTH = 960
API = os.environ.get("YT_API_BASE", "https://www.googleapis.com/youtube/v3")
KEY = os.environ.get("YT_API_KEY", "")


def get(url):
    with urllib.request.urlopen(url, timeout=20) as res:
        return res.read()


def api(path, **params):
    params["key"] = KEY
    return json.loads(get(f"{API}/{path}?{urllib.parse.urlencode(params)}"))


def save_thumb(vid, thumbnails):
    # isoin saatavilla oleva kuva, high ja standard on 4:3 mustilla raidoilla joten ne rajataan 16:9:ään
    for size in ("maxres", "standard", "high", "medium"):
        url = thumbnails.get(size, {}).get("url")
        if not url:
            continue
        try:
            data = get(url)
        except Exception as e:
            print(f"{vid}: kuvan {size} lataus epäonnistui: {e}")
            continue
        try:
            from PIL import Image
            img = Image.open(io.BytesIO(data)).convert("RGB")
            w, h = img.size
            crop_h = round(w * 9 / 16)
            if crop_h < h:
                top = (h - crop_h) // 2
                img = img.crop((0, top, w, top + crop_h))
            if img.width > THUMB_WIDTH:
                img = img.resize((THUMB_WIDTH, round(THUMB_WIDTH * 9 / 16)), Image.LANCZOS)
            path = f"thumbs/{vid}.webp"
            img.save(path, "WEBP", quality=78, method=6)
        except ImportError:
            # ilman pillowia tallennetaan alkuperäinen jpg
            path = f"thumbs/{vid}.jpg"
            with open(path, "wb") as f:
                f.write(data)
        return path
    return None


def main():
    if not KEY:
        print("YT_API_KEY puuttuu, videot jää ennalleen")
        return
    try:
        channel = api("channels", part="contentDetails", id=CHANNEL)
        uploads = channel["items"][0]["contentDetails"]["relatedPlaylists"]["uploads"]
        items = api("playlistItems", part="snippet,contentDetails", playlistId=uploads, maxResults=MAX_VIDEOS)["items"]
    except Exception as e:
        print("videoiden haku epäonnistui, videot jää ennalleen:", e)
        return

    try:
        with open("videos.json", encoding="utf-8") as f:
            old_text = f.read()
        old = {v["id"]: v for v in json.loads(old_text)}
    except Exception:
        old_text, old = "", {}

    os.makedirs("thumbs", exist_ok=True)
    out = []
    for item in items:
        snippet = item["snippet"]
        vid = item["contentDetails"]["videoId"]
        if snippet.get("title") in ("Private video", "Deleted video"):
            continue
        published = item["contentDetails"].get("videoPublishedAt") or snippet.get("publishedAt")

        # olemassa oleva kuva pidetään, myös käsin tehdyt webp:t
        thumb = old.get(vid, {}).get("thumb")
        if not (thumb and os.path.exists(thumb)):
            thumb = next((p for p in (f"thumbs/{vid}.webp", f"thumbs/{vid}.jpg") if os.path.exists(p)), None)
        if not thumb:
            thumb = save_thumb(vid, snippet.get("thumbnails", {}))
        if not thumb:
            print(f"{vid}: ei kuvaa, ohitetaan")
            continue

        out.append({"id": vid, "title": snippet["title"], "published": published, "thumb": thumb})

    if not out:
        print("rajapinta ei palauttanut videoita, videos.json jää ennalleen")
        return

    new_text = json.dumps(out, ensure_ascii=False, indent=2) + "\n"
    if new_text != old_text:
        with open("videos.json", "w", encoding="utf-8") as f:
            f.write(new_text)
        print(f"videos.json päivitetty, {len(out)} videota")
    else:
        print("videot ennallaan")


if __name__ == "__main__":
    main()
