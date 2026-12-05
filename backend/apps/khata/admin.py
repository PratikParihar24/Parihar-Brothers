from django.contrib import admin
from .models import KhataCustomer, KhataEntry


@admin.register(KhataCustomer)
class KhataCustomerAdmin(admin.ModelAdmin):
    list_display = ("name", "phone", "is_active", "created_at")
    search_fields = ("name", "phone")


@admin.register(KhataEntry)
class KhataEntryAdmin(admin.ModelAdmin):
    list_display = ("customer", "date", "bill_amount", "paid_amount", "created_at")
    list_filter = ("date", "customer")
    search_fields = ("customer__name", "notes")
