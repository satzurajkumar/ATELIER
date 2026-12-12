# ATELIER — Digital Asset Library & Outfit Builder

A local-first full-stack web application built with **Next.js 16 (App Router, TypeScript, Tailwind CSS)** and **PostgreSQL** for organizing fashion & scene reference assets, discovering assets via **neural semantic search**, assembling cohesive outfits/scenes, and rendering images through a vendor-agnostic AI provider layer.

---

## Key Features

- **Reference Asset Library (`/`)**
  - Netflix-style horizontal category shelves with dedicated category views (`apparel`, `accessory`, `background`, `prop`, `pose`).
  - Personalized **Recommended** ranking driven by user taste profiles, asset usage telemetry, and active look co-occurrence.
  - **Semantic Search Engine** with three modes (`Hybrid AI`, `Vector`, `Exact`) powered by local 384-dim `Xenova/all-MiniLM-L6-v2` embeddings in PostgreSQL (`asset_embeddings`), with automatic upgrade to native `pgvector` HNSW `<=>` indexing when available.
- **Outfit & Scene Builder + Live Prompt Compiler**
  - Click `+ Add` or drag and drop assets onto the builder canvas with single-occupancy vs. multi-occupancy slot rules.
  - Compiles structured garment, accessory, pose, prop, and backdrop metadata into an editable studio prompt and saves looks to PostgreSQL.
- **Multi-Provider AI Studio (`/api/generate`)**
  - Pluggable adapter pattern in `lib/ai-providers/` supporting **Google Gemini** (`gemini-3.1-flash-image`), **Replicate** (`google/nano-banana-2.1`), **OpenAI Images** (`gpt-image-1`, `dall-e-3`), and **Local Stable Diffusion** (Forge / Automatic1111).
- **Role-Based Asset Manager (`/admin`)**
  - Category-aware metadata forms, automatic `sharp` image conversion middleware (`PNG` for transparent items, `WebP` for full-frame backdrops/poses, with manual override), and `admin`-only **Batch ZIP** import with sidecar JSON support.
  - User role management (`admin`, `contributor`, `user`) and Semantic Vector Index status/rebuild controls.
- **User Profiles & Admin Analytics (`/profile`, `/analytics`)**
  - Session-cookie authentication (`atelier_session`), taste preference tagging, learned interest tracking, and an `admin`-only Analytics dashboard tracking visits, DAU/WAU/MAU, retention cohorts, and catalog usage.

---

## Tech Stack

- **Framework:** Next.js `16.5.1` (App Router, Turbopack, React `19`)
- **Database:** PostgreSQL (`pg`) with optional `pgvector` (`vector(384)` + HNSW)
- **Image Processing & Batch:** `sharp`, `jszip`
- **Embeddings:** `@huggingface/transformers` (`Xenova/all-MiniLM-L6-v2`, optional Gemini / OpenAI 384-dim embeddings)
- **Icons:** `lucide-react`

---

## Getting Started

### 1. Prerequisites
- Node.js `20+`
- Local PostgreSQL (`15+` or `17`) running with a database (e.g. `atelier`)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment
Copy `.env.local.example` to `.env.local` and set your PostgreSQL connection string and any AI provider keys you plan to use:
```bash
cp .env.local.example .env.local
```

Key variables in `.env.local`:
- `DATABASE_URL` — PostgreSQL connection URL (e.g. `postgresql://postgres:postgres@localhost:5432/atelier`)
- `GEMINI_API_KEY`, `OPENAI_API_KEY`, `REPLICATE_API_TOKEN`, `LOCAL_SD_URL` — optional image generation providers
- `EMBEDDING_PROVIDER` — `local` (default `Xenova/all-MiniLM-L6-v2`), `gemini`, `openai`, or `auto`
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` — optional automatic Main Admin seed (otherwise sign up as the first user at `/signup` to claim Main Admin)

### 4. Initialize the Database Schema
Run `schema.sql` against your PostgreSQL database:
```bash
psql "$DATABASE_URL" -f schema.sql
```
*(ATELIER also runs idempotent table/index checks at startup via `ensureStudioSchema()`.)*

### 5. Run the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Roles & Permissions

| Role | Access |
| :--- | :--- |
| **`admin`** | Full access: Outfit Builder, AI Studio, manual & Batch ZIP asset uploads, permanent delete, User Role management, Vector Index rebuilds, and `/analytics` |
| **`contributor`** | Outfit Builder, AI Studio, and Contributor Studio (`/admin`) with **manual 1-by-1 uploads only** and editing/archiving their own uploaded assets |
| **`user`** | Outfit Builder, Semantic Search, Saved Outfits, AI Studio renders, and personal `/profile` |

---

## Optional `pgvector` HNSW Upgrade

ATELIER automatically stores 384-dimensional embeddings in `asset_embeddings.embedding_array` (`DOUBLE PRECISION[]`) so semantic search works immediately on standard PostgreSQL installations without system extensions.

If your PostgreSQL server has `pgvector` installed (either natively on PostgreSQL 17, via `pgvector/pgvector:pg17` Docker, or on a hosted Postgres provider), ATELIER automatically detects `pg_available_extensions` for `vector`, creates `embedding vector(384)` + `idx_asset_embeddings_hnsw`, backfills existing vectors, and switches semantic queries to native `<=>` cosine distance. Click **Rebuild All** in `/admin` or restart the server after enabling `pgvector`.

---

## Verification Commands

```bash
npm run lint
npx tsc --noEmit
npm run build
```
