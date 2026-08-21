"""
Management command: import_products

Usage:
    python manage.py import_products path/to/products.csv

CSV format (headers required):
    name, category, price, unit, aliases

    - name      : Product name (string)
    - category  : Category name — created if it doesn't exist
    - price     : Current price as a decimal (e.g., 10.00)
    - unit      : Unit name (e.g., packet, box) — created if it doesn't exist
    - aliases   : Semicolon-separated list of aliases (e.g., "gf;gold;gflake")
                  Leave blank if no aliases.

Idempotency (SRS §13.4 rule 6):
    Running this command twice on the same CSV will NOT create duplicate products.
    Products are matched on (name + category). Aliases are matched on (product + alias).

Summary output:
    X created, Y updated, Z skipped (already exist), E errors
"""

import csv
import sys
from decimal import Decimal, InvalidOperation
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.products.models import Category, Product, ProductAlias, Unit


class Command(BaseCommand):
    help = "Bulk-import products from a CSV file. Idempotent on name + category."

    def add_arguments(self, parser):
        parser.add_argument(
            "csv_file",
            type=str,
            help="Path to the CSV file to import.",
        )

    def handle(self, *args, **options):
        csv_path = Path(options["csv_file"])

        if not csv_path.exists():
            raise CommandError(f"File not found: {csv_path}")

        if not csv_path.suffix.lower() == ".csv":
            raise CommandError(f"Expected a .csv file, got: {csv_path.suffix}")

        self.stdout.write(self.style.MIGRATE_HEADING(f"\nImporting products from: {csv_path}\n"))

        counters = {"created": 0, "updated": 0, "skipped": 0, "errors": 0}
        errors = []

        with open(csv_path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)

            # Validate required columns
            required_cols = {"name", "category", "price", "unit", "aliases"}
            if not required_cols.issubset(set(reader.fieldnames or [])):
                missing = required_cols - set(reader.fieldnames or [])
                raise CommandError(
                    f"CSV is missing required columns: {', '.join(sorted(missing))}\n"
                    f"Found columns: {', '.join(reader.fieldnames or [])}"
                )

            for row_num, row in enumerate(reader, start=2):  # 2 = first data row (header is row 1)
                try:
                    with transaction.atomic():
                        result = self._process_row(row, row_num)
                        counters[result] += 1
                except Exception as exc:
                    counters["errors"] += 1
                    errors.append(f"  Row {row_num} ({row.get('name', '?')}): {exc}")

        # ── Summary ───────────────────────────────────────────────────────────
        self.stdout.write("\n" + "-" * 50)
        self.stdout.write(
            self.style.SUCCESS(f"  Created : {counters['created']} products")
        )
        self.stdout.write(
            self.style.WARNING(f"  Skipped : {counters['skipped']} (already exist, unchanged)")
        )
        self.stdout.write(f"  Updated : {counters['updated']} products (aliases added)")
        if counters["errors"]:
            self.stdout.write(
                self.style.ERROR(f"  Errors  : {counters['errors']}")
            )
            for err in errors:
                safe_err = str(err).encode("ascii", "replace").decode("ascii")
                self.stdout.write(self.style.ERROR(safe_err))
        self.stdout.write("-" * 50 + "\n")

    def _process_row(self, row: dict, row_num: int) -> str:
        """
        Process a single CSV row. Returns 'created', 'updated', or 'skipped'.
        Raises on unrecoverable errors (caller wraps in transaction.atomic).
        """

        # ── Clean and validate fields ─────────────────────────────────────────
        name = row.get("name", "").strip()
        category_name = row.get("category", "").strip()
        price_raw = row.get("price", "").strip()
        unit_name = row.get("unit", "").strip()
        aliases_raw = row.get("aliases", "").strip()

        if not name:
            raise ValueError("Product name is empty.")
        if not category_name:
            raise ValueError("Category is empty.")
        if not unit_name:
            raise ValueError("Unit is empty.")

        try:
            price = Decimal(price_raw)
            if price < 0:
                raise ValueError("Price cannot be negative.")
        except (InvalidOperation, ValueError) as exc:
            raise ValueError(f"Invalid price '{price_raw}': {exc}") from exc

        # ── Get or create Category & Unit ─────────────────────────────────────
        category, cat_created = Category.all_objects.get_or_create(
            name=category_name,
            defaults={"is_active": True},
        )
        if cat_created:
            self.stdout.write(f"  [+] Created category: {category_name}")

        unit, unit_created = Unit.objects.get_or_create(name=unit_name)
        if unit_created:
            self.stdout.write(f"  [+] Created unit: {unit_name}")

        # ── Get or create Product (idempotent on name + category) ─────────────
        product, product_created = Product.all_objects.get_or_create(
            name=name,
            category=category,
            defaults={
                "current_price": price,
                "unit": unit,
                "is_active": True,
            },
        )

        result = "created" if product_created else "skipped"

        # ── Aliases ───────────────────────────────────────────────────────────
        alias_strings = [
            a.strip() for a in aliases_raw.split(";") if a.strip()
        ]
        aliases_added = 0
        for alias_str in alias_strings:
            _, alias_created = ProductAlias.objects.get_or_create(
                product=product,
                alias=alias_str,
            )
            if alias_created:
                aliases_added += 1

        # If the product existed but new aliases were added, mark as "updated"
        if not product_created and aliases_added > 0:
            result = "updated"

        # Visual progress for large imports
        status_symbol = self.style.SUCCESS("[+]") if product_created else "[ ]"
        try:
            self.stdout.write(
                f"  {status_symbol} {name} (Rs.{price} / {unit_name}, {len(alias_strings)} aliases)"
            )
        except Exception:
            safe_name = name.encode("ascii", "replace").decode("ascii")
            self.stdout.write(
                f"  {status_symbol} {safe_name} (Rs.{price} / {unit_name}, {len(alias_strings)} aliases)"
            )

        return result
