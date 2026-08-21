"""
DRF ViewSets for the Products app.

Phase 1: Full CRUD for Product and Category.
AllowAny permission — auth/permissions are Phase 2.
"""

from rest_framework import filters, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer


class ProductViewSet(viewsets.ModelViewSet):
    """
    CRUD for the product catalogue.

    - GET    /api/v1/products/           → list all active products
    - POST   /api/v1/products/           → create a product
    - GET    /api/v1/products/{id}/      → retrieve a product
    - PATCH  /api/v1/products/{id}/      → partial update
    - PUT    /api/v1/products/{id}/      → full update
    - DELETE /api/v1/products/{id}/      → soft-delete (deactivates, doesn't remove)

    SRS §4.6: Products are never hard-deleted. DELETE deactivates (is_active=False).
    """

    serializer_class = ProductSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name", "aliases__alias", "category__name"]
    ordering_fields = ["name", "current_price", "category__name"]
    ordering = ["category__name", "name"]

    def get_queryset(self):
        """Return active products by default; show all if ?show_inactive=true."""
        show_inactive = self.request.query_params.get("show_inactive", "").lower() == "true"
        qs = (
            Product.all_objects
            .select_related("category", "unit")
            .prefetch_related("aliases")
        )
        if not show_inactive:
            qs = qs.filter(is_active=True)
        return qs

    def perform_destroy(self, instance):
        """Soft-delete only — never hard-delete a product (SRS §4.6)."""
        instance.deactivate()


class CategoryViewSet(viewsets.ModelViewSet):
    """
    CRUD for product categories.

    GET  /api/v1/categories/       → list all active categories
    POST /api/v1/categories/       → create a category
    """

    serializer_class = CategorySerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["name"]
    ordering = ["name"]

    def get_queryset(self):
        show_inactive = self.request.query_params.get("show_inactive", "").lower() == "true"
        qs = Category.all_objects.all()
        if not show_inactive:
            qs = qs.filter(is_active=True)
        return qs

    def perform_destroy(self, instance):
        """Soft-delete categories too."""
        instance.deactivate()
