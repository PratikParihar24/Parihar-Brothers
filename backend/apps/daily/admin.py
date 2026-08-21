from django.contrib import admin

from .models import DailyBalance, DailyExpense, DailySale


@admin.register(DailySale)
class DailySaleAdmin(admin.ModelAdmin):
    list_display = ("date", "customer_name", "amount", "created_by", "is_offline_origin")
    list_filter = ("date", "is_offline_origin")
    search_fields = ("customer_name", "description")
    ordering = ("-date", "-created_at")
    readonly_fields = ("id", "created_at", "updated_at")
    date_hierarchy = "date"


@admin.register(DailyExpense)
class DailyExpenseAdmin(admin.ModelAdmin):
    list_display = ("date", "description", "amount", "created_by", "is_offline_origin")
    list_filter = ("date", "is_offline_origin")
    search_fields = ("description",)
    ordering = ("-date", "-created_at")
    readonly_fields = ("id", "created_at", "updated_at")
    date_hierarchy = "date"


@admin.register(DailyBalance)
class DailyBalanceAdmin(admin.ModelAdmin):
    list_display = ("date", "opening_balance", "total_sales", "total_expenses", "closing_balance")
    ordering = ("-date",)
    readonly_fields = ("updated_at",)
