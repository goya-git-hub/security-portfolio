// Front door behaviour. The page works without this file: the tabs are plain
// links, CSS shows the section named in the address, and the PDF link needs
// no script. This file adds:
//   1. Tabs with the tablist roles, arrow-key, Home and End keys, and an
//      address (#overview, #skills ...) that always names the open tab.
//      Each tab is a step in the browser history and has its own page title.
//   2. The résumé copy button.
//   3. A light/dark button, remembered until this browser tab closes.
// It sends nothing anywhere.

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---- 1. tabs ----------------------------------------------------------------

function setUpTabs() {
  const list = document.querySelector('[data-tablist]');
  const main = document.getElementById('main');
  if (!list || !main) return;

  const tabs = Array.from(list.querySelectorAll('a.tab[href^="#"]'));
  const panels = tabs.map((tab) => document.getElementById(tab.hash.slice(1)));
  if (tabs.length === 0 || panels.some((panel) => !panel)) return;

  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Sections');
  tabs.forEach((tab, i) => {
    const panel = panels[i];
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
  });

  const siteTitle = document.title;
  let selected = -1;

  function select(index, { focus = false, updateAddress = false, scroll = false } = {}) {
    selected = index;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panels[i].hidden = !on;
    });
    if (updateAddress && location.hash !== `#${panels[index].id}`) {
      history.pushState(null, '', `#${panels[index].id}`);
    }
    // The first tab is the front page, so it keeps the plain site title.
    document.title = index === 0 ? siteTitle : `${tabs[index].textContent.trim()} | ${siteTitle}`;
    if (focus) tabs[index].focus();
    if (scroll) {
      // If the reader had scrolled past the top of the panels, bring the new
      // panel's start into view under the sticky tabs.
      const top = panels[index].getBoundingClientRect().top;
      const tabsBottom = list.closest('header').getBoundingClientRect().bottom;
      if (top < tabsBottom) {
        panels[index].scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
      }
    }
  }

  /** Opens the tab that holds the element named in the address. */
  function showFromAddress(initial) {
    let id = '';
    try {
      id = decodeURIComponent(location.hash.slice(1));
    } catch {
      id = '';
    }
    // Back to the plain address opens Work, as a link to it would.
    const target = id ? document.getElementById(id) : initial ? null : panels[0];
    const index = target ? panels.findIndex((panel) => panel === target || panel.contains(target)) : -1;
    if (index === -1) {
      if (initial || selected === -1 || !target) {
        // No address, or one that names nothing: show Work.
        select(0);
      } else {
        // An address outside the tabs, such as the skip link's #main: keep
        // the open tab and put its name back in the address.
        history.replaceState(null, '', `#${panels[selected].id}`);
      }
      return;
    }
    select(index);
    // A link to something inside a tab, such as a ticket: open its folds too.
    for (let el = target; el && el !== panels[index]; el = el.parentElement) {
      if (el.tagName === 'DETAILS') el.open = true;
    }
    // On first load the browser has already scrolled to a section it could
    // see. On a later change of address the section was hidden when the
    // browser tried, so scroll to it now.
    if (!initial || target !== panels[index]) target.scrollIntoView({ block: 'start' });
    // A cross-tab link hides the original focus. Move it to the destination.
    if (!initial) {
      const focus = target.matches('details') ? target.querySelector('summary') : target;
      if (focus.tabIndex < 0) focus.tabIndex = -1;
      focus.focus({ preventScroll: true });
    }
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', (event) => {
      // Leave Cmd, Ctrl, Shift and middle clicks to the browser (new tab, new window).
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      select(i, { updateAddress: true, scroll: true });
    });
    tab.addEventListener('keydown', (event) => {
      // Leave shortcuts such as Alt+Left (Back) to the browser.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const last = tabs.length - 1;
      let next = -1;
      if (event.key === 'ArrowRight') next = i === last ? 0 : i + 1;
      else if (event.key === 'ArrowLeft') next = i === 0 ? last : i - 1;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = last;
      else if (event.key === ' ') next = i;
      if (next === -1) return;
      event.preventDefault();
      select(next, { focus: true, updateAddress: true, scroll: true });
    });
  });

  // Note in the history entry how far down the reader is, on every click and
  // when scrolling stops, so Back and Forward return to the same place.
  const savePlace = () => history.replaceState({ y: window.scrollY }, '');
  let timer;
  window.addEventListener('click', savePlace, true);
  window.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(savePlace, 150);
  }, { passive: true });
  window.addEventListener('hashchange', () => {
    showFromAddress(false);
    const place = history.state?.y;
    if (place !== undefined) window.scrollTo({ top: place, behavior: 'instant' });
  });
  // Reopening the current disclosure from a link does not fire hashchange.
  document.querySelectorAll('main a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (link.hash !== location.hash || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showFromAddress(false);
    });
  });
  main.classList.add('tabs-ready');
  showFromAddress(true);
}

// ---- 2. copy the resume as plain text --------------------------------------

function setUpCopy() {
  const button = document.querySelector('[data-copy-resume]');
  const status = document.querySelector('[data-copy-status]');
  if (!button || !status || !navigator.clipboard || !window.isSecureContext) return;

  let text = '';
  try {
    text = JSON.parse(button.dataset.text || '""');
  } catch {
    return;
  }
  if (!text) return;

  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = 'Résumé copied.';
    } catch {
      status.textContent = 'Copy blocked. Download the PDF instead.';
    }
  });
}

// Follow the system preference until the reader picks a theme. theme.js applies
// a stored pick on the next page, until this browser tab closes.
function setUpTheme() {
  const button = document.querySelector('[data-theme-toggle]');
  if (!button) return;
  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  function syncTheme() {
    const active = root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches;
    button.setAttribute('aria-pressed', String(active));
    button.title = active ? 'Switch to light mode' : 'Switch to dark mode';
  }
  button.addEventListener('click', () => {
    root.dataset.theme = button.getAttribute('aria-pressed') === 'true' ? 'light' : 'dark';
    // Storage can be blocked. The button then works for this page only.
    try { sessionStorage.setItem('theme', root.dataset.theme); } catch {}
    syncTheme();
  });
  dark.addEventListener('change', syncTheme);
  syncTheme();
  button.hidden = false;
}

setUpTheme();
setUpTabs();
setUpCopy();
