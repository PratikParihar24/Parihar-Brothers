# 📚 Theory.md – The Interview Bible

---
## Table of Contents
- [1. Technology Stack Overview](#1-technology-stack-overview)
- [2. Architectural Patterns & Rationale](#2-architectural-patterns--rationale)
- [3. Core Concepts & Domain Models](#3-core-concepts--domain-models)
- [4. Important Algorithms & Data Structures](#4-important-algorithms--data-structures)
- [5. Design Decisions & Trade‑offs](#5-design-decisions--trade‑offs)
- [6. Testing Strategy](#6-testing-strategy)
- [7. Deployment & DevOps](#7-deployment--devops)
- [8. Sample Interview Questions & Answers](#8-sample-interview-questions--answers)
- [9. Glossary of Terms](#9-glossary-of-terms)
---

## 1. Technology Stack Overview
| Layer | Technology | Key Features |
|-------|------------|--------------|
| **Backend** | **Django 4.x** + **Django‑REST‑Framework (DRF)** | Mature ORM, migrations, admin site, authentication, viewsets/serializers for rapid API creation. |
| **Database** | **PostgreSQL** (via Django settings) | Strong relational guarantees, full‑text search, transactional integrity – essential for billing. |
| **Frontend (Web)** | **React** + **TypeScript** | Component‑based UI, static typing, modern hooks (`usePageTitle`). |
| **Mobile** | **Android (Kotlin/Java)** – manifest present | Native integration, deep‑link handling. |
| **Caching** | **Django cache framework** (default local‑memory, configurable) | Used in `test_phase2.py` and request‑level optimisations. |
| **Testing** | **Django test framework**, **pytest** (if present) | Unit, integration, and functional tests; fixtures via `Client`. |
| **DevOps** | **Docker**, **Procfile**, **nixpacks**, **GitHub Actions** | Containerised builds, Heroku‑style deployment, CI pipelines. |

---
## 2. Architectural Patterns & Rationale
1. **Layered (N‑tier) Architecture** – separation of concerns into:
   - **Presentation** (React, Android)
   - **API (Application) Layer** (DRF viewsets)
   - **Domain / Business Logic** (models, managers)
   - **Data Access** (Django ORM)
   This mirrors the classic **MVC** pattern but with explicit API boundaries.
2. **RESTful API** – resources (`Product`, `Category`, `Cart`, `Bill`) expose CRUD via HTTP verbs.  Soft‑delete is implemented via `DELETE` mapping to `deactivate()` rather than physical removal, satisfying SRS §4.6.
3. **Soft‑Delete / Auditing** – `AuditableModel` and `SoftDeleteModel` mixins provide:
   - Automatic `created_by`, `created_at`, `updated_by`, `updated_at`.
   - `is_active` flag and custom managers (`objects` vs `all_objects`).
   - Guarantees historical integrity for billing and reporting.
4. **Command‑Pattern for CLI** – `management/commands/import_products.py` uses Django's `BaseCommand` to encapsulate bulk import logic.
5. **Repository Pattern (implicit)** – Django’s ORM acts as a repository; custom managers (`SoftDeleteManager`) encapsulate query logic.
6. **Dependency Injection (light)** – Views obtain services via class attributes (`serializer_class`, `filter_backends`).  Tests inject a `Client` and mock data.
7. **Configuration‑as‑Code** – `settings.py`, `nixpacks.toml`, `Procfile` keep environment config versioned.

---
## 3. Core Concepts & Domain Models
### 3.1 AuditableModel (core/models.py)
```python
class AuditableModel(models.Model):
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, …)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, …)
    updated_at = models.DateTimeField(auto_now=True)
    device_id = models.CharField(max_length=128, blank=True)
    synced_at = models.DateTimeField(null=True, blank=True)
    class Meta: abstract = True
```
- Provides traceability required for regulatory compliance.
### 3.2 SoftDeleteModel
```python
class SoftDeleteModel(AuditableModel):
    is_active = models.BooleanField(default=True)
    objects = SoftDeleteManager()   # only active
    all_objects = AllObjectsManager()  # includes inactive
```
- Guarantees that historic invoices retain referential integrity.
### 3.3 Product & Category (products/models.py)
- `Product` extends `SoftDeleteModel`, links to `Category` (FK) and `Unit` (pricing unit).
- `Category` is hierarchical via self‑FK (`parent`).
### 3.4 Cart & Billing
- `CartItem` links `User` → `Product` with `quantity`.
- `Bill` aggregates `BillItem`s which reference `Product` snapshots (price stored at billing time).

---
## 4. Important Algorithms & Data Structures
| Area | Implementation | Description |
|------|----------------|-------------|
| **Price Calculation** | `Decimal` arithmetic in `BillItem` | Uses Python's `Decimal` to avoid floating‑point rounding errors – critical for financial correctness. |
| **Search & Ordering** | DRF `SearchFilter` & `OrderingFilter` on `ProductViewSet` | Enables multi‑field search (`name`, `aliases__alias`, `category__name`) and ordering (`name`, `current_price`). |
| **Soft‑Delete Filtering** | Custom manager `SoftDeleteManager.get_queryset()` | Returns `self.get_queryset().filter(is_active=True)`. |
| **Cache Invalidation** | `cache.clear()` in `test_phase2.py` | Simple global cache flush before test suite; in production you’d use per‑key invalidation. |
| **CSV Import** | `import_products` command parses CSV rows → `Product.objects.update_or_create()` | Idempotent bulk import, handles duplicate SKUs gracefully. |

---
## 5. Design Decisions & Trade‑offs
1. **Soft‑Delete vs Hard‑Delete** – Chosen to preserve audit trails and support regulatory requirements. Trade‑off: database size grows; mitigated with periodic archival.
2. **AllowAny Permission (Phase 1)** – Simpler early development; later phases will replace with `IsAuthenticated` and role‑based permissions. Trade‑off: security risk in early builds.
3. **Single‑Database Monolith** – Simpler deployment and atomic transactions for billing. Trade‑off: scaling limits; future micro‑service extraction possible.
4. **DRF ViewSets** – Provide CRUD with minimal code. Trade‑off: less fine‑grained control compared to function‑based views; custom actions added when needed.
5. **React + TypeScript** – Improves developer ergonomics and catches bugs early. Trade‑off: steeper learning curve for pure‑JS developers.

---
## 6. Testing Strategy
- **Unit Tests** – Model methods (`deactivate`, `activate`) tested in `backend/tests/`.
- **API Tests** – `django.test.Client` used in `test_phase2.py` to simulate requests, clear cache, and verify response codes.
- **Integration Tests** – End‑to‑end flows (product creation → cart → order) covered in higher‑level test suites.
- **CI Pipeline** – Runs `python manage.py test` on each push; linting with `flake8` / `black`.

---
## 7. Deployment & DevOps
| Component | Artifact | Purpose |
|-----------|----------|---------|
| **Dockerfile** | builds runtime image with Python, dependencies from `requirements.txt`. |
| **Procfile** | `web: gunicorn config.wsgi` – tells Heroku‑style runtimes how to start the app. |
| **nixpacks.toml** | Declarative build for Nixpacks (auto‑detects Django). |
| **GitHub Actions** | CI: lint → test → build Docker image. |
| **Environment Variables** | `DJANGO_SETTINGS_MODULE`, `SECRET_KEY`, database URLs – loaded via `.env`. |

---
## 8. Sample Interview Questions & Answers
### Q1: *Why does the project use a soft‑delete pattern instead of hard delete?*
**A:** Soft‑delete preserves historical data for auditing, reporting, and regulatory compliance (e.g., tax records). It allows us to keep foreign‑key integrity for bills that reference a product even after the product is no longer sold. The trade‑off is increased storage and occasional need to filter inactive records, which we handle with custom managers.

### Q2: *Explain how `AuditableModel` ensures data traceability.*
**A:** `AuditableModel` adds fields for creator/updater (`created_by`, `updated_by`) and timestamps (`created_at`, `updated_at`). These are automatically populated via `auto_now_add` and `auto_now`. The model is abstract, so every concrete domain model inherits these fields, guaranteeing uniform audit information across the system.

### Q3: *What are the benefits of using `Decimal` for monetary values?*
**A:** `Decimal` provides exact decimal representation, avoiding binary floating‑point rounding errors that can cause monetary mismatches. It also respects the configured precision and rounding mode, which aligns with financial regulations.

### Q4: *How does the `ProductViewSet.get_queryset` allow showing inactive products?*
**A:** It reads the query parameter `show_inactive`. If `true`, it returns `Product.all_objects` (including inactive). Otherwise, it filters `is_active=True`. This gives API consumers flexibility while keeping the default view clean.

### Q5: *Describe the role of DRF’s `SearchFilter` and `OrderingFilter` in this project.*
**A:** `SearchFilter` enables text search across multiple fields (`name`, `aliases__alias`, `category__name`) without custom query code. `OrderingFilter` lets clients request sorted results via an `ordering` query param, supporting fields like `name`, `current_price`. Both filters improve UX and reduce boilerplate.

### Q6: *What is the purpose of the `import_products` management command?*
**A:** It provides an idempotent bulk‑import mechanism for CSV product data, using `update_or_create` to avoid duplicates and ensure the database stays in sync with external catalogs.

### Q7: *How would you migrate from a monolithic Django app to micro‑services?*
**A:** Identify bounded contexts (e.g., `products`, `billing`, `cart`). Extract each into its own service with its own database, expose APIs (REST or gRPC), and introduce an API gateway for routing. Use event‑driven architecture (Kafka/RabbitMQ) for eventual consistency, especially for order fulfillment.

---
## 9. Glossary of Terms
- **DRF** – Django‑REST‑Framework, a toolkit for building Web APIs.
- **Soft‑Delete** – Logical deletion where a record is marked inactive rather than removed.
- **AuditableModel** – Abstract base model providing audit fields.
- **Manager** – Django class that provides query‑set APIs (`objects`, `all_objects`).
- **Serializer** – DRF component that converts model instances ↔ JSON.
- **Procfile** – Heroku‑style file declaring process types.
- **nixpacks** – Build system that infers container steps from source.
- **Cache** – In‑memory key/value store used to speed up expensive queries; cleared in tests to avoid stale data.
- **Decimal** – Python class for fixed‑point arithmetic, used for monetary values.

---
*This markdown serves as a ready‑to‑study guide for anyone preparing for an interview about the Parihar Brothers project.*
