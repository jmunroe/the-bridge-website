# The Bridge — public website

Static website for [The Bridge](https://thebridgehuntsville.ca), an independent
congregation in Huntsville, Ontario.

This replaces the WordPress + MySQL stack that had been running on the church's
DigitalOcean droplet. That stack caused three multi-week outages in 2026 and the
site is not dynamic enough to justify a database. See [PLAN.md](./PLAN.md) for
the migration plan and the reasoning.

**This is the public site.** The members' app (bulletins, planning, directory)
is a separate project — [`the-bridge-app`](https://github.com/jmunroe/the-bridge-app).

## Stack

| | |
|---|---|
| Framework | [Astro](https://astro.build) 7 — static output, no JS shipped by default |
| Styling | Tailwind CSS 4 |
| Content | Markdown in `src/content/`, typed via content collections |
| Hosting | Apache on the existing DigitalOcean droplet, `rsync` deploy |

## Getting started

```bash
npm install
npm run dev          # http://localhost:4321
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Static build into `dist/` |
| `npm run preview` | Serve the built site locally |
| `npm run check` | Type-check `.astro` and `.ts` files |
| `npm run extract` | Pull content out of the old WordPress site (see below) |
| `npm run deploy` | Build and rsync to the droplet |

## Content

Pages and posts live in `src/content/` as markdown with typed frontmatter
(`src/content.config.ts`). Facts that appear in more than one place — address,
service times, email, colours — live in **`src/site.config.ts`**; change them
there, not in the templates.

Everything imported from WordPress is written with `draft: true`. Nothing
appears on the site until a human reviews it and flips the flag.

### Re-running the extractor

```bash
npm run extract                 # safe: never overwrites an existing file
npm run extract -- --dry-run    # show what it would do
npm run extract -- --force      # overwrite, discarding hand edits
```

It reads the old site's WordPress REST API, converts posts and pages to
markdown, and downloads referenced images into `public/wp-content/uploads/`,
preserving the original paths so old image URLs keep resolving.

It also flags near-duplicate posts. The old site used the `postie` plugin to
turn emails into posts, and re-sending a reworded announcement created a new
post each time — there are five "Welcome to our new location!" posts, three of
them within 12 minutes. Posts sharing a title within 14 days are marked
`SUPERSEDED by <slug>` so the newest wording wins. Nothing is deleted.

> The extractor needs the old WordPress site to be reachable. Once it is
> decommissioned, `src/content/` is the record — the extractor is kept for
> provenance, not because it can be re-run forever.

## Deploying

```bash
./scripts/deploy.sh --dry-run   # preview the file changes
./scripts/deploy.sh
```

Builds, checks the droplet has at least 500 MB free, then rsyncs `dist/` to
`/var/www/thebridgehuntsville` — deliberately *not* the old WordPress root, so
both can coexist during cutover and rollback is a one-line vhost change.

The Apache vhost is in [`deploy/`](./deploy/) with install instructions at the
top of the file.

## Layout

```
src/
  site.config.ts        church facts — address, times, email, colours
  content.config.ts     collection schemas
  content/
    pages/              long-form pages, served at their `permalink`
    posts/              news/announcements
  layouts/Base.astro    <head>, header, footer
  components/           Header, Footer
  pages/                routes — index, about, contact, news, 404, rss
  styles/global.css     Tailwind theme + .prose-bridge typography
scripts/
  extract-wordpress.mjs one-way import from the old site
  deploy.sh             build + rsync
deploy/                 Apache vhost
```
