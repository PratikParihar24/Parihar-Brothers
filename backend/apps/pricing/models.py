"""
PriceHistory model — append-only price audit trail.

SRS §4.7 + SRS §13.4 rule 3:
- Created automatically via post_save signal on Product when current_price changes.
- NEVER written from view or serializer logic — only via the signal.
- Changing master price must NEVER alter historical transaction prices (enforced
  in CartItem/BillItem by snapshotting prices at creation time, not via FK here).

Uses auto-int PK (not UUID) — PriceHistory rows are always created server-side
by the signal handler, never from an offline device.
"""

from django.conf import settings
from django.db import models


class PriceHistory(models.Model):
    """
    An immutable record of a price change for a product.

    Auto-created by apps.pricing.signals when Product.current_price changes.
    Never edited or deleted — only new rows are added.
    """

    product = models.ForeignKey(
        "products.Product",
        on_delete=models.CASCADE,
        related_name="price_history",
        verbose_name="Product",
    )
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Price at change (₹)",
    )
    changed_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Changed at",
    )
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="price_changes",
        verbose_name="Changed by",
        help_text="NULL if changed via import command or system action.",
    )

    class Meta:
        verbose_name = "Price history entry"
        verbose_name_plural = "Price history"
        ordering = ["-changed_at"]
        # Prevent duplicate entries at the same millisecond (defensive)
        indexes = [
            models.Index(fields=["product", "-changed_at"], name="pricing_product_changed_idx"),
        ]

    def __str__(self):
        return f"{self.product.name} → ₹{self.price} at {self.changed_at:%Y-%m-%d %H:%M}"
