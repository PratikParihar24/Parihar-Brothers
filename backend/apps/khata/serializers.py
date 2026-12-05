from rest_framework import serializers
from .models import KhataCustomer, KhataEntry


class KhataEntrySerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)

    class Meta:
        model = KhataEntry
        fields = [
            "id",
            "customer",
            "date",
            "bill_amount",
            "paid_amount",
            "notes",
            "photo_urls",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]


class KhataCustomerSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)
    total_due = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = KhataCustomer
        fields = [
            "id",
            "name",
            "phone",
            "notes",
            "is_active",
            "total_due",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]
