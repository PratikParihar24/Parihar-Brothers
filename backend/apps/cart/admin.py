from django.contrib import admin

from .models import Cart, CartItem


class CartItemInline(admin.TabularInline):
    model = CartItem
    extra = 0
    fields = (
        "product_name_snapshot",
        "unit_name_snapshot",
        "quantity",
        "default_price_at_time",
        "transaction_price",
    )
    readonly_fields = (
        "product_name_snapshot",
        "unit_name_snapshot",
        "default_price_at_time",
    )


@admin.register(Cart)
class CartAdmin(admin.ModelAdmin):
    list_display = ("id", "customer_name", "status", "created_by", "created_at")
    list_filter = ("status",)
    search_fields = ("customer_name",)
    ordering = ("-created_at",)
    readonly_fields = ("id", "created_at", "updated_at")
    inlines = [CartItemInline]
