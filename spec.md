# Project: ATELIER — Local Digital Asset Library & Outfit/Scene Builder (MVP)

## 1. Overview & Constraints
Build a 100% local-first full-stack web application for managing digital fashion/scene reference assets (PNG/WebP), assembling full outfits/scenes via drag-and-drop or click, and generating final composite images through a vendor-agnostic AI API layer.
- **No cloud dependencies:** Run entirely on localhost using local PostgreSQL and local filesystem storage (`public/uploads/`).
- **No authentication or analytics** in this MVP.

## 2. Tech Stack
- **Framework:** Next.js (App Router, TypeScript, Tailwind CSS)
- **Database:** Local PostgreSQL (`pg` connection pool via `DATABASE_URL` in `.env.local`)
- **File Storage:** Local disk (`public/uploads/` for assets, `public/generations/` for AI outputs)
- **Icons:** `lucide-react`

## 3. Core Features

### A. Asset Library & Outfit/Scene Builder (`/`)
- **Gallery Grid:** Displays all non-archived assets from PostgreSQL with preview thumbnails, slot badges, color swatches, and material/vibe tags.
- **Filtering & Sorting:**
  - Filter by `category` (`apparel`, `accessory`, `background`, `prop`), `slot`, `style`, `material`, `vibe`, and live text search.
  - Sort by newest, name, style, color, material, or vibe.
- **Dual Selection UX:**
  - **Drag & Drop:** Drag any asset card from the gallery and drop it into the Outfit Builder panel.
  - **`+ Add` Button:** Every asset card has an `+ Add` / `✓ Added` toggle button.
- **Slot Logic:**
  - Single-occupancy slots (`top`, `skirt`, `dress`, `shoes`, `background`) replace the existing item in that slot when a new one is added.
  - Multi-occupancy slots (`accessory`, `bag`, `jewelry`, `prop`, `table`, `chair`) allow multiple items simultaneously.
- **Live Prompt Compiler:** Automatically generates an editable studio photography prompt combining all selected assets' names, colors, materials, styles, and vibes, with a one-click **Copy** button.
- **Save Outfit:** Saves the current selection and compiled prompt into `outfits` and `outfit_assets`.

### B. Admin Asset Manager Dashboard (`/admin`)
- **Create (Upload):** Form to upload PNG or WebP files (validated server-side) with metadata (`name`, `category`, `slot`, `style`, `color_name`, `color_hex`, `material`, `vibe`, comma-separated `tags`). Saves file to `public/uploads/` and inserts record into `assets`.
- **Read:** Searchable, filterable table of all assets with thumbnails.
- **Update:** Inline or modal editing for all asset metadata fields.
- **Delete / Archive:** Soft-delete (`is_archived = true`) by default so saved outfits don't break, plus an optional permanent delete that removes the DB row and local file.

### C. Vendor-Agnostic AI Generation Layer (`/api/generate`)
- Single unified endpoint: `POST /api/generate` accepting `{ provider, model, outfitId, prompt, referenceFiles }`.
- Implement a clean **Provider Adapter Pattern** in `lib/ai-providers/` so new vendors can be added without touching frontend code:
  1. `gemini` (Google Gemini image generation — reads local reference images as base64 for multimodal input)
  2. `openai` (OpenAI image generation API)
  3. `local-sd` (Local Forge / Automatic1111 `/sdapi/v1/txt2img` endpoint)
- Save generated PNGs to `public/generations/` and log every render in the `generations` table.
- UI includes a provider dropdown, editable prompt box, **Generate** button, loading state, and a preview/download panel for the rendered image.

## 4. API Endpoints
- `GET /api/assets` — List active assets (supports query filters)
- `POST /api/assets` — Multipart upload (PNG/WebP) + insert into DB
- `PATCH /api/assets/[id]` — Update asset metadata or archive status
- `DELETE /api/assets/[id]` — Soft-archive or hard-delete asset + local file
- `GET /api/outfits` & `POST /api/outfits` — List and save outfits with `outfit_assets`
- `POST /api/generate` — Run vendor-agnostic AI generation and record in `generations`