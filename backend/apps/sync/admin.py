from django.contrib import admin

from .models import DeviceSyncState, SyncLog


@admin.register(DeviceSyncState)
class DeviceSyncStateAdmin(admin.ModelAdmin):
    list_display = ("device_id", "user", "last_pull_at", "updated_at", "created_at")
    search_fields = ("device_id", "user__username", "user__full_name")
    ordering = ("-updated_at",)
    readonly_fields = ("device_id", "user", "last_pull_at", "created_at", "updated_at")

    def has_add_permission(self, request):
        return False


@admin.register(SyncLog)
class SyncLogAdmin(admin.ModelAdmin):
    list_display = ("device_id", "model_name", "record_id", "action", "status", "created_at", "synced_at")
    list_filter = ("status", "action", "model_name")
    search_fields = ("device_id", "model_name", "record_id")
    ordering = ("-created_at",)
    readonly_fields = ("device_id", "model_name", "record_id", "action", "payload", "status", "error_detail", "created_at", "synced_at")

    def has_add_permission(self, request):
        return False

