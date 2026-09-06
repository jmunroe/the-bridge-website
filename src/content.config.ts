import { defineCollection } from 'astro:content';
import { z } from 'zod';
import { glob } from 'astro/loaders';

/**
 * Both collections are populated by scripts/extract-wordpress.mjs and then
 * hand-edited. The `wordpress` block records provenance so we can always trace
 * a page back to the post it came from, and re-run the extractor without
 * clobbering edits (it skips files that already exist unless --force).
 */
const wordpress = z
  .object({
    id: z.number(),
    link: z.string().url(),
    slug: z.string(),
    extractedAt: z.string(),
  })
  .optional();

const pages = defineCollection({
  loader: glob({ base: './src/content/pages', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    /** Path this is served at, e.g. "/about/". Preserves old permalinks. */
    permalink: z.string().startsWith('/'),
    draft: z.boolean().default(false),
    order: z.number().default(99),
    wordpress,
  }),
});

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    description: z.string().optional(),
    hero: z.string().optional(),
    draft: z.boolean().default(false),
    wordpress,
  }),
});

export const collections = { pages, posts };
