"""
DRF ViewSets for Cart and CartItem models.
"""

from decimal import Decimal
from django.db import transaction
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response

from apps.billing.models import Bill, BillItem
from apps.billing.serializers import BillSerializer
from apps.products.models import Product
from .models import Cart, CartItem
from .serializers import CartItemCreateUpdateSerializer, CartItemSerializer, CartSerializer


class CartViewSet(viewsets.ModelViewSet):
    """
    CRUD and actions for Cart.

    - POST /api/v1/carts/                   → create cart (optional customer_name)
    - GET  /api/v1/carts/                   → list carts
    - GET  /api/v1/carts/{id}/              → retrieve cart with items
    - POST /api/v1/carts/{id}/void/         → mark cart as voided
    - POST /api/v1/carts/{id}/generate-bill/→ checkout & generate immutable Bill
    """

    queryset = Cart.objects.prefetch_related("items").select_related("created_by")
    serializer_class = CartSerializer

    def perform_create(self, serializer):
        customer_name = self.request.data.get("customer_name")
        if not customer_name or not str(customer_name).strip():
            customer_name = "Unknown Customer"
        serializer.save(customer_name=customer_name, created_by=self.request.user)

    @action(detail=True, methods=["post"], url_path="void")
    def void_cart(self, request, pk=None):
        """Mark a cart as voided."""
        cart = self.get_object()
        if cart.status == Cart.Status.CHECKED_OUT:
            return Response(
                {"detail": "Cannot void a cart that has already been checked out."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        cart.status = Cart.Status.VOIDED
        cart.save(update_fields=["status", "updated_at"])
        return Response(CartSerializer(cart).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=["post"], url_path="generate-bill")
    def generate_bill(self, request, pk=None):
        """
        Generate an immutable Bill from this open Cart.
        - Validates cart has status='open' and has at least one item.
        - Snapshots current product_name, unit_name, quantity, transaction_price as unit_price.
        - Computes total_amount and creates BillItems.
        - Sets Bill.status = 'GENERATED', generated_at = now().
        - Marks Cart.status = 'checked_out'.
        - Returns the full serialized Bill.
        """
        cart = self.get_object()

        if cart.status != Cart.Status.OPEN:
            return Response(
                {"detail": f"Cannot generate bill for cart with status '{cart.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        items = list(cart.items.select_related("product", "product__unit").all())
        if not items:
            return Response(
                {"detail": "Cannot generate bill for an empty cart."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            total_amount = sum(item.line_total for item in items)

            bill = Bill(
                cart=cart,
                customer_name=cart.customer_name or "Unknown Customer",
                total_amount=total_amount,
                status=Bill.Status.DRAFT,
                created_by=request.user,
            )
            bill.save()

            for item in items:
                # Snapshot values decoupled from master data
                unit_name = (
                    item.unit_name_snapshot
                    or (item.product.unit.name if item.product and item.product.unit else "unit")
                )
                product_name = (
                    item.product_name_snapshot
                    or (item.product.name if item.product else "Unknown Product")
                )
                BillItem.objects.create(
                    bill=bill,
                    product_name=product_name,
                    unit_name=unit_name,
                    quantity=item.quantity,
                    unit_price=item.transaction_price,
                    subtotal=item.line_total,
                    created_by=request.user,
                )

            bill.status = Bill.Status.GENERATED
            bill.generated_at = timezone.now()
            bill.save()

            cart.status = Cart.Status.CHECKED_OUT
            cart.save(update_fields=["status", "updated_at"])

        return Response(BillSerializer(bill).data, status=status.HTTP_201_CREATED)


class CartItemViewSet(viewsets.GenericViewSet):
    """
    Endpoints for Cart items:
    - GET    /api/v1/carts/{cart_id}/items/       → list items in cart
    - POST   /api/v1/carts/{cart_id}/items/       → add item (or increment if duplicate)
    - PATCH  /api/v1/carts/{cart_id}/items/{id}/  → update quantity and/or transaction_price (qty 0 deletes)
    - DELETE /api/v1/carts/{cart_id}/items/{id}/  → remove item from cart
    """

    serializer_class = CartItemSerializer

    def get_cart(self):
        cart_id = self.kwargs.get("cart_id") or self.kwargs.get("parent_lookup_cart")
        return get_object_or_404(Cart, id=cart_id)

    def get_queryset(self):
        cart = self.get_cart()
        return cart.items.all().order_by("created_at")

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        serializer = CartItemSerializer(queryset, many=True)
        return Response(serializer.data)

    def create(self, request, *args, **kwargs):
        cart = self.get_cart()
        if cart.status != Cart.Status.OPEN:
            return Response(
                {"detail": f"Cannot add items to cart with status '{cart.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        input_serializer = CartItemCreateUpdateSerializer(data=request.data)
        input_serializer.is_valid(raise_exception=True)
        data = input_serializer.validated_data

        product = data.get("product_id")
        if not product:
            return Response(
                {"product_id": ["This field is required."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        quantity = data.get("quantity", Decimal("1"))
        if quantity <= 0:
            return Response(
                {"quantity": ["Quantity must be a positive number."]},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Duplicate product handling (SRS default: increment existing line item quantity)
        # Note: If duplicate product is added with a price override, you may keep existing price
        # or update price. Default behavior increments quantity.
        existing_item = cart.items.filter(product=product).first()
        if existing_item:
            existing_item.quantity += quantity
            if "transaction_price" in data and data["transaction_price"] is not None:
                existing_item.transaction_price = data["transaction_price"]
            existing_item.save(update_fields=["quantity", "transaction_price", "updated_at"])
            return Response(CartItemSerializer(existing_item).data, status=status.HTTP_200_OK)

        default_price = product.current_price
        transaction_price = data.get("transaction_price")
        if transaction_price is None:
            transaction_price = default_price

        item = CartItem.objects.create(
            cart=cart,
            product=product,
            product_name_snapshot=product.name,
            unit_name_snapshot=product.unit.name if product.unit else "",
            quantity=quantity,
            default_price_at_time=default_price,
            transaction_price=transaction_price,
            created_by=request.user,
        )
        return Response(CartItemSerializer(item).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        cart = self.get_cart()
        if cart.status != Cart.Status.OPEN:
            return Response(
                {"detail": f"Cannot modify items in cart with status '{cart.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        item = get_object_or_404(cart.items, pk=self.kwargs.get("pk"))
        input_serializer = CartItemCreateUpdateSerializer(data=request.data, partial=True)
        input_serializer.is_valid(raise_exception=True)
        data = input_serializer.validated_data

        if "quantity" in data:
            quantity = data["quantity"]
            if quantity == 0:
                # Setting quantity to 0 deletes the item per SRS
                item.delete()
                return Response({"detail": "Item removed from cart."}, status=status.HTTP_200_OK)
            item.quantity = quantity

        if "transaction_price" in data and data["transaction_price"] is not None:
            item.transaction_price = data["transaction_price"]

        item.save(update_fields=["quantity", "transaction_price", "updated_at"])
        return Response(CartItemSerializer(item).data, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        cart = self.get_cart()
        if cart.status != Cart.Status.OPEN:
            return Response(
                {"detail": f"Cannot remove items from cart with status '{cart.status}'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        item = get_object_or_404(cart.items, pk=self.kwargs.get("pk"))
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
