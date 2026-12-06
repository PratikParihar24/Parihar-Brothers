# Parihar Brothers — Project Ground Truth (SRS + Architecture)

> This is the single source of truth for what this application is, what it must do, and how it is built. Any coding agent working on this project must treat this document as authoritative. If a requirement here conflicts with an ad-hoc instruction, this document wins unless the user explicitly overrides it in that session.

---

## 1. Product Vision

Parihar Brothers is a **mobile-first, offline-capable wholesale shop management application** for a family-owned wholesale trading business dealing in Pan Masala, Cigarettes, Tobacco, Cold Drinks, Biscuits, and general trading items (~200 products, 4 internal users).

Core problem being solved: staff currently call each other to check product prices. The app replaces this with:

```
Open App → Search → See Price
```

And enables a full billing flow:

```
Search → Select → Quantity → Price Override (optional) → Add to Cart →
Customer Name → Generate Bill → Preview → Download / WhatsApp Share
```

And an independent daily business summary:

```
Date → Sales → Expenses → Previous Balance → Current Balance → Revenue
```

**This is explicitly NOT**: a full accounting system, ERP, CRM, inventory system, or GST/tax tool in V1. It is a simple, fast, offline-first shop-operating tool with a scalable architecture underneath.

---

## 2. Core Design Principles (non-negotiable)

1. **Simplicity first** — minimal typing, large touch targets, no unnecessary terminology, usable by people not fluent in formal English.
2. **Mobile first** — Android phone is the primary device; desktop/web is secondary but supported.
3. **Offline first** — product catalogue, search, calculation, cart, and daily entry must all work with no internet. Sync happens when connectivity returns.
4. **Decoupled domains** — Products/Billing and Daily Business are independent modules in V1. They must NOT be tightly coupled, though the architecture must allow a future connection (Bill → Daily Sales) without rewriting either.
5. **Data entered once** — avoid duplication; design so future features (e.g., linking bills to daily sales) don't require re-entry.
6. **Master data vs transaction data are never conflated** — a product's live price must never retroactively alter a historical cart/bill/daily entry.

---

## 3. User Model

- V1 has exactly **4 internal users**, all with identical permissions (no active Viewer role in V1).
- All 4 can: search/view/manage products, override prices, manage cart, generate/share bills, add/edit/correct daily sales and expenses.
- Auth is **PIN-based**, not traditional password auth, but built on Django's auth system so role-based permissions (owner/manager/staff) can be introduced later without a redesign.
- Every operational record (daily sale, expense, bill, cart item) must retain **who created it** (`created_by`) — required for accountability and sync attribution, especially for offline-created records.

---

## 4. Product Catalogue

### 4.1 Product Definition
- Same brand, different pack values = **distinct products** (e.g., `Vimal ₹5`, `Vimal ₹10`, `Vimal ₹20` are separate catalogue items).
- Minimum fields: name, category, image (optional), current price, unit(s), active/inactive status, search aliases, price history, created/modified metadata.

### 4.2 Categories
Initial categories: Pan Masala, Cigarettes, Tobacco, Cold Drinks, Biscuits, General Trading. System must support adding more.

### 4.3 Units
Primarily "packet" and "box" (no piece-level inventory tracking in V1). Architecture must allow more units later.

### 4.4 Images
Not decorative — a usability feature, since staff may identify products visually rather than by exact name.

### 4.5 Search
Must be **forgiving, not exact**. Must support:
- Exact match (`Vimal`)
- Partial match (`vim`)
- Alias match (`gold`, `gf` → `Gold Flake`)
- Typo tolerance (`gld` → `Gold`)
- Category search (`cigarette`)

If multiple products match, the UI must make selection obvious rather than auto-picking one. Actual alias data will be supplied by the business later.

### 4.6 Product Activation vs Deletion
- Products are **never hard-deleted** if they've appeared in any historical bill — only deactivated (`is_active=False`).
- Inactive products are hidden from normal search/browse but remain fully intact for historical record accuracy.

### 4.7 Price Changes & Price History
- Any of the 4 users can update a product's current price.
- Price history must be retained (append-only) for every price change — used for future analytics, not required to be exposed richly in V1.
- **Changing the master price must NEVER alter historical transaction prices** in existing carts/bills.

---

## 5. Calculation & Price Override

- Quantity × Transaction Price = Total, calculated **entirely client-side/locally** (no network round-trip for a multiplication).
- **Price override** is core V1 functionality: any of the 4 users can override the selling price for a specific transaction (cart item), without ever modifying the product's master catalogue price.
- Two distinct concepts must always remain separate in code and UI:
  - **Master Product Price** — the current official price on `Product`.
  - **Transaction Price** — the price actually used for a specific cart item/bill/sale, snapshotted at time of add and never re-derived from the live product price afterward.
- Override is available both when first adding a product to cart, and later while reviewing the cart.
- Quantity/price edge cases to guard against: zero, negative, empty, non-numeric, decimal-when-not-permitted, extremely large values.

---

## 6. Cart

- Cart is a **temporary, customer-specific transaction workspace** — not the product catalogue itself.
- Adding to cart is an **explicit action** ("Add to Cart" button) — changing quantity/price in the product view alone does not create a cart entry. This lets the same screen serve both price-lookup and billing use cases.
- Cart is associated with a **customer name**, which is optional (`"Unknown Customer"` is valid). No persistent customer database/profile is required or wanted in V1.
- Cart persists through preview/download/share — it must not vanish just because a bill preview was generated. Explicit "New Bill" / clear action starts a fresh transaction.
- Duplicate-product handling default: merge same product/unit into one cart line unless the user explicitly wants separate lines (exact UX to be finalized later, but this is the default assumption).
- Cart items must store: product reference, product name snapshot, unit, quantity, default price at time, actual transaction price, computed total.

---

## 7. Billing

- Flow: Cart → Customer Name → Review → **Generate Bill** → Preview → Download and/or **WhatsApp Share**.
- Bill states (conceptual): DRAFT → GENERATED → SHARED. Generating, previewing, downloading, and sharing are distinct operations.
- **Once a bill is GENERATED, its line items become immutable snapshots** — fully decoupled from live product data. If the master price changes later, old bills must continue to show their original transaction price.
- WhatsApp is the only V1-required sharing channel, but the sharing mechanism must be built so future channels (Email, Telegram) can be added without rewriting it.
- No discount system, no GST/formal accounting fields required in V1 — price override covers the business's actual pricing-flexibility need.
- A bill is not considered "successfully shared" merely because the share button was pressed — handle share/download failures explicitly.

---

## 8. Daily Business Module

Fully independent from Cart/Billing in V1 (architecture should allow a future link, but V1 must not auto-derive daily sales from bills).

### 8.1 Daily Sales
- Individual entries, NOT aggregated automatically at entry time. Same customer can have multiple entries per day; they stay separate rows (totals can be computed, but underlying entries are never merged).
- Fields: amount, customer name (optional — "Unknown" is valid), date, time, created_by.

### 8.2 Daily Expenses
- Individual entries. Fields: amount, description/category, date, time, created_by. No complicated chart-of-accounts — description/category is enough.

### 8.3 Balance Calculation
```
Previous Balance = Previous Day's Current Balance
Current Balance  = Previous Balance + Today's Sales − Today's Expenses
Today's Revenue  = Today's Sales − Today's Expenses
```
- First day's opening/previous balance mechanism must be explicitly established before implementation (currently open — do not assume a default).
- Historical days must be viewable and **correctable**. Corrections to a past day can affect subsequent days' balances — must be handled consistently, but a full audit-log UI is not required in V1 (sufficient metadata for future auditability is enough).

### 8.4 Calendar Interface
Date-based navigation; horizontal date selector with "today" emphasized (exact UI finalized in UX phase — already partially frozen, see Section 12).

---

## 9. Offline & Synchronization

- Product catalogue browsing, search, category filtering, price lookup, quantity calculation, cart operations, and daily entry creation must **all work with zero connectivity**.
- Local storage is a "working/offline copy" — the server is the authoritative source when online.
- When connectivity returns, local changes sync to the server, then propagate to other devices. User must never need to manually re-enter offline data.
- Every offline-created record must retain: who created it, when, on which device, and its sync status — **no silent overwrites** across devices.
- Sync should be **idempotent** — repeated/duplicate sync attempts must not create duplicate records.
- Detailed conflict-resolution UX is deferred, but the underlying data model (attribution + timestamps + device IDs) must support building it later without a schema rewrite.

---

## 10. Security & Validation

- Authenticated access required (4 internal accounts, PIN-based).
- Validation must exist on both frontend (UX feedback) and backend (integrity) — backend must never trust frontend validation alone.
- Secure credential/token storage, HTTPS in production, no client-side-only permission trust.
- User-facing errors must be plain language (e.g., "Something went wrong. Please try again." / "You're offline. Your entry has been saved and will sync when internet returns.") — never raw error codes/stack traces.

---

## 11. Explicit V1 Scope

### In Scope
Product catalogue, categories, images, forgiving search, aliases, current price, packet/box units, product management (add/edit/activate/deactivate), price history; quantity calculator with price override; cart with customer name (optional), multi-product, bill generation/preview/download/WhatsApp share; Daily Business (calendar, sales, expenses, previous/current balance, revenue, historical correction, user attribution); 4 internal users with equal permissions; offline operation + sync with attribution.

### Out of Scope (V1)
Inventory/stock tracking, supplier/purchase management, customer database/profiles/login, udhaar/credit tracking, customer-specific permanent pricing, full accounting/GST/profit accounting, advanced analytics/reporting, multi-branch management, Viewer role, automated linkage between bills and daily sales.

---

## 12. UX/UI Direction (Frozen)

### 12.1 Bottom Navigation — 4 sections
```
Products | Cart | Daily | Manage
```
- **Products** — default/home screen. Search bar, category chips (`All / Biscuits / Cigarettes / Pan Masala / More`), products grouped by category, compact cards with image + name + price.
- **Cart** — customer name field at top, cart items with quantity controls and price override, running total, "Generate Bill".
- **Daily** — horizontal date selector (today emphasized), Sales section, Expenses section, balance calculation, "+ Add Entry" → choose Sale or Expense.
- **Manage** — product administration (add/edit/deactivate/delete via 3-dot menu), reachable from both a quick `+` on Products screen and a dedicated `+ Add Product` under Manage.

### 12.2 Product Interaction
- **Inline expandable card**, not a modal — tapping a product expands it in place to show quantity stepper (`− 4 +`), default price (clearly distinguished from transaction/override price), override price field, computed total, and an explicit "Add to Cart" button, plus a "Reset" option.

### 12.3 Daily Entry Cards
- Sales/expense entries shown as: **amount on top, thin divider, customer name/description underneath**. No time shown on the card (keeps it clean). Creator identity shown in a smaller line (e.g., "Pratik P.") with a small colour/avatar indicator, attached to the entry — not the whole day's screen. Full detail (amount, customer, created by, date, edit/delete) opens via tap on the entry, with a 3-dot menu for Edit/Delete as the safer discoverability fallback to double-tap.

### 12.4 General
- No dashboards/charts/KPIs on the home screen — home is the product catalogue, not analytics.
- Sync status should be shown in plain, non-technical states: Online / Offline / Syncing… / Synced / Sync pending.
- Design system must be **token-based** (`--surface`, `--text-primary`, `--shadow-raised`, etc.), not hardcoded per-component styling — so the visual theme (currently Neumorphism-inspired) can change later without touching business logic components.

---

## 13. Technical Architecture (Current — Django-based)

> Note: an earlier architecture draft proposed FastAPI + SQLAlchemy. **This has been superseded.** The project now uses Django + Django REST Framework. Any reference to FastAPI/SQLAlchemy elsewhere is historical and not authoritative.

### 13.1 Stack
| Layer | Technology |
|---|---|
| Frontend UI | React + TypeScript + Vite |
| Styling | Tailwind CSS + custom token-based design system |
| Icons | Lucide |
| Local/offline storage | IndexedDB via Dexie.js |
| Client state | Zustand |
| Server-state/sync caching | TanStack Query |
| Mobile packaging | Capacitor (Android APK/AAB) |
| Web delivery | PWA + standard web |
| **Backend framework** | **Django 5.x** |
| **API layer** | **Django REST Framework** |
| **Database** | **PostgreSQL** |
| **ORM** | **Django ORM** (not SQLAlchemy) |
| Env/config | python-decouple |
| CORS | django-cors-headers |
| Image handling | Pillow |

### 13.2 High-Level Shape
```
                    PARIHAR BROTHERS
                          │
             ┌────────────┴────────────┐
             │                         │
        React + TS                Capacitor
             │                         │
       IndexedDB (Dexie)          Android APK
             │
        Offline-first
             │
        Sync Engine
             │
        REST API (DRF)
             │
          Django
             │
        PostgreSQL
```

### 13.3 Backend App Structure (domain-per-app, mirrors the 4 UX sections + shared concerns)
```
backend/
├── config/                 # Django project: settings, urls
└── apps/
    ├── core/                # AuditableModel, SoftDeleteModel (shared abstract base models)
    ├── users/                # Custom User (PIN auth), roles (owner/manager/staff)
    ├── products/              # Product, Category, Unit, ProductAlias
    ├── pricing/                 # PriceHistory (append-only, via signal on Product save)
    ├── cart/                     # Cart, CartItem (price snapshotting)
    ├── billing/                    # Bill, BillItem (immutable once GENERATED)
    ├── daily/                        # DailySale, DailyExpense, DailyBalance
    └── sync/                           # SyncLog (offline change tracking)
```

### 13.4 Key Modeling Rules (must hold across all phases)
1. Any model that can originate from an offline device uses a **UUID primary key**, not auto-increment integers (avoids collision when multiple devices create records offline simultaneously).
2. `CartItem`/`BillItem` always store their own `default_price_at_time` and `transaction_price`/`unit_price` — **never** derived by re-reading `Product.current_price` after creation.
3. `PriceHistory` rows are created automatically via a `post_save` signal on `Product`, never manually written from view/serializer logic.
4. Product-adjacent models never hard-delete — `is_active` flag only (`SoftDeleteModel`).
5. Audit fields (`created_by`, `created_at`, `updated_by`, `updated_at`, `device_id`, `synced_at`) live on a shared `AuditableModel` mixin, inherited wherever attribution matters.
6. Bulk product loading uses a Django management command (`import_products`, CSV-driven, idempotent on `name + category`) for the initial ~200-product seed; Django Admin is the ongoing day-to-day product management tool.

### 13.5 Phased Build Approach
1. **Phase 1 (in progress/complete)** — Django backend scaffold: all apps/models, admin, CSV import command, basic open (`AllowAny`) DRF CRUD for Product/Category/DailySale/DailyExpense. No auth, no Cart/Billing endpoints, no sync logic yet.
2. **Phase 2+ (not yet scoped)** — PIN auth backend, Cart/Billing endpoints and business rules, sync engine, frontend skeleton (Vite + design tokens + Dexie schema), and eventually Capacitor packaging.

Each phase should be scoped and prompted separately rather than attempting the full system in one pass, to avoid the agent building UI before the underlying data/sync/pricing rules are locked in.

---

## 14. Explicitly Deferred / Not Yet Finalized

Do not assume answers to these — treat as open until the user specifies:
- Exact final product data fields beyond the minimum listed above
- Exact final category list and full product catalogue
- Exact packet/box pricing structure per product
- Real search alias dataset
- Exact bill visual design and filename convention
- Exact calendar UI implementation
- First-day opening/previous balance mechanism
- Exact PIN-login flow details
- Sync conflict-resolution UX (data model must support it; UI is deferred)
- Hosting/deployment specifics

---

## 15. Success Criteria for V1

A shop user must be able to, without technical assistance:
1. Find a product and its current price without calling anyone.
2. Enter a quantity and see an instant total.
3. Temporarily sell at a different price without touching the catalogue price.
4. Build a customer-specific bill, generate it, download it, and share it via WhatsApp.
5. Add/edit/deactivate products and update prices.
6. Record daily sales/expenses and see the current balance.
7. Keep working with zero internet connectivity.
8. Have offline work sync automatically once online, preserving who created each entry.
9. Trust that future modules (customers, inventory, analytics, accounting) can be added later without rewriting the current core.


---

## 15. V1.3.0 Implemented Extensions

1. **Customer Khata (Due Ledger) (`apps.khata`):**
   - `KhataCustomer` and `KhataEntry` models with UUID PKs, date-wise `bill_amount`, `paid_amount`, `notes`, and `photo_urls`.
   - Client-side image compression (`imageCompressionService.ts`) + Cloudinary unsigned upload (`cloudinaryService.ts`) with offline base64 fallback.
   - Date picker restricted to `<= today`, 3-dot customer menu with click-outside dismissal, and instant non-blocking local-first saves.
2. **Daily Business Summary Slip (`DailySummaryModal.tsx`):**
   - 3-column tile blocks for Sales (green) and Expenses (red), prominent date header, and line-by-line balance summary exported as 3× PNG via `@capacitor/filesystem` and `@capacitor/share`.
3. **Catalogue & Sync Enhancements:**
   - Full DRF pagination fetch (`fetchAllPages`) for all 165 products across 13 categories, cached locally (`staleTime: Infinity`) with manual Refresh button and 45s `AbortController` timeout.
   - Frequent-purchase sorting on `ProductsScreen` based on `db.cartItems` history.
4. **In-App OTA APK Updates:**
   - `GET /api/v1/app-version/` + `AppUpdateBanner.tsx` for in-place Android APK updates via GitHub Releases.
