# Deploy to Google Cloud Storage (GCS)

The build outputs `rank2.html` as the entry point for static hosting.

## Build

```bash
npm run build
```

This produces a `dist/` folder with:

- `rank2.html` – main entry point
- `prices2.html` – prices page
- `games2.html` – games page
- `planner` / `planner2.html` – transfer planner page
- `assets/` – JS and CSS chunks

## Upload to GCS

### Option 1: gsutil rsync (recommended)

```bash
gsutil -m rsync -r dist gs://livefpl
```

Uploads/updates files from dist. Does NOT delete existing bucket files.

### Option 2: gsutil cp

```bash
gsutil -m cp -r dist/* gs://YOUR_BUCKET_NAME/
```

### Why `/rank` must be uploaded with Content-Type

Extensionless files (e.g. `rank`, `planner`) get default GCS Content-Type (`application/octet-stream`) when uploaded via `rsync`. Browsers then offer them as downloads instead of rendering HTML. The deploy script overwrites `rank`, `rank2`, `prices2.html`, `games2.html`, `planner`, and `planner2.html` with `gsutil cp -h "Content-Type:text/html; charset=utf-8"` so each object is stored with correct metadata from the start; `setmeta` and CDN invalidation run afterward as a backup. Without this, some users (e.g. CDN edges or caches that saw the object before metadata was fixed) can keep getting a download.

### Option 3: Use the deploy script

Edit `package.json` and set your bucket name in the `deploy:gcs` script, then run:

```bash
npm run deploy:gcs
```

## Access the app

- Direct URLs: `https://storage.googleapis.com/YOUR_BUCKET_NAME/rank2.html`, `.../games2.html`, `.../prices2.html`, `.../planner`, `.../planner2.html`
- Or your custom domain if configured.

## SPA routing (optional)

The app uses client-side routing (e.g. `/123` for manager IDs). GCS static hosting returns 404 for unknown paths. To support deep links:

1. Use **Cloud CDN + Load Balancer** with a URL rewrite to `rank2.html` for 404s, or
2. Add a **custom 404 page** in GCS that redirects to `rank2.html` (limited support).

For the main entry flow (`/rank2.html`), no extra setup is needed.
