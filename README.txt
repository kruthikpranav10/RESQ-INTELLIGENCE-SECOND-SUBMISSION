RESQ INTELLIGENCE — NETLIFY MANUAL UPLOAD

This folder is a prebuilt static frontend. It does not require Node.js, npm, a local build, or GitHub.

NETLIFY FRONTEND UPDATE
1. Open your existing Netlify project.
2. Open Deploys.
3. Find the manual deploy / drag-and-drop upload area.
4. Drag the CONTENTS of this NETLIFY-UPLOAD folder (index.html, app.js, styles.css, _redirects) into the upload area. You may also drag the folder itself if Netlify accepts it.
5. Wait for the production deploy to finish. Your existing site URL should remain unchanged.

IMPORTANT: AI analysis requires the separate FastAPI backend. Netlify only hosts this frontend.

BACKEND SETUP (Railway or another Python host)
1. Deploy the RESQ-INTELLIGENCE/backend folder as a Python service using its Dockerfile.
2. Configure these backend environment variables:
   GEMINI_API_KEY = your private Google Gemini API key
   GEMINI_MODEL = gemini-2.5-flash (or a model available to your key)
   YOLO_MODEL = yolo11n.pt
   FRONTEND_ORIGIN = https://YOUR-EXISTING-SITE.netlify.app
   DATABASE_PATH = /data/resq.db
   MAX_UPLOAD_MB = 12
3. Attach a persistent volume at /data so SQLite records and uploaded images survive restarts. For full persistence, also ensure the backend upload directory is on a persistent volume (set RESQ_UPLOAD_DIR=/data/uploads if using the updated backend).
4. Confirm https://YOUR-BACKEND/health returns {"status":"ok"}.
5. Open your Netlify website, go to Settings > Settings (gear) > enter the public HTTPS FastAPI backend URL, and click Save and test connection.
6. The site should show API ONLINE. Then test with a small JPG or PNG.

SECURITY
- Never put GEMINI_API_KEY into Netlify, browser JavaScript, or any variable beginning VITE_.
- Set FRONTEND_ORIGIN to the exact Netlify origin. If you use a custom domain, include that origin too.
- All AI observations require human review. This tool does not contact or dispatch emergency services.

CURRENT IMPLEMENTATION LIMITATIONS
- The database is SQLite for this deployable MVP; database/schema.sql is a Supabase schema reference, not a connected Supabase service.
- YOLO detects its pretrained object classes; it does not itself detect flood extent or structural damage.
- Gemini visual observations depend on backend API configuration.
- Map pins use only operator-entered incident coordinates. No image-to-GPS transformation, live satellite feed, verified road network, population dataset, facility registry or live resource feed is connected.
- What-if planning is a simulation only, not route optimisation or dispatch.
