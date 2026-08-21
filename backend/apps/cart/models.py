"""
Cart and CartItem models.

SRS §6 — Cart design requirements:
- Cart is a temporary, customer-specific transaction workspace.
- CartItem snapshotting rule (SRS §13.4 rule 2):
    default_price_at_time  — the official product price when item was added to cart.
    transaction_price      — what's actually charged (may be overridden by user).
  Neither is EVER re-derived from Product.current_price after creation.
- UUID PKs for both Cart and CartItem — can be created offline (SRS §13.4 rule 1).
"""

import uuid

from django.db import models

from apps.core.models import AuditableModel


class Cart(AuditableModel):
    """
    A customer-specific transaction workspace.
    One cart = one billing session for one customer.
    """

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        CHECKED_OUT = "checked_out", "Checked out"
        VOIDED = "voided", "Voided"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    customer_name = models.CharField(
        max_length=200,
        blank=True,
        default="Unknown Customer",
        verbose_name="Customer name",
        help_text="Optional — 'Unknown Customer' is valid (SRS §6).",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        verbose_name="Status",
    )

    class Meta:
        verbose_name = "Cart"
        verbose_name_plural = "Carts"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Cart #{self.id} — {self.customer_name} ({self.get_status_display()})"


class CartItem(AuditableModel):
    """
    A single line item in a cart.

    Price snapshotting (SRS §5, §13.4 rule 2):
    - default_price_at_time: product's master price when this item was added.
    - transaction_price: what will actually be charged (may differ if overridden).
    Both are stored on creation and NEVER re-derived from Product.current_price.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cart = models.ForeignKey(
        Cart,
        on_delete=models.CASCADE,
        related_name="items",
        verbose_name="Cart",
    )
    product = models.ForeignKey(
        "products.Product",
        on_delete=models.PROTECT,
        related_name="cart_items",
        verbose_name="Product",
        help_text="FK kept for reference — do NOT re-read product.current_price from here.",
    )
    # Snapshot of product name at time of adding (in case product is renamed later)
    product_name_snapshot = models.CharField(
        max_length=200,
        verbose_name="Product name (snapshot)",
    )
    unit_name_snapshot = models.CharField(
        max_length=50,
        verbose_name="Unit name (snapshot)",
    )
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        verbose_name="Quantity",
    )
    default_price_at_time = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Default price at time of add (₹)",
        help_text="The official product price when this item was added to cart.",
    )
    transaction_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Transaction price (₹)",
        help_text="Actual price charged. May differ from default if user overrode it.",
    )

    class Meta:
        verbose_name = "Cart item"
        verbose_name_plural = "Cart items"
        ordering = ["created_at"]

    @property
    def line_total(self):
        """Computed total = quantity × transaction_price. Never stored — always derived."""
        return self.quantity * self.transaction_price

    def __str__(self):
        return f"{self.product_name_snapshot} × {self.quantity} @ ₹{self.transaction_price}"
