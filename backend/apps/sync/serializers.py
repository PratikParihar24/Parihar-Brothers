"""
Serializers for Sync Engine Push & Pull endpoints.
"""

from rest_framework import serializers

from .models import DeviceSyncState, SyncLog


class SyncPushItemSerializer(serializers.Serializer):
    """
    A single change item inside a push batch.
    """

    model_name = serializers.CharField(
        required=True,
        help_text="Name of the model (e.g., 'Product', 'Category', 'Cart', 'CartItem', 'Bill', 'BillItem', 'DailySale', 'DailyExpense').",
    )
    record_id = serializers.CharField(
        required=True,
        help_text="Client-generated UUID or ID of the record.",
    )
    action = serializers.ChoiceField(
        choices=["create", "update"],
        required=True,
    )
    payload = serializers.DictField(
        required=True,
        help_text="Dictionary of field data for the record.",
    )
    device_id = serializers.CharField(
        required=True,
        help_text="Client device identifier.",
    )
    client_timestamp = serializers.DateTimeField(
        required=True,
        help_text="ISO timestamp when change was made on client.",
    )


class SyncPushBatchSerializer(serializers.Serializer):
    """
    Batch payload containing multiple change items.
    """

    changes = serializers.ListField(
        child=SyncPushItemSerializer(),
        required=True,
        allow_empty=True,
    )


class DeviceSyncStateSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeviceSyncState
        fields = [
            "device_id",
            "last_pull_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
