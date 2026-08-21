"""
Bill and BillItem models.

SRS §7 — Billing requirements:
- Once a Bill is GENERATED, its BillItems are immutable snapshots.
- BillItem stores product_name, unit_name, unit_price as plain strings/decimals —
  fully decoupled from live Product data.
- UUID PKs for Bill and BillItem — can originate offline (SRS §13.4 rule 1).
- Immutability enforced in Bill.save() — raises if status=GENERATED and changes are attempted.
"""

import uuid

from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import AuditableModel


class Bill(AuditableModel):
    """
    A generated bill for a customer.

    States:
      DRAFT     → Bill being assembled; items can still be modified.
      GENERATED → Bill is finalized and immutable. BillItems become snapshots.
    """

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        GENERATED = "GENERATED", "Generated"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    cart = models.OneToOneField(
        "cart.Cart",
        on_delete=models.PROTECT,
        related_name="bill",
        verbose_name="Source cart",
    )
    # Customer name is snapshotted from cart at bill generation time.
    customer_name = models.CharField(
        max_length=200,
        verbose_name="Customer name (snapshot)",
    )
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Total amount (₹)",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        verbose_name="Status",
    )
    generated_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Generated at",
    )

    class Meta:
        verbose_name = "Bill"
        verbose_name_plural = "Bills"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        """
        Prevent modifications to a GENERATED bill.
        SRS §7: once generated, line items and bill details are immutable.
        The only allowed transition is saving for the first time or moving DRAFT -> GENERATED.
        """
        if self.pk and not self._state.adding:
            try:
                existing = Bill.objects.get(pk=self.pk)
                if existing.status == self.Status.GENERATED:
                    raise ValidationError(
                        "A GENERATED bill cannot be modified. "
                        "It is an immutable record (SRS §7)."
                    )
            except Bill.DoesNotExist:
                pass
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.status == self.Status.GENERATED:
            raise ValidationError("A GENERATED bill cannot be deleted (SRS §7).")
        return super().delete(*args, **kwargs)

    def __str__(self):
        return f"Bill #{self.id} — {self.customer_name} ({self.get_status_display()})"


class BillItem(AuditableModel):
    """
    An immutable line item in a generated bill.

    SRS §7 + SRS §13.4 rule 2:
    - product_name, unit_name, unit_price are plain snapshots — never FKs to live data.
    - Once the parent Bill is GENERATED, these rows must not change.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bill = models.ForeignKey(
        Bill,
        on_delete=models.CASCADE,
        related_name="items",
        verbose_name="Bill",
    )
    # Snapshot fields — fully decoupled from live product data.
    product_name = models.CharField(
        max_length=200,
        verbose_name="Product name (snapshot)",
    )
    unit_name = models.CharField(
        max_length=50,
        verbose_name="Unit (snapshot)",
    )
    quantity = models.DecimalField(
        max_digits=10,
        decimal_places=3,
        verbose_name="Quantity",
    )
    unit_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        verbose_name="Unit price at billing (₹)",
    )
    subtotal = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Subtotal (₹)",
        help_text="Stored (not computed) to ensure immutability of historical records.",
    )

    class Meta:
        verbose_name = "Bill item"
        verbose_name_plural = "Bill items"
        ordering = ["id"]

    def save(self, *args, **kwargs):
        if self.bill_id:
            try:
                parent_bill = Bill.objects.get(pk=self.bill_id)
                # If parent bill is already GENERATED and we are modifying/adding an item:
                if parent_bill.status == Bill.Status.GENERATED and not self._state.adding:
                    raise ValidationError(
                        "Cannot modify items on a GENERATED bill. "
                        "It is an immutable record (SRS §7)."
                    )
            except Bill.DoesNotExist:
                pass
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.bill_id:
            try:
                parent_bill = Bill.objects.get(pk=self.bill_id)
                if parent_bill.status == Bill.Status.GENERATED:
                    raise ValidationError(
                        "Cannot delete items from a GENERATED bill (SRS §7)."
                    )
            except Bill.DoesNotExist:
                pass
        return super().delete(*args, **kwargs)

    def __str__(self):
        return f"{self.product_name} × {self.quantity} @ ₹{self.unit_price} = ₹{self.subtotal}"
