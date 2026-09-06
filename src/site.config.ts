/**
 * Single source of truth for the facts that appear in many places
 * (header, footer, contact page, structured data).
 *
 * Every value here was lifted from the WordPress site on 2026-09-06.
 */
export const site = {
  name: 'The Bridge',
  tagline: 'A church in Huntsville, Ontario',
  url: 'https://thebridgehuntsville.ca',
  description:
    'The Bridge is an independent congregation in Huntsville, Ontario. ' +
    'We are followers of Jesus Christ seeking to worship and serve God, together.',

  // The church moved here from 21 Veterans Way (Royal Canadian Legion Branch
  // 232). The old WordPress /contact/ page was never updated and still showed
  // the Legion address and a map of it; James confirmed 2026-09-06 that the
  // move is real and every reference to Veterans Way should be gone. The stale
  // page and its map images were deleted rather than migrated, and the older
  // posts that advertise the Legion are held as permanent drafts.
  address: {
    line1: '15 Cann Street',
    city: 'Huntsville',
    province: 'ON',
    note: 'The old Freshco location — also home to The Table thrift store and food bank.',
    isMailingAddress: false,
    mapQuery: '15 Cann Street, Huntsville, ON',
  },

  services: {
    day: 'Sunday',
    coffeeFrom: '10:00 am',
    worshipAt: '11:00 am',
    summary: 'Coffee from 10, worship at 11 am',
  },

  email: 'Info@TheBridgeHuntsville.ca',

  // The members' app (#120). Kept noindex; linked, not promoted.
  // This must match the app's actual deploy URL — it is referenced in
  // the-bridge-app's netlify.toml. Do not guess it: thebridgeapp.netlify.app is
  // an unrelated person's site that also returns 200.
  appUrl: 'https://thebridgehuntsville.netlify.app',

  // Carried from the Neve theme so the new site stays recognisable.
  colors: {
    primary: '#226f55',
    secondary: '#eebb44',
    dark: '#021d09',
  },
} as const;

export type Site = typeof site;
