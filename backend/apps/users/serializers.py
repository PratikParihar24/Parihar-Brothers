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
