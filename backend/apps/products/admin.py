"""
Product Admin configuration.

SRS §13.4 rule 6 + implementation plan:
- Django Admin is the primary day-to-day product management tool for all 4 users.
- ProductAlias is editable inline within the Product page.
- Prioritise usability: list_display, list_filter, search_fields, inline aliases.
"""

from django.contrib import admin

from .models import Category, Product, ProductAlias, Unit


class ProductAliasInline(admin.TabularInline):
    """Inline editor for product aliases within the Product admin page."""

    model = ProductAlias
    extra = 2                   # show 2 blank rows by default
    fields = ("alias",)
    verbose_name = "Alias"
    verbose_name_plural = "Search aliases"


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    """
    Primary product management interface.

    Usability requirements (implementation plan §4):
    - list_display: name, category, current_price, is_active
    - list_filter: category, is_active
    - search_fields: name + aliases
    - Inline alias editing on the product page
    """

    list_display = ("name", "category", "unit", "current_price", "is_active")
    list_display_links = ("name",)
    list_filter = ("category", "is_active", "unit")
    search_fields = ("name", "aliases__alias")
    list_editable = ("is_active",)
    ordering = ("category", "name")
    readonly_fields = ("id", "created_at", "updated_at")
    inlines = [ProductAliasInline]

    fieldsets = (
        (
            "Product details",
            {
                "fields": ("id", "name", "category", "unit", "current_price", "image", "is_active"),
            },
        ),
        (
            "Audit info",
            {
                "classes": ("collapse",),
                "fields": ("created_by", "created_at", "updated_by", "updated_at", "device_id", "synced_at"),
            },
        ),
    )

    def get_queryset(self, request):
        # Admin should see all products, including inactive ones.
        return Product.all_objects.prefetch_related("aliases").select_related("category", "unit")


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "is_active")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}
    ordering = ("name",)

    def get_queryset(self, request):
        return Category.all_objects.all()


@admin.register(Unit)
class UnitAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)
    ordering = ("name",)


@admin.register(ProductAlias)
class ProductAliasAdmin(admin.ModelAdmin):
    list_display = ("alias", "product")
    search_fields = ("alias", "product__name")
    ordering = ("alias",)
