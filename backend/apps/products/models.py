"""
Product catalogue models.

SRS §4 — Product Catalogue requirements:
- Same brand, different pack values = distinct products (e.g., Vimal ₹5, Vimal ₹10).
- Products are never hard-deleted (SoftDeleteModel).
- Multiple aliases per product (ProductAlias), never a comma-separated field.
- UUID PK for Product — can originate from an offline device (SRS §13.4 rule 1).
- Unit is FK-based, not a bare choices field — supports adding more units later.
"""

import uuid

from django.db import models

from apps.core.models import AuditableModel, SoftDeleteModel


class Category(SoftDeleteModel):
    """
    Product category (Pan Masala, Cigarettes, Tobacco, Cold Drinks, Biscuits, …).
    Admin-managed server-side only — uses auto-int PK, not UUID.
    Never hard-deleted (SoftDeleteModel).
    """

    name = models.CharField(max_length=100, unique=True, verbose_name="Category name")
    slug = models.SlugField(
        max_length=120,
        unique=True,
        blank=True,
        verbose_name="Slug",
        help_text="URL-safe identifier. Auto-populated from name if left blank.",
    )

    class Meta:
        verbose_name = "Category"
        verbose_name_plural = "Categories"
        ordering = ["name"]

    def save(self, *args, **kwargs):
        if not self.slug:
            from django.utils.text import slugify
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Unit(models.Model):
    """
    Unit of measurement (packet, box, bottle, …).

    SRS §4.3: primarily packet and box in V1 — must support more later.
    Admin-managed server-side — auto-int PK, not UUID.
    Not inheriting SoftDeleteModel to keep it lightweight; deactivation
    can be added later if needed.
    """

    name = models.CharField(max_length=50, unique=True, verbose_name="Unit name")

    class Meta:
        verbose_name = "Unit"
        verbose_name_plural = "Units"
        ordering = ["name"]

    def __str__(self):
        return self.name


class Product(SoftDeleteModel):
    """
    A single catalogue item sold by Parihar Brothers.

    SRS §4.1 design rules:
    - UUID PK: can be created offline on a client device (SRS §13.4 rule 1).
    - current_price: the live, authoritative price. Changing it fires a signal that
      creates a PriceHistory row automatically (SRS §13.4 rule 3).
    - is_active: never hard-delete (SRS §4.6, §13.4 rule 4).
    - image: optional, but a usability feature (§4.4) — staff may identify
      products visually, not by exact name.
    """

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
        verbose_name="Product ID",
    )
    name = models.CharField(max_length=200, verbose_name="Product name")
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name="products",
        verbose_name="Category",
    )
    image = models.ImageField(
        upload_to="products/images/",
        null=True,
        blank=True,
        verbose_name="Product image",
        help_text="Optional. Used as a visual identifier in the app.",
    )
    image_url = models.URLField(
        max_length=500,
        blank=True,
        default="",
        verbose_name="External image URL (Cloudinary)",
    )
    current_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Current price (₹)",
        help_text="The official selling price. Changing this triggers automatic price history.",
    )
    unit = models.ForeignKey(
        Unit,
        on_delete=models.PROTECT,
        related_name="products",
        verbose_name="Unit",
    )

    class Meta:
        verbose_name = "Product"
        verbose_name_plural = "Products"
        ordering = ["category", "name"]
        # Idempotent uniqueness: same product name + category = same product (import command).
        unique_together = [("name", "category")]

    def __str__(self):
        return f"{self.name} — ₹{self.current_price} / {self.unit}"


class ProductAlias(AuditableModel):
    """
    Search alias for a product (e.g., "gf" or "gold" → "Gold Flake").

    SRS §4.5 — search must support alias matching. Stored as individual rows,
    not a comma-separated field, so they can be indexed and queried efficiently.
    Admin-managed via inline on the Product admin page.
    """

    product = models.ForeignKey(
        Product,
        on_delete=models.CASCADE,
        related_name="aliases",
        verbose_name="Product",
    )
    alias = models.CharField(max_length=100, verbose_name="Alias")

    class Meta:
        verbose_name = "Product alias"
        verbose_name_plural = "Product aliases"
        ordering = ["alias"]
        unique_together = [("product", "alias")]

    def __str__(self):
        return f'"{self.alias}" → {self.product.name}'
