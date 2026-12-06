"""
DRF serializers for the Products app.

Phase 1: read/write serializers for Product and Category.
ProductSerializer includes nested aliases and category/unit names.
"""

from rest_framework import serializers

from .models import Category, Product, ProductAlias, Unit


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ["id", "name", "slug", "is_active"]
        read_only_fields = ["id", "slug"]


class UnitSerializer(serializers.ModelSerializer):
    class Meta:
        model = Unit
        fields = ["id", "name"]


class ProductAliasSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductAlias
        fields = ["id", "alias"]


class ProductSerializer(serializers.ModelSerializer):
    """
    Full product serializer — includes nested category name, unit name, and aliases list.

    Write operations accept category/unit as PKs (via category_id/unit_id).
    """

    category_name = serializers.CharField(source="category.name", read_only=True)
    unit_name = serializers.CharField(source="unit.name", read_only=True)
    aliases = ProductAliasSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "name",
            "category",
            "category_name",
            "unit",
            "unit_name",
            "current_price",
            "image",
            "image_url",
            "is_active",
            "aliases",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at", "category_name", "unit_name", "aliases"]
