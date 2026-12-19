"""Extend current Egypt auctions and add more long-running mixed ones."""
from __future__ import annotations

import json
import random
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE = "http://alhendalcompany-001-site7.stempurl.com/api"
TIMEOUT = 60
EGYPT_COUNTRY_ID = 3
OUT = Path(__file__).with_name("extend_and_add_egypt_auctions_result.json")

# New auctions: all long, still mixed categories.
NEW_SCHEDULES = [
    {"label": "شهر", "duration": timedelta(days=30), "start_points": 120},
    {"label": "45 يوم", "duration": timedelta(days=45), "start_points": 160},
    {"label": "شهرين", "duration": timedelta(days=60), "start_points": 200},
    {"label": "شهر ونص", "duration": timedelta(days=40), "start_points": 180},
    {"label": "شهرين ونص", "duration": timedelta(days=75), "start_points": 220},
    {"label": "3 شهور", "duration": timedelta(days=90), "start_points": 250},
]

# Extend every currently live/upcoming Egypt auction to at least this far out.
MIN_REMAINING = timedelta(days=45)


def session() -> requests.Session:
    s = requests.Session()
    retry = Retry(
        total=4,
        connect=4,
        read=4,
        backoff_factor=1.2,
        status_forcelist=(429, 500, 502, 503, 504),
        allowed_methods=frozenset(["GET", "POST", "PUT", "DELETE"]),
    )
    adapter = HTTPAdapter(max_retries=retry)
    s.mount("http://", adapter)
    s.mount("https://", adapter)
    return s


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except Exception:
        return None


def is_live_or_upcoming(a: dict, now: datetime) -> bool:
    status = a.get("status")
    st = parse_dt(a.get("startTime"))
    et = parse_dt(a.get("endTime"))
    if et is None or now >= et:
        return False
    current = a.get("currentHighestBid") or a.get("startPoints") or 0
    target = a.get("limited") or 0
    target_ok = target == 0 or current < target
    if not target_ok:
        return False
    if status == 1:
        return True
    if status == 0 and st is not None and (now >= st or now < st):
        return True
    return False


def pick_mixed_products(products: list[dict], busy_ids: set[int], count: int) -> list[dict]:
    by_cat: dict[int, list[dict]] = defaultdict(list)
    for p in products:
        cid = p.get("categoryId")
        name = (p.get("categoryName") or "").strip()
        if cid is None or p.get("id") in busy_ids:
            continue
        if name in {"شركاتنا", ""}:
            continue
        if not (p.get("imageUrl") or "").strip():
            continue
        by_cat[int(cid)].append(p)

    if not by_cat:
        raise SystemExit("No categorized products found")

    rng = random.Random()
    chosen: list[dict] = []
    used_ids: set[int] = set()
    cats = sorted(by_cat)

    while len(chosen) < count and cats:
        progressed = False
        for cid in list(cats):
            pool = [p for p in by_cat[cid] if p["id"] not in used_ids]
            if not pool:
                cats.remove(cid)
                continue
            pick = rng.choice(pool)
            chosen.append(pick)
            used_ids.add(pick["id"])
            progressed = True
            if len(chosen) >= count:
                break
        if not progressed:
            break

    if len(chosen) < count:
        raise SystemExit(f"Need {count} products, could only pick {len(chosen)}")

    rng.shuffle(chosen)
    return chosen[:count]


def main() -> None:
    s = session()
    products = s.get(f"{BASE}/Products", timeout=TIMEOUT).json()
    rooms = s.get(f"{BASE}/AuctionRooms", timeout=TIMEOUT).json()
    if isinstance(rooms, dict):
        rooms = rooms.get("data", [])

    now = datetime.now(timezone.utc)
    current = [
        a for a in rooms
        if a.get("countryId") == EGYPT_COUNTRY_ID and is_live_or_upcoming(a, now)
    ]

    extended = []
    extend_errors = []
    target_end = now + MIN_REMAINING

    for a in current:
        et = parse_dt(a.get("endTime"))
        if et is not None and et >= target_end:
            continue

        new_end = target_end.strftime("%Y-%m-%dT%H:%M:%SZ")
        pid = (a.get("product") or {}).get("id")
        payload = {
            "id": a.get("id"),
            "roomName": a.get("name"),
            "productId": pid,
            "startPoints": a.get("startPoints"),
            "startTime": a.get("startTime"),
            "endTime": new_end,
            "limited": a.get("limited"),
            "countryId": a.get("countryId"),
        }
        r = s.put(f"{BASE}/AuctionRooms/{a.get('id')}", json=payload, timeout=TIMEOUT)
        print(f"EXTEND {a.get('id')} {a.get('name')} => {r.status_code} end={new_end}", flush=True)
        if r.ok:
            body = r.json() if r.content else payload
            extended.append(
                {
                    "id": a.get("id"),
                    "name": a.get("name"),
                    "oldEnd": a.get("endTime"),
                    "newEnd": body.get("endTime") or new_end,
                }
            )
        else:
            extend_errors.append({"id": a.get("id"), "status": r.status_code, "body": (r.text or "")[:300]})

    busy_ids = {
        (a.get("product") or {}).get("id")
        for a in rooms
        if a.get("countryId") == EGYPT_COUNTRY_ID and is_live_or_upcoming(a, now)
    }
    busy_ids.discard(None)

    chosen = pick_mixed_products(products, busy_ids, len(NEW_SCHEDULES))
    created = []
    create_errors = []

    for prod, schedule in zip(chosen, NEW_SCHEDULES):
        start_at = now - timedelta(seconds=30)
        end_at = start_at + schedule["duration"]
        start_s = start_at.strftime("%Y-%m-%dT%H:%M:%SZ")
        end_s = end_at.strftime("%Y-%m-%dT%H:%M:%SZ")
        price = float(prod.get("price") or 0)
        limited = max(round(price * 1.3), schedule["start_points"] * 10)

        payload = {
            "roomName": prod["name"],
            "productId": prod["id"],
            "startPoints": schedule["start_points"],
            "startTime": start_s,
            "endTime": end_s,
            "limited": limited,
            "countryId": EGYPT_COUNTRY_ID,
        }
        r = s.post(f"{BASE}/AuctionRooms", json=payload, timeout=TIMEOUT)
        print(
            f"POST [{schedule['label']}] {prod.get('categoryName')} / {prod['name']} => {r.status_code}",
            flush=True,
        )
        if r.ok:
            body = r.json()
            created.append(body)
            print(
                f"  id={body.get('id')} end={body.get('endTime')} limited={body.get('limited')}",
                flush=True,
            )
        else:
            create_errors.append({"product": prod["name"], "status": r.status_code, "body": (r.text or "")[:400]})
            print(f"  error: {(r.text or '')[:300]}", flush=True)

    rooms2 = s.get(f"{BASE}/AuctionRooms", timeout=TIMEOUT).json()
    if isinstance(rooms2, dict):
        rooms2 = rooms2.get("data", [])
    now2 = datetime.now(timezone.utc)
    egypt_live = [
        a for a in rooms2
        if a.get("countryId") == EGYPT_COUNTRY_ID and is_live_or_upcoming(a, now2)
    ]

    summary = {
        "now": now2.isoformat(),
        "extended": extended,
        "extend_errors": extend_errors,
        "created_auctions": [
            {
                "id": c.get("id"),
                "name": c.get("name"),
                "categoryName": (c.get("product") or {}).get("categoryName"),
                "startPoints": c.get("startPoints"),
                "limited": c.get("limited"),
                "startTime": c.get("startTime"),
                "endTime": c.get("endTime"),
                "status": c.get("status"),
            }
            for c in created
        ],
        "create_errors": create_errors,
        "egypt_live_or_upcoming": [
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "categoryName": (a.get("product") or {}).get("categoryName"),
                "startTime": a.get("startTime"),
                "endTime": a.get("endTime"),
                "status": a.get("status"),
            }
            for a in sorted(egypt_live, key=lambda x: x.get("id") or 0)
        ],
    }
    OUT.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"extended={len(extended)} created={len(created)} egypt_live_or_upcoming={len(egypt_live)}",
        flush=True,
    )


if __name__ == "__main__":
    main()
