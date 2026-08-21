import os
import django
import uuid
from datetime import timedelta

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from decimal import Decimal
from django.utils import timezone
from django.test import Client
from apps.users.models import User
from apps.products.models import Product, Category, Unit
from apps.cart.models import Cart, CartItem
from apps.billing.models import Bill, BillItem
from apps.daily.models import DailySale, DailyExpense
from apps.sync.models import DeviceSyncState, SyncLog


def run_phase3_tests():
    print("--- 1. Setting Up Auth & Test Fixtures ---")
    user, _ = User.objects.get_or_create(
        username="sync_tester",
        defaults={"full_name": "Sync Tester", "role": "staff"}
    )
    user.set_pin("4321")
    user.save()

    client = Client()
    login_res = client.post("/api/v1/auth/login/", {"pin": "4321"}, content_type="application/json")
    token = login_res.json()["token"]
    auth_header = {"HTTP_AUTHORIZATION": f"Token {token}"}
    print(f"[PASS] Logged in as {user.full_name}, token obtained.")

    device_id_1 = "device-android-001"
    device_id_2 = "device-android-002"

    print("\n--- 2. Testing Push: Create Offline Records ---")
    sale_uuid = str(uuid.uuid4())
    expense_uuid = str(uuid.uuid4())
    cart_uuid = str(uuid.uuid4())
    client_now = timezone.now()

    batch_payload = {
        "changes": [
            {
                "model_name": "DailySale",
                "record_id": sale_uuid,
                "action": "create",
                "payload": {
                    "date": "2026-08-21",
                    "amount": "250.00",
                    "customer_name": "Sharma Ji",
                    "description": "Offline cigarette bundle sale"
                },
                "device_id": device_id_1,
                "client_timestamp": client_now.isoformat()
            },
            {
                "model_name": "DailyExpense",
                "record_id": expense_uuid,
                "action": "create",
                "payload": {
                    "date": "2026-08-21",
                    "amount": "40.00",
                    "description": "Tea and snacks"
                },
                "device_id": device_id_1,
                "client_timestamp": client_now.isoformat()
            },
            {
                "model_name": "Cart",
                "record_id": cart_uuid,
                "action": "create",
                "payload": {
                    "customer_name": "Offline Customer A"
                },
                "device_id": device_id_1,
                "client_timestamp": client_now.isoformat()
            }
        ]
    }

    push_res = client.post("/api/v1/sync/push/", batch_payload, content_type="application/json", **auth_header)
    assert push_res.status_code == 200
    results = push_res.json()["results"]
    assert len(results) == 3
    assert all(r["status"] == "success" for r in results)
    print(f"[PASS] Pushed 3 offline records with client UUIDs successfully.")

    # Verify records in DB
    sale = DailySale.objects.get(id=sale_uuid)
    assert sale.customer_name == "Sharma Ji"
    assert sale.created_by == user
    assert sale.device_id == device_id_1
    print(f"[PASS] Record created in database with accurate attribution and device ID.")

    print("\n--- 3. Testing Idempotency (Pushing duplicate batch) ---")
    push_dup_res = client.post("/api/v1/sync/push/", batch_payload, content_type="application/json", **auth_header)
    assert push_dup_res.status_code == 200
    assert DailySale.objects.filter(id=sale_uuid).count() == 1
    print("[PASS] Re-pushing exact batch did not create duplicates.")

    print("\n--- 4. Testing Last-Write-Wins (LWW) Conflict Handling ---")
    # Simulate a server update to DailySale
    sale.customer_name = "Sharma Ji (Updated on Server)"
    sale.save()
    server_time_after_save = sale.updated_at

    # Device tries to push an older update (client_timestamp earlier than server updated_at)
    stale_client_ts = server_time_after_save - timedelta(minutes=5)
    stale_update_payload = {
        "changes": [
            {
                "model_name": "DailySale",
                "record_id": sale_uuid,
                "action": "update",
                "payload": {
                    "customer_name": "Stale Client Name"
                },
                "device_id": device_id_2,
                "client_timestamp": stale_client_ts.isoformat()
            }
        ]
    }

    push_stale_res = client.post("/api/v1/sync/push/", stale_update_payload, content_type="application/json", **auth_header)
    assert push_stale_res.status_code == 200
    stale_result = push_stale_res.json()["results"][0]
    assert stale_result["status"] == "skipped"
    
    # Verify server version remained
    sale.refresh_from_db()
    assert sale.customer_name == "Sharma Ji (Updated on Server)"
    print("[PASS] Stale client update skipped (Server wins LWW).")

    # Verify newer client update succeeds
    newer_client_ts = timezone.now() + timedelta(seconds=1)
    fresh_update_payload = {
        "changes": [
            {
                "model_name": "DailySale",
                "record_id": sale_uuid,
                "action": "update",
                "payload": {
                    "customer_name": "Sharma Ji (Fresh from Client)"
                },
                "device_id": device_id_1,
                "client_timestamp": newer_client_ts.isoformat()
            }
        ]
    }
    push_fresh_res = client.post("/api/v1/sync/push/", fresh_update_payload, content_type="application/json", **auth_header)
    assert push_fresh_res.status_code == 200
    assert push_fresh_res.json()["results"][0]["status"] == "success"
    sale.refresh_from_db()
    assert sale.customer_name == "Sharma Ji (Fresh from Client)"
    print("[PASS] Newer client update applied successfully.")

    print("\n--- 5. Testing Immutability Protection on Push ---")
    # Create a GENERATED Bill
    test_cart = Cart.objects.create(customer_name="Bill Test Customer", status=Cart.Status.CHECKED_OUT, created_by=user)
    generated_bill = Bill(
        cart=test_cart,
        customer_name="Bill Test Customer",
        total_amount=Decimal("100.00"),
        status=Bill.Status.DRAFT,
        created_by=user
    )
    generated_bill.save()
    generated_bill.status = Bill.Status.GENERATED
    generated_bill.generated_at = timezone.now()
    generated_bill.save()

    # Attempt to push update to GENERATED Bill
    immutability_payload = {
        "changes": [
            {
                "model_name": "Bill",
                "record_id": str(generated_bill.id),
                "action": "update",
                "payload": {
                    "customer_name": "Hacked Customer Name",
                    "total_amount": "50.00"
                },
                "device_id": device_id_1,
                "client_timestamp": (timezone.now() + timedelta(minutes=1)).isoformat()
            }
        ]
    }

    push_imm_res = client.post("/api/v1/sync/push/", immutability_payload, content_type="application/json", **auth_header)
    assert push_imm_res.status_code == 200
    imm_result = push_imm_res.json()["results"][0]
    assert imm_result["status"] == "failed"
    assert imm_result["reason"] == "immutable"
    generated_bill.refresh_from_db()
    assert generated_bill.customer_name == "Bill Test Customer"
    print("[PASS] Push update to GENERATED bill rejected as immutable.")

    print("\n--- 6. Testing Pull API & Incremental Delta Sync ---")
    # Initial Pull from device_id_2 (no since param)
    pull_res_1 = client.get(f"/api/v1/sync/pull/?device_id={device_id_2}", **auth_header)
    assert pull_res_1.status_code == 200
    pull_data_1 = pull_res_1.json()
    assert "server_time" in pull_data_1
    assert len(pull_data_1["changes"]["daily_sales"]) >= 1
    assert len(pull_data_1["changes"]["products"]) >= 1
    print(f"[PASS] Initial pull returned full dataset. Server time: {pull_data_1['server_time']}")

    # Second Pull immediately after (should use DeviceSyncState.last_pull_at)
    pull_res_2 = client.get(f"/api/v1/sync/pull/?device_id={device_id_2}", **auth_header)
    assert pull_res_2.status_code == 200
    pull_data_2 = pull_res_2.json()
    assert len(pull_data_2["changes"]["daily_sales"]) == 0
    assert len(pull_data_2["changes"]["products"]) == 0
    print("[PASS] Subsequent pull with no new changes returned empty delta.")

    # Create new server entry
    new_sale = DailySale.objects.create(
        date="2026-08-21",
        amount=Decimal("99.00"),
        customer_name="Brand New Customer",
        created_by=user
    )
    pull_res_3 = client.get(f"/api/v1/sync/pull/?device_id={device_id_2}", **auth_header)
    assert pull_res_3.status_code == 200
    pull_data_3 = pull_res_3.json()
    assert len(pull_data_3["changes"]["daily_sales"]) == 1
    assert pull_data_3["changes"]["daily_sales"][0]["id"] == str(new_sale.id)
    print("[PASS] Pull accurately returned newly created server record.")

    print("\n--- 7. Testing Sync Status Endpoint ---")
    status_res = client.get(f"/api/v1/sync/status/?device_id={device_id_2}", **auth_header)
    assert status_res.status_code == 200
    status_data = status_res.json()
    assert status_data["device_id"] == device_id_2
    assert status_data["last_pull_at"] is not None
    print(f"[PASS] Sync status verified: device={status_data['device_id']}, last_pull_at={status_data['last_pull_at']}")

    print("\n--- 8. Verifying SyncLog Audit Trail ---")
    logs = SyncLog.objects.filter(device_id=device_id_1)
    assert logs.filter(status=SyncLog.SyncStatus.SUCCESS).exists()
    assert logs.filter(status=SyncLog.SyncStatus.FAILED).exists()
    print(f"[PASS] SyncLog accurately captured success, failure, and audit metadata.")

    print("\n==========================================")
    print("ALL PHASE 3 SYNC TESTS PASSED!")
    print("==========================================")


if __name__ == "__main__":
    run_phase3_tests()
