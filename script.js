// videolista tulee videos.jsonista ja viimeisin live live.jsonista, github action päivittää molemmat
// json-haut alkaa /-merkillä, koska 404-sivu näytetään myös syvissä poluissa
// käsin lisätty video: lisää rivi videos.jsoniin ja kuva thumbs/<id>.webp (16:9)

const LANG_KEY = "tinkes-lang";
const $ = id => document.getElementById(id);

// localstorage voi olla estetty, silloin kieli on fi eikä mitään tallenneta
function getLang() {
  try {
    return localStorage.getItem(LANG_KEY) === "en" ? "en" : "fi";
  } catch {
    return "fi";
  }
}

function saveLang() {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    // ei tallenneta
  }
}

let lang = getLang();
let videos = null;      // null = ei vielä ladattu, [] = ei videoita tai lataus epäonnistui
let liveUptime = null;  // decapin uptime-teksti kun live
let lastLive = null;    // { lastLive, game } live.jsonista
let liveChecked = false; // tilaa ei näytetä ennen decapin vastausta, ettei teksti välähdä

if ($("year")) $("year").textContent = new Date().getFullYear();

// yläpalkki saa taustan kun skrollaa
const topbar = $("topbar");
const onScroll = () => topbar.classList.toggle("scrolled", window.scrollY > 10);
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();

// youtuben otsikot tulee json-tiedostosta, joten ne escapetaan ennen innerHTML:ää
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function monthYear(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(lang === "en" ? "en-US" : "fi-FI", { month: "long", year: "numeric" });
}

// videot

function videoHtml(v, cls, lazy = true) {
  return `
    <a class="video ${cls}" href="https://www.youtube.com/watch?v=${v.id}" data-id="${v.id}" target="_blank" rel="noopener">
      <span class="thumb sketch"><img src="${esc(v.thumb)}" alt=""${lazy ? ' loading="lazy"' : ""}></span>
      <span>
        <span class="video-title">${esc(v.title)}</span>
        <span class="video-date">${monthYear(v.published)}</span>
      </span>
    </a>`;
}

function renderVideos() {
  if (videos === null) return;

  // etusivulla vain uusin
  const latest = $("latestVideo");
  if (latest) {
    latest.closest("section").hidden = !videos.length;
    if (videos.length) latest.innerHTML = videoHtml(videos[0], "video-latest", false);
  }

  // videot-sivulla eka isona, kolme sivuun, loput gridiin
  const list = $("videoList");
  if (list) {
    if (!videos.length) {
      list.innerHTML = `<p class="stream-empty">${lang === "en" ? "Videos didn't load. Watch them on YouTube." : "Videot ei latautunut. Katso ne YouTubessa."}</p>`;
    } else {
      const [first, ...rest] = videos;
      list.innerHTML =
        videoHtml(first, "video-featured") +
        `<div class="video-side">${rest.slice(0, 3).map(v => videoHtml(v, "video-small")).join("")}</div>`;
    }
  }

  const grid = $("videoGrid");
  if (grid) {
    const older = videos.slice(4);
    grid.closest("section").hidden = !older.length;
    grid.innerHTML = older.map(v => videoHtml(v, "video-card")).join("");
  }
}

fetch("/videos.json")
  .then(res => {
    if (!res.ok) throw new Error(res.status);
    return res.json();
  })
  .then(data => {
    // vain kelvolliset rivit, uusin ekana
    videos = (Array.isArray(data) ? data : [])
      .filter(v => v && /^[\w-]{11}$/.test(v.id) && v.title && v.thumb)
      .sort((a, b) => String(b.published).localeCompare(String(a.published)));
  })
  .catch(() => { videos = []; })
  .then(renderVideos);

// video aukee sivulla, ctrl/cmd-klikki avaa youtubessa
const player = $("player");

if (player) {
  const frame = $("playerFrame");

  document.addEventListener("click", e => {
    const link = e.target.closest(".video[data-id]");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${link.dataset.id}?autoplay=1" title="YouTube" allow="autoplay; encrypted-media; picture-in-picture; fullscreen"></iframe>`;
    player.showModal();
  });

  const close = () => player.close();
  $("playerClose").addEventListener("click", close);
  player.addEventListener("click", e => { if (e.target === player) close(); });
  player.addEventListener("close", () => { frame.innerHTML = ""; });
}

// twitch player + chat, parent pitää olla sivun oma domain
// twitch latautuu vasta klikkauksesta
const streamPlayer = $("streamPlayer");

if (streamPlayer) {
  streamPlayer.querySelector("[data-load]").addEventListener("click", () => {
    const host = location.hostname;
    $("striimi").classList.remove("stream-compact");
    streamPlayer.innerHTML = `<iframe src="https://player.twitch.tv/?channel=tinkes_&parent=${host}&muted=true" title="Twitch" allowfullscreen></iframe>`;
    $("streamChat").innerHTML =
      `<iframe src="https://www.twitch.tv/embed/tinkes_/chat?parent=${host}&darkpopout" title="Twitch chat"></iframe>`;
  });
}

// seuraajat, youtubessa tilaajat
function renderCount(el) {
  const n = Number(el.dataset.count);
  if (!Number.isFinite(n)) return;
  const yt = el.dataset.countSource === "youtube";
  const label = lang === "en" ? (yt ? "subscribers" : "followers") : (yt ? "tilaajaa" : "seuraajaa");
  el.textContent = n.toLocaleString(lang === "en" ? "en-US" : "fi-FI") + " " + label;
}

function showCount(el, count) {
  if (Number.isFinite(count)) {
    el.dataset.count = count;
    renderCount(el);
  } else {
    el.remove();
  }
}

// kaikki luvut follow-counts.jsonista, github action päivittää sen kerran päivässä
if (document.querySelector("[data-count-source]")) {
  fetch("/follow-counts.json")
    .then(res => {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    })
    .then(data => {
      document.querySelectorAll("[data-count-source]").forEach(el => {
        showCount(el, data[el.dataset.countSource]);
      });
    })
    .catch(() => {
      document.querySelectorAll("[data-count-source]").forEach(el => el.remove());
    });
}

// live-tila

// "viimeksi livenä eilen, pelinä ARK", tyhjä jos tietoa ei oo
function lastLiveText() {
  // null ei saa muuttua vuodeksi 1970
  const t = lastLive && lastLive.lastLive ? new Date(lastLive.lastLive).getTime() : NaN;
  if (!Number.isFinite(t)) return "";
  const rtf = new Intl.RelativeTimeFormat(lang === "en" ? "en" : "fi", { numeric: "auto" });
  const hours = Math.round((t - Date.now()) / 3600000);
  const days = Math.round(hours / 24);
  let ago;
  if (hours > -24) ago = rtf.format(Math.min(hours, 0), "hour");
  else if (days > -14) ago = rtf.format(days, "day");
  else if (days > -60) ago = rtf.format(Math.round(days / 7), "week");
  else ago = rtf.format(Math.round(days / 30), "month");
  const game = lastLive.game ? (lang === "en" ? ", playing " : ", pelinä ") + lastLive.game : "";
  return (lang === "en" ? "Last live " : "Viimeksi livenä ") + ago + game;
}

let streamMoved = false;

function renderLive() {
  const offline = lang === "en" ? "Offline right now" : "Ei livenä nyt";
  const last = lastLiveText();

  if ($("navLive")) $("navLive").hidden = !liveUptime;

  const status = $("liveStatus");
  if (status && liveChecked) {
    status.textContent = liveUptime ? (lang === "en" ? "Live now, " : "Live nyt, ") + liveUptime : (last || offline);
    status.classList.toggle("is-live", !!liveUptime);
  }

  const streamLast = $("streamLast");
  if (streamLast && liveChecked) streamLast.textContent = liveUptime ? "" : (last || offline);

  // lataa-napissa näkyy live-teksti, tekstit on html:ssä data-en:llä
  const loadBtn = document.querySelector("#streamPlayer [data-load]");
  if (loadBtn) {
    const [offlineText, liveText] = loadBtn.children;
    offlineText.hidden = !!liveUptime;
    liveText.hidden = !liveUptime;
  }

  // livenä striimi ylös ja isoksi, muuten se jää pienenä videoiden alle
  const stream = $("striimi");
  if (liveUptime && stream && !streamMoved) {
    streamMoved = true;
    stream.classList.remove("stream-compact");
    $("videoMain").prepend(stream);
  }
}

fetch("/live.json")
  .then(res => res.ok ? res.json() : null)
  .then(data => { lastLive = data; })
  .catch(() => {})
  .then(renderLive);

(async () => {
  try {
    const res = await fetch("https://decapi.me/twitch/uptime/tinkes_");
    const uptime = (await res.text()).trim();
    // vain decapin aikamuoto on live, virheet ja rate limit = ei live
    if (res.ok && /^\d+ (day|hour|minute|second)/i.test(uptime)) liveUptime = uptime;
  } catch {
    // ei yhteyttä
  }
  liveChecked = true;
  renderLive();
})();

// kielen vaihto
function applyLang(newLang) {
  lang = newLang;
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-en]").forEach(el => {
    if (el.dataset.fi === undefined) el.dataset.fi = el.innerHTML;
    el.innerHTML = lang === "en" ? el.dataset.en : el.dataset.fi;
  });
  document.querySelectorAll(".lang button").forEach(btn => {
    btn.setAttribute("aria-pressed", btn.dataset.lang === lang);
  });
  document.querySelectorAll("[data-count-source]").forEach(renderCount);
  renderVideos();
  renderLive();
  saveLang();
}

document.querySelectorAll(".lang button").forEach(btn => {
  btn.addEventListener("click", () => applyLang(btn.dataset.lang));
});

applyLang(lang);

// easter egg: logoa viis kertaa nopeesti niin se pyörii, vähennetyllä liikkeellä vaan heilahtaa
const heroLogo = $("heroLogo");

if (heroLogo) {
  let clicks = [];
  heroLogo.addEventListener("click", () => {
    const now = Date.now();
    clicks = clicks.filter(t => now - t < 1500);
    clicks.push(now);
    if (clicks.length < 5) return;
    clicks = [];
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heroLogo.classList.remove("spin", "wiggle");
    void heroLogo.offsetWidth; // animaatio alkaa alusta
    heroLogo.classList.add(reduce ? "wiggle" : "spin");
  });
  heroLogo.addEventListener("animationend", () => heroLogo.classList.remove("spin", "wiggle"));
}
