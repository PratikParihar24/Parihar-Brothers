<p align="center">
  <img src="frontend/public/android-chrome-192x192.png" alt="Parihar Brothers" width="96" />
</p>

<h1 align="center">Parihar Brothers — Wholesale Shop Management</h1>

<p align="center">
  <strong>Mobile-first · Offline-first · Local-first</strong><br/>
  A wholesale shop management app for a family-owned trading business.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.3.0-blue?style=flat-square" alt="Version" />
  <img src="https://img.shields.io/badge/platform-Android%20%7C%20Web-green?style=flat-square" alt="Platform" />
  <img src="https://img.shields.io/badge/offline-first-orange?style=flat-square" alt="Offline First" />
  <img src="https://img.shields.io/badge/license-Private-lightgrey?style=flat-square" alt="License" />
</p>

---

## What Is This?

Parihar Brothers is a **wholesale shop operating tool** purpose-built for a family business dealing in Pan Masala, Cigarettes, Tobacco, Cold Drinks, Biscuits, and general trading items (~200 products, 4 internal users).

The core problem it solves:

> Staff currently call each other to check product prices. This app replaces phone calls with instant lookup, cart-based billing, receipt generation, and daily business tracking — **all working without internet**.

---

## Key Features

### 🛒 Product Catalogue & Instant Lookup
- ~200 product catalogue with category filtering and fuzzy search
- Hindi alias support (search "vim" to find "Vimal ₹5")
- Tap to see price, expand for quantity calculation and price override

### 🧾 Cart & Billing
- Add products to cart with quantity and optional price override
- Customer name association
- One-tap bill generation with immutable price snapshots
- Digital receipt preview styled as thermal paper
- PDF download and WhatsApp sharing via native Android share sheet

### 📊 Daily Business Ledger
- Independent daily sales and expense tracking
- 7-day centered date navigator
- Auto-calculated running balance (Previous Balance → Revenue → Current Balance)
- Full offline entry — syncs when online

### ⚙️ Product Management
- Create, edit, activate/deactivate products
- Automatic price history tracking
- Category and unit management
- Duplicate name detection
- Product image support

### 🔐 Authentication
- 4-digit numeric PIN login (fast for shop staff)
- Token-based session persistence
- Role badges (Owner / Manager / Staff)
- Profile management with PIN change

### 📡 Offline-First Architecture
- **Works without internet** — products, cart, billing, and daily entries all function offline
- Local-first data in IndexedDB (Dexie.js)
- Automatic background sync when connectivity returns
- UUID-based records prevent offline collision
- Outbox mutation queue with push/pull delta sync

### 📱 Android App
- Installable APK via Capacitor
- Native Android share sheet for receipts
- Theme-aware status bar (light/dark)
- Android back-button handling
- Safe-area support for gesture navigation
- App lifecycle sync (auto-syncs on resume)

---

## Architecture

```
┌─────────────────────────┐
│     Android / Browser   │
│     (Capacitor Shell)   │
└────────────┬────────────┘
             │
┌────────────▼────────────┐
│    React 19 Frontend    │
│    TypeScript + Vite    │
│    Neumorphic Design    │
└────────────┬────────────┘
             │
┌────────────▼────────────┐
│    Dexie.js (IndexedDB) │
│    Local-First Storage  │
└────────────┬────────────┘
             │ Sync Engine
┌────────────▼────────────┐
│    Django REST API      │
│    PostgreSQL           │
└─────────────────────────┘
```

---

## Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| React 19 | UI framework |
| TypeScript 6 | Type safety |
| Vite 8 | Build tooling |
| Tailwind CSS 3 | Utility styling |
| Zustand | Global state (theme) |
| TanStack Query | Server state & caching |
| Dexie.js 4 | IndexedDB local database |
| Fuse.js | Client-side fuzzy search |
| Lucide React | Icon system |
| jsPDF + html2canvas | Receipt PDF generation |
| Capacitor 8 | Android native shell |

### Backend
| Technology | Purpose |
|---|---|
| Django 5 | Web framework |
| Django REST Framework | REST API |
| PostgreSQL | Production database |
| Pillow | Image handling |
| python-decouple | Environment config |

---

## Project Structure

```
parihar-brothers/
│
├── backend/
│   ├── apps/
│   │   ├── core/          # Shared abstract models (Auditable, SoftDelete)
│   │   ├── users/         # PIN auth, roles, profile API
│   │   ├── products/      # Product, Category, Unit, Alias
│   │   ├── pricing/       # Price history (auto-tracked)
│   │   ├── cart/          # Cart, CartItem (price snapshots)
│   │   ├── billing/       # Bill, BillItem (immutable)
│   │   ├── daily/         # DailySale, DailyExpense, DailyBalance
│   │   └── sync/          # SyncLog, offline change tracking
│   ├── config/            # Django settings, URL routing
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── api/           # API client, auth helpers
│   │   ├── components/    # Neumorphic UI system, modals, cards
│   │   ├── context/       # Theme, Toast providers
│   │   ├── db/            # Dexie schema (IndexedDB tables)
│   │   ├── hooks/         # Sync status, custom hooks
│   │   ├── pages/         # Products, Cart, Daily, Manage, Login
│   │   └── services/      # Billing, sync engine, native platform, receipt export
│   ├── android/           # Capacitor Android project
│   ├── capacitor.config.ts
│   ├── package.json
│   └── .env.example
│
├── Project_SRS.md         # Full software requirements specification
├── DESIGN_SYSTEM.md       # Neumorphic design token reference
├── ANDROID_SETUP.md       # Android build & deployment guide
└── .gitignore
```

---

## Getting Started

### Prerequisites
- **Node.js** v20+ and **npm** v10+
- **Python** 3.11+ with **pip**
- **PostgreSQL** 14+
- **Android Studio** (for mobile builds only)

### 1. Clone & Setup Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate
        # Windows
# source venv/bin/activate   # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your PostgreSQL credentials and Django secret key

# Run migrations
python manage.py migrate

# (Optional) Seed products from CSV
python manage.py import_products

# Create a superuser for Django Admin
python manage.py createsuperuser

# Start the server
python manage.py runserver
```

### 2. Setup Frontend

```bash
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Verify VITE_API_BASE_URL points to your backend

# Start development server
npm run dev
```

The app will be available at **http://localhost:5173**.

### 3. Android Build (Optional)

```bash
cd frontend

# Build and sync to Android
npm run cap:sync

# Open in Android Studio
npm run cap:open

# Run on connected Android device from Android Studio
```

See [`ANDROID_SETUP.md`](ANDROID_SETUP.md) for detailed Android deployment instructions.

---

## Environment Variables

### Backend (`backend/.env`)
| Variable | Description | Example |
|---|---|---|
| `SECRET_KEY` | Django secret key | `your-secret-key` |
| `DEBUG` | Debug mode | `True` |
| `ALLOWED_HOSTS` | Comma-separated hosts | `localhost,127.0.0.1` |
| `DB_NAME` | PostgreSQL database name | `parihar_brothers` |
| `DB_USER` | Database user | `postgres` |
| `DB_PASSWORD` | Database password | `your-password` |
| `DB_HOST` | Database host | `localhost` |
| `DB_PORT` | Database port | `5432` |
| `CORS_ALLOWED_ORIGINS` | Frontend origins | `http://localhost:5173` |

### Frontend (`frontend/.env`)
| Variable | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API endpoint | `http://127.0.0.1:8000/api/v1` |

> **Android Note:** When testing on a physical device, use your computer's LAN IP (e.g. `http://192.168.1.15:8000/api/v1`) instead of `127.0.0.1`.

---

## API Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/auth/login/` | POST | PIN-based authentication |
| `/api/v1/auth/logout/` | POST | Session logout |
| `/api/v1/auth/me/` | GET/PATCH | User profile & PIN change |
| `/api/v1/products/` | GET/POST | Product catalogue CRUD |
| `/api/v1/categories/` | GET/POST | Category management |
| `/api/v1/units/` | GET | Available units |
| `/api/v1/carts/` | GET/POST | Cart operations |
| `/api/v1/bills/` | GET/POST | Bill generation |
| `/api/v1/daily-sales/` | GET/POST/PATCH/DELETE | Daily sales ledger |
| `/api/v1/daily-expenses/` | GET/POST/PATCH/DELETE | Daily expenses ledger |
| `/api/v1/daily-balance/` | GET/POST | Daily balance tracking |
| `/api/v1/sync/push/` | POST | Push offline mutations |
| `/api/v1/sync/pull/` | GET | Pull server changes |

---

## Design System

The application uses a custom **Neumorphic (Soft UI)** design system with CSS custom properties. Full documentation is in [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md).

Key characteristics:
- **Light mode**: Soft raised/pressed shadows on `#E8ECEF` surface
- **Dark mode**: Deep shadows on `#13161A` surface
- Token-driven: all colors, shadows, radii, and transitions are CSS variables
- Future redesigns only require updating tokens, not rewriting screens

---

## Scripts Reference

### Frontend (`frontend/`)
| Command | Description |
|---|---|
| `npm run dev` | Start Vite dev server |
| `npm run build` | TypeScript check + production build |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run oxlint |
| `npm run cap:sync` | Build + sync to Android project |
| `npm run cap:open` | Open Android project in Android Studio |

### Backend (`backend/`)
| Command | Description |
|---|---|
| `python manage.py runserver` | Start Django dev server |
| `python manage.py migrate` | Run database migrations |
| `python manage.py import_products` | Seed product catalogue from CSV |
| `python manage.py createsuperuser` | Create admin user |

---

## V1 Success Criteria

A shop user can, without technical assistance:

- [x] Find a product and its current price without calling anyone
- [x] Enter a quantity and see an instant total
- [x] Temporarily sell at a different price without touching the catalogue
- [x] Build a customer-specific bill, generate, download, and share it via WhatsApp
- [x] Add/edit/deactivate products and update prices
- [x] Record daily sales/expenses and see the current balance
- [x] Keep working with zero internet connectivity
- [x] Have offline work sync automatically once online
- [x] Trust that future modules can be added without rewriting core

---

## What's Next (V2 Roadmap)

These are explicitly **not** in V1 but the architecture supports them:

- Customer database & udhaar (credit) tracking
- Inventory / stock level management
- Analytics dashboard & sales reports
- GST/tax invoice support
- Barcode scanning
- Multi-device real-time sync
- Push notifications

---

## Contributors

Built for and with **Parihar Brothers** wholesale trading business.

---

<p align="center">
  <sub>Made with care for a family business that needed something simple, fast, and reliable.</sub>
</p>


---

## Recent Updates (v1.1.0 – v1.3.0)

- **Customer Khata (Due Ledger):** Track date-wise bills, payments, and running dues for regular credit customers, with **on-device image compression** (`~100 KB/photo`) and **Cloudinary** cloud storage.
- **Desktop-Responsive Dashboard:** Adaptive `DesktopSidebar` and multi-column grids (`md:` / `lg:`) for widescreen browsers while keeping the mobile/Android UI untouched.
- **3× PNG Bill & Daily Slip Export:** Customer bills (with numbered items) and Daily Business Summary slips (3-column tile blocks + red expenses) export as crisp 3× PNG images with native Android Share Sheet support.
- **165-Product Bulk Catalogue & Frequent-Purchase Sorting:** Loaded via `scripts/import_products_csv.py` with category-based icons and automatic sorting by most frequently purchased items.
- **In-App APK Auto-Updater & Keep-Alive:** `AppUpdateBanner` checks `/api/v1/app-version/` against `versionCode` and prompts for in-place APK updates via GitHub Releases; GitHub Actions pings `/api/v1/health/` every 10 minutes.
