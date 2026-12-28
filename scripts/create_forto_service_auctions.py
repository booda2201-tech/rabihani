"""Create Forto service products and one-month Egypt auctions."""
from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path

import requests
from PIL import Image
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

BASE = "https://api.rabahni.com/api"
TIMEOUT = 60
EGYPT_COUNTRY_ID = 3
FORTO_COMPANY_ID = 13
CATEGORY_ID = 25  # شركاتنا
OUT = Path(__file__).with_name("create_forto_service_auctions_result.json")
IMAGE_DIR = Path(__file__).with_name("forto_images")
MAX_IMAGE_BYTES = 5 * 1024 * 1024

SERVICES = [
    {"name": "فورتو | غسيل داخلي خارجي", "price": 350},
    {"name": "فورتو | غسيل خارجي", "price": 200},
    {"name": "فورتو | داخلي", "price": 200},
    {"name": "فورتو | غسيل شنطة كيماوي", "price": 150},
    {"name": "فورتو | تلميع بولش", "price": 3000},
    {"name": "فورتو | كيماوي", "price": 3000},
    {"name": "فورتو | سقف كيماوي", "price": 1000},
    {"name": "فورتو | كرسي كيماوي", "price": 250},
    {"name": "فورتو | كنبة كيماوي", "price": 500},
    {"name": "فورتو | غسيل موتور", "price": 250},
]


def session() -> requests.Session:
    token = (os.environ.get("RABAHNI_TOKEN") or "").strip()
    if not token:
        raise SystemExit("RABAHNI_TOKEN is required")
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {token}"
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


def ensure_uploadable_image(path: Path) -> Path:
    if not path.exists() or path.stat().st_size <= MAX_IMAGE_BYTES:
        return path

    image = Image.open(path)
    if image.mode not in ("RGB", "L"):
        image = image.convert("RGB")
    elif image.mode == "L":
        image = image.convert("RGB")

    quality = 85
    width, height = image.size
    while True:
        buffer = BytesIO()
        image.save(buffer, format="JPEG", quality=quality, optimize=True)
        if buffer.tell() <= MAX_IMAGE_BYTES or (quality <= 50 and max(width, height) <= 800):
            path.write_bytes(buffer.getvalue())
            print(f"COMPRESSED {path.name} => {path.stat().st_size} bytes", flush=True)
            return path
        if quality > 50:
            quality -= 10
            continue
        width = max(800, int(width * 0.8))
        height = max(800, int(height * 0.8))
        image = image.resize((width, height), Image.Resampling.LANCZOS)
        quality = 80


def main() -> None:
    s = session()
    company = s.get(f"{BASE}/Companies/{FORTO_COMPANY_ID}", timeout=TIMEOUT).json()
    image_url = company.get("imageUrl")
    IMAGE_DIR.mkdir(exist_ok=True)
    image_path = IMAGE_DIR / "forto.jpg"
    if image_url and not image_path.exists():
        img = s.get(image_url, timeout=TIMEOUT)
        img.raise_for_status()
        image_path.write_bytes(img.content)
    if image_path.exists():
        ensure_uploadable_image(image_path)

    existing = s.get(f"{BASE}/Products", timeout=TIMEOUT).json()
    by_name = {(p.get("name") or "").strip(): p for p in existing}

    created_products = []
    product_errors = []
    for service in SERVICES:
        if service["name"] in by_name:
            created_products.append(by_name[service["name"]])
            print(f"EXISTS {service['name']} id={by_name[service['name']].get('id')}", flush=True)
            continue

        data = {
            "Name": service["name"],
            "Price": str(service["price"]),
            "Quantity": "1",
            "CategoryId": str(CATEGORY_ID),
            "Description": f"خدمة من شركة فورتو: {service['name'].split('|', 1)[-1].strip()}",
            "CountryId": str(EGYPT_COUNTRY_ID),
            "CountryCode": "EG",
        }
        files = None
        handle = None
        if image_path.exists():
            handle = image_path.open("rb")
            files = {"Image": (image_path.name, handle, "image/jpeg")}
        try:
            r = s.post(f"{BASE}/Products", data=data, files=files, timeout=TIMEOUT)
        finally:
            if handle:
                handle.close()

        print(f"PRODUCT {service['name']} => {r.status_code}", flush=True)
        if r.ok:
            body = r.json() if r.content else {}
            if not body.get("id"):
                refreshed = s.get(f"{BASE}/Products", timeout=TIMEOUT).json()
                body = next((p for p in refreshed if (p.get("name") or "").strip() == service["name"]), body)
            created_products.append(body)
            print(f"  id={body.get('id')} price={body.get('price')}", flush=True)
        else:
            product_errors.append({"name": service["name"], "status": r.status_code, "body": (r.text or "")[:300]})
            print(f"  error: {(r.text or '')[:300]}", flush=True)

    now = datetime.now(timezone.utc)
    start_s = (now - timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    end_s = (now + timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")

    existing_rooms = s.get(f"{BASE}/AuctionRooms", timeout=TIMEOUT).json()
    rooms_by_product = {
        room.get("productId"): room
        for room in existing_rooms
        if room.get("companyId") == FORTO_COMPANY_ID
    }

    created_auctions = []
    auction_errors = []
    for product in created_products:
        existing_room = rooms_by_product.get(product.get("id"))
        if existing_room:
            created_auctions.append(existing_room)
            print(f"AUCTION EXISTS {product.get('name')} id={existing_room.get('id')}", flush=True)
            continue
        price = float(product.get("price") or 0)
        limited = round(price * 1.3)
        payload = {
            "roomName": product.get("name"),
            "productId": product.get("id"),
            "startPoints": 50,
            "startTime": start_s,
            "endTime": end_s,
            "limited": limited,
            "countryId": EGYPT_COUNTRY_ID,
            "companyId": FORTO_COMPANY_ID,
        }
        r = s.post(f"{BASE}/AuctionRooms", json=payload, timeout=TIMEOUT)
        print(f"AUCTION {product.get('name')} target={limited} => {r.status_code}", flush=True)
        if r.ok:
            body = r.json()
            created_auctions.append(body)
            print(
                f"  id={body.get('id')} company={body.get('companyId')} end={body.get('endTime')} limited={body.get('limited')}",
                flush=True,
            )
        else:
            auction_errors.append({"product": product.get("name"), "status": r.status_code, "body": (r.text or "")[:300]})
            print(f"  error: {(r.text or '')[:300]}", flush=True)

    summary = {
        "now": datetime.now(timezone.utc).isoformat(),
        "companyId": FORTO_COMPANY_ID,
        "startTime": start_s,
        "endTime": end_s,
        "products": [
            {"id": p.get("id"), "name": p.get("name"), "price": p.get("price"), "target": round(float(p.get("price") or 0) * 1.3)}
            for p in created_products
        ],
        "auctions": [
            {
                "id": a.get("id"),
                "name": a.get("name"),
                "companyId": a.get("companyId"),
                "limited": a.get("limited"),
                "startTime": a.get("startTime"),
                "endTime": a.get("endTime"),
                "status": a.get("status"),
            }
            for a in created_auctions
        ],
        "product_errors": product_errors,
        "auction_errors": auction_errors,
    }
    OUT.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"products={len(created_products)} auctions={len(created_auctions)}", flush=True)


if __name__ == "__main__":
    main()
