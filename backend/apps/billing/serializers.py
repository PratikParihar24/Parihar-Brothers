"""
Serializers for Bill and BillItem models.
"""

from rest_framework import serializers

from .models import Bill, BillItem


class BillItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = BillItem
        fields = [
            "id",
            "product_name",
            "unit_name",
            "quantity",
            "unit_price",
            "subtotal",
            "created_at",
        ]
        read_only_fields = fields


class BillSerializer(serializers.ModelSerializer):
    items = BillItemSerializer(many=True, read_only=True)
    created_by_name = serializers.CharField(
        source="created_by.full_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Bill
        fields = [
            "id",
            "cart",
            "customer_name",
            "total_amount",
            "status",
            "generated_at",
            "created_by",
            "created_by_name",
            "items",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
