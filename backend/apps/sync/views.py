"""
Views for Sync Engine Push, Pull, and Status API endpoints.

Endpoints:
- POST /api/v1/sync/push/
- GET  /api/v1/sync/pull/
- GET  /api/v1/sync/status/

SRS §9 & Phase 3 Architecture:
- Push is idempotent: client UUID primary keys guarantee re-sending same batch won't duplicate records.
- Conflict resolution: Last-Write-Wins (LWW) using client_timestamp vs server updated_at.
- Bill / BillItem immutability: updates to GENERATED bills are rejected (status='failed', reason='immutable').
- SyncLog records every change attempt (success, skipped due to LWW, or failed).
"""

from decimal import Decimal
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.billing.models import Bill, BillItem
from apps.billing.serializers import BillItemSerializer, BillSerializer
from apps.cart.models import Cart, CartItem
from apps.cart.serializers import CartItemSerializer, CartSerializer
from apps.daily.models import DailyExpense, DailySale
from apps.daily.serializers import DailyExpenseSerializer, DailySaleSerializer
from apps.products.models import Category, Product, Unit
from apps.products.serializers import CategorySerializer, ProductSerializer
from .models import DeviceSyncState, SyncLog
from .serializers import SyncPushBatchSerializer

MODEL_REGISTRY = {
    "product": Product,
    "products": Product,
    "category": Category,
    "categories": Category,
    "cart": Cart,
    "carts": Cart,
    "cartitem": CartItem,
    "cart_item": CartItem,
    "cart_items": CartItem,
    "cartitems": CartItem,
    "bill": Bill,
    "bills": Bill,
    "billitem": BillItem,
    "bill_item": BillItem,
    "bill_items": BillItem,
    "billitems": BillItem,
    "dailysale": DailySale,
    "daily_sale": DailySale,
    "daily_sales": DailySale,
    "dailysales": DailySale,
    "dailyexpense": DailyExpense,
    "daily_expense": DailyExpense,
    "daily_expenses": DailyExpense,
    "dailyexpenses": DailyExpense,
}


def canonical_model_name(raw_name: str) -> str:
    """Normalize model names like 'cart_items' or 'CartItem' to 'CartItem'."""
    cleaned = raw_name.lower().replace("_", "").replace("-", "")
    mapping = {
        "product": "Product",
        "products": "Product",
        "category": "Category",
        "categories": "Category",
        "cart": "Cart",
        "carts": "Cart",
        "cartitem": "CartItem",
        "cartitems": "CartItem",
        "bill": "Bill",
        "bills": "Bill",
        "billitem": "BillItem",
        "billitems": "BillItem",
        "dailysale": "DailySale",
        "dailysales": "DailySale",
        "dailyexpense": "DailyExpense",
        "dailyexpenses": "DailyExpense",
    }
    return mapping.get(cleaned, raw_name)


class SyncPushView(APIView):
    """
    POST /api/v1/sync/push/

    Accepts a batch of changes from an offline client device:
    {
      "changes": [
        {
          "model_name": "DailySale",
          "record_id": "c1f72782-...",
          "action": "create",
          "payload": { "date": "2026-08-21", "amount": "150.00", "customer_name": "Raju" },
          "device_id": "dev-123",
          "client_timestamp": "2026-08-21T10:00:00Z"
        }
      ]
    }

    Processes each item independently inside its own database transaction.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        serializer = SyncPushBatchSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        changes = serializer.validated_data["changes"]
        results = []
        now = timezone.now()

        for item in changes:
            raw_model_name = item["model_name"]
            record_id = item["record_id"]
            action = item["action"]
            payload = item["payload"]
            device_id = item["device_id"]
            client_ts = item["client_timestamp"]
            model_name = canonical_model_name(raw_model_name)

            model_cls = MODEL_REGISTRY.get(raw_model_name.lower().replace("-", "").replace("_", ""))
            if not model_cls:
                SyncLog.objects.create(
                    device_id=device_id,
                    model_name=model_name,
                    record_id=record_id,
                    action=action,
                    payload=payload,
                    synced_at=now,
                    status=SyncLog.SyncStatus.FAILED,
                    error_detail=f"Unknown model_name '{raw_model_name}'",
                )
                results.append(
                    {
                        "record_id": record_id,
                        "status": "failed",
                        "reason": f"Unknown model_name '{raw_model_name}'",
                    }
                )
                continue

            # Process single record atomically
            try:
                with transaction.atomic():
                    res = self._process_single_change(
                        request=request,
                        model_cls=model_cls,
                        model_name=model_name,
                        record_id=record_id,
                        action=action,
                        payload=payload,
                        device_id=device_id,
                        client_ts=client_ts,
                        now=now,
                    )
                    results.append(res)
            except Exception as exc:
                SyncLog.objects.create(
                    device_id=device_id,
                    model_name=model_name,
                    record_id=record_id,
                    action=action,
                    payload=payload,
                    synced_at=now,
                    status=SyncLog.SyncStatus.FAILED,
                    error_detail=str(exc),
                )
                results.append(
                    {
                        "record_id": record_id,
                        "status": "failed",
                        "reason": str(exc),
                    }
                )

        return Response({"results": results}, status=status.HTTP_200_OK)

    def _process_single_change(
        self,
        request,
        model_cls,
        model_name: str,
        record_id: str,
        action: str,
        payload: dict,
        device_id: str,
        client_ts,
        now,
    ) -> dict:
        # Check if record already exists on the server
        existing = None
        manager = getattr(model_cls, "all_objects", model_cls.objects)
        try:
            existing = manager.get(pk=record_id)
        except (model_cls.DoesNotExist, ValueError, DjangoValidationError):
            existing = None

        # Immutability Check: Bill / BillItem with status=GENERATED cannot be updated
        if existing:
            if isinstance(existing, Bill) and existing.status == Bill.Status.GENERATED and action == "update":
                SyncLog.objects.create(
                    device_id=device_id,
                    model_name=model_name,
                    record_id=record_id,
                    action=action,
                    payload=payload,
                    synced_at=now,
                    status=SyncLog.SyncStatus.FAILED,
                    error_detail="Cannot update a GENERATED bill. Immutable record (SRS §7).",
                )
                return {
                    "record_id": record_id,
                    "status": "failed",
                    "reason": "immutable",
                }

            if isinstance(existing, BillItem) and existing.bill.status == Bill.Status.GENERATED and action == "update":
                SyncLog.objects.create(
                    device_id=device_id,
                    model_name=model_name,
                    record_id=record_id,
                    action=action,
                    payload=payload,
                    synced_at=now,
                    status=SyncLog.SyncStatus.FAILED,
                    error_detail="Cannot update items on a GENERATED bill. Immutable record (SRS §7).",
                )
                return {
                    "record_id": record_id,
                    "status": "failed",
                    "reason": "immutable",
                }

        # Last-Write-Wins (LWW) evaluation for updates or re-submitted creates
        if existing and hasattr(existing, "updated_at"):
            server_updated_at = existing.updated_at
            # If client_timestamp is older or equal to server_updated_at, server wins
            if client_ts <= server_updated_at:
                SyncLog.objects.create(
                    device_id=device_id,
                    model_name=model_name,
                    record_id=record_id,
                    action=action,
                    payload=payload,
                    synced_at=now,
                    status=SyncLog.SyncStatus.SKIPPED,
                    error_detail=f"LWW no-op: incoming client timestamp ({client_ts}) is older or equal to server updated_at ({server_updated_at}). Server wins.",
                )
                return {
                    "record_id": record_id,
                    "status": "skipped",
                    "reason": "Server version is newer or equal (LWW).",
                }

        # Apply CREATE or UPDATE
        if not existing:
            instance = self._create_instance(
                model_cls=model_cls,
                record_id=record_id,
                payload=payload,
                user=request.user,
                device_id=device_id,
                now=now,
            )
            SyncLog.objects.create(
                device_id=device_id,
                model_name=model_name,
                record_id=record_id,
                action=action,
                payload=payload,
                synced_at=now,
                status=SyncLog.SyncStatus.SUCCESS,
            )
            return {"record_id": record_id, "status": "success"}

        else:
            self._update_instance(
                instance=existing,
                payload=payload,
                user=request.user,
                device_id=device_id,
                now=now,
            )
            SyncLog.objects.create(
                device_id=device_id,
                model_name=model_name,
                record_id=record_id,
                action=action,
                payload=payload,
                synced_at=now,
                status=SyncLog.SyncStatus.SUCCESS,
            )
            return {"record_id": record_id, "status": "success"}

    def _create_instance(self, model_cls, record_id: str, payload: dict, user, device_id: str, now):
        """Create a new model instance from client payload using client UUID."""
        data = dict(payload)
        data["id"] = record_id

        # Foreign Key mapping helpers
        if model_cls is Product:
            if "category_id" in data:
                data["category"] = Category.all_objects.get(pk=data.pop("category_id"))
            elif "category" in data and isinstance(data["category"], (int, str)):
                data["category"] = Category.all_objects.get(pk=data.pop("category"))

            if "unit_id" in data:
                data["unit"] = Unit.objects.get(pk=data.pop("unit_id"))
            elif "unit" in data and isinstance(data["unit"], (int, str)):
                data["unit"] = Unit.objects.get(pk=data.pop("unit"))

        elif model_cls is CartItem:
            if "cart_id" in data:
                data["cart"] = Cart.objects.get(pk=data.pop("cart_id"))
            elif "cart" in data and isinstance(data["cart"], (int, str)):
                data["cart"] = Cart.objects.get(pk=data.pop("cart"))

            if "product_id" in data:
                data["product"] = Product.all_objects.get(pk=data.pop("product_id"))
            elif "product" in data and isinstance(data["product"], (int, str)):
                data["product"] = Product.all_objects.get(pk=data.pop("product"))

        elif model_cls is Bill:
            if "cart_id" in data:
                data["cart"] = Cart.objects.get(pk=data.pop("cart_id"))
            elif "cart" in data and isinstance(data["cart"], (int, str)):
                data["cart"] = Cart.objects.get(pk=data.pop("cart"))

        elif model_cls is BillItem:
            if "bill_id" in data:
                data["bill"] = Bill.objects.get(pk=data.pop("bill_id"))
            elif "bill" in data and isinstance(data["bill"], (int, str)):
                data["bill"] = Bill.objects.get(pk=data.pop("bill"))

        # Clean read-only / metadata fields from payload before creation
        for field in ["created_at", "updated_at", "created_by", "updated_by", "created_by_name", "category_name", "unit_name", "subtotal", "line_total", "aliases", "items", "total_amount_display"]:
            data.pop(field, None)

        instance = model_cls(**data)
        if hasattr(instance, "created_by_id"):
            instance.created_by = user
        if hasattr(instance, "device_id"):
            instance.device_id = device_id
        if hasattr(instance, "synced_at"):
            instance.synced_at = now

        instance.save()
        return instance

    def _update_instance(self, instance, payload: dict, user, device_id: str, now):
        """Apply updates from client payload to existing model instance."""
        data = dict(payload)
        data.pop("id", None)

        # Remove audit/read-only metadata from payload
        for field in ["created_at", "updated_at", "created_by", "updated_by", "created_by_name", "category_name", "unit_name", "subtotal", "line_total", "aliases", "items"]:
            data.pop(field, None)

        # Handle specific model relationships
        if isinstance(instance, Product):
            if "category_id" in data:
                instance.category = Category.all_objects.get(pk=data.pop("category_id"))
            if "unit_id" in data:
                instance.unit = Unit.objects.get(pk=data.pop("unit_id"))

        for key, val in data.items():
            if hasattr(instance, key):
                setattr(instance, key, val)

        if hasattr(instance, "updated_by_id"):
            instance.updated_by = user
        if hasattr(instance, "device_id"):
            instance.device_id = device_id
        if hasattr(instance, "synced_at"):
            instance.synced_at = now

        instance.save()
        return instance


class SyncPullView(APIView):
    """
    GET /api/v1/sync/pull/?device_id=X&since=2026-08-21T10:00:00Z

    Returns all syncable records updated after `since`.
    Updates DeviceSyncState.last_pull_at to server_time upon successful pull.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        device_id = request.query_params.get("device_id")
        if not device_id:
            return Response(
                {"device_id": ["This query parameter is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        server_time = timezone.now()
        since_param = request.query_params.get("since")
        since = None

        if since_param:
            since = parse_datetime(since_param)
            if since is None:
                return Response(
                    {"since": ["Invalid ISO datetime format."]},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            # Fallback to DeviceSyncState last_pull_at
            device_state = DeviceSyncState.objects.filter(device_id=device_id).first()
            if device_state and device_state.last_pull_at:
                since = device_state.last_pull_at

        # Helper to filter querysets by updated_at > since
        def filter_since(qs):
            if since:
                return qs.filter(updated_at__gt=since)
            return qs

        # Collect syncable changes
        products_qs = filter_since(
            Product.all_objects.select_related("category", "unit").prefetch_related("aliases").order_by("updated_at")
        )
        categories_qs = filter_since(Category.all_objects.order_by("updated_at"))
        carts_qs = filter_since(
            Cart.objects.select_related("created_by").prefetch_related("items").order_by("updated_at")
        )
        cart_items_qs = filter_since(
            CartItem.objects.select_related("product", "product__unit", "cart").order_by("updated_at")
        )
        bills_qs = filter_since(
            Bill.objects.select_related("cart", "created_by").prefetch_related("items").order_by("updated_at")
        )
        bill_items_qs = filter_since(
            BillItem.objects.select_related("bill").order_by("updated_at")
        )
        daily_sales_qs = filter_since(
            DailySale.objects.select_related("created_by").order_by("updated_at")
        )
        daily_expenses_qs = filter_since(
            DailyExpense.objects.select_related("created_by").order_by("updated_at")
        )

        response_data = {
            "server_time": server_time.isoformat(),
            "changes": {
                "products": ProductSerializer(products_qs[:500], many=True).data,
                "categories": CategorySerializer(categories_qs[:500], many=True).data,
                "carts": CartSerializer(carts_qs[:500], many=True).data,
                "cart_items": CartItemSerializer(cart_items_qs[:500], many=True).data,
                "bills": BillSerializer(bills_qs[:500], many=True).data,
                "bill_items": BillItemSerializer(bill_items_qs[:500], many=True).data,
                "daily_sales": DailySaleSerializer(daily_sales_qs[:500], many=True).data,
                "daily_expenses": DailyExpenseSerializer(daily_expenses_qs[:500], many=True).data,
            },
        }

        # Update DeviceSyncState with server_time
        DeviceSyncState.objects.update_or_create(
            device_id=device_id,
            defaults={
                "user": request.user,
                "last_pull_at": server_time,
            },
        )

        return Response(response_data, status=status.HTTP_200_OK)


class SyncStatusView(APIView):
    """
    GET /api/v1/sync/status/?device_id=X

    Lightweight status check for frontend sync indicators.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, *args, **kwargs):
        device_id = request.query_params.get("device_id")
        if not device_id:
            return Response(
                {"device_id": ["This query parameter is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        server_time = timezone.now()
        device_state = DeviceSyncState.objects.filter(device_id=device_id).first()
        last_pull_at = device_state.last_pull_at.isoformat() if device_state and device_state.last_pull_at else None

        return Response(
            {
                "device_id": device_id,
                "last_pull_at": last_pull_at,
                "server_time": server_time.isoformat(),
            },
            status=status.HTTP_200_OK,
        )
