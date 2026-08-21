"""
DRF ViewSets for Daily Business.

Phase 1: full CRUD for DailySale and DailyExpense.
Supports filtering by date (e.g., ?date=2024-08-15).
AllowAny permission — auth is Phase 2.
"""

from rest_framework import filters, viewsets
from rest_framework.response import Response

from .models import DailyExpense, DailySale
from .serializers import DailyExpenseSerializer, DailySaleSerializer


class DailySaleViewSet(viewsets.ModelViewSet):
    """
    CRUD for individual daily sale entries.

    Filter by date: GET /api/v1/daily-sales/?date=2024-08-15
    Search by customer name: GET /api/v1/daily-sales/?search=sharma
    """

    serializer_class = DailySaleSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["customer_name", "description"]
    ordering_fields = ["date", "amount", "created_at"]
    ordering = ["-date", "-created_at"]

    def get_queryset(self):
        qs = DailySale.objects.select_related("created_by")
        date_filter = self.request.query_params.get("date")
        if date_filter:
            qs = qs.filter(date=date_filter)
        return qs


class DailyExpenseViewSet(viewsets.ModelViewSet):
    """
    CRUD for individual daily expense entries.

    Filter by date: GET /api/v1/daily-expenses/?date=2024-08-15
    """

    serializer_class = DailyExpenseSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["description"]
    ordering_fields = ["date", "amount", "created_at"]
    ordering = ["-date", "-created_at"]

    def get_queryset(self):
        qs = DailyExpense.objects.select_related("created_by")
        date_filter = self.request.query_params.get("date")
        if date_filter:
            qs = qs.filter(date=date_filter)
        return qs
