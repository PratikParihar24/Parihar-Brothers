"""
Daily Business models: DailySale, DailyExpense, DailyBalance.

SRS §8 — Daily Business Module:
- Fully independent from Cart/Billing in V1.
- Individual entries, NOT aggregated on entry.
- UUID PKs for DailySale and DailyExpense — created offline on devices.
- is_offline_origin flags records created without connectivity.
- created_by required for attribution (SRS §3, §8.1).

DailyBalance:
- Computed/cached balance per date.
- Schema supports the formula from SRS §8.3:
    Current Balance = Previous Balance + Today's Sales − Today's Expenses
- First-day opening balance is explicitly deferred (SRS §14, §8.3).
"""

import uuid

from django.conf import settings
from django.db import models

from apps.core.models import AuditableModel


class DailySale(AuditableModel):
    """
    A single sale entry for a specific day.

    SRS §8.1: individual entries — same customer can have multiple entries per day.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    date = models.DateField(verbose_name="Date")
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Amount (₹)",
    )
    customer_name = models.CharField(
        max_length=200,
        blank=True,
        default="Unknown",
        verbose_name="Customer name",
        help_text="Optional — 'Unknown' is valid (SRS §8.1).",
    )
    description = models.TextField(
        blank=True,
        default="",
        verbose_name="Description / notes",
    )
    is_offline_origin = models.BooleanField(
        default=False,
        verbose_name="Offline origin",
        help_text="True if this record was created without server connectivity.",
    )

    class Meta:
        verbose_name = "Daily sale"
        verbose_name_plural = "Daily sales"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"Sale ₹{self.amount} — {self.customer_name} on {self.date}"


class DailyExpense(AuditableModel):
    """
    A single expense entry for a specific day.

    SRS §8.2: individual entries. No chart-of-accounts — description is enough for V1.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    date = models.DateField(verbose_name="Date")
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Amount (₹)",
    )
    description = models.TextField(
        verbose_name="Description / expense category",
        help_text="Brief description or category of the expense.",
    )
    is_offline_origin = models.BooleanField(
        default=False,
        verbose_name="Offline origin",
        help_text="True if this record was created without server connectivity.",
    )

    class Meta:
        verbose_name = "Daily expense"
        verbose_name_plural = "Daily expenses"
        ordering = ["-date", "-created_at"]

    def __str__(self):
        return f"Expense ₹{self.amount} — {self.description[:40]} on {self.date}"


class DailyBalance(models.Model):
    """
    Cached daily balance summary.

    SRS §8.3 formula:
        Previous Balance = previous day's closing_balance
        Current Balance  = previous_balance + total_sales − total_expenses
        Revenue          = total_sales − total_expenses

    Note: opening_balance (first-day mechanism) is explicitly deferred per SRS §14.
    This field is present in the schema for future use but not computed in Phase 1.
    Historical correction support: re-saving any DailySale/DailyExpense for a past
    date should trigger a recompute of this row (Phase 2+ responsibility).
    """

    date = models.DateField(unique=True, verbose_name="Date")
    opening_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Opening / previous balance (₹)",
        help_text="First-day mechanism is deferred (SRS §14). Defaults to 0.",
    )
    total_sales = models.DecimalField(
        max_digits=12, decimal_places=2, default=0, verbose_name="Total sales (₹)"
    )
    total_expenses = models.DecimalField(
        max_digits=12, decimal_places=2, default=0, verbose_name="Total expenses (₹)"
    )
    closing_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Closing / current balance (₹)",
        help_text="= opening_balance + total_sales − total_expenses",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Daily balance"
        verbose_name_plural = "Daily balances"
        ordering = ["-date"]

    def __str__(self):
        return f"Balance on {self.date}: ₹{self.closing_balance}"
