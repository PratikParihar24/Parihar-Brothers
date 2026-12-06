# Parihar Brothers — Android Packaging & Deployment Guide (Phase 10)

This document describes how to build, test on physical Android devices, and release the **Parihar Brothers** mobile application.

---

## 1. Prerequisites

- **Node.js**: `v20+` or `v22+`
- **npm**: `v10+`
- **Android Studio**: Ladybug / Jellyfish or newer with **Android SDK (API 34/35)** and **JDK 17/21** configured.
- **Physical Android Device**: Android 8.0 (Oreo / API 26) or newer with USB debugging enabled.

---

## 2. Project Architecture

```
parihar-brothers/
├── backend/                  # Django REST Framework + PostgreSQL
├── frontend/
│   ├── src/
│   │   ├── services/
│   │   │   ├── nativeService.ts       # Platform abstraction (Share, Filesystem, StatusBar, App Lifecycle)
│   │   │   ├── receiptExportService.ts# Progressive sharing: Native File -> WebShare -> WhatsApp
│   │   │   └── sync/                  # Phase 9 Offline Sync Engine
│   │   └── db/schema.ts               # Dexie (IndexedDB) local-first storage
│   ├── capacitor.config.ts            # Capacitor native configuration
│   └── android/                       # Generated Native Android Studio project
```

---

## 3. Environment & Network Configuration

### Development (Local Network / Physical Device)
When testing on a physical phone or tablet connected via Wi-Fi:
1. Find your development machine's local IPv4 address (e.g. `192.168.1.15`).
2. Update `frontend/.env`:
   ```env
   VITE_API_BASE_URL=http://192.168.1.15:8000/api/v1
   ```
3. Ensure Django allows local network requests (`backend/.env`):
   ```env
   ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.15
   CORS_ALLOWED_ORIGINS=http://localhost:5173,http://192.168.1.15:5173,https://localhost,capacitor://localhost
   ```
4. Start Django backend:
   ```bash
   python manage.py runserver 0.0.0.0:8000
   ```

### Production
Set `VITE_API_BASE_URL` to your production HTTPS backend:
```env
VITE_API_BASE_URL=https://api.pariharbrothers.com/api/v1
```

---

## 4. Build & Sync Workflow

### Step 1 — Build and Sync
From the `frontend/` directory:
```bash
npm run cap:sync
```
*(This compiles TypeScript with 0 errors, produces `dist/`, and updates the `android/` directory).*

### Step 2 — Open in Android Studio
```bash
npm run cap:open
```

### Step 3 — Run on Physical Device
1. Connect phone via USB.
2. In Android Studio, select your device from the target dropdown.
3. Click **Run (`Shift + F10`)**.

---

## 5. Native Integrations Summary

| Native Capability | Implementation | Fallback |
|---|---|---|
| **App Identity** | `com.pariharbrothers.app` ("Parihar Brothers") | Web Title |
| **Status Bar** | Dynamically adapts to Light (`#E8ECEF`) & Dark (`#13161A`) themes via `@capacitor/status-bar` | Web CSS Theme |
| **Safe Areas** | Bottom navigation uses `env(safe-area-inset-bottom)` to clear gesture bars | CSS standard padding |
| **Receipt Export & PDF** | Direct native file write via `@capacitor/filesystem` & Android ShareSheet | Browser download / jsPDF |
| **Native Share & WhatsApp** | `@capacitor/share` opens native share dialog with direct WhatsApp target | `https://wa.me/?text=...` |
| **App Lifecycle** | Automatically triggers background synchronization when app resumes from Android background | Visibility change listener |
| **Back Button** | Closes active modals and collapses expanded products; exits app on root home | Browser history pop |

---

## 6. Generating a Release APK

To create an optimized release build for distribution:
1. In Android Studio: **Build $\rightarrow$ Generate Signed Bundle / APK**.
2. Select **APK**, create/select your release keystore.
3. Choose **release** build variant and destination folder.
4. Distribute `app-release.apk` to shop tablets and mobile devices.


---

## 7. CLI APK Build (Without Android Studio) & In-App Auto-Updates (v1.3.0)

### Building the APK with Eclipse Temurin 21
Capacitor 8 requires **Java 21**. From the project root in PowerShell:
```powershell
npm --prefix frontend run cap:sync
$env:JAVA_HOME = (Get-ChildItem "C:\Program Files\Eclipse Adoptium\jdk-21*" | Select-Object -First 1).FullName
cd frontend\android
.\gradlew.bat assembleDebug --no-daemon
```
The output APK is generated at `frontend/android/app/build/outputs/apk/debug/app-debug.apk` (rename to `parihar-brothers.apk` for GitHub Releases).

### In-App Auto-Update Workflow
1. Bump `versionCode` and `versionName` in `frontend/android/app/build.gradle`.
2. Update `version_code`, `latest_version`, and `release_notes` in `backend/apps/core/views.py` (`AppVersionView`).
3. Build `parihar-brothers.apk` and attach it to a new **GitHub Release**.
4. Installed apps check `GET /api/v1/app-version/` on launch via `AppUpdateBanner.tsx` and prompt users to download and install in-place without losing IndexedDB data.
