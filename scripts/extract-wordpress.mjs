#!/usr/bin/env node
/**
 * Pull content out of the old WordPress site into this repo.
 *
 * Uses the public WP REST API rather than scraping rendered HTML, so we get
 * clean source content plus real metadata (ids, permalinks, dates).
 *
 * It is deliberately re-runnable: by default it will not overwrite a markdown
 * file that already exists, so hand-edits survive a second run. Use --force to
 * overwrite, --dry-run to see what it would do.
 *
 *   node scripts/extract-wordpress.mjs [--force] [--dry-run] [--max-image-mb=10]
 *
 * Images are downloaded to public/wp-content/uploads/... , preserving the
 * original paths, so image URLs that appear in old content — and any external
 * hotlinks — keep resolving after the cutover.
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import TurndownService from 'turndown';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'https://thebridgehuntsville.ca';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const DRY = args.includes('--dry-run');
const MAX_IMAGE_MB = Number(
  (args.find((a) => a.startsWith('--max-image-mb=')) ?? '--max-image-mb=10').split('=')[1],
);

/**
 * Pages that should not come across. Checked by hand against the rendered
 * content on 2026-09-06 — note that some Neve demo pages were EDITED to hold
 * real church content (7ca6c-contact is the live /contact/ page), so the
 * "7ca6c-" prefix alone is not a safe signal.
 */
const SKIP_PAGE_SLUGS = new Set([
  // Untouched Neve starter-theme filler ("Heirloom franzen crucifix, shabby chic…").
  '7ca6c-projects',
  '7ca6c-projects-details',
  '7ca6c-terms-and-privacy',
  '7ca6c-donate',
  'sample-page',
  // The old /contact/ page. Its content is actively wrong — it advertises the
  // pre-2026 address at 21 Veterans Way — and src/pages/contact.astro replaces
  // it. Re-importing it would put the wrong address back in the repo.
  '7ca6c-contact',
  // The front page. Its content is hand-written in src/pages/index.astro so the
  // hero and the three pillars can be laid out properly; extracting it here too
  // would create a second route claiming "/".
  '7ca6c-home',
  // Empty.
  'home',
  'no-access',
  'news',
  // wp-members gated: the API returns only "You must be logged in to view this
  // content." The past worship recordings behind it belong in the members' app,
  // not the public site. See issue #120.
  'private-recordings-members-only',
]);

/**
 * WordPress slugs that make poor filenames. The permalink in frontmatter is
 * what actually decides the URL, so these are cosmetic only.
 */
const FILENAME_OVERRIDES = new Map([['7ca6c-contact', 'contact']]);

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
});
// WordPress wraps a lot of layout in divs; keep the text, drop the chrome.
turndown.remove(['script', 'style', 'noscript', 'iframe']);

const log = (...m) => console.log(...m);
const exists = (p) => access(p).then(() => true, () => false);

async function fetchAll(type) {
  const out = [];
  for (let page = 1; ; page++) {
    const url = `${SRC}/wp-json/wp/v2/${type}?per_page=100&page=${page}&status=publish`;
    const res = await fetch(url);
    if (res.status === 400) break; // past the last page
    if (!res.ok) throw new Error(`${type} page ${page}: HTTP ${res.status}`);
    const batch = await res.json();
    out.push(...batch);
    const total = Number(res.headers.get('x-wp-totalpages') ?? 1);
    if (page >= total) break;
  }
  return out;
}

/** Strip HTML to plain text, for descriptions. */
const toText = (html) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;|&#8216;/g, '’')
    .replace(/&#8230;/g, '…')
    .replace(/&#8211;/g, '–')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const yamlString = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Collect every uploads URL referenced in a chunk of HTML. */
function imageUrls(html) {
  const urls = new Set();
  const re = /https?:\/\/thebridgehuntsville\.ca(\/wp-content\/uploads\/[^\s"'()<>\\]+)/g;
  let m;
  while ((m = re.exec(html))) urls.add(m[1]);
  return [...urls];
}

const downloaded = new Map();
async function downloadImage(path) {
  if (downloaded.has(path)) return downloaded.get(path);
  const dest = join(ROOT, 'public', path.replace(/^\//, ''));

  if (!FORCE && (await exists(dest))) {
    downloaded.set(path, 'cached');
    return 'cached';
  }
  if (DRY) {
    downloaded.set(path, 'dry');
    return 'dry';
  }

  const res = await fetch(SRC + path);
  if (!res.ok) {
    log(`    ! image ${path}: HTTP ${res.status}`);
    downloaded.set(path, 'error');
    return 'error';
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const mb = buf.length / 1048576;
  if (mb > MAX_IMAGE_MB) {
    log(`    ~ skipped ${path} (${mb.toFixed(1)} MB > ${MAX_IMAGE_MB} MB cap)`);
    downloaded.set(path, 'toobig');
    return 'toobig';
  }
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  downloaded.set(path, 'ok');
  return 'ok';
}

async function writeEntry(dir, name, frontmatter, body) {
  const dest = join(ROOT, 'src', 'content', dir, `${name}.md`);
  if (!FORCE && (await exists(dest))) {
    log(`  = ${dir}/${name}.md (exists, kept)`);
    return false;
  }
  const fm = ['---', ...frontmatter, '---', '', body.trim(), ''].join('\n');
  if (DRY) {
    log(`  + ${dir}/${name}.md (dry run, ${fm.length} bytes)`);
    return true;
  }
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, fm);
  log(`  + ${dir}/${name}.md`);
  return true;
}

/** Turn "/wp-content/..." absolute site URLs into root-relative ones. */
const localiseLinks = (html) =>
  html.replaceAll(`${SRC}/wp-content/`, '/wp-content/').replaceAll(`${SRC}/`, '/');

async function run() {
  log(`Extracting from ${SRC}`);
  log(FORCE ? 'mode: FORCE (overwrites)' : 'mode: safe (keeps existing files)');
  if (DRY) log('mode: DRY RUN — nothing will be written');

  const [pages, posts] = await Promise.all([fetchAll('pages'), fetchAll('posts')]);
  log(`\nFetched ${pages.length} pages, ${posts.length} posts`);

  const now = new Date().toISOString();
  const stats = { pages: 0, posts: 0, skipped: 0, dupes: 0, images: 0 };

  log('\nPages:');
  for (const p of pages) {
    if (SKIP_PAGE_SLUGS.has(p.slug)) {
      log(`  - ${p.slug} (skipped: theme demo / plumbing)`);
      stats.skipped++;
      continue;
    }
    const html = p.content?.rendered ?? '';
    for (const u of imageUrls(html)) {
      if ((await downloadImage(u)) === 'ok') stats.images++;
    }
    const permalink = new URL(p.link).pathname;
    const title = toText(p.title?.rendered ?? p.slug);
    const body = turndown.turndown(localiseLinks(html));
    const filename = FILENAME_OVERRIDES.get(p.slug) ?? p.slug;
    const written = await writeEntry('pages', filename, [
      `title: ${yamlString(title)}`,
      `permalink: ${yamlString(permalink)}`,
      `description: ${yamlString(toText(p.excerpt?.rendered ?? '').slice(0, 160))}`,
      'draft: true # review before publishing',
      'wordpress:',
      `  id: ${p.id}`,
      `  link: ${yamlString(p.link)}`,
      `  slug: ${yamlString(p.slug)}`,
      `  extractedAt: ${yamlString(now)}`,
    ], body);
    if (written) stats.pages++;
  }

  // Postie created a new post for every inbound email, and the church often
  // re-sent the same announcement after rewording it — five "Welcome to our new
  // location!" posts exist, three of them within 12 minutes. So duplicates are
  // near-identical revisions, not byte-identical copies, and a content hash
  // will not catch them. Group by title within a short window instead and keep
  // the newest, which is the most polished wording (and the one the old home
  // page actually displayed). Nothing is deleted — earlier revisions are just
  // marked superseded so a human can confirm.
  const SUPERSEDE_WINDOW_DAYS = 14;
  log('\nPosts:');

  const normTitle = (t) => toText(t).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const byTitle = new Map();
  for (const p of posts) {
    const k = normTitle(p.title?.rendered ?? p.slug);
    if (!byTitle.has(k)) byTitle.set(k, []);
    byTitle.get(k).push(p);
  }

  /** slug -> slug that supersedes it */
  const superseded = new Map();
  for (const group of byTitle.values()) {
    if (group.length < 2) continue;
    const ordered = [...group].sort((a, b) => a.date.localeCompare(b.date));
    for (let i = 0; i < ordered.length - 1; i++) {
      const gapDays =
        (Date.parse(ordered[ordered.length - 1].date) - Date.parse(ordered[i].date)) / 86400000;
      // Only collapse posts close together in time; a title reused a year later
      // is far more likely to be a genuinely new announcement.
      if (gapDays <= SUPERSEDE_WINDOW_DAYS) {
        superseded.set(ordered[i].slug, ordered[ordered.length - 1].slug);
      }
    }
  }

  const sorted = [...posts].sort((a, b) => a.date.localeCompare(b.date));
  for (const p of sorted) {
    const html = p.content?.rendered ?? '';

    for (const u of imageUrls(html)) {
      if ((await downloadImage(u)) === 'ok') stats.images++;
    }

    const title = toText(p.title?.rendered ?? p.slug);
    const body = turndown.turndown(localiseLinks(html));
    const supersededBy = superseded.get(p.slug);
    const fm = [
      `title: ${yamlString(title)}`,
      `date: ${yamlString(p.date)}`,
      `description: ${yamlString(toText(p.excerpt?.rendered ?? '').slice(0, 160))}`,
    ];
    if (supersededBy) {
      fm.push(`draft: true # SUPERSEDED by ${supersededBy} — earlier wording of the same announcement`);
      stats.dupes++;
    } else {
      fm.push('draft: true # review before publishing');
    }
    fm.push(
      'wordpress:',
      `  id: ${p.id}`,
      `  link: ${yamlString(p.link)}`,
      `  slug: ${yamlString(p.slug)}`,
      `  extractedAt: ${yamlString(now)}`,
    );

    if (await writeEntry('posts', p.slug, fm, body)) stats.posts++;
  }

  log('\n--- summary ---');
  log(`pages written : ${stats.pages}`);
  log(`posts written : ${stats.posts}  (${stats.dupes} flagged as duplicates)`);
  log(`pages skipped : ${stats.skipped}`);
  log(`images saved  : ${stats.images}`);
  log('\nEverything is written with `draft: true`. Review each file, then flip');
  log('the flag to publish it. Nothing appears on the site until you do.');
}

run().catch((err) => {
  console.error('\nExtraction failed:', err.message);
  process.exit(1);
});
