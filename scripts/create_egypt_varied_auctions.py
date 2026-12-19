"""Create mixed Egypt auctions across categories with different durations."""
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
OUT = Path(__file__).with_name("create_egypt_varied_auctions_result.json")

# Different time windows so the dashboard shows a mix of active periods.
SCHEDULES = [
    {"label": "يوم واحد", "start_offset": timedelta(seconds=30), "duration": timedelta(days=1), "start_points": 100},
    {"label": "ثلاثة أيام", "start_offset": timedelta(seconds=30), "duration": timedelta(days=3), "start_points": 150},
    {"label": "أسبوع", "start_offset": timedelta(seconds=30), "duration": timedelta(days=7), "start_points": 200},
    {"label": "أسبوعين", "start_offset": timedelta(seconds=30), "duration": timedelta(days=14), "start_points": 180},
    {"label": "شهر", "start_offset": timedelta(seconds=30), "duration": timedelta(days=30), "start_points": 250},
    {"label": "يبدأ بعد ساعة", "start_offset": timedelta(hours=-1), "duration": timedelta(days=5), "start_points": 120},
]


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


def is_active(a: dict, now: datetime) -> bool:
    status = a.get("status")
    start = a.get("startTime")
    end = a.get("endTime")
    try:
        st = datetime.fromisoformat(start.replace("Z", "+00:00")) if start else None
        et = datetime.fromisoformat(end.replace("Z", "+00:00")) if end else None
    except Exception:
        return False
    current = a.get("currentHighestBid") or a.get("startPoints") or 0
    target = a.get("limited") or 0
    is_started = st is not None and now >= st
    is_not_ended = et is not None and now < et
    target_ok = target == 0 or current < target
    return (status == 1 or (status == 0 and is_started)) and is_not_ended and target_ok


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
    busy_ids = {
        (a.get("product") or {}).get("id")
        for a in rooms
        if a.get("countryId") == EGYPT_COUNTRY_ID and is_active(a, now)
    }
    busy_ids.discard(None)

    count = len(SCHEDULES)
    chosen = pick_mixed_products(products, busy_ids, count)

    created = []
    errors = []
    planned = []

    for prod, schedule in zip(chosen, SCHEDULES):
        # start_offset positive => already started; negative => starts in the future
        start_at = now - schedule["start_offset"]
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
        planned.append(
            {
                "label": schedule["label"],
                "product": prod["name"],
                "category": prod.get("categoryName"),
                "startTime": start_s,
                "endTime": end_s,
                "startPoints": schedule["start_points"],
                "limited": limited,
            }
        )

        r = s.post(f"{BASE}/AuctionRooms", json=payload, timeout=TIMEOUT)
        print(
            f"POST [{schedule['label']}] {prod.get('categoryName')} / {prod['name']} => {r.status_code}",
            flush=True,
        )
        if r.ok:
            body = r.json()
            created.append(body)
            print(
                f"  id={body.get('id')} start={body.get('startTime')} end={body.get('endTime')} limited={body.get('limited')}",
                flush=True,
            )
        else:
            errors.append({"product": prod["name"], "status": r.status_code, "body": (r.text or "")[:400]})
            print(f"  error: {(r.text or '')[:300]}", flush=True)

    rooms2 = s.get(f"{BASE}/AuctionRooms", timeout=TIMEOUT).json()
    if isinstance(rooms2, dict):
        rooms2 = rooms2.get("data", [])
    now2 = datetime.now(timezone.utc)
    egypt_active = [
        a for a in rooms2
        if a.get("countryId") == EGYPT_COUNTRY_ID and is_active(a, now2)
    ]
    egypt_upcoming = []
    for a in rooms2:
        if a.get("countryId") != EGYPT_COUNTRY_ID:
            continue
        start = a.get("startTime")
        end = a.get("endTime")
        try:
            st = datetime.fromisoformat(start.replace("Z", "+00:00")) if start else None
            et = datetime.fromisoformat(end.replace("Z", "+00:00")) if end else None
        except Exception:
            continue
        if st and et and now2 < st < et:
            egypt_upcoming.append(a)

    summary = {
        "now": now2.isoformat(),
        "planned": planned,
        "created_auctions": [
            {
                "id": c.get("id"),
                "name": c.get("name"),
                "productId": (c.get("product") or {}).get("id"),
                "categoryId": (c.get("product") or {}).get("categoryId"),
                "categoryName": (c.get("product") or {}).get("categoryName"),
                "countryId": c.get("countryId"),
                "startPoints": c.get("startPoints"),
                "limited": c.get("limited"),
                "startTime": c.get("startTime"),
                "endTime": c.get("endTime"),
                "status": c.get("status"),
            }
            for c in created
        ],
        "errors": errors,
        "egypt_active_now": [
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "categoryName": (a.get("product") or {}).get("categoryName"),
                "startTime": a.get("startTime"),
                "endTime": a.get("endTime"),
                "status": a.get("status"),
            }
            for a in egypt_active
        ],
        "egypt_upcoming": [
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "categoryName": (a.get("product") or {}).get("categoryName"),
                "startTime": a.get("startTime"),
                "endTime": a.get("endTime"),
            }
            for a in egypt_upcoming
        ],
    }
    OUT.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"created={len(created)} egypt_active={len(egypt_active)} egypt_upcoming={len(egypt_upcoming)}",
        flush=True,
    )


if __name__ == "__main__":
    main()
