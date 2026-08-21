"""
Serializers for Cart and CartItem models.
"""

from decimal import Decimal
from rest_framework import serializers

from apps.products.models import Product
from .models import Cart, CartItem


class CartItemSerializer(serializers.ModelSerializer):
    """
    Serializer for CartItem.
    Snapshot fields default_price_at_time, product_name_snapshot, unit_name_snapshot are read-only.
    subtotal is computed dynamically.
    """

    subtotal = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        read_only=True,
        source="line_total",
    )
    product_id = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.filter(is_active=True),
        source="product",
        write_only=True,
    )

    class Meta:
        model = CartItem
        fields = [
            "id",
            "cart",
            "product",
            "product_id",
            "product_name_snapshot",
            "unit_name_snapshot",
            "quantity",
            "default_price_at_time",
            "transaction_price",
            "subtotal",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "cart",
            "product",
            "product_name_snapshot",
            "unit_name_snapshot",
            "default_price_at_time",
            "subtotal",
            "created_at",
            "updated_at",
        ]

    def validate_quantity(self, value):
        if value < 0:
            raise serializers.ValidationError("Quantity cannot be negative.")
        return value

    def validate_transaction_price(self, value):
        if value is not None and value < Decimal("0.00"):
            raise serializers.ValidationError("Transaction price cannot be negative.")
        return value


class CartItemCreateUpdateSerializer(serializers.Serializer):
    """
    Input serializer for adding or patching items in a cart.
    """

    product_id = serializers.PrimaryKeyRelatedField(
        queryset=Product.objects.filter(is_active=True),
        required=False,
    )
    quantity = serializers.DecimalField(
        max_digits=10,
        decimal_places=3,
        required=False,
    )
    transaction_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        allow_null=True,
    )

    def validate_quantity(self, value):
        if value is not None and value < 0:
            raise serializers.ValidationError("Quantity cannot be negative.")
        return value

    def validate_transaction_price(self, value):
        if value is not None and value < Decimal("0.00"):
            raise serializers.ValidationError("Transaction price cannot be negative.")
        return value


class CartSerializer(serializers.ModelSerializer):
    """
    Serializer for Cart including nested items and calculated total.
    """

    items = CartItemSerializer(many=True, read_only=True)
    total_amount = serializers.SerializerMethodField()
    created_by_name = serializers.CharField(
        source="created_by.full_name",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Cart
        fields = [
            "id",
            "customer_name",
            "status",
            "items",
            "total_amount",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "items",
            "total_amount",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]

    def get_total_amount(self, obj):
        return sum((item.line_total for item in obj.items.all()), Decimal("0.00"))
