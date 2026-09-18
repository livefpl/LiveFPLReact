#!/usr/bin/env python3
"""Query GCP Cloud Logging for unique manager IDs in LH_api2 and livefplapi paths."""

import argparse
import json
import re
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlparse

PROJECT = "eternal-byte-286706"
GCLOUD = r"C:\Users\mohamedr\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
PAGE_SIZE = 10000

# Mobile: /LH_api2/12345 only (not /LH_api2/prices, planner, etc.)
MOBILE_RE = re.compile(r"/LH_api2/(\d+)(?:\?|$)")
# Web: /livefplapi/12345
WEB_RE = re.compile(r"/livefplapi/(\d+)(?:\?|$)")


def run_gcloud(filter_str: str) -> list[tuple[str, str]]:
    cmd = [
        GCLOUD, "logging", "read", filter_str,
        f"--project={PROJECT}",
        "--format=json",
        f"--limit={PAGE_SIZE}",
        "--order=asc",
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        print(result.stderr, file=sys.stderr)
        raise RuntimeError(f"gcloud failed: {result.stderr}")

    rows: list[tuple[str, str]] = []
    for entry in json.loads(result.stdout or "[]"):
        ts = entry.get("timestamp") or ""
        url = (entry.get("httpRequest") or {}).get("requestUrl") or ""
        if ts and url:
            rows.append((ts, url))
    return rows


def fetch_range(service: str, url_contains: str, start: datetime, end: datetime) -> list[tuple[str, str]]:
    end_s = end.isoformat().replace("+00:00", "Z")
    filter_str = (
        f'resource.type="cloud_run_revision" '
        f'AND resource.labels.service_name="{service}" '
        f'AND httpRequest.requestUrl:"{url_contains}" '
        f'AND timestamp>="{start.isoformat().replace("+00:00", "Z")}" '
        f'AND timestamp<"{end_s}"'
    )

    all_rows: list[tuple[str, str]] = []
    seen_insert = 0
    while True:
        rows = run_gcloud(filter_str)
        if not rows:
            break
        all_rows.extend(rows)
        if len(rows) < PAGE_SIZE:
            break
        last_ts = rows[-1][0]
        filter_str = (
            f'resource.type="cloud_run_revision" '
            f'AND resource.labels.service_name="{service}" '
            f'AND httpRequest.requestUrl:"{url_contains}" '
            f'AND timestamp>"{last_ts}" '
            f'AND timestamp<"{end_s}"'
        )
        seen_insert += 1
        if seen_insert > 200:
            raise RuntimeError("pagination exceeded 200 pages")
    return all_rows


def extract_id(url: str, pattern: re.Pattern) -> str | None:
    path = urlparse(url).path
    m = pattern.search(path) or pattern.search(url)
    return m.group(1) if m else None


def day_key(ts: str) -> str:
    return ts[:10]


def parse_date(value: str) -> date:
    return date.fromisoformat(value)


def analyze(label: str, url_part: str, service: str, pattern: re.Pattern, range_start: date, range_end: date) -> None:
    start = datetime(range_start.year, range_start.month, range_start.day, tzinfo=timezone.utc)
    end = datetime(range_end.year, range_end.month, range_end.day, tzinfo=timezone.utc) + timedelta(days=1)

    print(f"\n{'=' * 60}")
    print(f"{label.upper()} ({url_part}/<id>) — service: {service}")
    print(f"Range: {range_start.isoformat()} to {range_end.isoformat()}")
    print("=" * 60)
    print("  Fetching range...", flush=True)

    rows = fetch_range(service, url_part, start, end)
    matched = [(ts, extract_id(url, pattern)) for ts, url in rows]
    matched = [(ts, mid) for ts, mid in matched if mid]

    month_ids = {mid for _, mid in matched}
    daily: dict[str, set[str]] = {}
    daily_requests: dict[str, int] = {}
    for ts, mid in matched:
        d = day_key(ts)
        daily.setdefault(d, set()).add(mid)
        daily_requests[d] = daily_requests.get(d, 0) + 1

    print(f"    total_logged_requests={len(rows):,}  matched_id_requests={len(matched):,}")
    print(f"\n  RANGE unique IDs: {len(month_ids):,}")
    print("\n  Daily unique IDs (matched requests):")
    d = range_start
    while d <= range_end:
        ds = d.isoformat()
        print(f"    {ds}: {len(daily.get(ds, set())):,}  (requests={daily_requests.get(ds, 0):,})")
        d += timedelta(days=1)


def main():
    parser = argparse.ArgumentParser(description="Unique manager IDs from Cloud Run request logs")
    parser.add_argument("--from", dest="from_date", type=parse_date, help="Start date (YYYY-MM-DD)")
    parser.add_argument("--to", dest="to_date", type=parse_date, help="End date (YYYY-MM-DD, inclusive)")
    args = parser.parse_args()

    today = date.today()
    range_start = args.from_date or date(today.year, today.month, 1)
    range_end = args.to_date or today
    if range_end < range_start:
        raise SystemExit("--to must be on or after --from")

    analyze("mobile", "LH_api2", "livefpl-api", MOBILE_RE, range_start, range_end)
    analyze("web", "livefplapi", "livefpl-non-corrupted", WEB_RE, range_start, range_end)


if __name__ == "__main__":
    main()
