/** The part after tally.so/r/ in the form's link. Signups go to Maria's own Tally account. */
export const FORM = '7XoopP';

/** Links shared before the waitlist had its own page end in #waitlist. They go straight there. */
export function followOldLink() {
  if (location.hash === '#waitlist') location.replace(new URL('waitlist/', location.href.split(/[?#]/)[0]));
}
