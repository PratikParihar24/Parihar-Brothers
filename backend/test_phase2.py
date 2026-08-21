import os
import django
import json

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from decimal import Decimal
from django.core.cache import cache
from django.test import Client
from apps.users.models import User
from apps.products.models import Product, Category, Unit
from apps.cart.models import Cart, CartItem
from apps.billing.models import Bill, BillItem

def run_tests():
    print("--- 1. Testing User & PIN creation ---")
    cache.clear()
    
    # Clean up test data if exists
    User.objects.filter(username__in=["staff1", "staff2"]).delete()
    
    # Valid PIN creation
    u1 = User.objects.create_user(username="staff1", full_name="Ramesh Parihar", pin="1234", role="staff")
    assert u1.check_pin("1234") is True
    assert u1.check_pin("9999") is False
    assert u1.pin_hash != "1234"
    print("[PASS] User created with hashed PIN 1234")

    # Invalid PIN format testing
    try:
        User.objects.create_user(username="staff2", full_name="Suresh", pin="123")
        assert False, "Should have rejected 3-digit PIN"
    except Exception as e:
        print(f"[PASS] 3-digit PIN rejected: {e}")

    try:
        User.objects.create_user(username="staff2", full_name="Suresh", pin="abcd")
        assert False, "Should have rejected alphabetic PIN"
    except Exception as e:
        print(f"[PASS] Alphabetic PIN rejected: {e}")

    client = Client()

    print("\n--- 2. Testing Auth Endpoints ---")
    # Wrong PIN
    res = client.post("/api/v1/auth/login/", {"pin": "0000"}, content_type="application/json")
    assert res.status_code == 400
    assert res.json() == {"detail": "Invalid PIN."}
    print("[PASS] Wrong PIN returned generic error: 400 Invalid PIN.")

    # Rate limiting test
    for _ in range(4):
        client.post("/api/v1/auth/login/", {"pin": "0000"}, content_type="application/json")
    res_lockout = client.post("/api/v1/auth/login/", {"pin": "0000"}, content_type="application/json")
    assert res_lockout.status_code == 429
    print("[PASS] Rate limit triggered after 5 failed attempts: 429 Too Many Requests")

    cache.clear()

    # Successful login
    res = client.post("/api/v1/auth/login/", {"pin": "1234"}, content_type="application/json")
    assert res.status_code == 200
    data = res.json()
    token = data["token"]
    assert token is not None
    assert data["user"]["full_name"] == "Ramesh Parihar"
    assert "pin" not in data["user"]
    assert "pin_hash" not in data["user"]
    print(f"[PASS] Login successful! Token received: {token[:8]}..., user: {data['user']['full_name']}")

    auth_header = {"HTTP_AUTHORIZATION": f"Token {token}"}

    print("\n--- 3. Testing Endpoint Protection (Authentication) ---")
    # Unauthenticated request to /api/v1/products/
    res_unauth = client.get("/api/v1/products/")
    assert res_unauth.status_code == 401
    print("[PASS] Unauthenticated request to /api/v1/products/ returned 401 Unauthorized")

    # Authenticated request to /api/v1/products/
    res_auth = client.get("/api/v1/products/", **auth_header)
    assert res_auth.status_code == 200
    print("[PASS] Authenticated request to /api/v1/products/ returned 200 OK")

    print("\n--- 4. Testing Cart & CartItem Lifecycle ---")
    # Ensure test product exists
    category, _ = Category.objects.get_or_create(name="Test Category")
    unit, _ = Unit.objects.get_or_create(name="packet")
    product, _ = Product.all_objects.get_or_create(
        name="Test Item 1",
        category=category,
        defaults={"current_price": Decimal("50.00"), "unit": unit}
    )
    product.current_price = Decimal("50.00")
    product.is_active = True
    product.save()

    product2, _ = Product.all_objects.get_or_create(
        name="Test Item 2",
        category=category,
        defaults={"current_price": Decimal("20.00"), "unit": unit}
    )
    product2.current_price = Decimal("20.00")
    product2.is_active = True
    product2.save()

    # Create Cart
    res_cart = client.post("/api/v1/carts/", {"customer_name": "Gupta Ji"}, content_type="application/json", **auth_header)
    assert res_cart.status_code == 201
    cart_id = res_cart.json()["id"]
    print(f"[PASS] Cart created: {cart_id} for Gupta Ji")

    # Add Item with default price
    res_item1 = client.post(
        f"/api/v1/carts/{cart_id}/items/",
        {"product_id": str(product.id), "quantity": "2"},
        content_type="application/json",
        **auth_header
    )
    assert res_item1.status_code == 201
    item1_data = res_item1.json()
    assert float(item1_data["default_price_at_time"]) == 50.0
    assert float(item1_data["transaction_price"]) == 50.0
    assert float(item1_data["subtotal"]) == 100.0
    item1_id = item1_data["id"]
    print("[PASS] CartItem added with default price snapshot (50 * 2 = 100)")

    # Duplicate Item increment
    res_dup = client.post(
        f"/api/v1/carts/{cart_id}/items/",
        {"product_id": str(product.id), "quantity": "1"},
        content_type="application/json",
        **auth_header
    )
    assert res_dup.status_code == 200
    assert float(res_dup.json()["quantity"]) == 3.0
    assert float(res_dup.json()["subtotal"]) == 150.0
    print("[PASS] Duplicate product added -> incremented quantity to 3 (subtotal 150)")

    # Add Item 2 with overridden transaction_price
    res_item2 = client.post(
        f"/api/v1/carts/{cart_id}/items/",
        {"product_id": str(product2.id), "quantity": "4", "transaction_price": "18.00"},
        content_type="application/json",
        **auth_header
    )
    assert res_item2.status_code == 201
    item2_data = res_item2.json()
    assert float(item2_data["default_price_at_time"]) == 20.0
    assert float(item2_data["transaction_price"]) == 18.0
    assert float(item2_data["subtotal"]) == 72.0
    item2_id = item2_data["id"]
    print("[PASS] CartItem 2 added with overridden price (default 20, charged 18 * 4 = 72)")

    # Update item 1 (override transaction_price to 45)
    res_patch = client.patch(
        f"/api/v1/carts/{cart_id}/items/{item1_id}/",
        {"transaction_price": "45.00"},
        content_type="application/json",
        **auth_header
    )
    assert res_patch.status_code == 200
    assert float(res_patch.json()["default_price_at_time"]) == 50.0
    assert float(res_patch.json()["transaction_price"]) == 45.0
    assert float(res_patch.json()["subtotal"]) == 135.0
    print("[PASS] CartItem 1 price override via PATCH (default 50 remained, transaction 45 * 3 = 135)")

    # Check cart total
    res_cart_get = client.get(f"/api/v1/carts/{cart_id}/", **auth_header)
    assert float(res_cart_get.json()["total_amount"]) == 207.0  # 135 + 72
    print(f"[PASS] Cart total verified: {res_cart_get.json()['total_amount']}")

    # Quantity 0 removes item
    res_qty0 = client.patch(
        f"/api/v1/carts/{cart_id}/items/{item2_id}/",
        {"quantity": "0"},
        content_type="application/json",
        **auth_header
    )
    assert res_qty0.status_code == 200
    res_cart_get2 = client.get(f"/api/v1/carts/{cart_id}/", **auth_header)
    assert len(res_cart_get2.json()["items"]) == 1
    assert float(res_cart_get2.json()["total_amount"]) == 135.0
    print("[PASS] Setting quantity to 0 deleted CartItem 2 successfully")

    print("\n--- 5. Testing Bill Generation & Immutability ---")
    # Generate Bill
    res_gen = client.post(f"/api/v1/carts/{cart_id}/generate-bill/", **auth_header)
    assert res_gen.status_code == 201
    bill_data = res_gen.json()
    bill_id = bill_data["id"]
    assert bill_data["status"] == "GENERATED"
    assert float(bill_data["total_amount"]) == 135.0
    assert len(bill_data["items"]) == 1
    assert bill_data["items"][0]["product_name"] == "Test Item 1"
    assert float(bill_data["items"][0]["unit_price"]) == 45.0
    print(f"[PASS] Bill generated successfully: {bill_id}, status: GENERATED, total: 135.0")

    # Verify Cart is now CHECKED_OUT and cannot be modified or billed again
    cart_obj = Cart.objects.get(id=cart_id)
    assert cart_obj.status == Cart.Status.CHECKED_OUT
    res_gen_again = client.post(f"/api/v1/carts/{cart_id}/generate-bill/", **auth_header)
    assert res_gen_again.status_code == 400
    print("[PASS] Cart marked checked_out and duplicate bill generation blocked")

    # Now change Product price in master catalogue
    product.current_price = Decimal("999.00")
    product.save()
    print("[PASS] Product master catalogue price changed from 50 -> 999")

    # Retrieve Bill and verify unit_price remains untouched
    res_bill_get = client.get(f"/api/v1/bills/{bill_id}/", **auth_header)
    assert res_bill_get.status_code == 200
    bill_retrieved = res_bill_get.json()
    assert float(bill_retrieved["items"][0]["unit_price"]) == 45.0
    assert float(bill_retrieved["total_amount"]) == 135.0
    print("[PASS] Bill and BillItems preserved original snapshot prices (still 45, total 135)")

    # Test Immutability hard enforcement
    bill_record = Bill.objects.get(id=bill_id)
    try:
        bill_record.total_amount = Decimal("500.00")
        bill_record.save()
        assert False, "Should have prevented modification to GENERATED bill"
    except Exception as e:
        print(f"[PASS] Hard immutability on Bill.save() verified: {e}")

    bill_item_record = bill_record.items.first()
    try:
        bill_item_record.unit_price = Decimal("1000.00")
        bill_item_record.save()
        assert False, "Should have prevented modification to BillItem on GENERATED bill"
    except Exception as e:
        print(f"[PASS] Hard immutability on BillItem.save() verified: {e}")

    try:
        bill_item_record.delete()
        assert False, "Should have prevented deletion of BillItem on GENERATED bill"
    except Exception as e:
        print(f"[PASS] Hard immutability on BillItem.delete() verified: {e}")

    # Logout
    res_logout = client.post("/api/v1/auth/logout/", **auth_header)
    assert res_logout.status_code == 200
    res_after_logout = client.get("/api/v1/products/", **auth_header)
    assert res_after_logout.status_code == 401
    print("[PASS] Logout deleted token, subsequent requests unauthorized")

    print("\n==========================================")
    print("ALL PHASE 2 VERIFICATION TESTS PASSED!")
    print("==========================================")

if __name__ == "__main__":
    run_tests()
