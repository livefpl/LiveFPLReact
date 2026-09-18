"""
A sample Hello World server.
"""
import time, sys, traceback
# signing / sessions
import base64, hashlib, hmac, uuid
import datetime as dt
import jwt  

# GCS (shared sessions/nonces across instances)
from google.cloud import storage
from google.api_core.exceptions import NotFound, PreconditionFailed

class CheckpointTimer:
    def __init__(self, label="profile", enabled=True, sink=print):
        self.label = label
        self.enabled = enabled
        self.sink = sink
        self._t0 = time.perf_counter()
        self._last = self._t0
        self.points = []  # (name, dt_segment, dt_total)

    def mark(self, name):
        if not self.enabled: return
        now = time.perf_counter()
        seg = now - self._last
        tot = now - self._t0
        self.points.append((name, seg, tot))
        self._last = now

    def dump(self, extra=None):
        if not self.enabled: return
        self.sink(f"\n[{self.label}] breakdown (seconds):")
        prev_tot = 0.0
        for name, seg, tot in self.points:
            # format like: 0.012 | 0.123 | fetch livedata
            self.sink(f"{seg:8.3f} | {tot:8.3f} | {name}")
            prev_tot = tot
        if extra:
            self.sink(f"[{self.label}] extra: {extra}")
        self.sink(f"[{self.label}] total: {time.perf_counter() - self._t0:0.3f}s\n")

def _safe_len(x):
    try:
        return len(x)
    except Exception:
        return "NA"

import os
import unicodedata

import pymysql as MySQLdb
import sshtunnel
from io import BytesIO

import numpy as np 
import requests
import json 
from urllib.request import urlopen,Request
import queue as Queue
from collections import Counter
import threading,time

from helper_functions import delete_from_bucket,push_api_celebs,push_api_prices,push_api_games,api_entry,api_history,api_transfers,bv,api_picks,get_FTs,chip_code,chip_name,PL_teams,get_team_code,np_load,mods_id, live_league,get_league_always,load_from_bucket,upload_to_bucket,find_reliance,find_template_rating, get_curgw,team_info,get_rank,autosub_always,find_local,milestones_helper,get_favleague_always
from flask import Flask,abort, render_template,jsonify,session,request,redirect,url_for,send_from_directory
import datetime

# --- Signed API config (unchanged) ---
JWT_SECRET  = os.environ.get("JWT_SECRET", "change-me")
JWT_ISSUER  = os.environ.get("JWT_ISSUER", "livefpl-app")
SESSION_TTL = int(os.environ.get("SESSION_TTL_SECONDS", "600"))
GCS_BUCKET  = "livefpl-private"

app = Flask(__name__)
app.secret_key = "super secret keyz2z"

# ⬇️ Use your proven helpers for sessions
class GcsStore:
    """
    Sessions: gs://<bucket>/sessions/<sid>.json  -> {"sig": str, "exp": int}
    Nonces:   gs://<bucket>/nonces/<sid>/<nonce> -> empty body (create-once)
    """
    def __init__(self, bucket_name: str):
        self.bucket_name = bucket_name

    # ---- Sessions (rely on your helpers) ----
    def put_session(self, sid: str, sig_secret: str, exp: int) -> None:
        payload = json.dumps({"sig": sig_secret, "exp": exp})
        # nocache=True means “don’t touch cache headers” → matches your working code path
        upload_to_bucket(f"sessions/{sid}.json", payload, bucket_name=self.bucket_name, nocache=True)

    def get_session(self, sid: str):
        try:
            return load_from_bucket(f"sessions/{sid}.json", bucket_name=self.bucket_name)
        except Exception:
            return None

    # ---- Nonce consume (atomic create-once) ----
    def consume_nonce(self, sid: str, nonce: str, ttl_seconds: int = 300) -> bool:
        from google.cloud import storage
        from google.api_core.exceptions import PreconditionFailed

        storage_client = storage.Client()
        bucket = storage_client.get_bucket(self.bucket_name)  # <- same call style as your helpers
        blob = bucket.blob(f"nonces/{sid}/{nonce}")
        try:
            # create if absent; fail if already exists
            blob.upload_from_string(b"", if_generation_match=0)
            return True
        except PreconditionFailed:
            return False

# init the store
if not GCS_BUCKET:
    raise RuntimeError("Set GCS_BUCKET env var for signed API store")
store = GcsStore(GCS_BUCKET)

def now_ts() -> int:
    return int(time.time())

def b64sha256(s: str) -> str:
    return base64.b64encode(hashlib.sha256(s.encode("utf-8")).digest()).decode("ascii")

def iso_to_utc(ts: str) -> dt.datetime:
    if ts.endswith("Z"):
        ts = ts[:-1] + "+00:00"
    return dt.datetime.fromisoformat(ts).astimezone(dt.timezone.utc)


# ==== Minimal shared cache for games snapshot (Bonus/DC etc.) ====
import json, time, threading

_GAMES_CACHE_TEXT = None       # raw JSON string
_GAMES_CACHE_AT   = 0.0        # unix ts
_GAMES_CACHE_TTL  = 30.0       # seconds; tweak as you like
_GAMES_CACHE_LOCK = threading.Lock()

def _combine_by_identifier(stats_list, identifier):
    for s in stats_list:
        if s.get("identifier") == identifier:
            # return both sides as lists of [pid, value]
            return {
                "h": _side_pairs(s, "h"),
                "a": _side_pairs(s, "a")
            }
    return {"h": [], "a": []}

def _build_games_snapshot_text():
    """
    Call your existing internal games builder and return JSON text.
    IMPORTANT: This is the same data you'd return from the API,
    but we're not exposing it — just using it server-side.
    """
    # If your internal function returns a Python list/dict:
    #   data = gaaaames(api=True)
    # If it already returns JSON text, just return it.
    fixtures = gaaaames(api=True,json_out=True)           # <- Flask Response
    out = []
    for fx in fixtures:
        if not isinstance(fx, list) or len(fx) < 6:
            continue
        home, away, hs, as_, status = fx[0], fx[1], fx[2], fx[3], fx[4]
        stats_list = _extract_stats_list(fx)

        goals   = _combine_by_identifier(stats_list, "goals_scored")
        assists = _combine_by_identifier(stats_list, "assists")
        bps     = _combine_by_identifier(stats_list, "bps")
        defcon  = _combine_by_identifier(stats_list, "defensive_contribution")

        # Sort BPS descending for convenience (each side)
        bps["h"].sort(key=lambda x: x[1], reverse=True)
        bps["a"].sort(key=lambda x: x[1], reverse=True)

        out.append({
            "h": home, "a": away, "hs": int(hs), "as": int(as_), "st": status,
            "goals": goals, "assists": assists, "bps": bps, "defcon": defcon
        })
    
    return json.dumps(out, separators=(",", ":"))
def _side_pairs(stat_block, side_key):
    """
    Convert {"a":[{"element":pid,"value":v},...], "h":[...]} to [[pid, v], ...] for one side.
    """
    arr = (stat_block.get(side_key) or [])
    # Keep numbers tight; ensure ints when possible
    out = []
    for it in arr:
        pid = int(it["element"])
        val = it["value"]
        try:
            val = int(val)
        except Exception:
            try:
                val = float(val)
            except Exception:
                pass
        out.append([pid, val])
    return out
def _extract_stats_list(fx):
    """
    Your gaaaames(api=True) returns a list per fixture.
    Find the 'stats_list' item (list of dicts with 'identifier').
    """
    for item in reversed(fx):
        if isinstance(item, list) and item and isinstance(item[0], dict) and "identifier" in item[0]:
            return item
    return []

def get_games_snapshot_text() :
    global _GAMES_CACHE_TEXT, _GAMES_CACHE_AT
    now = time.time()
    with _GAMES_CACHE_LOCK:
        if (_GAMES_CACHE_TEXT is None) or (now - _GAMES_CACHE_AT > _GAMES_CACHE_TTL):
            try:
                _GAMES_CACHE_TEXT = _build_games_snapshot_text()
                _GAMES_CACHE_AT   = now
            except Exception as e:
                print(e)
                # On failure, keep serving the last good snapshot if we have one
                if _GAMES_CACHE_TEXT is None:
                    _GAMES_CACHE_TEXT = "[]"
        return _GAMES_CACHE_TEXT

@app.before_request
def _cache_raw_body_for_signing():
    request.raw_body = request.get_data(cache=True, as_text=True) or ""

@app.post("/auth/start")
def auth_start():
    sid = str(uuid.uuid4())
    sig_secret = base64.urlsafe_b64encode(os.urandom(32)).decode("ascii")
    exp = now_ts() + SESSION_TTL
    store.put_session(sid, sig_secret, exp)
    token = jwt.encode({"sid": sid, "exp": exp, "iss": JWT_ISSUER}, JWT_SECRET, algorithm="HS256")
    return jsonify({"sid": sid, "jwt": token, "sigSecret": sig_secret, "exp": exp})

def _get_session_from_jwt():
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        abort(401)
    token = auth.split(" ", 1)[1]
    try:
        claims = jwt.decode(token, JWT_SECRET, algorithms=["HS256"], issuer=JWT_ISSUER)
    except jwt.InvalidTokenError:
        abort(401)
    sid = claims.get("sid")
    if not sid:
        abort(401)
    sess = store.get_session(sid)
    if not sess or sess.get("exp", 0) < now_ts():
        abort(401)
    return sid, sess

def _verify_signature(sess: dict, sid: str) -> None:
    ts    = request.headers.get("x-date")
    nonce = request.headers.get("x-nonce")
    sig   = request.headers.get("x-signature")
    if not ts or not nonce or not sig:
        abort(401)

    # Timestamp window (±2 minutes); widen during testing if you suspect device clock drift
    try:
        ts_dt = iso_to_utc(ts)
    except Exception:
        abort(401)
    if abs(dt.datetime.now(dt.timezone.utc) - ts_dt) > dt.timedelta(minutes=2):
        abort(401)

    if not store.consume_nonce(sid, nonce, ttl_seconds=300):
        abort(401)  # replay

    payload = "\n".join([request.method.upper(), request.path, request.raw_body, ts, nonce])
    expected = b64sha256(f"v1:{sess['sig']}:{payload}:{sess['sig']}")
    if not hmac.compare_digest(sig, expected):
        abort(401)

@app.before_request
def _protect_api_prefix():
    if request.path.startswith("/LH_api/"):
        sid, sess = _get_session_from_jwt()
        _verify_signature(sess, sid)


global_a,m_names = milestones_helper()
peak = False
curgw = None
_,curgw = get_curgw()
try:
    all_clones = np_load(str(curgw)+"/clones.npy",private = False).item()
    all_clones2 = np_load(str(curgw)+"/clones_nocap.npy",private = False).item()
    all_registered = sum(all_clones2.values())
    counts = [v[0] for k,v in all_clones.items()]
    examples = [v[1][0] for k,v in all_clones.items()]

    avg_clone = sum([v*v-1 for v in counts])/1000000
    highest_clone = max(counts)
    highest_clone_example = -1
    global_clone_info = [avg_clone,highest_clone,highest_clone_example]
except Exception as e:
    print("Clone error:",e)
    all_clones = -1
    all_clones2 = -2
    all_registered = 1
    global_clone_info = [-1,-1,-1]


#app.config['SESSION_COOKIE_DOMAIN'] = '.livefpl.net'
prediction = load_from_bucket('prediction.json')
prediction2 = load_from_bucket('prediction2.json')
fraction_of_day_passed = np_load('fraction_of_day_passed.npy',private = False)
top_transfers = np_load('top_transfers.npy',private = False)
all_player_info = np_load('all_player_info.npy',private = False).item()
o_costs = np_load('o_costs.npy',private = False).item()

global_livedata = None
global_timestamp = None
global_curgw_timestamp = None
def get_livedata(curgw,rank = True):
    #t = CheckpointTimer(label="get_livedata", enabled=True)
    global top_transfers
    global fraction_of_day_passed
    global all_player_info
    global global_livedata
    global prediction
    global prediction2
    global global_timestamp
    global peak
    if global_livedata is None or global_timestamp is None or (datetime.datetime.now() - global_timestamp) > datetime.timedelta(seconds=60) or not rank:
        try:
            global_livedata = np_load("livedata2.npy",private = False,livedata2 = True).item()
            #t.mark("np load of data")
            # Flask jsonify rejects numpy.int64 dict keys (Counter histograms from collector)
            for _hist in ("totals", "totals_sim", "gw_totals", "gw_totals2"):
                _d = global_livedata.get(_hist)
                if isinstance(_d, dict):
                    global_livedata[_hist] = {int(k): int(v) for k, v in _d.items()}
            if "curgw" in global_livedata:
                if int(global_livedata["curgw"]) != int(curgw):
                    global_livedata["calcplayerptsd"] = {k:0 for k,v in global_livedata["calcplayerptsd"].items()}
            try:
                peak = global_livedata["peak"]
            except:
                pass
            global_timestamp = datetime.datetime.now()
            if not rank:
                prediction = load_from_bucket('prediction.json')
                prediction2 = load_from_bucket('prediction2.json')
                #t.mark("load prediction")
                fraction_of_day_passed = np_load('fraction_of_day_passed.npy',private = False)
                top_transfers = np_load('top_transfers.npy',private = False)
                #t.mark("load top transfers")
                all_player_info = np_load('all_player_info.npy',private = False).item()
                #t.mark("load all player info")
            
        except Exception as e:
            print(e)
    #t.dump()
    return global_livedata

#@app.after_request
#def add_no_cache_headers(response):
    #response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    #response.headers['Cache-Control'] = 'public, max-age=120,must-revalidate'
    #response.headers['Pragma'] = 'no-cache'
    #response.headers['Expires'] = '0'
    #return response


@app.before_request
def remove_redirect_query():
    # Check if `redirect=1` is in the query parameters
    redirect_flag = request.args.get("redirect")
    
    if redirect_flag == "1" or redirect_flag == "0" :
        # Remove `redirect=1` and redirect to the same path without it
        args = request.args.to_dict()  # Convert query parameters to a dictionary
        args.pop("redirect", None)  # Remove the 'redirect' parameter

        # Build the new URL without 'redirect'
        new_url = request.path
        session["premium"] = int(redirect_flag)

        return redirect(new_url, code=302)  # Redirect to the cleaned URL


other_domain = "https://plan.livefpl.net/"
@app.errorhandler(404)
def page_not_found(e):
    # Redirect to the other domain if the path doesn't exist in your app
    return redirect(other_domain + request.path)
    #return render_template("na.html")

@app.route('/privacy.pdf')
def priv():
    return send_from_directory('static', "privacy.pdf")
@app.route('/redir/<user_id>/<premium>')
def show(user_id, premium):
    user_id = int(user_id)
    premium = int(premium)
    
    session["premium"] = premium
    session['uid'] = user_id
    session["allow"] = time.time()
    return redirect(url_for('default_rank'))

@app.route('/redir_league/<league_id>/<premium>')
def show_league(league_id, premium):
    league_id = int(league_id)
    premium = int(premium)
    
    session["premium"] = premium
    
    session["allow"] = time.time() - 110
    return redirect(url_for('league_w_id',league_id = league_id))
    
    
@app.route('/ip')
def ipz():
    return requests.get('https://curlmyip.org/').content
def remix_team(lst,types):

    ts = [types[m] for m in lst]
    idx   = np.argsort(ts)

    return list(np.array(lst)[idx])
@app.route('/ads.txt' , methods=["GET", "POST"])
def adstxt():
    return redirect('https://config.playwire.com/dyn_ads/1025271/74959/ads.txt')

@app.route('/app-ads.txt' , methods=["GET", "POST"])
def appadstxt():
    return redirect('https://config.playwire.com/dyn_ads_app/1025271/704/app-ads.txt')
@app.route('/testban')
def testban():
    try:
        url = "https://fantasy.premierleague.com/api/bootstrap-static/"
        response = urlopen(Request(url, headers={'accept': '*/*','User-Agent' : 'Mozilla/5.0 (Windows NT 6.1; Win64; x64)'}))
        data = json.loads(response.read().decode('utf-8'))
        return "fine"
    except Exception as e:
        return str(e)

from flask_caching import Cache
cache = Cache(app, config={"CACHE_TYPE": "SimpleCache", "CACHE_DEFAULT_TIMEOUT": 10})

@app.route('/LH_api2/prices')
@app.route('/LH_api/prices')

@app.route('/ffsapi_prices/')
#@cache.cached(timeout=600)  # caches by path+query
def prices_api():
    _,curgw = get_curgw()
    livedata = get_livedata(curgw,rank=False)
    data = prediction

    data2 = prediction2
    tt = {1:"GK",2:"DEF",3:"MID",4:"FW"}
    global_types = global_livedata["types"]
    global_teams = global_livedata["teams"]
    global_costs = all_player_info["costs"]
    global_players = global_livedata["players"]
    dct = {}
    for p2 in global_players:
        try:
            p = int(p2)
        except:
            continue
        if p<=0:
            continue
        try:
            dct[p] = {}
            dct[p]["name"] = global_players[p]
            dct[p]["team"] = PL_teams()[str(global_teams[p])]
            dct[p]["type"] = tt[int(global_types[p])]
            dct[p]["type_code"] = int(global_types[p])
            dct[p]["team_code"] = str(global_teams[p])

            dct[p]["cost"] = global_costs[p]/10
            try:
                dct[p]["progress"] = round(float(data[str(p)]),4)
                dct[p]["progress_tonight"] = round(float(data2[str(p)]),4)
            except:
                dct[p]["progress"] = 0
                dct[p]["progress_tonight"] = 0
            dct[p]["per_hour"] = ((dct[p]["progress_tonight"] - dct[p]["progress"]) / (((24*(1-1/fraction_of_day_passed)))))
        except:
            pass
    # inside prices_api(), after you build `dct` (your prices dict)
    try:
        prices_url = push_api_prices(dct, cache_seconds=60*5)
    except Exception as e:
        print("prices upload error:", e)

    return jsonify(dct)


# --- Push registration (minimal) ---
import json
import re
import time

def _ts_to_ms(ts):
    """
    Accepts:
      - int milliseconds (Date.now())
      - int seconds
      - ISO string or "YYYY-mm-dd HH:MM:SS" string (your old style)
    Returns int milliseconds.
    """
    if ts is None:
        return int(time.time() * 1000)

    # already numeric?
    if isinstance(ts, (int, float)):
        ts = int(ts)
        # heuristic: seconds vs ms
        if ts < 10_000_000_000:   # < year ~2286 in seconds
            return ts * 1000
        return ts

    # string numeric?
    if isinstance(ts, str):
        s = ts.strip()
        if re.fullmatch(r"\d{10,13}", s):
            n = int(s)
            if n < 10_000_000_000:
                return n * 1000
            return n

        # try parse datetime string
        try:
            # you already import dateutil.parser in other parts of your codebase
            from dateutil import parser as _parser
            dt = _parser.parse(s)
            return int(dt.timestamp() * 1000)
        except Exception:
            return int(time.time() * 1000)

    return int(time.time() * 1000)


@app.post("/api/push/register")
def api_push_register():
    """
    Stores latest notification prefs per device token:
      gs://<GCS_BUCKET>/pushregs/<token>.json

    Minimal + idempotent: overwrites same token each time.
    """
    data = request.get_json(silent=True) or {}

    token = (data.get("token") or "").strip()
    fplId = str(data.get("fplId") or "").strip()
    platform = str(data.get("platform") or "").strip()
    ts_ms = _ts_to_ms(data.get("ts"))

    if not token or not fplId:
        return jsonify({"ok": False, "error": "missing token or fplId"}), 400

    # Keep payload small/robust (avoid giant accidental posts)
    exposure = data.get("exposure") or {}
    threats  = data.get("threats") or []

    # Optional basic shaping
    if not isinstance(exposure, dict): exposure = {}
    if not isinstance(threats, list):  threats = []

    payload = {
        "token": token,
        "fplId": fplId,
        "platform": platform,
        "ts": ts_ms,          # store as ms int
        "exposure": exposure, # your Map->object
        "threats": threats,   # your list
    }

    # Write one object per token (simple + fast)
    key = f"pushregs/{token}.json"
    upload_to_bucket(key, json.dumps(payload), bucket_name=GCS_BUCKET, nocache=True)

    # (Optional) also keep a pointer per fplId to latest token (handy for debugging)
    # upload_to_bucket(f"pushregs_by_fpl/{fplId}.json", json.dumps({"token": token, "ts": ts_ms}),
    #                 bucket_name=GCS_BUCKET, nocache=True)

    return jsonify({"ok": True, "stored": True, "ts": ts_ms})

@app.get("/app/privacy")
def privacy_app():
    return render_template("privacy.html")

@app.get("/LH_api2/planner/snapshot")
@app.get("/LH_api/planner/snapshot")
def planner_snapshot_cached():
    """
    GET /LH_api/planner/snapshot?id=<entry_id>&gw=<curgw>
    - GCS cache-first: gs://livefpl-private/<gw>/planner/<id>.json
    - Builds from FPL on miss.
    - Planner-focused payload (no rank/points), correct double-chip logic:
        GW 1–19: one set; GW 20–38: fresh set; unused from H1 are discarded.
    Inherits JWT/HMAC/nonce auth via @before_request for /LH_api/.
    """
    
    # --- parse inputs ---
    try:
        entry_id = int((request.args.get("id") or "").strip())
    except Exception:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "missing or invalid 'id'"}}), 400

    gw_arg = request.args.get("gw")
    if gw_arg is None:
        _, curgw = get_curgw()
        curgw +=1
    else:
        try:
            curgw = int(gw_arg)
        except Exception:
            return jsonify({"error": {"code": "BAD_REQUEST", "message": "invalid 'gw' (must be int)"}}), 400

    if curgw < 2:
        return jsonify({"error": {"code": "BAD_REQUEST", "message": "gw must be >= 2"}}), 400

    key = f"{curgw}/planner/{entry_id}.json"

    # --- 1) Try GCS cache ---
    try:
        cached = load_from_bucket(key, bucket_name=GCS_BUCKET)
        if isinstance(cached, str):
            cached = json.loads(cached)
        resp = jsonify({"data": cached, "meta": {"gw": curgw, "cache": "hit"}})
        resp.headers.add("Access-Control-Allow-Origin", "*")
        return resp, 200
    except Exception:
        pass  # cache miss

    # --- 2) Build from FPL ---
    HEADERS = {"accept": "*/*", "User-Agent": "Mozilla/5.0 (Windows NT 6.1; Win64; x64)"}
    def _fetch(u):
        return json.loads(urlopen(Request(u, headers=HEADERS), timeout=12).read().decode("utf-8"))
    
    try:
        # Look back if GW-1 was Free Hit (use previous picks as baseline)
        gw_fetch = curgw - 1
        while True:
            data_picks = _fetch(api_picks(entry_id, gw_fetch))
            if data_picks.get("active_chip") == "freehit" and gw_fetch > 1:
                gw_fetch -= 1
                continue
            break

        data_entry     = _fetch(api_entry(entry_id))
        data_history   = _fetch(api_history(entry_id))
        data_transfers = _fetch(api_transfers(entry_id))

        # --- Build planner snapshot (no ranks/points) ---
        dct = {
            "entry_id": entry_id,
            "base_gw": curgw,
            "start_gw": data_entry["started_event"],
            "team_name": data_entry["name"],
            "manager_name": f"{data_entry['player_first_name']} {data_entry['player_last_name']}",
        }

        # Free transfers (your canonical function)
        if data_history["current"][-1].get("event_transfers_cost", 0) != 0:
            dct["FT"] = 1
        else:
            dct["FT"] = get_FTs(data_history)

        # Picks breakdown
        picks = [(p["element"], p["multiplier"], p["is_vice_captain"]) for p in data_picks["picks"]]
        dct["eleven"]   = [p[0] for p in picks[:11]]
        dct["benches"]  = [p[0] for p in picks[11:15]]
        dct["epicks"]   = [p[0] for p in picks[:11]] + [p[0] for p in picks if p[1] > 1]
        dct["picks"]    = [p[0] for p in picks]
        dct["original"] = dct["picks"]

        # Purchase/sell values from transfers history
        bought = {}
        
        for pid in dct["picks"]:
            val = bv(pid, data_transfers)
            bought[pid] = val if val != -1 else o_costs.get(pid, -1)
        dct["bought_values"] = bought
        #dct["original_bought"] = dct["bought_values"]

        try:
            dct["vice"] = [pid for (pid, _, is_vc) in picks if is_vc][0]
        except Exception:
            dct["vice"] = dct["picks"][8]

        # Budget snapshot
        dct["team_value"] = data_entry["last_deadline_value"]
        dct["bank"]       = data_entry["last_deadline_bank"]
        dct["total_transfers"] = data_entry["last_deadline_total_transfers"]

        # --- Double chips per half (correct implementation) ---
        # Chips reset at GW20. We compute availability ONLY within the active half.
        CHIPS = ("wildcard", "freehit", "3xc", "bboost")
        half = 1 if curgw <= 19 else 2
        used_in_half = {c: False for c in CHIPS}
        for ch in data_history.get("chips", []):
            name = ch.get("name")
            ev   = int(ch.get("event", 0) or 0)
            if name not in CHIPS:
                continue
            if half == 1 and 1 <= ev <= 19:
                used_in_half[name] = True
            elif half == 2 and 20 <= ev <= 38:
                used_in_half[name] = True

        # Available = 1 if not used in THIS half, else 0
        chip_bank = {c: (0 if used_in_half[c] else 1) for c in CHIPS}
        dct["chips_available"] = chip_bank
        dct["rem_chips"] = [c for c, avail in chip_bank.items() if avail == 1]  # legacy-friendly
        dct["half"] = half  # 1 or 2

        # (intentionally omit ranks/points from payload for planner)

        # --- 3) Upload to GCS (best-effort) ---
        try:
            upload_to_bucket(key, json.dumps(dct))
        except Exception as e:
            print("upload_to_bucket error:", e)

        resp = jsonify({"data": dct, "meta": {"gw": curgw, "cache": "miss"}})
        resp.headers.add("Access-Control-Allow-Origin", "*")
        return resp, 200

    except Exception as e:
        return jsonify({"error": {"code": "INTERNAL_ERROR", "message": str(e)}}), 500


@app.route('/ffsapi/general')
def ffs_gen():
    return jsonify({})
    url = "https://plan.livefpl.net/ffsapi/general"
    data = requests.get(url).json()
    return jsonify(data)


def pmapi(id):
    return jsonify({})
    url = "https://plan.livefpl.net/ffsapi/"+str(id)
    data = requests.get(url).json()
    return jsonify(data)

@app.route('/ffsapi_players')
def players_api():
    _,curgw = get_curgw()
    livedata = get_livedata(curgw)
    calcplayerptsd = livedata["calcplayerptsd"]
    top10k_EO = livedata["top10k"]
    players = livedata["players"]
    explaind = livedata["explaind"]
    teams = livedata["teams"]
    types = livedata["types"]
    result = {p:{"name":players[p],"type":types[p],"team":PL_teams()[str(teams[p])],"points":calcplayerptsd[p],"events":explaind[p],"top10k_EO":top10k_EO[p]} for p in top10k_EO}
    return jsonify(result)


@app.route('/games', methods=["GET","POST"])
def gaaaames(api=False,json_out=False):
    processed = []
    _,curgw = get_curgw()
    livedata = get_livedata(curgw)
    fdict = livedata["fdict"]
    players = livedata["players"]
    

    minutesd = livedata["minutesd"]
    teams = livedata["teams"]
    
    calcplayerptsd = livedata["calcplayerptsd"]
    top10k_EO = livedata["top10k"]
    types = livedata["types"]
    explaind = livedata["explaind"]
    for p in players:
        if p not in teams:
            teams[p] = -1
        if p not in minutesd:
            minutesd[p] = -1
    
    for d in fdict:
        p = []
        h_c = d["home"]
        a_c = d["away"]

        p_h = remix_team([p for p in list(players.keys()) if teams[p] ==h_c and minutesd[p] !=0],types)
        p_a = remix_team([p for p in list(players.keys()) if teams[p] ==a_c and minutesd[p] !=0],types)


        if "yet" in d["status"] or len(p_a)==0 or len(p_h)==0:
            p_h = remix_team([p for p in list(players.keys()) if teams[p] ==h_c ],types)
            p_a = remix_team([p for p in list(players.keys()) if teams[p] ==a_c],types)
        if top10k_EO != {}:
            es = list(top10k_EO.keys())
            ps = list(players.keys())
            remaining = list(set(ps)-set(es))
            for hh in remaining:
                top10k_EO.update({hh:0})
            try:
                O = np_load(str(curgw)+"/Top10k_O.npy",private = False).item()
            except:
                O = {k:-1 for k,v in top10k_EO.items()}
            EO_h = [float(np.round(100*top10k_EO[p],2)) for p in p_h]
            tot_EO_h = float(np.sum(EO_h))
            EO_a = [float(np.round(100*top10k_EO[p],2)) for p in p_a]
            tot_EO_a = float(np.sum(EO_a))
            O_h = [float(np.round(100*O[p],2)) for p in p_h]
            O_a = [float(np.round(100*O[p],2)) for p in p_a]
        else:
            EO_h = [0 for p in p_h]
            EO_a = [0 for p in p_a]
            O_h = EO_h
            O_a = EO_a
            tot_EO_a = 0
            tot_EO_h = 0

        sc_h = [calcplayerptsd[p] for p in p_h]
        sc_a = [calcplayerptsd[p] for p in p_a]
        #print (h_c)
        p.append(d["home_name"])
        p.append(d["away_name"])
        p.append(d["home_score"])
        p.append(d["away_score"])
        d2 = d["status"]
        if "done" in d["status"] or "nished" in d["status"]:
            d2 = "Done"
        p.append(d2)
        p.append(d["bonus_status"])
        gs_h = []
        gs_a = []
        for g,v in d["goals"]:
            #print (teams[g])
            if teams[g] == h_c:
                gs_h.append(((players[g]),[0] * int(v)))
            else:
                gs_a.append(((players[g]),[0] * int(v)))
        p.append(gs_h)
        p.append(gs_a)
        gs_h = []
        gs_a = []
        for g,v in d["assists"]:
            if teams[g] == h_c:
                gs_h.append(((players[g]),[0] * int(v)))
            else:
                gs_a.append(((players[g]),[0] * int(v)))
        p.append(gs_h)
        p.append(gs_a)
        gs_h = []
        gs_a = []
        for g,v in d["bonus"]:
            if teams[g] == h_c:
                gs_h.append(((players[g]),v))
            else:
                gs_a.append(((players[g]),v))
        p.append(gs_h)
        p.append(gs_a)
        home_table = [((players[p_h[ii]]),EO_h[ii],O_h[ii],sc_h[ii],explaind[p_h[ii]],int(p_h[ii]),players[p_h[ii]],int(types[p_h[ii]])) for ii in range (len(p_h))]
        away_table = [((players[p_a[ii]]),EO_a[ii],O_a[ii],sc_a[ii],explaind[p_a[ii]],int(p_a[ii]),players[p_a[ii]],int(types[p_a[ii]])) for ii in range (len(p_a))]
        p.append(home_table)
        p.append(away_table)
        p.append(float(np.round(tot_EO_h,2)))
        p.append(float(np.round(tot_EO_a,2)))
        p.append(h_c)
        p.append(a_c)
        
        try:
            p.append(d["all_stats"])
        except:
            pass
        p.append(d["kickoff"])
        processed.append(p)
        live_games = [ii for ii in range(len(processed)) if processed[ii][4] =="Live Game"]

        ls = np.argsort([processed[p][14]+processed[p][15] for p in live_games])[::-1]
        ls = [live_games[n] for n in ls]
        if top10k_EO != {}:
            not_ls = np.argsort([processed[p][14]+processed[p][15] for p in range(len(processed))])[::-1]
            not_ls = [ n for n in not_ls if n not in live_games]
        else:
            not_ls = [ii for ii in range(len(processed)) if ii not in live_games]


        order = list(ls)+list(not_ls)
        processed = [processed[ii] for ii in order]
    if api:
        #print(processed)
        
        
        
        if json_out:
            return processed
        try:
            games_url = push_api_games(processed, cache_seconds=30*1)
        except Exception as e:
            print("games upload error:", e)
        return jsonify(processed)
    return render_template("games.html", comments = processed, curgw = curgw)
def sort_by_position(lst,global_types):
    no_touch = lst[11:]
    change = lst[0:11]
    ts = [global_types[p] for p in change]
    
    ts = [1.5 if t == 5 else t for t in ts]
    n = len(change)

    # Bubble sort but only swap if the types are out of order
    for i in range(n):
        for j in range(0, n - i - 1):
            if ts[j] > ts[j + 1]:  # Swap if the types are out of order
                # Swap elements in both the 'change' list and the 'ts' list
                change[j], change[j + 1] = change[j + 1], change[j]
                ts[j], ts[j + 1] = ts[j + 1], ts[j]
    return change+no_touch


@app.route('/whatif')
def whatif():
    try:
        id = session['uid']
    except:
        id = -1
        return render_template("notyet.html")
    user_dict = team_info(id)
    eo = user_dict["eo"]
    hit = -user_dict["hit"]
    t = user_dict["total_transfers"]
    _,curgw = get_curgw()
    livedata = get_livedata(curgw)
    calcplayerptsd = livedata["calcplayerptsd"]
    score = user_dict["old_points"] + hit
    s = int(np.sum([calcplayerptsd[e] for e in eo]))
    scorez = int(s + score)
    ts_counter = None
    if "ts_counter" in livedata.keys():
        ts_counter = livedata["ts_counter"]
    totals = livedata["totals"]
    tots = livedata["tots_ratios"]
    pre_rank = get_rank(scorez,t,livedata["version"],curgw,totals_counter = totals,tots = tots,ts_counter = ts_counter)
    rank = user_dict["old_rank"]
    try:
        minutesd_sim = livedata["minutesd_sim"]
        minutesd_sim[-1]=1
        if (np.prod([minutesd_sim[e] for e in eo]) == 0):
            try:
                auto,removed = autosub_always(eo.copy(),user_dict["vice"],user_dict["bench"],minutesd_sim,livedata["types"],return_removed = True)
            except Exception as e:
                print("issue with autosubs is", e)
                auto = autosub_always2(eo.copy(),user_dict["vice"],user_dict["bench"],minutesd_sim,livedata["types"])

                removed = []
            bscore = int(np.sum([calcplayerptsd[e] for e in auto]))
        else:
            auto = []
            removed = []
            bscore = 0
    except:

        auto = []
        removed = []
        bscore = 0
        
    if len(auto) == len(removed) and len(auto)>0:
        for pp in range(len(removed)):
            p = removed[pp]
            eo = [auto[pp] if item == removed[pp] else item for item in eo]
            benchzz = [removed[pp] if item == auto[pp] else item for item in user_dict["benchzz"]]
        eo = sort_by_position(eo,livedata["types"])
        user_dict["eo"] = eo
        user_dict["benchzz"] = benchzz

    user_dict["auto"] = auto
    user_dict["removed"] = removed
    idx = find_local(rank)
    try:
        sub = np.load("/home/liveFPL/mysite/livedata/local_sims_"+str(curgw)+".npy")[idx]
    except:
        sub = 0
    

    


    try:
        hitsmean  = -int(np.load("/home/liveFPL/mysite/livedata/local_hits_"+str(idx)+"_"+str(curgw)+".npy"))
    except:
        hitsmean = 0
    hits_mean = hitsmean
    try:
        EO = {int(k):v for k,v in livedata["local_"+str(idx)].items()}
    except:
        EO = {i:0 for i in range(-1,800)}
    sorted_by_value = sorted(EO.items(), key=lambda kv: kv[1], reverse = True)
    comments = []
    yets = 0
    allz = 0
    mean = 0
    players= livedata["players"]
    top10k_global_EO = livedata["top10k"]
    global_teams = livedata["teams"]
    playedd = livedata["playedd"]
    minutesd = livedata["minutesd"]
    offset = 0
    for ii in range(len(sorted_by_value)):
        if sorted_by_value[ii][1] >-1:
            allz +=1
            l = {}
            l["id"] = sorted_by_value[ii][0]
            l["eo"] = sorted_by_value[ii][1]
            s = players[sorted_by_value[ii][0]]

            l["name"] = s


            l["points"] = (calcplayerptsd[sorted_by_value[ii][0]])
            mean+=calcplayerptsd[sorted_by_value[ii][0]]*top10k_global_EO[sorted_by_value[ii][0]]
            v = sorted_by_value[ii][0]
            pp = playedd[v]
            mm = minutesd[v]
            state = ""
            if pp and mm>0:
                state = "p"
                color = "rgb(12, 12, 156)"
            elif pp and mm ==0:
                state = "d"
                color = "red"
            elif not pp and mm >0:
                state = "l"
                color = "#de9206"
            elif not pp and mm ==0:
                yets+=1
                state = "y"
                color = "green"
            l["color"] = color
            l["state"] = state
            l["team"] = PL_teams()[str(global_teams[sorted_by_value[ii][0]])]
            l["mul"] = eo.count(sorted_by_value[ii][0])
            offset+= (l["mul"]-sorted_by_value[ii][1])*l["points"]
            comments.append(l)
    totals = livedata["totals"]
    # load initial totals, hitsmean, subsmean
    totals = {int(k):int(v) for k,v in totals.items()}
    ratio =1-(yets/allz)
    correction = 0.04*mean
    
    return render_template("whatif.html",offset = offset,rank=pre_rank,Table = comments,sub=sub, eo = eo,curgw =curgw,hits_mean=hits_mean,hit=hit,totals=totals,score = scorez,correction=correction,ratio=ratio,auto=auto)
@app.route('/LH_api2/<id>')
@app.route('/LH_api/<id>')
def api_team(id):
    return pmapi2(id)
@app.route('/rank',methods=["GET","POST"])
def default_rank():
    if 1:
        try:
            extreme = np_load("extreme_status.npy",private=False)
        except:
            extreme = False
    else:
        extreme = True
    try:
        allowed_time = session["allow"]
        allow = time.time()-allowed_time < 120
    except:
        allow = False
    if not extreme and not allow and not peak :
        return redirect("https://plan.livefpl.net/rank")
    if request.method == "GET":
        try:
            id = session['uid']
        except:
            id = -1
            session['uid'] = -1
        
        if id !=-1:
            return rank(id)
        else:
            return render_template("minimal_rank.html",dct = {})

    if 1:
        id = int(request.form["contents"])
        session['uid'] = id
        session.permanent = True
        
    else:
        id = -1
    if 'uid' in session.keys():
        if session['uid'] != id:
            session.clear()
            session['uid'] = id
            session.permanent = True
    else:
        session.clear()
        session['uid'] = id
        session.permanent = True

    return rank(id)
    return redirect(url_for('default_rank'))
@app.route('/leagues')
def leagues():
    entry_id = request.args.get("id")
    try:
        league = int(session["league"])
    except:
        league = -1
    if league == -1:
        league = mods_id()
    return league_w_id(league, entry_id=entry_id)
@app.route('/leagueapipost',methods=["POST"])
def league_api_post():
    _,curgw = get_curgw()
    response = request.json
    ids = (response["ids"])
    name = response["name"]
    league_data = get_favleague_always(ids,name)
    return "OK"

@app.route('/leagueapi/<league_id>')
def league_api(league_id):
    
    _,curgw = get_curgw()
    try:
        league_data = load_from_bucket(str(curgw)+"/leagues/"+str(league_id),ints = True)
    except:
        league_data = get_league_always(league_id,False)
    return "OK"
@app.route('/leagues2/<league>')
def league_w_id2(league):
    return league_w_id(league, twentyfivedesign=False, entry_id=request.args.get("id"))

@app.route('/leagues/<league_id>')
def league_w_id(league_id, twentyfivedesign=True, entry_id=None):
    if session.get('old_design'):
        if session['old_design']:
            twentyfivedesign = False
    
    extreme = np_load("extreme_status.npy",private=False)
        
    try:
        allowed_time = session["allow"]
        allow = time.time()-allowed_time < 120
    except:
        allow = False
    if not extreme and not allow and not peak:
        return redirect("https://plan.livefpl.net/leagues/"+str(league_id))
    
    session["league"] = league_id
    _,curgw = get_curgw()
    livedata = get_livedata(curgw)
    
    get_autosubs = (len(livedata["yet"])==0)
    try:
        if not get_autosubs:
            get_autosubs = session["include_subs"]
    except:
        get_autosubs = (len(livedata["yet"])==0)
    try:
        league_data = load_from_bucket(str(curgw)+"/leagues/"+str(league_id),ints = True)
        
    except:
        league_data = get_league_always(league_id,get_autosubs)
    id_arg = entry_id if entry_id is not None else request.args.get("id")
    if id_arg:
        try:
            highlight = int(str(id_arg).strip())
            session['uid'] = highlight
            session.permanent = True
        except (TypeError, ValueError):
            highlight = session.get('uid', -1)
    else:
        highlight = session.get('uid', -1)

    try:
        user_dict = team_info(highlight)
        options = user_dict["options"]
    except:
        highlight = -1
        options = []
    try:
        Table,league_name = live_league(league_id,highlight,livedata,league_data,autosub = get_autosubs)
    except:
        deleted = delete_from_bucket(str(curgw)+"/leagues/"+str(league_id))

    message = ""
    templ = 'league.html'
    if twentyfivedesign:
        templ = "league_2526.html"
    return render_template(templ,league_name=league_name,Table = Table,message = message,option_list = options, id = highlight, get_autosubs = get_autosubs, curgw = curgw,calc = global_livedata["calcplayerptsd"] )
@app.route('/<int:id>')
def togetrank(id):
    if id >10500000:
        return render_template("Updating.html")
    try:
        
        extreme = np_load("extreme_status.npy",private=False)
        
        try:
            allowed_time = session["allow"]
            allow = time.time()-allowed_time < 120
        except:
            allow = False
        if not extreme and not allow and not peak:
            return redirect("https://plan.livefpl.net/"+str(id))
        return rank(id)
    except Exception as e:
        print(e)
        return render_template("Updating.html")

class NpEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, np.integer):
            return int(obj)
        if isinstance(obj, np.floating):
            return float(obj)
        if isinstance(obj, np.ndarray):
            return obj.tolist()
        return super(NpEncoder, self).default(obj)
def rank(id,api = False):
    #ttz = CheckpointTimer(label=f"rank(id={id})", enabled=True)
    if not api:
        session['uid'] = id
        if id != session['uid']:
            session.clear()
            session['uid'] = id
            session.permanent = True
    #ttz.mark("session setup")
    FPL_updating = np.load(BytesIO(requests.get("https://storage.googleapis.com/livefpl/updating.npy",headers={'Cache-Control': 'max-age=0'}).content),allow_pickle=True)
    if FPL_updating:
        if not api:
            return render_template("Updating.html")
        else:
            return {}
    #ttz.mark("fetch updating.npy")
    _,curgw = get_curgw()
    #ttz.mark("get_curgw")
    livedata = get_livedata(curgw)
    #ttz.mark("get_livedata")
    #print("logging for delay in gc. time now is:",datetime.datetime.utcnow().isoformat(), "time of livedata is: ",livedata["timestamp"] )
    #prediction = prediction
    try:
        dct = load_from_bucket(str(curgw)+"/pages/"+str(id))
        #ttz.mark("load_from_bucket(page)")
        dct["predictions"] = prediction
        if peak or "games" not in dct:
            dct["games"] = get_games_snapshot_text()
        if dct["time"] == livedata["timestamp"] :
            if not api:
                #return render_template("rank.html",dct = dct)
                return render_template("rank.html",dct = dct)
            
    except:
        user_dict = {}
    try:
        user_dict = session[str(id)+"_"+str(curgw)]
        #ttz.mark("session user_dict")
    except:
        #print("id is ",id)
        user_dict = team_info(id)
        #ttz.mark("team_info(id)")
    
    version = livedata["version"]
    calcplayerptsd = livedata["calcplayerptsd"]
    global_types = livedata["types"]
    eo = user_dict["eo"]
    p = ','.join(map(str,sorted(eo)))
    #ttz.mark("locals prepared")
    
    try:
        
        if p in all_clones.keys():
            if 1:
                clones = [int(all_clones[p][0]-1), [z for z in all_clones[p][1]]]
            else:
                clones = [int(all_clones[p][0]), [z for z in all_clones[p][1] if all_ids[z]!=id]]
        else:
            clones = [0,[]]
    except Exception as e:
        
        clones = [-1,[]]

    try:
        
        string_frozenset = frozenset([str(e) for e in eo])
        common_count = {i: 0 for i in range(0, 12)}  # From 0 to 11


        # Iterate through the dictionary keys
        for key_set,v in all_clones2.items():

            # Calculate the size of the intersection
            intersection_size = len(string_frozenset.intersection(key_set))

            # Increment the corresponding count in the common_count dictionary
            if intersection_size in common_count:
                common_count[intersection_size] += v

        # To calculate cumulative percentages
        cumulatives = []
        avg = 0
        cumulative_sum = 0
        for i in range(11, 0, -1):
            cumulative_sum += common_count[i]
            cumulative_percentage = 100 * cumulative_sum / all_registered
            cumulatives.append(cumulative_percentage)
            avg += i * common_count[i]/all_registered

    except:
        cumulatives = [0,0,0,0,0,0,0,0,0,0,0]
        avg = 0
        #pass
    #ttz.mark("clones lookup")
    dct = {}
    dct["cumulatives"] = cumulatives
    dct["avg_similarity"] = avg
    dct["clones"] = clones
    dct["clone_info"] = global_clone_info

    s = np.sum([calcplayerptsd[e] for e in eo])
    score = s + user_dict["old_points"] - user_dict["hit"]
    newzz = user_dict["newt"]
    #ttz.mark("score base")
    t = newzz + user_dict["old_transfers"]
    try:
        totals = livedata["totals"]
        tots = livedata["tots_ratios"]
    except:
        totals = -1
        tots = -1
    benchzz = user_dict["bench"]
    vice = user_dict["vice"]
    
    
    dct["predictions"] = prediction
    try:
        #playedd_sim = livedata["playedd_sim"]
        minutesd_sim = livedata["minutesd_sim"]
        minutesd_sim[-1]=1
        eo_temp = [e for e in eo if global_types[e]!=5]
        if (np.prod([minutesd_sim[e] for e in eo_temp]) == 0):
            try:
                auto,removed = autosub_always(eo_temp.copy(),vice,benchzz,minutesd_sim,livedata["types"],return_removed = True)
            except Exception as e:
                print("issue with autosubs is", e)
                auto = autosub_always(eo_temp.copy(),vice,benchzz,minutesd_sim,livedata["types"])
                removed = []
                
            bscore = int(np.sum([calcplayerptsd[e] for e in auto]))
        else:
            auto = []
            removed = []
            bscore = 0
        #ttz.mark("autosubs simulation")
    except:

        auto = []
        removed = []
        bscore = 0
    if len(auto) == len(removed) and len(auto)>0:
        for pp in range(len(removed)):
            p = removed[pp]
            if eo[-1] == p:
                eo[-1] = auto[pp]
                if len(eo) == 13 and global_types[eo[1]]!=5:
                    eo[-2] = auto[pp]
            else:
                eo = [auto[pp] if item == removed[pp] else item for item in eo]

            
            benchzz = [removed[pp] if item == auto[pp] else item for item in benchzz]
        #print("trying")
        eo = sort_by_position(eo,livedata["types"])
        dct["eo"] = eo
        dct["benchzz"] = benchzz

    dct["auto"] = auto
    dct["removed"] = removed

    
    ts_counter = None
    if "ts_counter" in livedata.keys():
        ts_counter = livedata["ts_counter"]
        
    if totals != {}:
        flag = True
        pre = get_rank(score,t,version,curgw,totals_counter = totals,tots = tots,ts_counter = ts_counter)
    else:
        flag = False
        pre = user_dict["old_rank"]
    #ttz.mark("get_rank pre")
    ts_counter = None
    
    if "ts_counter_sim" in livedata.keys():
        ts_counter = livedata["ts_counter_sim"]
    if flag:
        try:
            post = get_rank(score+bscore,t,version,curgw,totals_counter = livedata["totals_sim"],auto =True,tots =tots,ts_counter = ts_counter )
        except:
            post = pre
    else:
        post = pre
    #ttz.mark("get_rank post_sim")
    if auto:
        new_s = s+bscore
        dct["counter"] = livedata["totals_sim"]
    else:
        new_s = s
        dct["counter"] = livedata["totals"]
    try:
        GWrank = get_rank(new_s,newzz,version,curgw,totals_counter = livedata["gw_totals"],tots = livedata["newts_ratios"])
    except:
        GWrank = -1
    #ttz.mark("get_rank GWrank")
    dct.update({"id":id,"total":int(score),"transfers":int(t),"new":pre,"new_sim":post,"GWrank":GWrank})
    dct["transfers"] = [[k[0],k[1]] for k in user_dict["transfers"]]
    
    #dct["template"] = template
    cap_pts = calcplayerptsd[eo[-1]]+calcplayerptsd[eo[-1]]
    if len(eo)==13 and global_types[eo[1]]!=5:
        cap_pts += calcplayerptsd[eo[-1]]
    dct["eo"] = eo
    dct["vice"] = vice
    dct["benchzz"] = benchzz
    dct["auto"] = auto
    dct["old"] = user_dict["old_rank"]
    
    dct["scores"] = [int(s),int(-user_dict["hit"]),int(s-user_dict["hit"]),int(score)]
    dct["cap_pts"] = int(cap_pts)
    dct["bench"] = int(bscore)
    try:
        dct["idx"] = find_local(dct["old"])
    except:
        dct["idx"] = -1
    if curgw ==1:
        dct["old"] = id
        dct["old"] = 4000000
    try:
        local = {int(k):v for k,v in livedata["local_"+str(dct["idx"])].items()}
    except:
        local = {i:0 for i in range(-1,800)}
    dct["local"] = local
    d21 = livedata.get("top10k") or {}
    top10k = {}
    for k, v in d21.items():
        try:
            ik = int(k)
        except (TypeError, ValueError):
            continue  # ignore keys that can't be parsed as int
        top10k[ik] = v

    
    dct["top10k"] = top10k
    try:
        common = livedata["common"]
    except:
        common = []
    dct["common"] = common
    dct["overall_flag"] = True
    dct["name"] = user_dict["player_name"]
    try:
        name = session["names"][str(id)]
        dct["edited_name"] = name
        dct["use_edit"] = True
    except:
        dct["use_edit"] = False
    dct["time"] = livedata["timestamp"]
    try:

        t2 = str(livedata["t2"])
        t = str(livedata["t"])
        poo = str(livedata["poo"])
        pot = str(livedata["pot"])
        
    except:
        t2 = "NA"
        t = "NA"
        poo = "NA"
        pot = "NA"
    dct["t"] = (t)
    dct["t2"]=(t2)
    dct["poo"] = (poo)
    dct["pot"] = (pot)
    try:
        poe = str(livedata["poe"])
        e = str(livedata["e"])
    except:
        poe = "NA"
        e = "NA"
    try:
        dct["a_t"] = livedata["autos"][0]
        dct["a_o"] = livedata["autos"][1]
        dct["a_e"] = livedata["autos"][2]
    except:
        dct["a_t"] = 0
        dct["a_o"] = 0
        dct["a_e"] = 0

    dct["poe"] = poe
    dct["e"] = e
    dct["GWrank2"] = -1
    try:

        dct["cap_t"] = float(livedata["cap_t"])
        dct["cap_e"] = float(livedata["cap_e"])
        dct["cap_o"] = float(livedata["cap_o"])
    except:
        dct["cap_t"] = "NA"
        dct["cap_e"] = "NA"
        dct["cap_o"] = "NA"
    #need autosubs increase
    try:
        fpo = (livedata["f_played_o"])
    except:
        fpo = "NA"
    try:
        fpt = (livedata["f_played_t"])
    except:
        fpt = "NA"
    try:
        fpe = (livedata["f_played_e"])
    except:
        fpe = "NA"

    dct["fpo"] = fpo
    dct["fpt"] = fpt
    dct["fpe"] = fpe
    global_teams = livedata["teams"]
    try:
        done_teams = livedata["done"]
        yet_teams = livedata["yet"]

        done = Counter(done_teams)
        yet = Counter(yet_teams)
        games_done = np.sum([done[global_teams[p]]  for p in eo if global_teams[p] in done_teams])
        games_yet = np.sum([yet[global_teams[p]]  for p in eo if global_teams[p] in yet_teams])
        games_all = games_done + games_yet
        games_played = str(int(games_done))+"/"+str(int(games_all))
    except:
        games_played = "NA"
    dct["games_played"] = games_played
    dct["status"] = livedata["status"]
    dct["explaind"] = livedata["explaind"]
    dct["calcplayerptsd"] = calcplayerptsd
    try: #Trying to get rid

        #playedd = livedata["playedd"]
        minutesd = livedata["minutesd"]

       
        po = str(np.sum([minutesd[p]>0  for p in eo]))+"/"+str(len(eo))
    except:
        
        po = ""
    dct["po"] = po
    
    dct["got_local"] = True
    dct["overall_flag"] = True
    dct["options"] = user_dict["options"]
    dct["curgw"] = curgw
    def arrow_name(diff):
        if diff >0:
            return "down.png"
        elif diff <0:
            return "up.png"
        else:
            return "same.png"
    dct["arrow_pre"] = arrow_name(dct["new"]-dct["old"])
    dct["arrow_post"] =  arrow_name(dct["new_sim"]-dct["old"])

    try:
        dct["aut"] = (len(livedata["yet"])==0)
    except:
        dct["aut"] = False
    if dct["aut"] and dct["new_sim"]!=-1:
        arrow_box = dct["arrow_post"]
        rank_box = dct["new_sim"]
    else:
        arrow_box = dct["arrow_pre"]
        rank_box = dct["new"]
    dct["rank_box"] = rank_box
    dct["arrow_box"] = arrow_box
    if dct["new_sim"]!=-1:
        arrow_change = dct["arrow_post"]
        change = float(np.round(100*np.abs((dct["new_sim"]-dct["old"])/dct["old"]),2))
        rank_gain = int(-dct["new_sim"]+dct["old"])

    else:
        arrow_change = dct["arrow_pre"]
        change = np.round(100*np.abs((dct["new"]-dct["old"])/dct["old"]),2)
        rank_gain = (-dct["new"]+dct["old"])
    dct["arrow_change"] = arrow_change
    dct["change"] = float(change)
    dct["rank_gain"] = int(rank_gain)
    try:
        try:
            tzs = livedata["totals_sim"]
        except:
            tzs = livedata["totals"]
        s = 0

        for key, v in sorted(tzs.items(), key=lambda x: x[0],reverse=True):
            s +=v
            if s >dct["old"]:
                break
            p = key
        total_safe = p

        safety = (int((total_safe- user_dict["old_points"])))
        if len(livedata["milestones"])>1 and (dct["scores"][-2] + dct["bench"]) < safety and dct["new_sim"]<dct["old"]:
            safety = dct["bench"]+dct["scores"][-2]
        elif len(livedata["milestones"])==1 and dct["scores"][-2] < safety and dct["new"]<dct["old"]:
            safety = dct["scores"][-2]
        dct["safety_score"] = int(safety) 
        one_pt = -1
        if user_dict["old_rank"]>50:
            try:
                test_r = get_rank(safety-10+user_dict["old_points"],newzz + user_dict["old_transfers"],version,curgw,totals_counter = livedata["totals"],tots = tots)
                one_pt = (user_dict["old_rank"] - test_r)/(-10)
            except:
                test_r = -1
                one_pt = -1
        dct["one_pt"] = int(one_pt)
    except:
        
        dct["safety_score"] = 0
        dct["one_pt"] = 10000
    milestones = livedata["milestones"]
    table = []
    mz = ""
    for i in range(len(m_names)):
        row = []
        row.append(m_names[i])
        row.append(milestones[0][i])
        try:
            row.append(milestones[1][i])
        except:
            print("ok")
        n = row[-1]-(dct["scores"][-1] + dct["bench"] )
        try:
            if n<0 and mz == "":
                mz = m_names[i-1]
                dist = table[-1][-1]
                dct["off_to"] = mz
                dct["dist"] = int(dist)

        except:
            print("fine")
        row.append(n)
        table.append(row)

    dct["milestone_table"]=table
    if dct["use_edit"]:
        dct["name"] = dct["edited_name"]
    try:
        dct["reliances"] = find_reliance(id,curgw,eo,livedata["costs"],livedata["types"],livedata["global_reliance"])
        if len(dct["reliances"] )<4:
            dct["reliances"] = [50,50,50,50]
    except:
        dct["reliances"] = [50,50,50,50]
    try:
        temps = livedata["temps"]
        top10k_global_EO = livedata["top10k"]
        template = find_template_rating(id,curgw,eo,temps,top10k_global_EO)
    except:
        template = "NA"
    dct["template"] = template
    try:
        dct["buds"] = livedata["buds"]
        end = 11
        if len(eo) ==16:
            end = 15
        global_costs = livedata["costs"]
        a = np.round(np.sum([0.1*global_costs[e] for e in eo[0:end]]),2)
        b = np.round(np.sum([0.1*global_costs[e] for e in eo[0:end] if livedata["status"][e]=="y"] ),2)
        dct["buds"] = ["£"+str(b)+"/£"+str(a)] + dct["buds"]
    except:
        dct["buds"] = []
    try:
        dct["cache"] = livedata["cache"]
    except:
        dct["cache"] = 0
    #print(dct["cache"])
    dct["tv"] = user_dict["teamvalue"]
    dct["usedchips"] = user_dict["usedchips"]
    dct["chip"] = user_dict["chip"]
    try:
        upload_to_bucket(str(curgw)+"/pages/"+str(id), json.dumps(dct, cls=NpEncoder))
    except:
        pass
    #ttz.mark("upload page cache")

    dct["games"] = get_games_snapshot_text()
    #ttz.dump()
    if not api:
        #return render_template("rank.html",dct = dct)
        return render_template("rank.html",dct = dct)
    else:
        #return jsonify(dct)
        return (dct)
@app.route('/change_rank_name',methods=["POST"])
def change_rank_name():
    response = request.json
    id = int(response["id"])
    name = response["name"]
    
    session['uid'] = id
    try:
        session["names"]
    except:
        session["names"] = {}
    if name !="":
        session["names"][str(id)]= name
    #print(session["names"])
    session["rank_refresh"] = True
    return "OK"
@app.route("/include_subs",methods=["POST"])
def includesubs():
    response = request.json
    hide = response["flag"]
    session["include_subs"] = hide
    return jsonify("OK")
@app.route("/hideEO",methods=["POST"])
def hideEO():
    response = request.json
    flag = response["flag"]
    session["hide_EO"] = flag
    return jsonify("OK")
@app.route('/db')
def db():
    sshtunnel.SSH_TIMEOUT = 5.0
    sshtunnel.TUNNEL_TIMEOUT = 5.0

    with sshtunnel.SSHTunnelForwarder(
        ('ssh.pythonanywhere.com'),
        ssh_username='liveFPL', ssh_password='AmOtwAfhAm007',
        remote_bind_address=('liveFPL.mysql.pythonanywhere-services.com', 3306)
    ) as tunnel:
        db = MySQLdb.connect(
            user='liveFPL',
            passwd='Hamada00',
            host='127.0.0.1', port=tunnel.local_bind_port,
            db='liveFPL$default',
        )
        # Do stuff
        cursor = db.cursor()
        sql = "SELECT * FROM login"
        cursor.execute(sql)
        all = cursor.fetchall()
        db.close()
        return jsonify(len(all))
        
@app.route('/livefplapi/<int:id>')
def api(id):
    return rank(id,api = True)
    user_dict = team_info(id)
    return jsonify(user_dict)
@app.route('/')
def hello():
    #return pmapi2_min(114740)
    #return league_w_id(314)
    #return show(114740, 1)
    #return hannousha()
    #return gaaaames(api=1)
    #return league_w_id(875672)
    #return prices_api()
    return default_rank()
    """Return a friendly HTTP greeting."""
    message = "It's running!"

    """Get Cloud Run environment variables."""
    service = os.environ.get('K_SERVICE', 'Unknown service')
    revision = os.environ.get('K_REVISION', 'Unknown revision')

    return render_template('index.html',
        message=message,
        Service=service,
        Revision=revision)
@app.route('/choose_design',methods=["POST"])
def choose_design():
    response = request.json
    if (session.get('old_design')):
        session['old_design'] = not session['old_design']
    else:
        session['old_design'] = True
    return "OK"
def remove_accents(input_str):
    input_str = str(input_str)
    # Normalize the string to NFKD form (decompose characters into base + diacritics)
    nfkd_form = unicodedata.normalize('NFKD', input_str)

    # Replace the specific characters manually
    replace_dict = {
        'Ø': 'O', 'ø': 'o',  # Handle "Ø" and "ø"
        'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',  # Accents for vowels
        'á': 'a', 'à': 'a', 'ä': 'a', 'â': 'a',
        'í': 'i', 'ì': 'i', 'ï': 'i', 'î': 'i',
        'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'ó': 'o',
        'ú': 'u', 'ù': 'u', 'ü': 'u', 'û': 'u',
        'ç': 'c', 'ñ': 'n', 'š': 's', 'ž': 'z', 'ć': 'c', 'đ': 'd',
        # Add more mappings if needed for other special characters
    }

    # Replace characters as per the dictionary
    cleaned_str = ''.join([replace_dict.get(c, c) for c in nfkd_form if not unicodedata.combining(c)])

    return cleaned_str

@app.route('/save_id',methods=['POST'])
def save_id():
    response = request.json
    idz = response["id"]
    session["uid"] = idz
    return jsonify("OK")

@app.route('/prices',methods=["Get","POST"])
def hannousha():
    #extreme = np_load("extreme_status.npy",private=False)
        
    #try:
        #allowed_time = session["allow"]
        #allow = time.time()-allowed_time < 120
    #except:
        #allow = False
    #if not extreme and not allow and not peak:
        #return redirect("https://plan.livefpl.net/prices")
    
    try:
        idz = session["uid"]
        picks = team_info(idz)["picks"]
    except:

        picks = []
        idz = -1
     
            

    
    
    # Render template with data
    # Function to remove accents and special characters
    livedata = get_livedata(curgw,rank = False)
    data = prediction
    data2 =   prediction2
    
    global_players = livedata["players"]
    cleaned = {k:remove_accents(v) for k,v in global_players.items()} 
    
    global_teams = livedata["teams"]
    global_teams2 = {}
    for k, v in global_teams.items():
        try:
            ik = int(k)
        except (TypeError, ValueError):
            continue  # ignore keys that can't be parsed as int
        global_teams2[ik] = v


    # Remove accents and special characters
    changes = {}
    old_predictions = {}
    today = datetime.datetime.now()
    accuracy_table = []
    rises = []
    falls = []
    
 
    accuracies = [0.99,0.98]
    return render_template('predictor.html',top_transfers = top_transfers,picks = picks, accuracies = accuracies, accuracy_table = accuracy_table, cleaned_players=cleaned,all_player_info = all_player_info, frac = fraction_of_day_passed, data=data, data2 = data2, names = global_players, teams = global_teams2, team_names = PL_teams())

@app.route('/api_min/<int:id>')
def pmapi2_min(id, raw=False):
    # --- 0) Updating guard (match existing behavior) ---
    try:
        FPL_updating = np.load(
            BytesIO(requests.get(
                "https://storage.googleapis.com/livefpl/updating.npy",
                headers={'Cache-Control': 'max-age=0'}, timeout=3
            ).content),
            allow_pickle=True
        )
        if FPL_updating:
            resp = jsonify({"error": "updating"})
            resp.headers.add('Access-Control-Allow-Origin', '*')
            return resp, 200
    except Exception:
        pass

    # --- 1) Inputs: curgw, livedata, user info ---
    _, curgw = get_curgw()
    livedata = get_livedata(curgw)  # generation-pinned in your loader
    user = team_info(id)

    # Pull only what we actually use
    calc         = livedata.get("calcplayerptsd", {})
    types        = livedata.get("types", {})
    teams        = livedata.get("teams", {})
    players      = livedata.get("players", {})
    status_map   = livedata.get("status", {})
    explaind     = livedata.get("explaind", {})
    top10k_EO    = livedata.get("top10k", {})
    version      = livedata.get("version")
    totals       = livedata.get("totals", {})
    tots         = livedata.get("tots_ratios", {})
    totals_sim   = livedata.get("totals_sim", totals)
    gw_totals    = livedata.get("gw_totals", {})
    newts_ratios = livedata.get("newts_ratios", {})
    minutesd_sim = livedata.get("minutesd_sim", {})
    t2           = livedata.get("t2", "NA")
    milestones   = livedata.get("milestones", [[], []])
    yet_list     = livedata.get("yet", [])

    # User bits
    eo            = list(user["eo"])
    vice          = user["vice"]
    benchzz       = list(user["bench"])
    old_points    = user["old_points"]
    hit           = user["hit"]
    newt          = user["newt"]
    old_transfers = user["old_transfers"]
    old_rank      = user["old_rank"]

    # --- 2) Base live score + transfers ---
    s_live = int(np.sum([calc.get(p, 0) for p in eo]))
    total_points_now = int(s_live + old_points - hit)
    transfers_now = int(newt + old_transfers)

    # --- 3) Autosubs simulation (only if needed) ---
    auto, removed, bscore = [], [], 0
    try:
        eo_temp = [p for p in eo if types.get(p) != 5]
        if minutesd_sim:
            minutesd_sim[-1] = 1
            if np.prod([minutesd_sim.get(p, 1) for p in eo_temp]) == 0:
                try:
                    auto, removed = autosub_always(eo_temp.copy(), vice, benchzz, minutesd_sim, types, return_removed=True)
                except Exception:
                    auto = autosub_always(eo_temp.copy(), vice, benchzz, minutesd_sim, types)
                    removed = []
                bscore = int(np.sum([calc.get(p, 0) for p in auto]))
    except Exception:
        pass

    # Mutate EO/bench like your rank() does (minimal)
    def _sort_by_position(lst):
        no_touch = lst[11:]
        change = lst[0:11]
        ts = [types.get(p, 9) for p in change]
        ts = [1.5 if t == 5 else t for t in ts]
        n = len(change)
        for i in range(n):
            for j in range(0, n - i - 1):
                if ts[j] > ts[j + 1]:
                    change[j], change[j + 1] = change[j + 1], change[j]
                    ts[j], ts[j + 1] = ts[j + 1], ts[j]
        return change + no_touch

    if len(auto) == len(removed) and len(auto) > 0:
        for k in range(len(removed)):
            r = removed[k]
            if eo[-1] == r:
                eo[-1] = auto[k]
                if len(eo) == 13 and types.get(eo[1]) != 5:
                    eo[-2] = auto[k]
            else:
                eo = [auto[k] if item == r else item for item in eo]
            benchzz = [r if item == auto[k] else item for item in benchzz]
        eo = _sort_by_position(eo)

    # --- 4) Ranks: pre, post, GWrank ---
    if totals != {}:
        pre_rank = get_rank(total_points_now, transfers_now, version, curgw,
                            totals_counter=totals, tots=tots, ts_counter=livedata.get("ts_counter"))
        try:
            post_rank = get_rank(total_points_now + bscore, transfers_now, version, curgw,
                                 totals_counter=totals_sim, auto=True, tots=tots, ts_counter=livedata.get("ts_counter_sim"))
        except Exception:
            post_rank = pre_rank
    else:
        pre_rank = old_rank
        post_rank = pre_rank

    try:
        GWrank = get_rank((s_live + bscore) if auto else s_live, newt, version, curgw,
                          totals_counter=gw_totals, tots=newts_ratios)
    except Exception:
        GWrank = -1

    # --- 5) Two milestone deltas only (points_off_first & off10k) ---
    # n = milestones[1][i] - (total_points_now + bscore)
    def _n_at(idx):
        try:
            target = milestones[1][idx]
            return int(target - (total_points_now + bscore))
        except Exception:
            return 0
    points_off_first = _n_at(0)
    off10k = _n_at(4)

    # --- 6) Safety score (same outcome as rank(), condensed) ---
    try:
        tzs = totals_sim if "totals_sim" in livedata else totals
        s_accum = 0
        total_safe = 0
        for key, v in sorted(tzs.items(), key=lambda x: x[0], reverse=True):
            s_accum += v
            if s_accum > old_rank:
                total_safe = key
                break
        safety = int(total_safe - old_points)
        if len(milestones) > 1 and ((s_live - hit) + bscore) < safety and post_rank < old_rank:
            safety = bscore + (s_live - hit)
        elif len(milestones) == 1 and (s_live - hit) < safety and pre_rank < old_rank:
            safety = (s_live - hit)
        safety_score = int(safety)
    except Exception:
        safety_score = 0

    # --- 7) Local EO bucket (compact) ---
    try:
        idx = find_local(old_rank)
        local_raw = livedata.get(f"local_{idx}", {})
        local_EO = {int(k): v for k, v in local_raw.items()}
    except Exception:
        local_EO = {i: 0 for i in range(-1, 800)}

    # --- 8) Build team array (exactly like your pmapi2) ---
    codes  = all_player_info["codes"]
    prices = all_player_info["costs"]

    def _bonus_of(stats_list):
        for tag, val in stats_list:
            if tag == "bonus":
                return int(val)
        return 0

    # move special (type==5) to bench later
    mns = [p for p in eo if types[p] == 5]
    eo_no5 = [p for p in eo if types[p] != 5]
    end = 15 if len(eo_no5) == 16 else 11

    team = []
    # Starters
    for p in eo_no5[:end]:
        role = "s"
        if p == vice:
            role = "v"
        mul = 1
        if p == eo_no5[-1]:
            mul = 2
            role = "c"
            if len(eo_no5) == 13:
                mul = 3
                role = "tc"
        eo1 = float(top10k_EO.get(p, 0))
        eo2 = float(local_EO.get(p, 0))
        gain_eo = mul - eo2
        em = ""
        if gain_eo > 0.75 and calc.get(p, 0) < 5 and status_map.get(p) not in ["d", "m"]:
            em = "d"
        elif gain_eo > 0.75 and calc.get(p, 0) < 5:
            em = ""
        elif gain_eo > 0.75:
            em = "ds"
        elif gain_eo < 0:
            em = "s"
        elif gain_eo < 0.15:
            em = "t"
        elif calc.get(p, 0) > 9:
            em = "f"
        if p in removed or p in auto:
            em = "sub"

        team.append({
            "EO1": eo1, "EO2": eo2, "emoji": em,
            "club": int(teams[p]), "status": status_map[p],
            "code": int(codes[p]), "price": float(prices[p]),
            "fpl_id": int(p), "name": players[p],
            "points": mul * calc.get(p, 0),
            "bonus": _bonus_of(explaind.get(p, [])),
            "position": types[p], "role": role,
            "stats": explaind.get(p, [])
        })

    # Bench (add any type==5)
    bench_list = list(benchzz) + mns
    for p in bench_list:
        role = "b" if types.get(p) != 5 else "s"
        em = "sub" if (p in removed or p in auto) else ""
        team.append({
            "EO1": float(top10k_EO.get(p, 0)),
            "EO2": float(local_EO.get(p, 0)),
            "emoji": em, "club": int(teams[p]), "status": status_map[p],
            "code": int(codes[p]), "price": float(prices[p]),
            "fpl_id": int(p), "name": players[p],
            "points": calc.get(p, 0), "bonus": _bonus_of(explaind.get(p, [])),
            "position": types[p], "role": role,
            "stats": explaind.get(p, [])
        })

    # --- 9) Final payload (identical keys to your pmapi2) ---
    displayrank = int(post_rank) if len(yet_list) == 0 else int(pre_rank)
    final = {
        "aut": len(yet_list) == 0,
        "gw": int(curgw),
        "removed": removed,
        "auto": auto,
        "hit": int(-hit),                             # pmapi2 uses a["scores"][1] which is negative
        "displayrank": displayrank,
        "GWrank": int(GWrank),
        "safety": int(safety_score),
        "off10k": int(off10k),
        "pre_rank": int(pre_rank),
        "post_rank": int(post_rank),
        "old_rank": int(old_rank),
        "live_points": int(s_live),
        "bench_points": int(bscore),
        "total_points": int(total_points_now),
        "average": float(str(t2).split()[0]) if t2 != "NA" else 0.0,
        "points_off_first": int(points_off_first),
        "team": team
    }

    if raw:
        return final
    resp = jsonify(final)
    resp.headers.add('Access-Control-Allow-Origin', '*')
    return resp

@app.route('/ffsapi/<ids>')
def pmapi_bulk_path(ids):
    try:
        id_list = [int(i) for i in ids.split(',')]
    except ValueError:
        return jsonify({"error": "All IDs must be integers"}), 400

    result = {}
    for id_ in id_list:
        result[id_] = pmapi2(id_,raw=True) 
    response = jsonify(result)
    response.headers.add('Access-Control-Allow-Origin','*')
    return response



@app.route('/ffsapi2/<int:id>')
def pmapi2(id,raw=False):
    a = rank(id,api = True)
    #np.save("/home/liveFPL/mysite/test-dct.npy",a)
    codes = all_player_info["codes"]
    prices = all_player_info["costs"]
    pre_rank = int(a["new"])
    post_rank = int(a["new_sim"])
    old_rank = int(a["old"])
    live_points = int(a["scores"][0])
    
    bench_points = int(a["bench"])
    total_points = int(a["scores"][-1])
    average = float(str(a["t2"]).split()[0])
    points_off_first = int(a["milestone_table"][0][-1])
    off10k = int(a["milestone_table"][4][-1])
    def find_bonus(lst):
        for l in lst:
            if l[0]=="bonus":
                return int(l[1])
        return 0
    bonus = {k:find_bonus(v) for k,v in a["explaind"].items()}

    top10k_EO = a["top10k"]
    local_EO = a["local"]
    team = []
    eo = a["eo"]
    _,curgw = get_curgw()
    livedata = get_livedata(curgw)
    global_types = livedata["types"]
    global_teams = livedata["teams"]
    global_players = livedata["players"]
    calc = livedata["calcplayerptsd"]
    mns = [e for e in eo if global_types[e]==5]

    eo = [e for e in eo if global_types[e]!=5]

    end = 11
    if len(eo)==16:
        end = 15
    for p in eo[:end]:
        role = "s"
        if p==a["vice"]:
            role = "v"
        mul = 1
        if p ==eo[-1]:
            mul = 2
            role = "c"
            if len(eo)==13:
                mul = 3
                role = "tc"

        eo1 = 0
        eo2 = 0
        if p in top10k_EO:
            eo1 = float(top10k_EO[p])
        if p in local_EO:
            eo2 = float(local_EO[p])
        gain_eo = mul - eo2
        em = ""
        if gain_eo > 0.75 and calc[p]<5 and livedata["status"][p] not in ["d","m"]:
            em = "d"
        elif gain_eo > 0.75 and calc[p]<5:
            em = ""
        elif gain_eo > 0.75:
            em = "ds"
        elif gain_eo <0:
            em = "s"
        elif gain_eo < 0.15:
            em = "t"
        elif calc[p] > 9:
            em = "f"
        if p in a["removed"] or p in a["auto"]:
            em = "sub"

        team.append({"EO1":eo1,"EO2":eo2 ,"emoji":em ,"club":int(global_teams[p]) ,"status":livedata["status"][p],"code":int(codes[p]),"price":float(prices[p]),"fpl_id":int(p),"name":global_players[p],"points":mul*calc[p],"bonus":bonus[p],"position":global_types[p],"role":role, "stats":livedata["explaind"][p]})
    bench = a["benchzz"]
    for m in mns:
        bench.append(m)
    safety = int(a["safety_score"])
    GWrank = int(a["GWrank"])

    for p in bench:
        role = "b"
        if global_types[p] ==5:
            role = "s"
        mul = 1
        eo1 = 0
        eo2 = 0
        if p in top10k_EO:
            eo1 = float(top10k_EO[p])
        if p in local_EO:
            eo2 = float(local_EO[p])
        em = ""
        if p in a["removed"] or p in a["auto"]:
            em = "sub"

        team.append({"EO1":eo1,"EO2":eo2 ,"emoji":em ,"club":int(global_teams[p]) ,"status":livedata["status"][p], "code":int(codes[p]),"price":float(prices[p]),"fpl_id":int(p),"name":global_players[p],"points":mul*calc[p],"bonus":bonus[p],"position":global_types[p],"role":role,"stats":a["explaind"][p]})
    if a["aut"]:
        displayrank = post_rank
    else:
        displayrank = pre_rank
    hit = int(a["scores"][1])

    removed = a["removed"]
    auto = a["auto"]
    gw = int(a["curgw"])
    #if id == 1111:
        #gw = np.random.randint(0, 100)
    
    final = ({"local":a["idx"],"manager":a["name"],"options":a["options"],"aut":a["aut"], "gw":gw,"removed":removed,"auto":auto,"hit":hit,"displayrank":displayrank,"GWrank":GWrank,"safety":safety, "off10k":off10k, "pre_rank":pre_rank,"post_rank":post_rank,"old_rank":old_rank,"live_points":live_points,"bench_points":bench_points,"total_points":total_points,"average":average,"points_off_first":points_off_first,"team":team})
    if raw:
        return final
    final["gen"] = int(livedata["version"])
    try:
        final["one_pt"] = int(a["one_pt"])
    except:
        final["one_pt"] = -1
    response = jsonify(final)
    response.headers.add('Access-Control-Allow-Origin','*')
    return response

from collections import defaultdict

def league_eo_and_chips_with_names(rows):
    """
    rows: list of team dicts from your API.
    Returns:
      {
        "players": {
          <player_id>: {
            "name": str,
            "eo_pct": float,
            "c_pct": float,
            "tc_pct": float,
            "own_pct": float
          }, ...
        },
        "players_sorted": [  # sorted by eo_pct desc, then name
          {"id": int, "name": str, "eo_pct": float, "c_pct": float, "tc_pct": float, "own_pct": float},
          ...
        ],
        "chips": {"WC": float, "BB": float, "FH": float, "TC": float}
      }
    """
    n = len(rows) or 1

    eo_sum = defaultdict(int)        # sum of mul per team
    cap_ct = defaultdict(int)        # captained count
    tc_ct  = defaultdict(int)        # triple-captained count
    own_ct = defaultdict(int)        # owned in squad (bench or XI)
    names  = {}                      # id -> last seen name

    chip_ct = defaultdict(int)       # active chip count this GW

    for team in rows:
        active_chip = (team.get("active_chip") or "").strip()
        if active_chip:
            chip_ct[active_chip] += 1

        roster = team.get("roster") or []
        seen_this_team = set()

        for p in roster:
            pid  = p.get("id")
            if pid is None:
                continue
            name = (p.get("name") or "").strip()
            if name:
                names[pid] = name

            mul  = int(p.get("mul") or 0)                 # 0 bench, 1 XI, 2 C, 3 TC
            role = (p.get("role") or "").strip().lower()  # 'c','v','s','b'

            if pid not in seen_this_team:
                own_ct[pid] += 1
                seen_this_team.add(pid)

            eo_sum[pid] += max(0, mul)

            if role == 'c':
                cap_ct[pid] += 1
            elif role == "tc":
                tc_ct[pid] += 1
                cap_ct[pid] += 1
                

    # Build dict
    players = {}
    all_ids = set().union(eo_sum.keys(), cap_ct.keys(), tc_ct.keys(), own_ct.keys())
    for pid in all_ids:
        players[pid] = {
            "team": global_livedata["teams"][pid],
            "name":   names.get(pid, str(pid)),
            "eo_pct": round(100.0 * eo_sum[pid] / n, 2),
            "s_pct": round(100.0 * (eo_sum[pid]-cap_ct[pid]-tc_ct[pid]) / n, 2),
            "c_pct":  round(100.0 * cap_ct[pid] / n, 2),
            "tc_pct": round(100.0 * tc_ct[pid]  / n, 2),
            "own_pct":round(100.0 * own_ct[pid] / n, 2),
        }

    # Sorted view (EO desc, then name)
    players_sorted = sorted(
        (
            {"id": pid, **players[pid]}
            for pid in players
        ),
        key=lambda x: (-x["eo_pct"], x["name"].lower())
    )

    chips = {k: round(100.0 * chip_ct.get(k, 0) / n, 2) for k in ("WC", "BB", "FH", "TC")}
    chips["None"] = round(100-sum(chips.values()),2)
    return {"players": players, "players_sorted": players_sorted, "chips": chips}



def _to_int(x):
    try:
        # handles numpy scalars too
        return int(x)
    except Exception:
        return x


def _serialize_player_entry(pe):
    # pe = (player_name, pts, minutes, played_bool, is_highlight, team_id)
    # From your append: (players[pidx], calcplayerptsd[pidx], minutesd[pidx],
    #                    playedd[pidx], pidx in h, teams[pidx])
    idz = _to_int(pe[6])
    played = bool(pe[3])
    mins = _to_int(pe[2])
    status = ""
    if played and mins >0:
        status = "played"
    elif played:
        status = "missed"
    elif mins >0:
        status ="live"
    else:
        status = "yet"
    
    return {
        "name": pe[0],
        "gw_points": _to_int(pe[1]),
        "minutes": mins,
        "played": played,
        "id":idz,
        "status":status,
        "team_id": _to_int(pe[5]),
    }

def _serialize_transfer_entry(tr):
    # tr = [players[t[0]], players[t[1]]] from your code
    # i.e., ["OUT_NAME", "IN_NAME"]
    ps = global_livedata["players"]
    calcs = global_livedata["calcplayerptsd"]
    return {"out": ps[tr[0]], "in": ps[tr[1]], "gain":_to_int(calcs[tr[0]]-calcs[tr[1]]) }
def complement_chips(lst):
    chips = ['WC','BB','FH','TC']
    return [c for c in chips if c not in lst]
def remaining_from_fraction(s: str) -> int:
    """Given a string like '10/12', return the difference (12-10)."""
    try:
        done, total = map(int, s.split("/"))
        return total - done
    except Exception:
        return None  # or raise ValueError

def serialize_table_row(row):
    """
    Row layout (from your Table.append):
      0 rank (n)
      1 last_rank (o)
      2 move ("up"/"down"/"same")
      3 player_names[old]          -> team name? (your baseline says index 3 = team?)
      4 names[old]                 -> manager name
      5 all_totals[old]            -> season total
      6 totals[old] + hitsd[id]    -> GW gross (pre-hits)
      7 -hitsd[id]                 -> GW hits (negative)
      8 chipsd[id]                 -> active chip code (bboost/3xc/freehit/wildcard/manager/"" )
      9 players[captainsd[id]]     -> captain name
     10 players[vicesd[id]]        -> vice name
     11 played[old]                -> "x/y" text
     12 id                         -> entry id
     13 oldpointsd[id]             -> previous season total before this GW
     14 roster list                -> per-player tuples
     15 transfers list             -> [["OUT","IN"], ...]
     16 remchips (mapped codes)    -> remaining chips array (mapped via chip_code)
     17 tvd[id]                    -> team value
     18 overall_ranks[old]         -> OR
     19 transfersd[id]             -> raw transfers (you already add a formatted list at 15)
    """
    serialized_ts = [_serialize_transfer_entry(t) for t in row[19][1:]]
    serialized_roster = [_serialize_player_entry(p) for p in row[14]]
    for i in range(len(serialized_roster)):
        p = serialized_roster[i]
        p["mul"] = 1
        if i >10 and row[8]!="bboost":
            p["role"] = "b"
            p["mul"] = 0
        elif row[9] == p["name"]:
            p["role"] = "c"
            p["mul"] = 2
            if row[8] =="3xc":
                p["role"] = "tc"
                p["mul"] = 3
        elif row[10] == p["name"]:
            p["role"] = "v"
        else:
            p["role"] = "s"
    return {
        "rank": _to_int(row[0]),
        "last_rank": _to_int(row[1]),
        "trend": row[2],
        "team_name": row[3],
        "manager_name": row[4],
        "total": _to_int(row[5]),
        "gw_gross": _to_int(row[6]),
        "gw_hits": _to_int(row[7]),                 # negative number per your code
        "active_chip": chip_code(chip_name(row[8])),                      # raw code
        "captain": row[9],
        "vice": row[10],
        "yet":remaining_from_fraction(row[11]),
        "played_text": row[11],                     # "x/y"
        "entry_id": _to_int(row[12]),
        "prev_total": _to_int(row[13]),
        "roster": serialized_roster,
        "transfers": serialized_ts,
        "transfer_gain":_to_int(sum([t["gain"] for t in serialized_ts])+row[7]),
        "FT": _to_int(row[15][0][0]),
        "remaining_chips": row[16],                 # already mapped codes
        "used_chips":complement_chips(row[16]),
        "team_value": _to_int(row[17]*10)/10.0,
        "overall_rank": _to_int(row[18]) if row[18] is not None else None,
        # keep raw transfers (19) only if you need them
        # "transfers_raw": row[19],
        # convenience:
        "gw_net": _to_int(row[6] + row[7]),        # gross + (negative hits) = net
    }

@app.route('/LH_api2/games')
@app.route('/LH_api/games')
def api_games():
    return gaaaames(api=True)
@app.route('/LH_api2/leagues/<league_id>')
@app.route('/LH_api/leagues/<league_id>')
def api_league(league_id):
    # mirror the old/new design logic only if it affects data (it doesn't), so we skip it here

    
    
    _, curgw = get_curgw()
    livedata = get_livedata(curgw)

    # ---- autosubs parsing (drop-in replacement) ----
    raw_autosubs = request.args.get("autosubs")
    if raw_autosubs is None:
        # no query param → keep your original default
        get_autosubs = len(livedata.get("yet", [])) == 0
    else:
        v = str(raw_autosubs).strip().lower()
        if v in {"1", "true", "t", "yes", "y", "on"}:
            get_autosubs = True
        elif v in {"0", "false", "f", "no", "n", "off"}:
            get_autosubs = False
        else:
            # Unknown token → safest to treat as False (or raise 400 if you prefer)
            print("unknown")
            get_autosubs = True
    # ---- end block ----

        
    
    # same league data source behavior
    try:
        league_data = load_from_bucket(f"{curgw}/leagues/{league_id}", ints=True)
    except Exception:
        league_data = get_league_always(league_id, get_autosubs)

    

    # build the same Table as the page
    Table, league_name = live_league(
        league_id,
        -1,
        livedata,
        league_data,
        autosub=get_autosubs
    )
    q_num = request.args.get("size")
    if q_num is not None:
        num = int(q_num)
        num = min(num,len(Table))
    else:
        num = len(Table)
    Table = Table[:num]

    # serialize to JSON
    rows = [serialize_table_row(r) for r in Table]
    data = league_eo_and_chips_with_names(rows)  # rows = payload["rows"]
    players_eos = data["players"]
    players_sorted  = data["players_sorted"]  # list sorted by EO desc
    chips_pct       = data["chips"]           # GW chip usage %
    for row in rows:
        roster = row["roster"]
        for p in roster:
            p["eo"] = players_eos[p["id"]]["eo_pct"]/100.0
            p["gain_pct"] = p["mul"] - p["eo"]
            p["emoji"] = ""
            if p["gain_pct"] >= 0.75:
                p["emoji"] = "differential"   
            elif p["gain_pct"] <= 0.25 and p["gain_pct"] >= 0:
                p["emoji"] = "template"
            elif p["gain_pct"] < 0:
                p["emoji"] = "spy"
            if p["role"] == "b":
                p["emoji"] = ""


    # response
    payload = {
        "eo_dict":players_sorted,
        "chips_pct": chips_pct,
        "league_id": league_id,
        "league_name": league_name,
        "gameweek": int(curgw),
        "autosubs": bool(get_autosubs),
        "generated_at": datetime.datetime.utcnow().isoformat() + "Z",
        "count": len(rows),
        "rows": rows,
        "gen":int(livedata["version"])
    }
    if str(league_id) =="celebs":
        try:
            games_url = push_api_celebs(payload, cache_seconds=60*1,autosubs = int(get_autosubs))
        except Exception as e:
            print("celebs upload error:", e)
    return jsonify(payload)

    

if __name__ == '__main__':
    
   
    
    #gaaaames(api=True,json_out=True)
    #print(prices_api())
    #print(get_games_snapshot_text())
    #b = get_livedata(5)
    ##top10k = {int(k):v for k,v in global_livedata["top10k"].items()}
    #print(top10k)
    #print(json.dumps(global_livedata["teams"]))
    #t = time.time()
    #a = gaaaames(api=1)
    #print(a)
    #b = get_livedata(3)
    #a = rank(114740,api=True)
    #print(a["one_pt"])
    #print(time.time()-t)
    #print(pmapi2(76))
    #print(get_livedata(2)["timestamp"])
    #print(all_clones[a['eo']])
    port = int(os.environ.get('PORT', 8080))
    app.run(host='0.0.0.0', port=port, debug=False)
    #server_port = os.environ.get('PORT', '8080')
    
    #app.run(debug=False, port=server_port, host='0.0.0.0')
