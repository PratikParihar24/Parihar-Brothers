# 📘 UserJourney.md – Project Handbook

---
## Table of Contents
- [1. Overview](#1-overview)
- [2. Technology Stack](#2-technology-stack)
- [3. Front‑end Journey](#3-front‑end-journey)
- [4. Back‑end Journey (API Layer)](#4-back‑end-journey-api-layer)
- [5. Data Journey & Models](#5-data-journey--models)
- [6. Core Services & Modules](#6-core-services--modules)
- [7. Interaction Diagrams](#7-interaction-diagrams)
- [8. End‑to‑End Example Walk‑through](#8-end‑to‑end-example-walk‑through)
- [9. Appendix – File References](#9-appendix--file-references)
---

## 1. Overview
The **Parihar Brothers** platform is a full‑stack e‑commerce system built with:
- **Backend** – Django 4.x + Django‑REST‑Framework (DRF)
- **Frontend** – React (TypeScript) for web, plus a native Android client.
- **Database** – PostgreSQL (implicit from Django settings).
- **DevOps** – Docker, Procfile, nixpacks, CI/CD scripts.

The system manages **Products**, **Categories**, **Billing**, **Cart**, and **User** domains while guaranteeing auditability and soft‑deletion as required by the SRS.

---
## 2. Technology Stack
| Layer | Tech | Reasoning |
|------|------|-----------|
| **API** | Django, DRF | Rapid development, built‑in ORM, powerful serialization. |
| **Auth** | Django Auth (`settings.AUTH_USER_MODEL`) | Centralised user management, easy integration with DRF permissions. |
| **Frontend (Web)** | React, TypeScript, custom hooks (`usePageTitle.ts`) | Type safety, component reuse, modern UI patterns. |
| **Mobile** | Android (Kotlin/Java) – Manifest present | Native experience for Android users. |
| **Database** | PostgreSQL (via Django settings) | Strong relational model, ACID guarantees required for billing. |
| **Testing** | Django test framework, pytest (if present) | Unit‑/integration‑testing of business logic. |
| **CI/CD** | GitHub Actions (implied), `Procfile`, `nixpacks.toml` | Simple deployment to Heroku‑compatible platforms. |

---
## 3. Front‑end Journey
1. **Entry Point** – `src/index.tsx` mounts the React app.
2. **Routing** – React‑Router defines paths such as `/products`, `/cart`, `/checkout`.
3. **Page Title Hook** – `frontend/src/hooks/usePageTitle.ts` sets the document title for each route.
4. **Product List Page** (`/products`):
   - Calls `GET /api/v1/products/` (backend viewset).
   - Displays cards using `ProductCard` component.
   - Search/ordering powered by DRF `SearchFilter` and `OrderingFilter`.
5. **Category Filter** – Selecting a category adds `?category=<id>` to the request URL.
6. **Product Detail** – `GET /api/v1/products/{id}/` → shows detailed view, includes `aliases` relation.
7. **Cart Interaction** – Calls internal cart API (`/api/v1/cart/`) to add/remove items.
8. **Checkout Flow** – Posts order data to `/api/v1/billing/orders/` (billing app).
9. **Exit** – User logs out via `/api/v1/auth/logout/` – token cleared on client.

> **Note** – All API calls are encapsulated in `src/api/*.ts` modules which use `fetch` with JWT authentication.

---
## 4. Back‑end Journey (API Layer)
### 4.1 Request Lifecycle
1. **HTTP request** hits Django’s WSGI entry (`manage.py runserver`).
2. **URL routing** (`backend/backend/urls.py`) dispatches to app routers (`apps.products.urls`, `apps.billing.urls`, …).
3. **ViewSet** – e.g., `ProductViewSet` in `backend/apps/products/views.py`.
   - `get_queryset()` filters active records (`is_active=True`) unless `show_inactive=true`.
   - DRF handles serialization via `ProductSerializer` (`backend/apps/products/serializers.py`).
4. **Permission** – Currently `AllowAny` (Phase 1). Later phases introduce `IsAuthenticated` / custom permissions.
5. **Business Logic** – Soft‑delete performed by `instance.deactivate()` (defined in `core/models.py`).
6. **Response** – Serialized JSON returned. Errors are transformed by DRF’s exception handler.

### 4.2 Key Endpoints (selected)
| Method | Path | ViewSet | Action |
|--------|------|---------|--------|
| GET | `/api/v1/products/` | `ProductViewSet` | List active products (search & ordering). |
| POST | `/api/v1/products/` | `ProductViewSet` | Create new product (validated by `ProductSerializer`). |
| PATCH/PUT | `/api/v1/products/{id}/` | `ProductViewSet` | Update fields, respects `AuditableModel` timestamps. |
| DELETE | `/api/v1/products/{id}/` | `ProductViewSet` | Soft‑delete → `deactivate()`. |
| GET | `/api/v1/categories/` | `CategoryViewSet` | List/create categories (same soft‑delete contract). |
| … | … | … | … |

---
## 5. Data Journey & Models
### 5.1 Base Models (`backend/apps/core/models.py`)
- **AuditableModel** – adds `created_by`, `created_at`, `updated_by`, `updated_at`, `device_id`, `synced_at`. All concrete models inherit this to satisfy SRS §13.4.
- **SoftDeleteModel** – inherits `AuditableModel`, adds `is_active` flag, custom managers:
  - `objects` → only active records.
  - `all_objects` → includes inactive records (used by admin/reporting).
  - Provides `deactivate()` / `activate()` helpers.

### 5.2 Product Domain (`backend/apps/products/models.py`)
```python
class Product(SoftDeleteModel):
    name = models.CharField(...)
    category = models.ForeignKey('Category', on_delete=models.PROTECT)
    unit = models.ForeignKey('Unit', ...)  # pricing unit
    current_price = MoneyField(...)
    # aliases – ManyToMany through Alias model
    ...
```
- **Relationships** – `Product` → `Category` (FK), `Alias` (M2M), `Unit` (FK).
- **Soft‑delete** ensures historic billing records remain consistent.

### 5.3 Category Model (`backend/apps/products/models.py`)
```python
class Category(SoftDeleteModel):
    name = models.CharField(...)
    parent = models.ForeignKey('self', null=True, blank=True, on_delete=models.SET_NULL)
```
- Hierarchical categories support tree navigation.

### 5.4 Billing, Cart, Users
- **Billing** – serializers and viewsets manage `Invoice`, `Payment`, `Order`. They reference `Product` via order items.
- **Cart** – `CartItem` links a user to selected `Product` and quantity, leveraging `SoftDeleteModel` for historic cleanup.
- **User** – extends Django’s `AbstractUser` with extra fields (e.g., `device_id`).

---
## 6. Core Services & Modules
| Module | Purpose | Typical entry point |
|--------|---------|--------------------|
| `apps.core.views` | Generic health‑check / status endpoints. | `/api/v1/status/` |
| `apps.core.exceptions` | Custom exception hierarchy (`BusinessException`, `ValidationError`). | Imported by service layers. |
| `apps.products.management.commands.import_products` | CLI command to bulk‑import product CSVs. | `python manage.py import_products <file>` |
| `apps.billing.serializers` | Convert model instances ↔ JSON for invoicing. | Used by `BillingViewSet`. |
| `frontend/src/hooks/usePageTitle.ts` | Sets document title based on route. | Called inside each page component. |
| `frontend/android/app/src/main/AndroidManifest.xml` | Declares permissions, deep links for Android client. | Handled by native Android build. |

---
## 7. Interaction Diagrams
```mermaid
flowchart TD
    Browser-->WebApp[React SPA]
    WebApp-->|GET /api/v1/products/|Backend[DRF]
    Backend-->DB[(PostgreSQL)]
    DB-->|SELECT|Product[Product Model]
    Backend-->Auth[Auth Middleware]
    Auth-->|UserID|Product
    WebApp-->|POST /api/v1/cart/|CartService[Cart ViewSet]
    CartService-->DB
    WebApp-->|POST /api/v1/billing/orders/|BillingService[Order ViewSet]
    BillingService-->DB
    BillingService-->PaymentGateway[External]
```

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant R as React UI
    participant A as API (DRF)
    participant DB as PostgreSQL
    U->>R: Open /products page
    R->>A: GET /api/v1/products/
    A->>DB: SELECT active products
    DB-->>A: rows
    A-->>R: JSON payload
    R->>U: Render product cards
    U->>R: Click "Add to Cart"
    R->>A: POST /api/v1/cart/ {product_id, qty}
    A->>DB: INSERT CartItem
    DB-->>A: OK
    A-->>R: 201 Created
    R->>U: Show toast "Added"
```

---
## 8. End‑to‑End Example Walk‑through
**Scenario:** *A user browses products, adds one to the cart, and checks out.*
1. **Landing** – Browser loads `/products`. React component `ProductList` mounts.
2. **API Call** – `useEffect` triggers `fetch('/api/v1/products/')` → receives list of active products.
3. **Render** – Each product displayed with “Add to Cart” button.
4. **Add to Cart** – Button click invokes `POST /api/v1/cart/` with JWT token.
   - Backend `CartViewSet.create()` creates `CartItem` linked to `request.user`.
   - `SoftDeleteModel` ensures any removed items are merely deactivated.
5. **Checkout** – User proceeds to `/checkout`. Front‑end gathers cart items, calculates total, and posts to `/api/v1/billing/orders/`.
6. **Order Creation** – `OrderViewSet` creates `Order` and related `OrderItem` rows, each referencing the immutable `Product` snapshot (price stored at order time).
7. **Payment** – External payment gateway called; upon success, `Payment` record created.
8. **Exit** – User logs out; token revoked.

Each step touches the **User Journey** (UI), **Data Journey** (models & DB), and **Service Layer** (viewsets/serializers).

---
## 9. Appendix – File References
| Component | File | Key Classes / Functions |
|----------|------|--------------------------|
| Core Base Models | `backend/apps/core/models.py` | `AuditableModel`, `SoftDeleteModel`, `SoftDeleteManager`, `AllObjectsManager` |
| Product API | `backend/apps/products/views.py` | `ProductViewSet`, `CategoryViewSet` |
| Product Serializers | `backend/apps/products/serializers.py` | `ProductSerializer`, `CategorySerializer` |
| Product CLI Import | `backend/apps/products/management/commands/import_products.py` | `Command.handle()` |
| Billing Serializers | `backend/apps/billing/serializers.py` | `InvoiceSerializer`, `OrderSerializer` |
| Front‑end Hook | `frontend/src/hooks/usePageTitle.ts` | `usePageTitle` |
| Android Manifest | `frontend/android/app/src/main/AndroidManifest.xml` | `<application>`, `<activity>` declarations |
| URL Router | `backend/backend/urls.py` | `router.register('products', ProductViewSet)` |
| Settings | `backend/backend/settings.py` | `INSTALLED_APPS`, `DATABASES`, `AUTH_USER_MODEL` |

---
*This document is intended to be the single source of truth for onboarding new engineers, performing impact analysis, and preparing for technical interviews.*
