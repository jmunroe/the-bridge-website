# Migration plan — WordPress → static site

Status: **live.** WordPress retired 2026-09-06; the static site serves
thebridgehuntsville.ca. Remaining work is decommissioning and content.
Last updated 2026-09-06.

Tracked in `jmunroe/the-bridge-app` under the `website` label:
[#117](https://github.com/jmunroe/the-bridge-app/issues/117) (archive WordPress),
[#118](https://github.com/jmunroe/the-bridge-app/issues/118) (static site),
[#119](https://github.com/jmunroe/the-bridge-app/issues/119) (mail),
[#120](https://github.com/jmunroe/the-bridge-app/issues/120) (link the app),
[#121](https://github.com/jmunroe/the-bridge-app/issues/121) (droplet).

---

## Why

The WordPress stack has failed three times in 2026, each time silently, each
time for weeks:

| When | Down | Cause |
|---|---|---|
| July 2026 | 4 weeks | Bulk plugin upgrade (Matomo) exhausted RAM on a 1 GB box with no swap; OOM killer took Apache, which had no `Restart=` |
| Aug 2026 | 8 days | Root filesystem full — ~10.5 GB of MySQL binary logs |
| Sep 2026 | 2 days | Same again — 9.8 GB of binlogs across 105 files |

The September root cause was traced by decoding the binlog: **Matomo's archiving
churns INSERT/DELETE over its `wp_matomo_archive_*` tables**, and in ROW format
every change is fully logged. It generated 6.1 GB of binary log in a single day
while the tables themselves stayed around 1 MB each.

So the same plugin is behind two of the three outages, and the database is doing
enormous write work to serve a site whose actual content is **13 pages and 33
posts, most of them short announcements**. There is nothing here that needs PHP
or MySQL.

Removing WordPress removes: the binlog growth, the OOM risk, the unpatched-CMS
attack surface, and the certificate/plugin maintenance treadmill.

---

## Target architecture

```
Visitor ──HTTPS──> Apache (droplet) ──> /var/www/thebridgehuntsville  (static files)

Author ──git push──> GitHub ──> (manual) ./scripts/deploy.sh ──rsync──> droplet
```

Postfix/Dovecot stay exactly as they are. **Mail is untouched by this work** —
that is the point of deploying to the same box rather than moving hosts.

### Why the droplet and not Netlify

#118 originally recommended Netlify, and on the merits it is the better host —
no server to patch, free TLS, deploy on push. It was not chosen because:

- **DNS is not ours.** The domain and the Rackspace DNS are in John Sinton's
  accounts (#116, #122). Netlify needs apex/`www` records repointed; that is a
  request to a third party and a coordination step we do not control.
- **MX risk.** Repointing the apex while leaving MX alone is easy to get subtly
  wrong, and getting it wrong breaks church email.
- **The box has to exist anyway** for mail, so "one less server" is not on offer.

Serving static files from Apache costs almost nothing on a box already running.
Revisit after #116/#122 resolve ownership — moving a static site to Netlify
later is a DNS change and nothing more, which is exactly the point.

---

## Phases

### Phase 0 — Stabilise the box ✅ done 2026-09-06

- [x] Recover from the September outage (purge binlogs, restart MySQL)
- [x] ~~Disable MySQL binary logging~~ — **moot.** MySQL was stopped and
      disabled on 2026-09-06, so there is no database on the box to generate
      binlogs at all. The failure mode is gone rather than mitigated.
- [x] Removed the `mysql` service check and the binlog check from
      `bridge-healthcheck` so retiring MySQL does not cause a permanent false
      alarm. Backup at `/usr/local/sbin/bridge-healthcheck.bak-2026-09-06`.
- [ ] **Still open:** at 100% disk the healthcheck cannot write its own state
      files (`disk.state` was left zero-length), so "alert on state change" goes
      unreliable exactly when it matters. Write state to a small tmpfs, or
      tolerate a failed write.

### Phase 1 — Archive ✅ done (#117)

- [x] Extract all pages and posts to markdown (`npm run extract`)
- [x] Download referenced images (34 files) into `public/wp-content/uploads/`
- [ ] **DigitalOcean snapshot** — *cannot be done from here.* The droplet is in
      John's DO account and there is no API token available over SSH. Do it from
      the DO console before the Phase 4 deletions. The file archive below is a
      complete restore path in the meantime.
- [x] `mysqldump` the WordPress database, pulled off the box
- [x] Tarball `/var/www/html` — the full uploads directory, not just the
      referenced images. All four archives checksum-verified after transfer and
      stored in `archive/wordpress-retirement-2026-09-06/` (gitignored).
- [ ] Decide what to do with `download-monitor` files (4 downloads, 3 PDFs) —
      possibly past bulletins
- [ ] Decide what to do with the 3 mp4 + 1 mov in uploads (worship recordings)

### Phase 2 — Build the site ✅ done

- [x] Scaffold Astro + Tailwind, palette carried over from the Neve theme
- [x] Home, About, Contact, News index, post pages, 404, RSS, sitemap
- [x] Extractor with provenance frontmatter and duplicate detection
- [x] Apache vhost + deploy script
- [x] Reviewed the 22 distinct posts. **4 published**: the new-location
      announcement, both Coldest Night posts, and "Distinctiveness". The rest
      are held as drafts — they are dated "come this Sunday" notices, and six of
      them advertise the old address. Flip individually after review.
- [ ] Review `src/content/pages/support.md` (giving/money) and publish
- [x] Address conflict resolved — see below
- [ ] Real logo asset — currently the 192px favicon scaled down
- [ ] Photographs: the old site is thin on them. Worth asking the congregation.

### Phase 3 — Cut over ✅ done 2026-09-06

- [x] `npm run build` and review `dist/` locally
- [x] Create `/var/www/thebridgehuntsville` on the droplet, owned by `www-data`
- [x] First `./scripts/deploy.sh` — WordPress still live, nothing user-visible
- [x] Content staged and checked before the vhost was touched
- [x] Install the vhost, retire the WordPress one, reload Apache
- [x] Verified: apex, `www` and http redirects (301), TLS, `/about/`,
      `/contact/`, `/news/`, a post URL, `/rss.xml`, `/sitemap-index.xml`,
      404, and 410 on the retired WordPress endpoints
- [x] **Mail verified** — test through `postmaster@` relayed to Google,
      `status=sent`. Dovecot turned out not to depend on MySQL despite the
      `dovecot-sql.conf.ext` file (it is all comments; auth is PAM/passwd).
- [ ] Submit the new sitemap to Google Search Console

**Rollback:** the two old vhosts were regular files, not symlinks, so they were
moved to `/root/apache-retired-2026-09-06/` (copies also in `sites-available`).
To restore: put them back in `sites-enabled`, `a2enmod php8.0`,
`systemctl enable --now mysql`, reload Apache. `/var/www/html` and the MySQL data
directory are untouched. Keep it that way until Phase 4.

### Phase 4 — Decommission ← **next, once the site has held a couple of weeks**

- [x] `systemctl disable --now mysql` (done at cutover)
- [ ] Take the DigitalOcean snapshot first — see Phase 1
- [ ] Check `download-monitor`'s 4 downloads / 3 PDFs for past bulletins worth
      keeping before deleting the web root
- [ ] Remove the WordPress files
- [ ] Remove PHP and MySQL packages
- [ ] Reclaim the 7.6 GB `.ova` in `/var/sftp/uploads` if it is still unwanted
- [x] Simplify `bridge-healthcheck` — MySQL and binlog checks removed
- [ ] Update the gbrain page and close #117

---

## Content decisions needed

These are **not** things I can settle from the code. Each blocks Phase 2.

### 1. The meeting address ✅ resolved 2026-09-06

The old `/contact/` page still advertised **21 Veterans Way (Royal Canadian
Legion Branch 232)** with a map image of it. James confirmed the church has in
fact moved to **15 Cann Street** and that every reference to Veterans Way should
go. Actions taken:

- `src/site.config.ts` holds 15 Cann Street; `/contact/` is generated from it
- the extracted `pages/contact.md` was **deleted**, and `7ca6c-contact` added to
  the extractor's skip list so a re-run cannot put the wrong address back
- the four `21VeteransWayMap*.png` images were deleted
- six older posts that advertise the Legion are marked
  `draft: true # DO NOT PUBLISH` and stay in the repo as history only

### 2. What replaces `announce@`

Mail to `announce@thebridgehuntsville.ca` is delivered to a local mailbox, and
the WordPress `postie` plugin polls it every ~40 minutes and turns each message
into a front-page post. **A static site cannot do this.** Options:

- **Retire it.** Announcements move to the members' app, which already has
  announcement handling. The public site's news becomes a deliberate, edited
  thing rather than an email firehose. *This is the recommendation* — the
  duplicate-post mess in `src/content/posts/` is the direct result of the
  current workflow.
- **Keep it** by writing news as markdown and deploying. Higher friction, but
  the friction is what produces one good post instead of five drafts.
- **Rebuild it** — an inbox-to-git bridge. Real work; hard to justify for a
  site that posts roughly twice a month.

`announce@` must keep receiving mail either way until this is decided (#119).

### 3. Past worship recordings

`/services/` (page 1194, "Past worship services") is gated by `wp-members` and
returns only "You must be logged in to view this content." The recordings behind
it are members-only, so they do **not** belong on the public site. They should
move to the members' app (#120), or the page becomes a link to it.

Also relevant: `jetpack-videopress` was in use, so some video may be hosted
off-box and will need re-homing.

### 4. Giving / donations

`src/content/pages/support.md` (the real `/support/` page, 3,842 characters on
how money works at The Bridge) came across cleanly and should probably be
published. The separate Neve demo "Donate" page was filler and was dropped.
Confirm there is no live payment integration being lost.

### 5. Two more near-duplicates the heuristic missed

It groups by title, so these were not caught — they need a human eye:

- `christ-is-risen-celebrate-with-us` vs `christ-is-risen-celebrate-with-us-easter-sunday`
- `we-were-snowed-out-last-sunday-by-admin` vs `no-subject-2` (same event,
  different titles — one arrived from postie with no subject line)

---

## What was deliberately dropped

Neve starter-theme filler that was never the church's content: `sample-page`,
`7ca6c-projects`, `7ca6c-projects-details`, `7ca6c-terms-and-privacy`,
`7ca6c-donate`. Empty pages: `home`, `no-access`, `news`.

Worth knowing: `7ca6c-contact` was **not** dropped despite the prefix — that
demo page had been edited in place to hold the real contact details. The prefix
is not a safe signal, which is why the skip list is explicit and per-slug.

---

## Open questions

- Should the site be bilingual or is English only fine? (Assumed English only.)
- Is there a Google Analytics / Matomo replacement wanted, or is dropping
  analytics entirely a feature? Matomo caused an outage; a static site can use
  Apache logs or nothing at all.
- Does the church want a contact *form*? On a static site that needs a third
  party. A `mailto:` link is what the old site had and it costs nothing.
- Who besides James can publish? If the answer is "someone non-technical", the
  git-based workflow needs either a CMS layer or an agreed hand-off.
