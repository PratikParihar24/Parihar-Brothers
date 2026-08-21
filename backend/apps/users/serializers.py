"""
Serializers for users and PIN-based authentication.
"""

from rest_framework import serializers

from .models import User, validate_pin_format


class PINLoginSerializer(serializers.Serializer):
    pin = serializers.CharField(
        required=True,
        write_only=True,
        help_text="4-digit numeric PIN",
    )

    def validate_pin(self, value):
        from django.core.exceptions import ValidationError as DjangoValidationError

        try:
            validate_pin_format(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(str(exc.message))
        return value


class UserSerializer(serializers.ModelSerializer):
    """Safe user serializer that never exposes PIN or password hashes."""

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "full_name",
            "role",
            "is_active",
            "created_at",
        ]
        read_only_fields = fields


class UserProfileUpdateSerializer(serializers.ModelSerializer):
    """Allows users to update their own full_name and optionally PIN."""

    new_pin = serializers.CharField(
        required=False,
        write_only=True,
        allow_blank=True,
        help_text="Optional new 4-digit numeric PIN",
    )

    class Meta:
        model = User
        fields = ["full_name", "new_pin"]

    def validate_new_pin(self, value):
        if value:
            from django.core.exceptions import ValidationError as DjangoValidationError
            try:
                validate_pin_format(value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(str(exc.message))
        return value

    def update(self, instance, validated_data):
        new_pin = validated_data.pop("new_pin", None)
        if "full_name" in validated_data:
            instance.full_name = validated_data["full_name"]
        if new_pin:
            instance.set_pin(new_pin)
        instance.save()
        return instance
