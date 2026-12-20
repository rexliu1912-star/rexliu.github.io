<div align="center">
  <img alt="Rex Liu" src="public/avatar.png" width="90" />
</div>

<h1 align="center">rexliu.io</h1>

<div align="center">
  <p><strong>Stay Invested in the Game · Investing · Wealth · Life OS</strong></p>
  <p>Investing across cycles since 2017. Data charts &amp; frameworks on wealth, asset allocation, and staying invested — equities, BTC, gold &amp; cash. Also tracking @snek.</p>
</div>

---

## What This Is

This is the personal website of **Rex Liu** (`@rexliu`) — an ex-PM and 2017 cycle survivor writing in English and Chinese on wealth, asset allocation, research monographs, and living freely on the road.

It's a compounding record of how I think, what I build, and what holds up across cycles.

---

## Four Evergreen Pillars

| Pillar | Focus | Home on Site |
|--------|-------|--------------|
| **A · Wealth Ladder** | How asset allocation shifts across net-worth rungs | `/posts/` |
| **B · Cross-Asset Chartbook** | Historical data across equities, BTC, gold &amp; cash | `/portfolio/` &amp; `/posts/` |
| **C · Authority Distilled** | Research memos, master interviews &amp; classic books | `/library/` &amp; `/posts/` |
| **D · Balance Sheet &amp; Life Choices** | Freedom, cycle discipline &amp; lived annual reviews | `/posts/` &amp; `/travel/` |

---

## Key Sections

| Section | What It Is |
|---------|-----------|
| **Archive** (`/posts/`) | Bilingual essays &amp; research monographs (`All / EN / 中文` filter, year grouping, pagination) |
| **Tags** (`/tags/`) | Full topic index across essays |
| **Lab** (`/lab/`) | Interactive tools, Player Stats, Visual Thinking experiments, and daily Builder's Log |
| **OS** (`/os/`) | Investment frameworks, 4 Evergreen Pillars, writing rules, Life OS &amp; current public stack |
| **Library** (`/library/`) | Books, films &amp; shows synced from WeRead (thoughts &amp; progress, no raw highlights) |
| **Portfolio** (`/portfolio/`) | Asset buckets, regime model &amp; conviction theses — no amounts, no trade history |
| **Travel** (`/travel/`) | Interactive digital nomad atlas |
| **X Growth** (`/x-growth/`) | Public weekly X metrics dashboard |

---

## Design & Reading Experience

- **Warm-paper editorial system**: Serif typography, generous whitespace, semantic CSS tokens across light / dark / rainy moods, and brand purple (`#8953d1` / `#a175e8`).
- **Bilingual EN / 中文**: Persistent `localStorage("rex-lang")` + `html[data-lang]` switching with instant `rex-lang-change` updates across nav, search, comments, and archive filters.
- **Magazine mode**: Two-column layout powered by [@chenglou/pretext](https://github.com/chenglou/pretext).
- **Quick Search**: `Cmd/Ctrl + K` or `/` opens Pagefind search with empty-query Quick Jump links.
- **AEO / GEO ready**: Unified JSON-LD `@graph`, bespoke `1200×630` OG title cards for English text-only posts, clean RSS excerpts, `/llms.txt`, and build-time `/llms-full.txt`.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Astro 7](https://astro.build) (`7.4.2`) |
| Styling | Tailwind CSS v4 |
| Content | MDX + Astro Content Collections |
| Search | [Pagefind](https://pagefind.app) (static, zero backend) |
| Comments | Waline |
| Hosting & CDN | Cloudflare Pages + R2 (`cdn.rexliu.io`) |
| Live State | Convex (nudge counter, public portfolio sync) |
| Reading Mode | [@chenglou/pretext](https://github.com/chenglou/pretext) |
| Agent Workflow | Hermes domain-specialized agents, 19 tracked authority sources, Rex Ink voice kernel |

---

## Architecture

```text
rexliu.io (Cloudflare Pages)
    └── GitHub: rexliu1912-star/rexliu.github.io

cdn.rexliu.io (Cloudflare R2)
    └── Bucket: rexliu-cdn (APAC)
    └── Content: /images/posts/, /images/travel/, /music/
```

### Project Structure

```text
src/
├── pages/          # Routes (posts, tags, lab, os, library, portfolio, travel, x-growth)
├── content/        # Content collections
│   ├── post/       # Essays & research monographs
│   ├── builder-log/# Daily build dispatches
│   ├── projects/   # Lab project cards
│   └── tag/        # Tag metadata
├── components/     # UI components (Header, Footer, Search, LanguageToggle, blog/, lab/)
├── layouts/        # Base, BlogPost
├── i18n/           # Bilingual UI dictionary & language detection helpers
├── styles/         # Global CSS tokens & component styles
└── utils/          # Animations, OG image generation, post scoring, dates
public/             # Static assets (avatar, covers, downloads, llms.txt)
```

---

## Quick Start

Requires Node `>=22.23.4` (verified with Node `v24.11.1`) and `pnpm`.

```bash
pnpm install
pnpm dev        # → http://localhost:4321
pnpm check      # astro check && biome check
pnpm build      # prebuild model/privacy check → astro build → pagefind
pnpm preview    # preview ./dist locally
```

---

## Content on CDN

Article cover images and travel photos are served from Cloudflare R2:

```bash
~/clawd/scripts/cdn-upload.sh ./your-image.png \
  --prefix images/posts --key images/posts/your-image.png --verify

~/clawd/scripts/cdn-upload.sh ~/clawd/inbox/dalian/*.jpg --name dalian --verify
# → https://cdn.rexliu.io/images/travel/dalian-1.jpg …

~/clawd/scripts/cdn-upload.sh --check
```

Credentials resolve at runtime outside this repository. Reference uploaded assets as `https://cdn.rexliu.io/images/posts/your-image.png`.

---

## About Rex

- **@rexliu** on X — Investing across cycles since 2017; equities, BTC, gold &amp; cash; also tracking `@snek`
- Ex-PM (10+ years), sovereign individual, building and writing in public
- Digital nomad with family

→ [rexliu.io](https://rexliu.io) · [X / @rexliu](https://x.com/rexliu) · [RSS](https://rexliu.io/rss.xml)

---

## License

MIT — fork it, learn from it, build your own version.

