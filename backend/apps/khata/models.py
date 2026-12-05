import uuid
from decimal import Decimal
from django.db import models
from django.db.models import Sum
from apps.core.models import SoftDeleteModel


class KhataCustomer(SoftDeleteModel):
    """
    Regular credit/khata customer (max ~20 customers).
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150, unique=True)
    phone = models.CharField(max_length=20, blank=True, default="")
    notes = models.TextField(blank=True, default="")

    class Meta:
        ordering = ["name"]
        verbose_name = "Khata Customer"
        verbose_name_plural = "Khata Customers"

    def __str__(self):
        return self.name

    @property
    def total_due(self) -> Decimal:
        agg = self.entries.aggregate(
            total_bill=Sum("bill_amount"),
            total_paid=Sum("paid_amount"),
        )
        bill = agg["total_bill"] or Decimal("0.00")
        paid = agg["total_paid"] or Decimal("0.00")
        return bill - paid


class KhataEntry(models.Model):
    """
    Date-wise bill & payment record for a KhataCustomer, with optional bill photo URLs.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    customer = models.ForeignKey(
        KhataCustomer,
        on_delete=models.CASCADE,
        related_name="entries",
    )
    date = models.DateField(db_index=True)
    bill_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    notes = models.TextField(blank=True, default="")
    photo_urls = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-date", "-created_at"]
        verbose_name = "Khata Entry"
        verbose_name_plural = "Khata Entries"

    def __str__(self):
        return f"{self.customer.name} ({self.date}) - Bill: ₹{self.bill_amount}"
