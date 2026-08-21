"""
SyncLog model — tracks offline-origin changes for future sync engine.

SRS §9 — Sync requirements:
- Every offline-created record must retain: who created it, when, on which device,
  and its sync status.
- Sync must be idempotent — duplicate sync attempts must not create duplicates.
- Conflict-resolution UX is deferred, but the data model must support it.

Phase 1: model and schema only. No sync logic implemented yet.
"""

from django.conf import settings
from django.db import models


class DeviceSyncState(models.Model):
    """
    Tracks the synchronization state of a particular client device.
    """

    device_id = models.CharField(
        max_length=128,
        unique=True,
        verbose_name="Device ID",
        help_text="Unique client device identifier.",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="sync_devices",
        verbose_name="User",
    )
    last_pull_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Last pull at",
        help_text="Timestamp of the last successful pull from this device.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Device sync state"
        verbose_name_plural = "Device sync states"
        ordering = ["-updated_at"]

    def __str__(self):
        return f"Device {self.device_id} (last pull: {self.last_pull_at})"


class SyncLog(models.Model):
    """
    A log entry representing a change that originated on an offline device
    and needs to be (or has been) synced to the server.

    Supports idempotent sync: (device_id, model_name, record_id, action) is
    effectively a composite unique event that the sync engine can deduplicate.
    """

    class Action(models.TextChoices):
        CREATE = "create", "Create"
        UPDATE = "update", "Update"
        DELETE = "delete", "Delete"

    class SyncStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCESS = "success", "Success"
        SKIPPED = "skipped", "Skipped"
        FAILED = "failed", "Failed"
        CONFLICT = "conflict", "Conflict"  # placeholder for future conflict resolution

    device_id = models.CharField(
        max_length=128,
        verbose_name="Device ID",
        help_text="Identifier of the originating device.",
    )
    model_name = models.CharField(
        max_length=100,
        verbose_name="Model name",
        help_text="e.g. 'DailySale', 'CartItem'",
    )
    record_id = models.CharField(
        max_length=128,
        verbose_name="Record ID",
        help_text="UUID or PK of the record being synced.",
    )
    action = models.CharField(
        max_length=10,
        choices=Action.choices,
        verbose_name="Action",
    )
    payload = models.JSONField(
        default=dict,
        blank=True,
        verbose_name="Payload",
        help_text="Full serialized representation of the record at sync time.",
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Created at",
    )
    synced_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Synced at",
        help_text="Timestamp when this log entry was processed server-side.",
    )
    status = models.CharField(
        max_length=10,
        choices=SyncStatus.choices,
        default=SyncStatus.PENDING,
        verbose_name="Sync status",
    )
    error_detail = models.TextField(
        blank=True,
        default="",
        verbose_name="Error / notes detail",
        help_text="Populated if status=FAILED or SKIPPED (e.g. reason for rejection or LWW no-op).",
    )

    class Meta:
        verbose_name = "Sync log entry"
        verbose_name_plural = "Sync log"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["device_id", "status"], name="sync_device_status_idx"),
            models.Index(fields=["model_name", "record_id"], name="sync_model_record_idx"),
        ]

    def __str__(self):
        return f"[{self.get_status_display()}] {self.action} {self.model_name} #{self.record_id} from {self.device_id}"

