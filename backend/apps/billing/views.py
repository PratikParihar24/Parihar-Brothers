"""
DRF ViewSets for Billing app.
"""

from rest_framework import filters, mixins, viewsets

from .models import Bill
from .serializers import BillSerializer


class BillViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    Read-only endpoints for generated Bills:
    - GET /api/v1/bills/      → list all bills
    - GET /api/v1/bills/{id}/  → retrieve a single bill with line items
    """

    queryset = (
        Bill.objects.prefetch_related("items")
        .select_related("cart", "created_by")
        .order_by("-created_at")
    )
    serializer_class = BillSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["customer_name", "id"]
    ordering_fields = ["created_at", "total_amount", "generated_at"]
    ordering = ["-created_at"]
