"""Create Bubblehope products and one-month Egypt auctions from stock API images."""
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

STOCK_URL = "https://alhendalcompany-001-site1.stempurl.com/api/Stock/GetProducts?branchId=2&groupCategoryId=1"
BASE = "https://api.rabahni.com/api"
TIMEOUT = 60
EGYPT_COUNTRY_ID = 3
BUBBLEHOPE_COMPANY_ID = 1
CATEGORY_ID = 25  # شركاتنا
MAX_IMAGE_BYTES = 5 * 1024 * 1024
OUT = Path(__file__).with_name("create_bubblehope_auctions_result.json")
IMAGE_DIR = Path(__file__).with_name("bubblehope_images")

# Handwritten list matched to stock IDs. Prices come from the stock API.
STOCK_IDS = [2, 8, 1, 108, 9, 38, 10, 14, 18, 71, 62, 207, 206]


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


def product_name(stock: dict) -> str:
    arabic = (stock.get("name_ar") or stock.get("name") or "").strip()
    return f"بابل هوب | {arabic}"


def save_upload_image(raw: bytes, dest: Path) -> Path:
    image = Image.open(BytesIO(raw)).convert("RGBA")
    width, height = image.size
    while True:
        buffer = BytesIO()
        image.save(buffer, format="PNG", optimize=True)
        if buffer.tell() <= MAX_IMAGE_BYTES:
            dest.write_bytes(buffer.getvalue())
            return dest
        width = max(600, int(width * 0.85))
        height = max(600, int(height * 0.85))
        image = image.resize((width, height), Image.Resampling.LANCZOS)


def main() -> None:
    s = session()
    stock_items = {item["id"]: item for item in requests.get(STOCK_URL, timeout=TIMEOUT).json()}
    IMAGE_DIR.mkdir(exist_ok=True)

    existing = s.get(f"{BASE}/Products", timeout=TIMEOUT).json()
    by_name = {(p.get("name") or "").strip(): p for p in existing}

    created_products = []
    product_errors = []
    for stock_id in STOCK_IDS:
        stock = stock_items.get(stock_id)
        if not stock:
            product_errors.append({"stockId": stock_id, "error": "missing from stock API"})
            print(f"MISSING stock {stock_id}", flush=True)
            continue

        name = product_name(stock)
        price = float(stock.get("newPrice") or stock.get("oldPrice") or 0)
        if name in by_name:
            created_products.append(by_name[name])
            print(f"EXISTS {name} id={by_name[name].get('id')}", flush=True)
            continue

        image_path = IMAGE_DIR / f"{stock_id}.png"
        image_url = stock.get("imagePath")
        if image_url:
            img = requests.get(image_url, timeout=TIMEOUT)
            img.raise_for_status()
            save_upload_image(img.content, image_path)
            print(f"IMAGE {name} => {image_path.stat().st_size} bytes", flush=True)

        data = {
            "Name": name,
            "Price": str(price),
            "Quantity": "1",
            "CategoryId": str(CATEGORY_ID),
            "Description": (stock.get("ingredients_ar") or stock.get("ingredients") or name).strip(),
            "CountryId": str(EGYPT_COUNTRY_ID),
            "CountryCode": "EG",
        }
        files = None
        handle = None
        if image_path.exists():
            handle = image_path.open("rb")
            files = {"Image": (image_path.name, handle, "image/png")}
        try:
            r = s.post(f"{BASE}/Products", data=data, files=files, timeout=TIMEOUT)
        finally:
            if handle:
                handle.close()

        print(f"PRODUCT {name} price={price} => {r.status_code}", flush=True)
        if r.ok:
            body = r.json() if r.content else {}
            if not body.get("id"):
                refreshed = s.get(f"{BASE}/Products", timeout=TIMEOUT).json()
                body = next((p for p in refreshed if (p.get("name") or "").strip() == name), body)
            created_products.append(body)
            print(f"  id={body.get('id')} price={body.get('price')}", flush=True)
        else:
            product_errors.append({"name": name, "status": r.status_code, "body": (r.text or "")[:300]})
            print(f"  error: {(r.text or '')[:300]}", flush=True)

    now = datetime.now(timezone.utc)
    start_s = (now - timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    end_s = (now + timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")

    existing_rooms = s.get(f"{BASE}/AuctionRooms", timeout=TIMEOUT).json()
    rooms_by_product = {
        room.get("productId"): room
        for room in existing_rooms
        if room.get("companyId") == BUBBLEHOPE_COMPANY_ID
    }
    # List payload may omit productId; also match by room name.
    rooms_by_name = {
        (room.get("name") or room.get("roomName") or "").strip(): room
        for room in existing_rooms
        if room.get("companyId") == BUBBLEHOPE_COMPANY_ID
    }

    created_auctions = []
    auction_errors = []
    for product in created_products:
        existing_room = rooms_by_product.get(product.get("id")) or rooms_by_name.get((product.get("name") or "").strip())
        if existing_room and existing_room.get("status") == 1:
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
            "companyId": BUBBLEHOPE_COMPANY_ID,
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
        "companyId": BUBBLEHOPE_COMPANY_ID,
        "startTime": start_s,
        "endTime": end_s,
        "skipped": [{"name": "Turkish coffee", "reason": "not found in Bubblehope stock API"}],
        "products": [
            {
                "id": p.get("id"),
                "name": p.get("name"),
                "price": p.get("price"),
                "target": round(float(p.get("price") or 0) * 1.3),
            }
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
