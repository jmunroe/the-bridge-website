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

  // ⚠️ CONFLICT CARRIED OVER FROM WORDPRESS — needs confirming before launch.
  // The old /contact/ page still said "21 Veterans Way (Royal Canadian Legion
  // Branch 232)", but the newest posts (2026-04-19 onward, "Welcome to our new
  // location!") announce a move to 15 Cann Street. The newer one is used here.
  // See PLAN.md "Content decisions needed".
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
  appUrl: 'https://thebridgeapp.netlify.app',

  // Carried from the Neve theme so the new site stays recognisable.
  colors: {
    primary: '#226f55',
    secondary: '#eebb44',
    dark: '#021d09',
  },
} as const;

export type Site = typeof site;
