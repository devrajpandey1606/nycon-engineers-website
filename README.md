# NYCON ENGINEERS — Vertical Mobility & Elevator Systems
### *"Service Before Self"*

**Live Website:** [https://devrajpandey1606.github.io/nycon-engineers-website/](https://devrajpandey1606.github.io/nycon-engineers-website/)

A vibrant, responsive, full-stack web platform for **Nycon Engineers**, designed to run cleanly in a **single repository** across three modes:

1. **Live Cloud Mode (GitHub Pages + Firebase):** Static hosting on GitHub Pages backed by **Firebase Authentication** and **Cloud Firestore** (real shared Admin Portal, live public ticket tracking, persistent fleet telemetry, and append-only audit trail across all devices — with zero passwords or secrets in this repository).
2. **Local Development Server (`server.ps1`):** Native Windows PowerShell HTTP + REST API server on port `5050`.
3. **InfinityFree / PHP Hosting (`api.php` + `.htaccess`):** Drop-in PHP REST backend using JSON persistence.

---

## Live Links (GitHub Pages)

- **Main Website:** https://devrajpandey1606.github.io/nycon-engineers-website/
- **Admin Command Matrix:** https://devrajpandey1606.github.io/nycon-engineers-website/admin.html
- **Access & Permissions Manager:** https://devrajpandey1606.github.io/nycon-engineers-website/access.html

---

## Pages

- `index.html` — Hero, compliance strip, model showcases, interactive Shaft Telemetry Simulator, engineering pillars.
- `models.html` — All 5 elevator series (`Ocean-X`, `Riviera Panoramic`, `Breeza Home`, `Titan-Freight`, `Medix-Care`) + comparison matrix.
- `services.html` — 2×2 services grid, engineering lab showcase, 4-step protocol.
- `about.html` — Standards (`EN 81-20/50`, `ASME A17.1`, `ISO 9001:2026`), metrics, ReGen energy savings.
- `quote.html` — Interactive Quote Studio with live itemized estimates, finish swatches, floor slider, print sheet, and `NYC-XXXXX` tracking IDs.
- `contact.html` — Live Client Ticket Tracker (redacted public view), support channels, direct inquiry form, global centers.
- `admin.html` — Restricted Admin Command Matrix (not linked in public navigation; accessible via direct URL, `Ctrl + Shift + A`, or triple-clicking the subtle footer dot).
- `access.html` — RBAC Access & Permissions Manager (protected by Firebase Auth in cloud mode).

---

## Security & Credentials

- **Never commit plaintext passwords or passkeys.** `data/admins.json` and `data/access_passes.json` are excluded via `.gitignore`.
- **Cloud Mode (Firebase):** All admin accounts are managed by **Firebase Authentication** and permissions are enforced server-side by **Cloud Firestore Security Rules** (`firestore.rules`).
- **Local / PHP Mode:** Copy `data/admins.example.json` → `data/admins.json` and `data/access_passes.example.json` → `data/access_passes.json` locally, or set the `NYCON_ADMIN_PASSWORD` environment variable before starting `server.ps1` / deploying `api.php`.

---

## Running Locally (Optional)

```powershell
$env:NYCON_ADMIN_PASSWORD = "YourStrongLocalPassword"
.\start-server.bat
```

Live GitHub Pages host:
- **Public Website:** https://devrajpandey1606.github.io/nycon-engineers-website/
- **Admin Portal:** https://devrajpandey1606.github.io/nycon-engineers-website/admin.html
- **Access Manager:** https://devrajpandey1606.github.io/nycon-engineers-website/access.html
