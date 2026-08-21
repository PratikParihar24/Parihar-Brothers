from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User, validate_pin_format


class UserChangeForm(forms.ModelForm):
    pin = forms.CharField(
        max_length=4,
        min_length=4,
        required=False,
        help_text="Enter a 4-digit numeric PIN to update the user's PIN.",
        widget=forms.PasswordInput(render_value=False),
    )

    class Meta:
        model = User
        fields = "__all__"

    def clean_pin(self):
        pin = self.cleaned_data.get("pin")
        if pin:
            validate_pin_format(pin)
        return pin

    def save(self, commit=True):
        user = super().save(commit=False)
        pin = self.cleaned_data.get("pin")
        if pin:
            user.set_pin(pin)
        if commit:
            user.save()
            self.save_m2m()
        return user


class UserCreationForm(forms.ModelForm):
    pin = forms.CharField(
        max_length=4,
        min_length=4,
        required=False,
        help_text="Enter a 4-digit numeric PIN for app login.",
        widget=forms.PasswordInput,
    )
    password = forms.CharField(
        required=False,
        help_text="Optional password for Django Admin login.",
        widget=forms.PasswordInput,
    )

    class Meta:
        model = User
        fields = ("username", "full_name", "role", "pin", "password")

    def clean_pin(self):
        pin = self.cleaned_data.get("pin")
        if pin:
            validate_pin_format(pin)
        return pin

    def save(self, commit=True):
        user = super().save(commit=False)
        pin = self.cleaned_data.get("pin")
        password = self.cleaned_data.get("password")
        if pin:
            user.set_pin(pin)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        if commit:
            user.save()
            self.save_m2m()
        return user


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    list_display = ("username", "full_name", "role", "is_active", "is_staff")
    list_filter = ("role", "is_active", "is_staff")
    search_fields = ("username", "full_name")
    ordering = ("full_name",)

    fieldsets = (
        (None, {"fields": ("username", "password")}),
        ("Personal info", {"fields": ("full_name", "role", "pin")}),
        (
            "Permissions",
            {
                "fields": (
                    "is_active",
                    "is_staff",
                    "is_superuser",
                    "groups",
                    "user_permissions",
                )
            },
        ),
        ("Important dates", {"fields": ("last_login",)}),
    )
    add_fieldsets = (
        (
            None,
            {
                "classes": ("wide",),
                "fields": ("username", "full_name", "role", "pin", "password"),
            },
        ),
    )

