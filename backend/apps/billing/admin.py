from django.contrib import admin

from .models import Bill, BillItem


class BillItemInline(admin.TabularInline):
    model = BillItem
    extra = 0
    fields = ("product_name", "unit_name", "quantity", "unit_price", "subtotal")
    readonly_fields = ("product_name", "unit_name", "quantity", "unit_price", "subtotal")

    def has_add_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Bill)
class BillAdmin(admin.ModelAdmin):
    list_display = ("id", "customer_name", "total_amount", "status", "generated_at", "created_by")
    list_filter = ("status",)
    search_fields = ("customer_name",)
    ordering = ("-created_at",)
    readonly_fields = ("id", "created_at", "updated_at", "generated_at")
    inlines = [BillItemInline]

    def has_change_permission(self, request, obj=None):
        """Block editing GENERATED bills from admin too."""
        if obj and obj.status == Bill.Status.GENERATED:
            return False
        return super().has_change_permission(request, obj)
