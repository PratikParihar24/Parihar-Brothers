# Parihar Brothers — Production Deployment Guide

This document defines the complete production deployment workflow for **Parihar Brothers Wholesale Shop Management Application**.

---

## 🏗️ Architecture Overview

```
 ┌────────────────────────────────────────────────────────┐
 │                      VERCEL                            │
 │            React + TypeScript + Vite SPA               │
 └───────────────────────────┬────────────────────────────┘
                             │ HTTPS
                             ▼
 ┌────────────────────────────────────────────────────────┐
 │                      RENDER                            │
 │            Django REST Framework API                   │
 └───────────────────────────┬────────────────────────────┘
                             │ SSL (Encrypted)
                             ▼
 ┌────────────────────────────────────────────────────────┐
 │                       NEON                             │
 │             Serverless PostgreSQL DB                   │
 └────────────────────────────────────────────────────────┘

 [ Mobile Client ]
 ┌────────────────────────────────────────────────────────┐
 │                 Capacitor Android APK                  │
 │           (Offline-first Dexie.js + Sync API)          │
 └───────────────────────────┬────────────────────────────┘
                             │ HTTPS (when online)
                             ▼
                         Render API
```

---

## 🔒 Security Configuration & Environment Variables

### 1. Backend (Render)

Set the following environment variables in the Render Dashboard (**Web Service ➔ Environment**):

| Variable | Example Value | Description |
|---|---|---|
| `PYTHON_VERSION` | `3.11.9` | Python runtime version |
| `DEBUG` | `False` | Must be `False` in production |
| `ALLOW_DEBUG_PIN` | `False` | Disables debug PIN bypass in production |
| `SECRET_KEY` | *(50+ char random string)* | Django cryptographic signing key |
| `ALLOWED_HOSTS` | `parihar-brothers-backend.onrender.com` | Render domain / custom domain |
| `DATABASE_URL` | `postgresql://user:pass@ep-xyz.aws.neon.tech/neondb?sslmode=require` | Neon PostgreSQL connection string |
| `CORS_ALLOWED_ORIGINS` | `https://parihar-brothers.vercel.app,https://localhost,capacitor://localhost` | Allowed frontend web origins |
| `SECURE_SSL_REDIRECT` | `True` | Forces HTTPS redirection |
| `SECURE_HSTS_SECONDS` | `31536000` | HTTP Strict Transport Security |

### 2. Frontend (Vercel)

Set the following environment variable in the Vercel Dashboard (**Project Settings ➔ Environment Variables**):

| Variable | Example Value | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `https://parihar-brothers-backend.onrender.com/api/v1` | Public Render backend API URL |

---

## 🚀 Step-by-Step Deployment Sequence

### Step 1: Create Neon PostgreSQL Database
1. Go to [neon.tech](https://neon.tech) and create a new project named `parihar-brothers`.
2. Copy the **Connection String (URI with pooled connection)**:
   `postgresql://neondb_owner:***@ep-cool-cloud-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`

### Step 2: Deploy Backend to Render
1. Go to [dashboard.render.com](https://dashboard.render.com/) ➔ Click **New +** ➔ **Web Service**.
2. Connect your GitHub repository `Parihar-Brothers`.
3. Configure:
   - **Root Directory**: `backend`
   - **Environment**: `Python 3`
   - **Build Command**:
     ```bash
     pip install --upgrade pip && pip install -r requirements.txt && python manage.py collectstatic --noinput
     ```
   - **Start Command**:
     ```bash
     python manage.py migrate && gunicorn config.wsgi:application --bind 0.0.0.0:$PORT
     ```
   - **Health Check Path**: `/api/v1/health/`
4. Add the Environment Variables listed in the table above.
5. Deploy and verify health check: `https://<render-domain>/api/v1/health/` returns `{"status": "ok", "database": "ok"}`.

### Step 3: Create Initial Production Accounts
In Render Dashboard ➔ Backend Web Service ➔ **Shell**, run:

```bash
# 1. Create Pratik (Superuser & App Admin)
python manage.py create_shop_user --username pratik --name "Pratik Parihar" --role owner --superuser

# 2. Create Staff / App Admins (PIN only, no Django admin superuser rights)
python manage.py create_shop_user --username staff1 --name "Ramesh Parihar" --role staff
python manage.py create_shop_user --username staff2 --name "Suresh Parihar" --role staff
python manage.py create_shop_user --username manager1 --name "Store Manager" --role manager
```

### Step 4: Import Initial Product Catalogue
In the Render Shell, run:
```bash
python manage.py import_products
```

### Step 5: Deploy Frontend to Vercel
1. Go to [vercel.com](https://vercel.com) ➔ Click **Add New...** ➔ **Project**.
2. Import the `Parihar-Brothers` repository.
3. Configure:
   - **Root Directory**: `frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<render-backend-domain>/api/v1`
5. Click **Deploy**.

---

## 📱 Android Capacitor APK Build (After Web Verification)

Once web deployment on Vercel is verified:
1. Update `frontend/.env` locally with the production URL:
   ```env
   VITE_API_BASE_URL=https://parihar-brothers-backend.onrender.com/api/v1
   ```
2. Build and sync to Capacitor:
   ```powershell
   cd frontend
   npm run build
   npx cap sync android
   ```
3. In Android Studio:
   - Go to **Build ➔ Build Bundle(s) / APK(s) ➔ Build APK(s)**.
   - Install the signed APK on the target mobile device.

---

## 🔄 Database Backup & Recovery Strategy

- **Neon Point-in-Time Restore (PITR)**: Neon automatically backs up WAL logs and provides branch-based point-in-time recovery.
- **Manual Backups**:
  ```bash
  pg_dump -d "<NEON_DATABASE_URL>" -F c -b -v -f parihar_backup_$(date +%Y%m%d).dump
  ```
- **Restore**:
  ```bash
  pg_restore -d "<NEON_DATABASE_URL>" -v parihar_backup_20260822.dump
  ```


---

## 📸 Cloudinary & Bulk Product Import (v1.3.0)

### 1. Cloudinary Image Storage (Customer Khata)
Add these Vite environment variables to `frontend/.env` and **Vercel → Settings → Environment Variables**:
```env
VITE_CLOUDINARY_CLOUD_NAME=a93y4je2
VITE_CLOUDINARY_UPLOAD_PRESET=parihar-brothers
```
*(Images are compressed client-side to `1024px` JPEG `0.6` quality before upload, averaging ~100 KB per photo.)*

### 2. Bulk Importing Products to Neon PostgreSQL
Run from your local machine using Neon's `DATABASE_URL`:
```powershell
$env:DATABASE_URL="postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require"
backend\venv\Scripts\python.exe scripts\import_products_csv.py
```

### 3. Render Keep-Alive Cron
`.github/workflows/keep-render-alive.yml` pings `https://parihar-brothers-backend.onrender.com/api/v1/health/` every **10 minutes** (`*/10 * * * *`) to prevent Render free-tier cold starts.
