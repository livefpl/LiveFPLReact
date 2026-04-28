# FPL Data Integration Guide

This document explains how to integrate the React dashboard with a Flask backend.

## Data Flow

```
Flask Backend → window.__FLASK_DCT__ → React Context → Components
                                    ↓
                     LiveFPL JSON APIs (players, teams, events)
```

## Flask DCT Structure

Flask should inject the `__FLASK_DCT__` object into the HTML template. Here's the complete structure:

```python
dct = {
    # Manager Info
    "id": 1234567,           # Manager's FPL ID
    "name": "Manager Name",   # Manager's team name
    "curgw": 23,             # Current gameweek number
    "time": "2026-01-27 09:59:58",  # Last updated timestamp
    
    # Scores [raw, transferCost, net, total]
    "scores": [40, 0, 40, 1259],
    "bench": 0,              # Autosub points gained
    
    # Player Data
    "eo": [400, 201, 202, ...],  # Player IDs in starting lineup
    "calcplayerptsd": {"400": 5, "201": 1, ...},  # Player ID -> points
    "status": {"400": "d", "201": "l", ...},  # d=done, l=live, y=yet, m=missed
    "explaind": {"400": [["minutes", 90, 2], ["saves", 3, 1]], ...},  # Events
    
    # Captain
    "vice": 402,             # Vice captain player ID
    # Captain is last element of eo array
    
    # Autosubs
    "auto": [],              # Player IDs that came on as autosubs
    "benchzz": [410, 411, 412, 413],  # Bench player IDs
    "removed": [],           # Players removed from XI due to autosubs
    
    # Ranks
    "rank_box": 610067,      # Current displayed rank
    "new": 582324,           # Rank pre-subs (-1 if calculating)
    "new_sim": 610067,       # Rank post-subs
    "old": 569242,           # Previous GW rank
    "GWrank": 610067,        # Gameweek rank (optional)
    "change": 7.17,          # Percentage change
    "rank_gain": -40825,     # Absolute rank change
    
    # Arrows
    "arrow_box": "up.png",   # up.png, down.png, or same.png
    "arrow_change": "down.png",
    "arrow_pre": "down.png",
    "arrow_post": "down.png",
    
    # Safety & Milestones
    "safety_score": 43,      # Safety score (or "Calculating...")
    "off_to": "500k",        # Next milestone name
    "dist": 7,               # Distance to milestone
    "milestone_table": [     # [[rank_label, points, post_subs, ahead], ...]
        ["1", 1527, 1529, 230],
        ["10K", 1399, 1400, 101],
        ...
    ],
    
    # Averages (string format from stats)
    "t": "(0.00) = 39.44",   # Top 10k average
    "t2": "(-0.31) = 44.06", # Overall average
    "e": "(-0.20) = 42.43",  # Elite average (optional)
    
    # Autosub Averages
    "a_t": "0.56",
    "a_o": "0.31",
    "a_e": "0.40",
    
    # Captain Stats
    "cap_pts": 16,           # Your captain's total points
    "cap_t": 3.12,           # Top 10k avg captain
    "cap_o": 4.33,           # Overall avg captain
    "cap_e": 4.43,           # Elite avg captain
    
    # Fixtures
    "games_played": "12/12",
    "fpt": "12.1/12.1",      # Top 10k
    "fpo": "12.09/12.09",    # Overall
    "fpe": "12.0/12.0",      # Elite
    "buds": [0.0, 0.0, 0.0, 0.0],  # Budget to play [you, t10k, overall, elite]
    
    # Template Rating
    "template": 65.0,        # Template percentage (0-100)
    "reliances": [15.0, 15.0, 75.0, 28.0],  # [gk, def, mid, fwd] %
    
    # Transfers
    "transfers": [[501, 403], ...],  # [[player_in_id, player_out_id], ...]
    
    # Rank Calculation
    "one_pt": 11175,         # Ranks per point at your level
    
    # Session
    "aut": True,             # Whether autosubs are finalized
    
    # Leagues (optional)
    "options": [
        [314, "Overall"],
        [1001, "FPL Egypt"],
    ],
}
```

## HTML Template Integration

In your Jinja2 template:

```html
<script>
  window.__FLASK_DCT__ = {{ dct | tojson }};
</script>
```

## External JSON APIs

The React app will fetch these from LiveFPL:

| Endpoint | Purpose |
|----------|---------|
| `https://livefpl.us/players.json` | Player ID → Name mapping |
| `https://livefpl.us/teams.json` | Player ID → Club ID mapping |
| `https://livefpl.us/types.json` | Player ID → Position (1=GK, 2=DEF, 3=MID, 4=FWD) |
| `https://livefpl.us/top10k.json` | Player ID → Top 10k ownership (0-1) |
| `https://livefpl.us/elite.json` | Player ID → Elite ownership (0-1) |
| `https://livefpl.us/predictions.json` | Price change predictions |
| `https://livefpl.us/{gw}/events_distilled.json` | Live events feed |
| `https://livefpl.us/{gw}/fixtures.json` | Match data |

## Status Codes

| Code | Meaning |
|------|---------|
| `d` | Done (match finished) |
| `l` | Live (match in progress) |
| `y` | Yet to play |
| `m` | Missed (didn't play) |

## Club IDs

| ID | Team |
|----|------|
| 1 | Arsenal |
| 2 | Aston Villa |
| 3 | Bournemouth |
| 4 | Brentford |
| 5 | Brighton |
| 6 | Chelsea |
| 7 | Crystal Palace |
| 8 | Everton |
| 9 | Fulham |
| 10 | Ipswich |
| 11 | Leicester |
| 12 | Liverpool |
| 13 | Man City |
| 14 | Man Utd |
| 15 | Newcastle |
| 16 | Nott'm Forest |
| 17 | Southampton |
| 18 | Spurs |
| 19 | West Ham |
| 20 | Wolves |

## Development Mode

Without Flask, the app uses mock data from:
- `src/data/mock-flask-dct.ts` - Mock Flask DCT structure
- `src/data/mock-fpl-data.ts` - Fallback FPLData structure

The React context will automatically detect and transform Flask DCT when available.
