import csv
import os
import sys
import uuid
from decimal import Decimal
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.db import transaction
from django.utils.text import slugify
from apps.products.models import Category, Product, ProductAlias, Unit
from apps.pricing.models import PriceHistory
from apps.cart.models import CartItem
from apps.billing.models import BillItem


def run():
    csv_path = BACKEND_DIR / "sample_data" / "products_bulk.csv"
    with open(csv_path, mode="r", encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))

    with transaction.atomic():
        CartItem.objects.all().delete()
        BillItem.objects.all().delete()
        ProductAlias.objects.all().delete()
        PriceHistory.objects.all().delete()
        Product._base_manager.all().delete()
        Category._base_manager.all().delete()

        cat_names = sorted({r["category"].strip() for r in rows})
        unit_names = sorted({r["unit"].strip() for r in rows})

        Category.objects.bulk_create(
            [Category(name=n, slug=slugify(n)) for n in cat_names],
            ignore_conflicts=True,
        )
        Unit.objects.bulk_create(
            [Unit(name=n) for n in unit_names],
            ignore_conflicts=True,
        )

        cat_map = {c.name: c for c in Category.objects.all()}
        unit_map = {u.name: u for u in Unit.objects.all()}

        products_to_create = []
        aliases_to_create = []

        for row in rows:
            pid = uuid.uuid4()
            products_to_create.append(
                Product(
                    id=pid,
                    name=row["name"].strip(),
                    category=cat_map[row["category"].strip()],
                    current_price=Decimal(row["current_price"].strip()),
                    unit=unit_map[row["unit"].strip()],
                    is_active=row.get("is_active", "true").strip().lower() != "false",
                )
            )
            aliases_raw = row.get("aliases", "").strip()
            if aliases_raw:
                seen = set()
                for alias_str in aliases_raw.split(";"):
                    alias_clean = alias_str.strip()
                    if alias_clean and alias_clean not in seen:
                        seen.add(alias_clean)
                        aliases_to_create.append(
                            ProductAlias(product_id=pid, alias=alias_clean)
                        )

        Product.objects.bulk_create(products_to_create)
        ProductAlias.objects.bulk_create(aliases_to_create, ignore_conflicts=True)

    print(
        f"Successfully imported {len(products_to_create)} products "
        f"and {len(aliases_to_create)} aliases across {len(cat_map)} categories."
    )


if __name__ == "__main__":
    run()
