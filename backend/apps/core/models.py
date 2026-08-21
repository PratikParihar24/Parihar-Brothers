"""
Abstract base models shared across all Parihar Brothers business domains.

These are never instantiated directly — they are inherited by concrete models
in other apps (products, billing, daily, etc.).

Design contract (from SRS §13.4):
- AuditableModel  → every record that needs "who created it / when / from which device"
- SoftDeleteModel → product-adjacent models that must never be hard-deleted
"""

from django.conf import settings
from django.db import models


class AuditableModel(models.Model):
    """
    Mixin providing full audit trail fields for any model where attribution matters.

    Provides:
        created_by    — FK to User (nullable — allows bootstrap before auth is active)
        created_at    — auto-set on first save
        updated_by    — FK to User (nullable)
        updated_at    — auto-updated on every save
        device_id     — client device identifier for offline-origin records
        synced_at     — timestamp when the record was last successfully synced from a device;
                        NULL means the record was created server-side or hasn't synced yet.

    SRS §13.4 rule 5: these fields live here, never re-added per model.
    """

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="%(app_label)s_%(class)s_created",
        verbose_name="Created by",
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Created at")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="%(app_label)s_%(class)s_updated",
        verbose_name="Last updated by",
    )
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Last updated at")
    device_id = models.CharField(
        max_length=128,
        blank=True,
        default="",
        verbose_name="Device ID",
        help_text="Identifier of the device that originated this record (offline sync).",
    )
    synced_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Synced at",
        help_text="Timestamp of last successful sync from a client device. "
        "NULL = record is server-side or not yet synced.",
    )

    class Meta:
        abstract = True


class SoftDeleteManager(models.Manager):
    """Default manager that only returns active (non-deleted) records."""

    def get_queryset(self):
        return super().get_queryset().filter(is_active=True)


class AllObjectsManager(models.Manager):
    """Manager that returns ALL records, including inactive ones — for admin/reporting."""

    pass


class SoftDeleteModel(AuditableModel):
    """
    Abstract mixin for models that must NEVER be hard-deleted (SRS §4.6, §13.4 rule 4).

    Products and categories are never removed from the database if they've
    appeared in any historical bill — only deactivated via is_active=False.

    - `objects`     → default manager, filters is_active=True (normal usage)
    - `all_objects` → unfiltered manager for admin and reporting
    """

    is_active = models.BooleanField(
        default=True,
        verbose_name="Active",
        help_text="Inactive records are hidden from normal usage but preserved for history.",
    )

    objects = SoftDeleteManager()
    all_objects = AllObjectsManager()

    def deactivate(self):
        """Soft-delete this record."""
        self.is_active = False
        self.save(update_fields=["is_active", "updated_at"])

    def activate(self):
        """Re-activate a previously deactivated record."""
        self.is_active = True
        self.save(update_fields=["is_active", "updated_at"])

    class Meta:
        abstract = True
