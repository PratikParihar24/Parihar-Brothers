"""DRF serializers for DailySale and DailyExpense."""

from rest_framework import serializers

from .models import DailyBalance, DailyExpense, DailySale


class DailySaleSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(
        source="created_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = DailySale
        fields = [
            "id",
            "date",
            "amount",
            "customer_name",
            "description",
            "is_offline_origin",
            "device_id",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "created_by_name"]


class DailyExpenseSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(
        source="created_by.full_name", read_only=True, default=None
    )

    class Meta:
        model = DailyExpense
        fields = [
            "id",
            "date",
            "amount",
            "description",
            "is_offline_origin",
            "device_id",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "created_by_name"]


class DailyBalanceSerializer(serializers.ModelSerializer):
    class Meta:
        model = DailyBalance
        fields = [
            "id",
            "date",
            "opening_balance",
            "total_sales",
            "total_expenses",
            "closing_balance",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]
