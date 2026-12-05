import csv
import os
import sys
from decimal import Decimal
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = BASE_DIR / "backend"
sys.path.insert(0, str(BACKEND_DIR))
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

import django

django.setup()

from django.db import transaction
from apps.products.models import Category, Product, ProductAlias, Unit
from apps.pricing.models import PriceHistory
from apps.cart.models import CartItem
from apps.billing.models import BillItem


def run():
    csv_path = BACKEND_DIR / "sample_data" / "products_bulk.csv"
    with transaction.atomic():
        # Clear dummy data in safe FK order
        CartItem.objects.all().delete()
        BillItem.objects.all().delete()
        ProductAlias.objects.all().delete()
        PriceHistory.objects.all().delete()
        Product.objects.all().delete()
        Category.objects.all().delete()

        created_count = 0
        with open(csv_path, mode="r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                name = row["name"].strip()
                cat_name = row["category"].strip()
                price = Decimal(row["current_price"].strip())
                unit_name = row["unit"].strip()
                is_active = row.get("is_active", "true").strip().lower() != "false"
                aliases_raw = row.get("aliases", "").strip()

                category, _ = Category.objects.get_or_create(name=cat_name)
                unit, _ = Unit.objects.get_or_create(name=unit_name)

                product = Product.objects.create(
                    name=name,
                    category=category,
                    current_price=price,
                    unit=unit,
                    is_active=is_active,
                )

                if aliases_raw:
                    for alias_str in aliases_raw.split(";"):
                        alias_clean = alias_str.strip()
                        if alias_clean:
                            ProductAlias.objects.get_or_create(
                                product=product,
                                alias=alias_clean,
                            )

                created_count += 1

    print(f"Successfully imported {created_count} products across {Category.objects.count()} categories.")


if __name__ == "__main__":
    run()
