# LiveSPL backend — paste this over the PythonAnywhere flask_app.py
# Host: livespl-curation.pythonanywhere.com
# Official source: en.fantasy.spl.com.sa (server-side, so no browser CORS)

from __future__ import annotations

import time
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

import requests
from flask import Flask, Response, jsonify, request

app = Flask(__name__)

OFFICIAL = "https://en.fantasy.spl.com.sa/api"
SHIRT = "https://en.fantasy.spl.com.sa/dist/img/shirts/standard/shirt_{code}-66.webp"
SHIRT_GK = "https://en.fantasy.spl.com.sa/dist/img/shirts/standard/shirt_{code}_1-66.webp"

CHIP_LABEL = {
    "wildcard": "WC",
    "pdbus": "PB",
    "2capt": "2C",
    "uteam": "LR",
}
CHIP_NAME = {
    "wildcard": "Wildcard",
    "pdbus": "Park the Bus",
    "2capt": "Two Captains",
    "uteam": "Loan Rangers",
}
ALL_CHIPS = ["wildcard", "pdbus", "2capt", "uteam"]
HIT_COST = 4
MAX_FT = 5
LEAGUE_PAGE_SIZE = 50
LEAGUE_HARD_LIMIT = 1000
MIN_PLAY = {1: 1, 2: 3, 3: 2, 4: 1}
MAX_PLAY = {1: 1, 2: 5, 3: 5, 4: 3}

SESSION = requests.Session()
SESSION.headers.update(
    {
        "User-Agent": "LiveSPL/1.0 (+https://www.livefpl.net/spl)",
        "Accept": "application/json",
    }
)

_cache: dict[str, tuple[float, Any]] = {}
_cache_lock = threading.Lock()


def cors(resp: Response) -> Response:
    origin = request.headers.get("Origin") or "*"
    resp.headers["Access-Control-Allow-Origin"] = origin if origin else "*"
    resp.headers["Access-Control-Allow-Methods"] = "GET, OPTIONS"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    resp.headers["Access-Control-Max-Age"] = "86400"
    resp.headers["Vary"] = "Origin"
    return resp


@app.after_request
def add_cors(resp: Response) -> Response:
    return cors(resp)


@app.route("/", defaults={"path": ""}, methods=["OPTIONS"])
@app.route("/<path:path>", methods=["OPTIONS"])
def options(path: str):
    return cors(Response(status=204))


def cache_get(key: str):
    with _cache_lock:
        hit = _cache.get(key)
        if not hit:
            return None
        exp, val = hit
        if exp < time.time():
            _cache.pop(key, None)
            return None
        return val


def cache_set(key: str, val: Any, ttl: float) -> Any:
    with _cache_lock:
        _cache[key] = (time.time() + ttl, val)
    return val


def official_get(path: str, ttl: float = 20, params: dict | None = None) -> Any:
    from urllib.parse import urlencode

    path = "/" + path.lstrip("/")
    if not path.endswith("/") and "?" not in path:
        path += "/"
    qs = urlencode(params, doseq=True) if params else ""
    cache_key = f"off:{path}?{qs}"
    cached = cache_get(cache_key)
    if cached is not None:
        return cached
    url = OFFICIAL + path
    if qs:
        url += ("&" if "?" in path else "?") + qs
    r = SESSION.get(url, timeout=25)
    r.raise_for_status()
    data = r.json()
    return cache_set(cache_key, data, ttl)


def json_error(message: str, status: int = 400):
    return cors(jsonify({"error": message})), status


# ---------------------------------------------------------------------------
# Static helpers
# ---------------------------------------------------------------------------

def bootstrap(ttl: float = 120) -> dict:
    return official_get("/bootstrap-static/", ttl=ttl)


def current_gw(boot: dict | None = None) -> dict:
    boot = boot or bootstrap()
    events = boot.get("events") or []
    cur = next((e for e in events if e.get("is_current")), None)
    if cur:
        return cur
    nxt = next((e for e in events if e.get("is_next")), None)
    if nxt:
        return nxt
    return events[-1] if events else {"id": 1}


def maps_from_bootstrap(boot: dict) -> dict:
    elements = {int(e["id"]): e for e in boot.get("elements") or []}
    teams = {int(t["id"]): t for t in boot.get("teams") or []}
    return {"elements": elements, "teams": teams, "events": boot.get("events") or []}


def shirt_url(team: dict | None, element_type: int) -> str:
    code = (team or {}).get("code") or 0
    if int(element_type) == 1:
        return SHIRT_GK.format(code=code)
    return SHIRT.format(code=code)


def player_name(el: dict) -> str:
    return (el.get("web_name") or el.get("known_name") or el.get("second_name") or str(el.get("id"))).strip()


def live_map(gw: int) -> dict[int, dict]:
    live = official_get(f"/event/{gw}/live/", ttl=15)
    out = {}
    for row in live.get("elements") or []:
        out[int(row["id"])] = row.get("stats") or {}
    return out


def fixtures_gw(gw: int) -> list:
    data = official_get("/fixtures/", ttl=30, params={"event": gw})
    return data if isinstance(data, list) else []


def fixtures_all() -> list:
    data = official_get("/fixtures/", ttl=120)
    return data if isinstance(data, list) else []


# ---------------------------------------------------------------------------
# Live status + autosubs
# ---------------------------------------------------------------------------

def team_fixtures(fixtures: list, team_id: int, gw: int) -> list:
    return [
        f
        for f in fixtures
        if f.get("event") == gw and (f.get("team_h") == team_id or f.get("team_a") == team_id)
    ]


def match_status(el: dict, stats: dict | None, fixtures: list, gw: int) -> str:
    fxs = team_fixtures(fixtures, int(el.get("team") or 0), gw)
    minutes = int((stats or {}).get("minutes") or 0)

    def done(f: dict) -> bool:
        return bool(f.get("finished") or f.get("finished_provisional")) or int(f.get("minutes") or 0) >= 90

    if not fxs:
        return "not-playing"
    all_done = all(done(f) for f in fxs)
    any_live = any(bool(f.get("started")) and not done(f) for f in fxs)
    if minutes > 0:
        return "playing" if any_live else "played"
    if all_done:
        return "not-playing"
    return "to-play"


def type_of(pick: dict, elements: dict) -> int:
    if pick.get("element_type"):
        return int(pick["element_type"])
    el = elements.get(int(pick["element"])) or {}
    return int(el.get("element_type") or 0)


def formation_ok(counts: dict[int, int]) -> bool:
    return (
        counts.get(1, 0) == 1
        and MIN_PLAY[2] <= counts.get(2, 0) <= MAX_PLAY[2]
        and MIN_PLAY[3] <= counts.get(3, 0) <= MAX_PLAY[3]
        and MIN_PLAY[4] <= counts.get(4, 0) <= MAX_PLAY[4]
    )


def apply_autosubs(picks: list, elements: dict, live: dict, fixtures: list, gw: int, chip: str | None) -> dict:
    """FPL autosub rules, adapted to SPL chips.

    XI = pick positions 1–11, bench = 12–15 in that order (12 is the GK slot).
    A starter is replaced only when their match(es) are finished and they have 0 minutes.
    GK can only be replaced by a GK. Outfield subs must keep 1 GK / 3–5 DEF / 2–5 MID / 1–3 FWD.
    Park the Bus (pdbus): official already scores the XI (defenders often ×2). Bench stays
    bench — do not add points_on_bench on top of event_total. No autosubs.
    Two Captains (2capt): both C and VC already have mul 2 from official picks.
    Scoring delta is (new_mul - official_mul) * live points, added on top of the official table.
    """
    ordered = sorted(picks or [], key=lambda p: int(p.get("position") or 0))
    pick_by = {int(p["element"]): p for p in ordered}
    ids = [int(p["element"]) for p in ordered]
    chip = chip or None
    orig_mul: dict[int, int] = {int(p["element"]): int(p.get("multiplier") or 0) for p in ordered}
    mul = dict(orig_mul)

    def etype(pid: int) -> int:
        p = pick_by.get(pid) or {}
        if p.get("element_type"):
            return int(p["element_type"])
        return int((elements.get(pid) or {}).get("element_type") or 0)

    def status_of(pid: int) -> str:
        el = elements.get(pid) or {}
        return match_status(el, live.get(pid), fixtures, gw)

    def pts(pid: int) -> int:
        return int((live.get(pid) or {}).get("total_points") or 0)

    def counts(squad: list[int]) -> dict[int, int]:
        c = {1: 0, 2: 0, 3: 0, 4: 0}
        for pid in squad:
            c[etype(pid)] = c.get(etype(pid), 0) + 1
        return c

    xi = [int(p["element"]) for p in ordered if int(p.get("position") or 0) <= 11]
    bench_order = [int(p["element"]) for p in ordered if int(p.get("position") or 0) > 11]
    subs: list[dict] = []
    removed: list[int] = []

    if chip != "pdbus":
        used_bench: set[int] = set()
        for sid in list(xi):
            if status_of(sid) != "not-playing":
                continue
            st = etype(sid)
            replacement = None
            for bid in bench_order:
                if bid in used_bench:
                    continue
                if status_of(bid) == "not-playing":
                    continue
                bt = etype(bid)
                if st == 1:
                    if bt != 1:
                        continue
                else:
                    if bt == 1:
                        continue
                    trial = [bid if x == sid else x for x in xi]
                    if not formation_ok(counts(trial)):
                        continue
                replacement = bid
                break
            if replacement is not None:
                used_bench.add(replacement)
                mul[sid] = 0
                mul[replacement] = 1
                xi = [replacement if x == sid else x for x in xi]
                subs.append({"out": sid, "in": replacement})
                removed.append(sid)

        cap_orig = next((int(p["element"]) for p in ordered if p.get("is_captain")), None)
        vice_orig = next((int(p["element"]) for p in ordered if p.get("is_vice_captain")), None)
        # If captain blanked (0 minutes, fixture done), vice inherits — even if captain stayed in XI.
        if (
            cap_orig is not None
            and status_of(cap_orig) == "not-playing"
            and vice_orig is not None
            and mul.get(vice_orig, 0) > 0
            and status_of(vice_orig) != "not-playing"
        ):
            mul[vice_orig] = max(2, orig_mul.get(cap_orig, 2))
            mul[cap_orig] = 0

    extra = 0
    if chip != "pdbus":
        for s in subs:
            extra += pts(int(s["in"])) * int(mul.get(int(s["in"]), 1) or 1)
            extra -= pts(int(s["out"])) * int(orig_mul.get(int(s["out"]), 0) or 0)
        cap_now = next((int(p["element"]) for p in ordered if p.get("is_captain")), None)
        vice_now = next((int(p["element"]) for p in ordered if p.get("is_vice_captain")), None)
        if cap_now is not None and mul.get(cap_now, 0) == 0 and vice_now is not None:
            extra += pts(vice_now) * max(0, int(mul.get(vice_now, 0) or 0) - int(orig_mul.get(vice_now, 0) or 0))
    playing = [pid for pid in ids if int(mul.get(pid, 0) or 0) > 0]
    bench = [pid for pid in ids if pid not in playing]
    captains = [pid for pid in ids if int(mul.get(pid, 0) or 0) >= 2]
    cap = captains[0] if captains else next((int(p["element"]) for p in ordered if p.get("is_captain")), None)
    vice = next((int(p["element"]) for p in ordered if p.get("is_vice_captain")), None)
    yet = sum(int(mul.get(pid, 0) or 0) for pid in playing if status_of(pid) == "to-play")
    played_w = sum(int(mul.get(pid, 0) or 0) for pid in playing if status_of(pid) in ("played", "playing"))
    denom_w = sum(int(mul.get(pid, 0) or 0) for pid in playing) or 11
    return {
        "xi": playing,
        "bench": bench,
        "playing": playing,
        "mul": mul,
        "orig_mul": orig_mul,
        "subs": subs,
        "removed": removed,
        "extra": extra,
        "gw_points": sum(pts(pid) * int(mul.get(pid, 0) or 0) for pid in ids),
        "bench_points": sum(pts(pid) for pid in bench),
        "played": played_w,
        "yet": yet,
        "played_text": f"{played_w}/{denom_w}",
        "cap": cap,
        "vice": vice,
        "captains": captains,
        "status": {pid: status_of(pid) for pid in ids},
        "pick_by": pick_by,
        "ids": ids,
    }


def chip_sets(history: dict, gw: int, events: list) -> dict:
    used = [c.get("name") for c in (history.get("chips") or []) if c.get("name")]
    used_set = set(used)
    remaining = [c for c in ALL_CHIPS if c not in used_set]
    # second-half chips: a used chip of the same name in first half still blocks that name
    # SPL issues two windows per chip name; once a name is used it is spent for that window.
    # Remaining = names not yet used.
    return {"used": used, "remaining": remaining, "by_event": {int(c["event"]): c.get("name") for c in (history.get("chips") or []) if c.get("event")}}


def compute_ft(history: dict, gw: int) -> dict[int, int]:
    chips_by = {int(c["event"]): c.get("name") for c in (history.get("chips") or []) if c.get("event")}
    ft = 0
    by_gw: dict[int, int] = {}
    for row in sorted(history.get("current") or [], key=lambda r: int(r.get("event") or 0)):
        ev = int(row.get("event") or 0)
        chip = chips_by.get(ev)
        transfers = int(row.get("event_transfers") or 0)
        cost = int(row.get("event_transfers_cost") or 0)
        if ev == 1 or chip in ("wildcard", "uteam"):
            by_gw[ev] = 99
            ft = 1
            continue
        by_gw[ev] = ft
        extra = cost // HIT_COST
        used_ft = max(0, min(ft, max(0, transfers - extra)))
        leftover = max(0, ft - used_ft)
        ft = min(MAX_FT, leftover + 1)
    if gw not in by_gw:
        by_gw[gw] = ft
    return by_gw


def roster_rows(auto: dict, elements: dict, teams: dict, live: dict) -> list:
    rows = []
    for i, pid in enumerate(auto["ids"]):
        el = elements.get(pid) or {}
        team = teams.get(int(el.get("team") or 0)) or {}
        pos = i + 1
        mul = int(auto["mul"].get(pid, 0) or 0)
        on_xi = pid in (auto.get("playing") or [])
        role = "s"
        if mul >= 3:
            role = "tc"
        elif mul >= 2:
            role = "c"
        elif not on_xi or mul == 0:
            role = "b"
        elif pid == auto.get("vice"):
            role = "v"
        if pid in auto["removed"]:
            role = "b"
        elif any(s["in"] == pid for s in auto["subs"]):
            role = "sub" if role == "b" else role
        stats = live.get(pid) or {}
        raw = int(stats.get("total_points") or 0)
        rows.append(
            {
                "id": pid,
                "name": player_name(el),
                "pos": int(el.get("element_type") or 0),
                "position": pos,
                "mul": mul,
                "on_xi": on_xi,
                "role": role,
                "points": raw * mul,
                "raw_points": raw,
                "minutes": int(stats.get("minutes") or 0),
                "status": auto["status"].get(pid, "to-play"),
                "shirt": shirt_url(team, int(el.get("element_type") or 0)),
                "team": team.get("short_name"),
                "team_id": team.get("id"),
                "club_id": team.get("id"),
                "price": int(el.get("now_cost") or 0) / 10.0,
                "selected_by": el.get("selected_by_percent"),
                "explain": None,
            }
        )
    return rows


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.route("/")
def home():
    return jsonify(
        {
            "ok": True,
            "service": "LiveSPL",
            "docs": {
                "rank": "/api/rank/<entry_id>",
                "league": "/api/league/<league_id>?page=1&autosubs=1",
                "planner": "/api/planner/<entry_id>",
                "bootstrap": "/api/bootstrap-static/",
                "proxy": "/api/<official-path>",
            },
        }
    )


@app.route("/api/bootstrap-static/")
def api_bootstrap():
    try:
        return jsonify(bootstrap())
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/fixtures/")
def api_fixtures():
    try:
        event = request.args.get("event")
        if event:
            return jsonify(official_get("/fixtures/", ttl=30, params={"event": event}))
        return jsonify(fixtures_all())
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/event/<int:gw>/live/")
def api_live(gw: int):
    try:
        return jsonify(official_get(f"/event/{gw}/live/", ttl=15))
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/entry/<int:entry_id>/")
def api_entry(entry_id: int):
    try:
        return jsonify(official_get(f"/entry/{entry_id}/", ttl=20))
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 404
        return json_error("Manager not found" if status == 404 else str(e), status)
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/entry/<int:entry_id>/history/")
def api_history(entry_id: int):
    try:
        return jsonify(official_get(f"/entry/{entry_id}/history/", ttl=30))
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/entry/<int:entry_id>/transfers/")
def api_transfers(entry_id: int):
    try:
        return jsonify(official_get(f"/entry/{entry_id}/transfers/", ttl=60))
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/entry/<int:entry_id>/event/<int:gw>/picks/")
def api_picks(entry_id: int, gw: int):
    try:
        return jsonify(official_get(f"/entry/{entry_id}/event/{gw}/picks/", ttl=15))
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/leagues-classic/<int:league_id>/standings/")
def api_standings(league_id: int):
    try:
        page = request.args.get("page_standings") or request.args.get("page") or "1"
        phase = request.args.get("phase")
        params = {"page_standings": page}
        if phase:
            params["phase"] = phase
        return jsonify(official_get(f"/leagues-classic/{league_id}/standings/", ttl=20, params=params))
    except Exception as e:
        return json_error(str(e), 502)


def _rank_payload(entry_id: int) -> dict:
    boot = bootstrap()
    maps = maps_from_bootstrap(boot)
    gw_ev = current_gw(boot)
    gw = int(gw_ev.get("id") or 1)
    entry = official_get(f"/entry/{entry_id}/", ttl=15)
    picks = official_get(f"/entry/{entry_id}/event/{gw}/picks/", ttl=15)
    history = official_get(f"/entry/{entry_id}/history/", ttl=30)
    live = live_map(gw)
    fixtures = fixtures_gw(gw)
    chip = picks.get("active_chip")
    auto = apply_autosubs(picks.get("picks") or [], maps["elements"], live, fixtures, gw, chip)
    eh = picks.get("entry_history") or {}
    hits = int(eh.get("event_transfers_cost") or 0)
    chips = chip_sets(history, gw, maps["events"])
    fts = compute_ft(history, gw)
    prev_rows = [r for r in (history.get("current") or []) if int(r.get("event") or 0) < gw]
    prev_total = int(prev_rows[-1]["total_points"]) if prev_rows else 0
    old_rank = int(prev_rows[-1]["overall_rank"]) if prev_rows else int(entry.get("summary_overall_rank") or 0)
    official_gw = int(eh.get("points") or entry.get("summary_event_points") or 0)
    official_total = int(entry.get("summary_overall_points") or 0)
    extra = 0 if (picks.get("automatic_subs") or []) else int(auto.get("extra") or 0)
    gw_gross = official_gw + extra
    gw_net = gw_gross - hits
    live_total = official_total + extra
    classic = ((entry.get("leagues") or {}).get("classic")) or []
    avg = int(gw_ev.get("average_entry_score") or 0)
    captain_el = maps["elements"].get(auto["cap"] or -1) or {}
    cap_team = maps["teams"].get(int(captain_el.get("team") or 0)) or {}

    players_xi = [p for p in roster_rows(auto, maps["elements"], maps["teams"], live) if p["mul"] > 0]
    players_bench = [p for p in roster_rows(auto, maps["elements"], maps["teams"], live) if p["mul"] == 0]
    by_pos = {1: [], 2: [], 3: [], 4: []}
    for p in players_xi:
        by_pos.setdefault(p["pos"], []).append(p)

    fx_out = []
    for f in fixtures:
        home = maps["teams"].get(int(f.get("team_h") or 0)) or {}
        away = maps["teams"].get(int(f.get("team_a") or 0)) or {}
        fx_out.append(
            {
                "id": f.get("id"),
                "kickoff": f.get("kickoff_time"),
                "started": f.get("started"),
                "finished": bool(f.get("finished") or f.get("finished_provisional")),
                "minutes": f.get("minutes"),
                "team_h": {"id": home.get("id"), "name": home.get("name"), "short": home.get("short_name"), "score": f.get("team_h_score")},
                "team_a": {"id": away.get("id"), "name": away.get("name"), "short": away.get("short_name"), "score": f.get("team_a_score")},
            }
        )

    return {
        "gw": gw,
        "gw_name": gw_ev.get("name"),
        "deadline": gw_ev.get("deadline_time"),
        "finished": bool(gw_ev.get("finished")),
        "average": avg,
        "highest": gw_ev.get("highest_score"),
        "total_managers": boot.get("total_players"),
        "entry_id": entry_id,
        "team_name": entry.get("name"),
        "manager_name": f"{entry.get('player_first_name') or ''} {entry.get('player_last_name') or ''}".strip(),
        "favourite_team": entry.get("favourite_team"),
        "points": gw_gross,
        "points_official": official_gw,
        "autosub_extra": extra,
        "hits": hits,
        "net": gw_net,
        "total": live_total,
        "total_official": official_total,
        "rank": int(entry.get("summary_overall_rank") or 0),
        "old_rank": old_rank,
        "gw_rank": int(eh.get("rank") or entry.get("summary_event_rank") or 0),
        "rank_note": "Official overall rank from SPL. Live overall rank needs EO samples (near you / top 1k).",
        "tv": int(eh.get("value") or entry.get("last_deadline_value") or 0) / 10.0,
        "bank": int(eh.get("bank") or entry.get("last_deadline_bank") or 0) / 10.0,
        "ft": fts.get(gw, 1),
        "transfers": int(eh.get("event_transfers") or 0),
        "bench_points": auto["bench_points"],
        "active_chip": chip,
        "active_chip_label": CHIP_LABEL.get(chip or "", chip),
        "chips_used": [{"code": c, "label": CHIP_LABEL.get(c, c), "name": CHIP_NAME.get(c, c)} for c in chips["used"]],
        "chips_remaining": [{"code": c, "label": CHIP_LABEL.get(c, c), "name": CHIP_NAME.get(c, c)} for c in chips["remaining"]],
        "autosubs": auto["subs"],
        "played_text": auto["played_text"],
        "yet": auto["yet"],
        "captain": {
            "id": auto["cap"],
            "name": player_name(captain_el) if captain_el else None,
            "points": int((live.get(auto["cap"] or -1) or {}).get("total_points") or 0) * int(auto["mul"].get(auto["cap"] or -1, 0) or 0),
            "status": auto["status"].get(auto["cap"] or -1),
            "shirt": shirt_url(cap_team, int(captain_el.get("element_type") or 4)),
            "club_id": cap_team.get("id"),
            "mul": int(auto["mul"].get(auto["cap"] or -1, 0) or 0),
        },
        "captains": [
            {
                "id": pid,
                "name": player_name(maps["elements"].get(pid) or {}),
                "mul": int(auto["mul"].get(pid, 0) or 0),
                "points": int((live.get(pid) or {}).get("total_points") or 0) * int(auto["mul"].get(pid, 0) or 0),
            }
            for pid in auto.get("captains") or []
        ],
        "vice": auto["vice"],
        "players": {
            "goalkeepers": by_pos.get(1) or [],
            "defenders": by_pos.get(2) or [],
            "midfielders": by_pos.get(3) or [],
            "forwards": by_pos.get(4) or [],
            "bench": players_bench,
        },
        "leagues": [
            {
                "id": lg.get("id"),
                "name": lg.get("name"),
                "type": lg.get("league_type"),
                "rank": lg.get("entry_rank"),
                "short": lg.get("short_name"),
            }
            for lg in classic
        ],
        "fixtures": fx_out,
        "eo": {
            "near": None,
            "top1k": None,
            "note": "EO% near you and in the top 1k will appear here once samples are collected.",
        },
        "placeholders": ["differentials", "threats", "live_battle"],
    }


@app.route("/api/rank/<int:entry_id>")
@app.route("/api/rank/<int:entry_id>/")
def api_rank(entry_id: int):
    try:
        key = f"rank4:{entry_id}"
        cached = cache_get(key)
        if cached is not None:
            return jsonify(cached)
        data = _rank_payload(entry_id)
        cache_set(key, data, 12)
        return jsonify(data)
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 404
        return json_error("Manager not found. Check the SPL ID." if status == 404 else str(e), status if status != 500 else 502)
    except Exception as e:
        return json_error(str(e), 502)


def _process_manager_row(row: dict, gw: int, maps: dict, live: dict, fixtures: list, do_auto: bool) -> dict:
    entry_id = int(row.get("entry") or 0)
    official_gw = int(row.get("event_total") or 0)
    official_total = int(row.get("total") or 0)
    prev_total = official_total - official_gw
    last_rank = int(row.get("last_rank") or 0)
    out = {
        "entry_id": entry_id,
        "team_name": row.get("entry_name"),
        "manager_name": row.get("player_name"),
        "official_gw": official_gw,
        "official_total": official_total,
        "official_rank": int(row.get("rank") or 0),
        "last_rank": last_rank,
        "overall_rank": None,
        "live_ready": False,
    }
    try:
        picks = official_get(f"/entry/{entry_id}/event/{gw}/picks/", ttl=20)
        history = official_get(f"/entry/{entry_id}/history/", ttl=60)
    except Exception as e:
        out["error"] = str(e)
        out["gw_gross"] = official_gw
        out["gw_net"] = official_gw
        out["total"] = official_total
        return out

    eh = picks.get("entry_history") or {}
    chip = picks.get("active_chip")
    hits = int(eh.get("event_transfers_cost") or 0)
    official_subs = picks.get("automatic_subs") or []
    if do_auto:
        auto = apply_autosubs(picks.get("picks") or [], maps["elements"], live, fixtures, gw, chip)
        extra = 0 if official_subs else int(auto.get("extra") or 0)
        gw_gross = official_gw + extra
        total = official_total + extra
        roster = roster_rows(auto, maps["elements"], maps["teams"], live)
        cap_names = [player_name(maps["elements"].get(pid) or {}) for pid in auto.get("captains") or []]
        cap_name = ", ".join([n for n in cap_names if n]) or player_name(maps["elements"].get(auto["cap"] or -1) or {})
        vice_name = player_name(maps["elements"].get(auto["vice"] or -1) or {})
        played_text = auto["played_text"]
        yet = auto["yet"]
        autosubs = auto["subs"]
    else:
        extra = 0
        gw_gross = official_gw
        total = official_total
        roster = []
        cap_name = None
        vice_name = None
        played_text = None
        yet = None
        autosubs = []

    chips = chip_sets(history, gw, maps["events"])
    fts = compute_ft(history, gw)
    transfers_raw = []
    try:
        tr = official_get(f"/entry/{entry_id}/transfers/", ttl=90)
        if isinstance(tr, list):
            transfers_raw = [t for t in tr if int(t.get("event") or 0) == gw]
    except Exception:
        transfers_raw = []
    tlist = []
    xfer_delta = 0
    for t in transfers_raw:
        in_id = int(t.get("element_in") or 0)
        out_id = int(t.get("element_out") or 0)
        inn = maps["elements"].get(in_id) or {}
        outp = maps["elements"].get(out_id) or {}
        in_pts = int((live.get(in_id) or {}).get("total_points") or 0)
        out_pts = int((live.get(out_id) or {}).get("total_points") or 0)
        xfer_delta += in_pts - out_pts
        tlist.append(
            {
                "out": player_name(outp),
                "in": player_name(inn),
                "out_id": out_id,
                "in_id": in_id,
                "in_points": in_pts,
                "out_points": out_pts,
            }
        )

    live_total = total
    orank = int(eh.get("overall_rank") or 0)
    tv = int(eh.get("value") or 0) / 10.0

    out.update(
        {
            "live_ready": True,
            "autosub_extra": extra,
            "gw_gross": gw_gross,
            "gw_hits": -hits,
            "gw_net": gw_gross,
            "total": live_total,
            "prev_total": prev_total,
            "overall_rank": orank,
            "team_value": tv,
            "bank": int(eh.get("bank") or 0) / 10.0,
            "ft": fts.get(gw, 1),
            "active_chip": chip,
            "active_chip_label": CHIP_LABEL.get(chip or "", "") if chip else "",
            "used_chips": [CHIP_LABEL.get(c, c) for c in chips["used"]],
            "remaining_chips": [CHIP_LABEL.get(c, c) for c in chips["remaining"]],
            "captain": cap_name,
            "vice": vice_name,
            "played_text": played_text,
            "yet": yet,
            "autosubs": autosubs,
            "transfers": tlist,
            "transfer_net": xfer_delta - hits,
            "transfers_count": int(eh.get("event_transfers") or 0),
            "roster": roster,
        }
    )
    return out


@app.route("/api/league/<int:league_id>")
@app.route("/api/league/<int:league_id>/")
def api_league(league_id: int):
    try:
        page = max(1, int(request.args.get("page") or 1))
        autosubs = str(request.args.get("autosubs", "1")).lower() not in ("0", "false", "off")
        if page > LEAGUE_HARD_LIMIT // LEAGUE_PAGE_SIZE:
            return json_error(f"League live table is limited to {LEAGUE_HARD_LIMIT} managers.", 400)

        boot = bootstrap()
        maps = maps_from_bootstrap(boot)
        gw = int(current_gw(boot).get("id") or 1)
        cache_key = f"lg9:{league_id}:{gw}:{page}:{int(autosubs)}"
        cached = cache_get(cache_key)
        if cached is not None:
            return jsonify(cached)

        standings = official_get(
            f"/leagues-classic/{league_id}/standings/",
            ttl=20,
            params={"page_standings": page},
        )
        league = standings.get("league") or {}
        block = standings.get("standings") or {}
        results = block.get("results") or []
        has_next = bool(block.get("has_next")) and page * LEAGUE_PAGE_SIZE < LEAGUE_HARD_LIMIT
        live = live_map(gw) if autosubs else {}
        fixtures = fixtures_gw(gw) if autosubs else []

        rows = []
        with ThreadPoolExecutor(max_workers=6) as pool:
            futs = [pool.submit(_process_manager_row, row, gw, maps, live, fixtures, autosubs) for row in results]
            for fut in as_completed(futs):
                rows.append(fut.result())

        rows.sort(key=lambda r: (-int(r.get("total") or 0), -int(r.get("gw_net") or 0), r.get("entry_id") or 0))
        for i, r in enumerate(rows, start=(page - 1) * LEAGUE_PAGE_SIZE + 1):
            r["rank"] = i
            last = int(r.get("last_rank") or 0)
            if not last:
                r["trend"] = "same"
            elif i < last:
                r["trend"] = "up"
            elif i > last:
                r["trend"] = "down"
            else:
                r["trend"] = "same"

        payload = {
            "league": {"id": league.get("id") or league_id, "name": league.get("name"), "type": league.get("league_type")},
            "gw": gw,
            "page": page,
            "page_size": LEAGUE_PAGE_SIZE,
            "has_next": has_next,
            "limit": LEAGUE_HARD_LIMIT,
            "autosubs": autosubs,
            "rows": rows,
        }
        cache_set(cache_key, payload, 12)
        return jsonify(payload)
    except Exception as e:
        return json_error(str(e), 502)


def _bought_values(transfers: list, start_picks: list[int], boot_costs: dict) -> dict:
    bought = {}
    for pid in start_picks:
        bought[str(pid)] = boot_costs.get(pid)
    for t in sorted(transfers or [], key=lambda x: (int(x.get("event") or 0), x.get("time") or "")):
        inn = t.get("element_in")
        if inn:
            bought[str(int(inn))] = t.get("element_in_cost")
        out = t.get("element_out")
        if out:
            bought.pop(str(int(out)), None)
    return {k: v for k, v in bought.items() if v is not None}


@app.route("/api/planner/<int:entry_id>")
@app.route("/api/planner/<int:entry_id>/")
def api_planner(entry_id: int):
    try:
        key = f"plan:{entry_id}"
        cached = cache_get(key)
        if cached is not None:
            return jsonify(cached)

        boot = bootstrap()
        maps = maps_from_bootstrap(boot)
        gw_ev = current_gw(boot)
        gw = int(gw_ev.get("id") or 1)
        entry = official_get(f"/entry/{entry_id}/", ttl=20)
        picks_js = official_get(f"/entry/{entry_id}/event/{gw}/picks/", ttl=20)
        history = official_get(f"/entry/{entry_id}/history/", ttl=30)
        try:
            transfers = official_get(f"/entry/{entry_id}/transfers/", ttl=60)
        except Exception:
            transfers = []
        if not isinstance(transfers, list):
            transfers = []

        ordered = sorted(picks_js.get("picks") or [], key=lambda p: int(p.get("position") or 0))
        pick_ids = [int(p["element"]) for p in ordered]
        cap = next((int(p["element"]) for p in ordered if p.get("is_captain")), None)
        vice = next((int(p["element"]) for p in ordered if p.get("is_vice_captain")), None)
        eh = picks_js.get("entry_history") or {}
        chips = chip_sets(history, gw, maps["events"])
        fts = compute_ft(history, gw)
        costs = {pid: int(el.get("now_cost") or 0) for pid, el in maps["elements"].items()}
        bought = _bought_values(transfers, pick_ids, costs)

        players = {}
        for pid, el in maps["elements"].items():
            team = maps["teams"].get(int(el.get("team") or 0)) or {}
            players[str(pid)] = {
                "id": pid,
                "name": player_name(el),
                "first": el.get("first_name"),
                "second": el.get("second_name"),
                "type": int(el.get("element_type") or 0),
                "cost": int(el.get("now_cost") or 0),
                "team": int(el.get("team") or 0),
                "team_name": team.get("name"),
                "team_short": team.get("short_name"),
                "shirt": shirt_url(team, int(el.get("element_type") or 0)),
                "status": el.get("status"),
                "news": el.get("news"),
                "chance": el.get("chance_of_playing_this_round"),
                "ep_this": el.get("ep_this"),
                "ep_next": el.get("ep_next"),
                "form": el.get("form"),
                "selected_by": el.get("selected_by_percent"),
                "points": el.get("total_points"),
                "minutes": el.get("minutes"),
            }

        teams_out = []
        for t in boot.get("teams") or []:
            teams_out.append(
                {
                    "id": t.get("id"),
                    "name": t.get("name"),
                    "short": t.get("short_name"),
                    "code": t.get("code"),
                    "strength": t.get("strength"),
                    "strength_overall_home": t.get("strength_overall_home"),
                    "strength_overall_away": t.get("strength_overall_away"),
                }
            )

        fx = []
        for f in fixtures_all():
            fx.append(
                {
                    "id": f.get("id"),
                    "event": f.get("event"),
                    "team_h": f.get("team_h"),
                    "team_a": f.get("team_a"),
                    "kickoff": f.get("kickoff_time"),
                    "finished": f.get("finished"),
                    "difficulty_h": f.get("team_h_difficulty"),
                    "difficulty_a": f.get("team_a_difficulty"),
                }
            )

        avail = {c: (c not in chips["used"]) for c in ALL_CHIPS}
        payload = {
            "entry_id": entry_id,
            "team_name": entry.get("name"),
            "manager_name": f"{entry.get('player_first_name') or ''} {entry.get('player_last_name') or ''}".strip(),
            "gw": gw,
            "deadline": gw_ev.get("deadline_time"),
            "picks": pick_ids,
            "cap": cap,
            "vice": vice,
            "bank": int(eh.get("bank") or entry.get("last_deadline_bank") or 0),
            "value": int(eh.get("value") or entry.get("last_deadline_value") or 0),
            "ft": fts.get(gw, 1),
            "chip": picks_js.get("active_chip"),
            "chips_available": avail,
            "chips_used": chips["used"],
            "bought_values": bought,
            "players": players,
            "teams": teams_out,
            "fixtures": fx,
            "hit_cost": HIT_COST,
            "max_ft": MAX_FT,
            "squad_limit": 3,
        }
        cache_set(key, payload, 30)
        return jsonify(payload)
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 404
        return json_error("Manager not found" if status == 404 else str(e), status)
    except Exception as e:
        return json_error(str(e), 502)


@app.route("/api/<path:rest>")
def api_proxy(rest: str):
    """Fallback proxy for any official /api/... path not handled above."""
    try:
        if not rest.endswith("/"):
            rest += "/"
        ttl = 20
        if "live" in rest:
            ttl = 12
        if "bootstrap" in rest:
            ttl = 120
        data = official_get("/" + rest, ttl=ttl)
        return jsonify(data)
    except requests.HTTPError as e:
        status = e.response.status_code if e.response is not None else 502
        return json_error(str(e), status)
    except Exception as e:
        return json_error(str(e), 502)


application = app

if __name__ == "__main__":
    app.run(debug=True)
