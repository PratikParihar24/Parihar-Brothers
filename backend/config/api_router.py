"""
Central DRF API router for /api/v1/.

All ViewSets are registered here. Add new app routers in this file
as new endpoints are built in future phases.
"""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.billing.views import BillViewSet
from apps.cart.views import CartItemViewSet, CartViewSet
from apps.core.views import AppVersionView, HealthCheckView
from apps.daily.views import DailyExpenseViewSet, DailySaleViewSet
from apps.khata.views import KhataCustomerViewSet, KhataEntryViewSet
from apps.products.views import CategoryViewSet, ProductViewSet
from apps.sync.views import SyncPullView, SyncPushView, SyncStatusView
from apps.users.views import LogoutView, PINLoginView, MeProfileView

router = DefaultRouter()

# ── Phase 1 endpoints ─────────────────────────────────────────────────────────
router.register(r"products", ProductViewSet, basename="product")
router.register(r"categories", CategoryViewSet, basename="category")
router.register(r"daily-sales", DailySaleViewSet, basename="daily-sale")
router.register(r"daily-expenses", DailyExpenseViewSet, basename="daily-expense")

# ── Phase 2 (Cart, Billing) endpoints ─────────────────────────────────────────
router.register(r"carts", CartViewSet, basename="cart")
router.register(r"bills", BillViewSet, basename="bill")

# ── Customer Khata (Due Ledger) endpoints ─────────────────────────────────────
router.register(r"khata-customers", KhataCustomerViewSet, basename="khata-customer")
router.register(r"khata-entries", KhataEntryViewSet, basename="khata-entry")

urlpatterns = [
    # Lightweight Health Check & App Version
    path("health/", HealthCheckView.as_view(), name="health-check"),
    path("app-version/", AppVersionView.as_view(), name="app-version"),
    # Custom PIN authentication & Profile
    path("auth/login/", PINLoginView.as_view(), name="pin-login"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/me/", MeProfileView.as_view(), name="auth-me"),
    # Sync Engine (Phase 3)
    path("sync/push/", SyncPushView.as_view(), name="sync-push"),
    path("sync/pull/", SyncPullView.as_view(), name="sync-pull"),
    path("sync/status/", SyncStatusView.as_view(), name="sync-status"),
    # Nested Cart Items routes
    path(
        "carts/<uuid:cart_id>/items/",
        CartItemViewSet.as_view({"get": "list", "post": "create"}),
        name="cart-items-list",
    ),
    path(
        "carts/<uuid:cart_id>/items/<uuid:pk>/",
        CartItemViewSet.as_view({"patch": "partial_update", "delete": "destroy"}),
        name="cart-items-detail",
    ),
    path("", include(router.urls)),
    # DRF browsable API auth (login/logout in browser)
    path("auth/", include("rest_framework.urls", namespace="rest_framework")),
]
