import io
import os
import re
import sys
import urllib.parse
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests
from PIL import Image

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from apps.products.models import Product

CLOUD_NAME = "a93y4je2"
UPLOAD_PRESET = "parihar-brothers"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    )
}


def clean_query(name: str, category: str) -> str:
    # Strip ₹price and trailing numbers for cleaner product search
    q = re.sub(r"₹\s*\d+(\.\d+)?", "", name)
    q = re.sub(r"\b(500|200gm|800gm|1kg|24|12|30|10|20|1)\b", "", q)
    q = re.sub(r"\s+", " ", q).strip()
    return f"{q} {category} india pack".strip()


def find_image_url(query: str) -> str | None:
    try:
        url = f"https://www.bing.com/images/search?q={urllib.parse.quote(query)}&first=1"
        res = requests.get(url, headers=HEADERS, timeout=8)
        if res.status_code != 200:
            return None
        matches = re.findall(r'murl&quot;:&quot;(https?://[^&]+?)&quot;', res.text)
        for m in matches[:5]:
            if any(ext in m.lower() for ext in [".jpg", ".jpeg", ".png", ".webp"]):
                return m
        return matches[0] if matches else None
    except Exception:
        return None


def compress_to_webp(img_bytes: bytes) -> bytes | None:
    try:
        im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        im.thumbnail((200, 200), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        im.save(out, format="WEBP", quality=75, method=6)
        return out.getvalue()
    except Exception:
        return None


def upload_to_cloudinary(webp_bytes: bytes, public_id: str) -> str | None:
    try:
        res = requests.post(
            f"https://api.cloudinary.com/v1_1/{CLOUD_NAME}/image/upload",
            data={
                "upload_preset": UPLOAD_PRESET,
                "folder": "parihar-brothers/products",
                "public_id": public_id,
            },
            files={"file": ("thumb.webp", webp_bytes, "image/webp")},
            timeout=15,
        )
        if res.status_code == 200:
            return res.json().get("secure_url")
    except Exception:
        pass
    return None


def process_product(product: Product) -> tuple[Product, str | None]:
    query = clean_query(product.name, product.category.name)
    img_url = find_image_url(query)
    if not img_url:
        return product, None
    try:
        r = requests.get(img_url, headers=HEADERS, timeout=8)
        if r.status_code != 200:
            return product, None
        webp = compress_to_webp(r.content)
        if not webp:
            return product, None
        cloud_url = upload_to_cloudinary(webp, str(product.id))
        return product, cloud_url
    except Exception:
        return product, None


def run():
    products = list(Product.objects.select_related("category").filter(image_url=""))
    print(f"Processing {len(products)} products without image_url...")
    updated = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(process_product, p) for p in products]
        for idx, fut in enumerate(as_completed(futures), 1):
            prod, url = fut.result()
            if url:
                prod.image_url = url
                updated.append(prod)
            if idx % 20 == 0 or idx == len(products):
                print(f"Progress: {idx}/{len(products)} (matched: {len(updated)})")

    if updated:
        Product.objects.bulk_update(updated, ["image_url"], batch_size=50)
    print(f"Done! Updated {len(updated)}/{len(products)} products with Cloudinary WebP thumbnails.")


if __name__ == "__main__":
    run()
