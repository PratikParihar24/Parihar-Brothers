from django.contrib import admin

from .models import PriceHistory


@admin.register(PriceHistory)
class PriceHistoryAdmin(admin.ModelAdmin):
    """Read-only admin view — PriceHistory is append-only and never manually edited."""

    list_display = ("product", "price", "changed_at", "changed_by")
    list_filter = ("product__category",)
    search_fields = ("product__name",)
    ordering = ("-changed_at",)
    readonly_fields = ("product", "price", "changed_at", "changed_by")

    def has_add_permission(self, request):
        return False  # Never created manually

    def has_change_permission(self, request, obj=None):
        return False  # Immutable

    def has_delete_permission(self, request, obj=None):
        return False  # Immutable
