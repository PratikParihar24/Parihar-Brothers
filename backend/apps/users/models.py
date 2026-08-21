"""
Custom User model for Parihar Brothers.

SRS §3 — User Model requirements:
- V1 has exactly 4 internal users (owner/manager/staff roles, but equal permissions in V1).
- Auth is PIN-based, not password-based, for app users.
- Built on Django's AbstractBaseUser so Django Admin works and role-based
  permissions can be introduced later without a schema rewrite.
- PIN is stored as a bcrypt hash via Django's make_password/check_password.
  The custom PIN auth backend (login flow) is deferred to Phase 2.
"""

import re

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models


def validate_pin_format(pin: str) -> None:
    """Validate that PIN is exactly 4 numeric digits."""
    if not isinstance(pin, str) or not re.fullmatch(r"^\d{4}$", str(pin)):
        raise ValidationError("PIN must be exactly 4 numeric digits.")


class UserManager(BaseUserManager):
    """Custom manager for the PIN-based User model."""

    def create_user(self, username, full_name, pin, role="staff", **extra_fields):
        """
        Create and return a regular app user.
        PIN is hashed before storage — never stored in plain text.
        """
        if not username:
            raise ValueError("Username is required.")
        if not pin:
            raise ValueError("PIN is required.")

        validate_pin_format(pin)

        user = self.model(
            username=self.model.normalize_username(username),
            full_name=full_name,
            role=role,
            **extra_fields,
        )
        user.set_pin(pin)
        # AbstractBaseUser stores a `password` field; we leave it unusable
        # since app login uses PIN. Django Admin users need a proper password.
        user.password = make_password(None)  # unusable password
        user.save(using=self._db)
        return user

    def create_superuser(self, username, full_name, password, **extra_fields):
        """
        Create a Django Admin superuser. Superusers use a regular password
        (not a PIN) so they can log in to /admin/ — PIN auth is for the
        app's 4 internal users only.
        """
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", "owner")

        user = self.model(
            username=self.model.normalize_username(username),
            full_name=full_name,
            **extra_fields,
        )
        user.set_password(password)  # proper Django password for admin
        user.pin_hash = ""           # no PIN for superusers
        user.save(using=self._db)
        return user


class User(AbstractBaseUser, PermissionsMixin):
    """
    Parihar Brothers internal user.

    Inherits from AbstractBaseUser for maximum flexibility.
    PermissionsMixin adds groups/permissions for future role-based access control.

    Authentication strategy:
    - App users (4 internal) → PIN-based (Phase 2 auth backend)
    - Django Admin superusers → standard Django password
    """

    class Role(models.TextChoices):
        OWNER = "owner", "Owner"
        MANAGER = "manager", "Manager"
        STAFF = "staff", "Staff"

    username = models.CharField(max_length=50, unique=True, verbose_name="Username")
    full_name = models.CharField(max_length=150, verbose_name="Full name")
    pin_hash = models.CharField(
        max_length=256,
        blank=True,
        verbose_name="PIN (hashed)",
        help_text="Bcrypt/PBKDF2 hash of the user's numeric PIN. Never store plain text.",
    )
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.STAFF,
        verbose_name="Role",
    )
    is_active = models.BooleanField(default=True, verbose_name="Active")
    is_staff = models.BooleanField(
        default=False,
        verbose_name="Staff status",
        help_text="Designates whether this user can log into Django Admin.",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        verbose_name = "User"
        verbose_name_plural = "Users"
        ordering = ["full_name"]

    def __str__(self):
        return f"{self.full_name} ({self.get_role_display()})"

    # ── PIN helpers ───────────────────────────────────────────────────────────

    def set_pin(self, raw_pin: str) -> None:
        """Hash and store a PIN. Validates 4-digit format and uses Django's make_password."""
        validate_pin_format(raw_pin)
        self.pin_hash = make_password(str(raw_pin))

    def check_pin(self, raw_pin: str) -> bool:
        """Verify a raw PIN against the stored hash."""
        if not self.pin_hash:
            return False
        return check_password(str(raw_pin), self.pin_hash)

