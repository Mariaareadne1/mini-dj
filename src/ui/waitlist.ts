/** The part after tally.so/r/ in the form's link. Signups go to Maria's own Tally account. */
const FORM = import.meta.env.VITE_WAITLIST_FORM ?? '';

/** The form comes from another site, so nothing is asked of it until someone opens the waitlist. */
export function addWaitlist(opener: HTMLButtonElement, dialog: HTMLDialogElement, place: HTMLElement) {
  opener.hidden = !FORM;
  if (!FORM) return;
  const open = () => {
    if (dialog.open) return;
    if (!place.firstChild) {
      const frame = document.createElement('iframe');
      frame.src = `https://tally.so/embed/${FORM}?alignLeft=1&hideTitle=1&transparentBackground=1`;
      frame.title = 'Waitlist sign-up';
      place.append(frame);
      const link = document.createElement('a');
      link.href = `https://tally.so/r/${FORM}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Open the form on its own page';
      place.append(link);
    }
    dialog.showModal();
  };
  opener.addEventListener('click', open);
  // A link ending in #waitlist opens it straight away. Closing clears that, so the link works again.
  const linked = () => {
    if (location.hash === '#waitlist') open();
  };
  addEventListener('hashchange', linked);
  dialog.addEventListener('close', () => {
    if (location.hash === '#waitlist') history.replaceState(null, '', location.pathname + location.search);
  });
  linked();
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}
