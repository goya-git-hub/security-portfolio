// Front door behaviour. The page works without this file: the tabs are plain
// links, CSS shows the section named in the address, and the PDF link needs
// no script. This file adds:
//   1. Tabs with the tablist roles, arrow-key, Home and End keys, and an
//      address (#overview, #skills ...) that always names the open tab.
//   2. A spoken count when the skills filter changes.
//   3. The resume's "Copy as text" button.
// It sends nothing anywhere and stores nothing.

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
    panel.tabIndex = 0;
  });

  let selected = -1;

  function select(index, { focus = false, updateAddress = false, scroll = false } = {}) {
    selected = index;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      panels[i].hidden = !on;
    });
    if (updateAddress) history.replaceState(null, '', `#${panels[index].id}`);
    if (focus) tabs[index].focus();
    if (scroll) {
      // If the reader had scrolled past the top of the panels, bring the new
      // panel's start into view under the sticky tabs.
      const top = panels[index].getBoundingClientRect().top;
      const tabsBottom = list.getBoundingClientRect().bottom;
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
    const target = id ? document.getElementById(id) : null;
    const index = target ? panels.findIndex((panel) => panel === target || panel.contains(target)) : -1;
    if (index === -1) {
      if (initial || selected === -1 || !target) {
        // No address, or one that names nothing: show Overview.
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

  window.addEventListener('hashchange', () => showFromAddress(false));
  main.classList.add('tabs-ready');
  showFromAddress(true);
}

// ---- 2. skills filter -------------------------------------------------------

function setUpFilterStatus() {
  const panel = document.getElementById('skills');
  const status = panel && panel.querySelector('[data-filter-status]');
  if (!panel || !status) return;
  const rows = Array.from(panel.querySelectorAll('tr.skill'));
  panel.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== 'skill-filter') return;
    const shown = input.value === 'all' ? rows.length : rows.filter((row) => row.classList.contains(`is-${input.value}`)).length;
    const label = input.value === 'all' ? '' : ` ${input.value}`;
    if (input.value !== 'all') {
      // Open every group that has a match, so the filtered rows are in view.
      for (const group of panel.querySelectorAll('details.skill-group')) {
        if (group.querySelector(`tr.skill.is-${input.value}`)) group.open = true;
      }
    }
    status.textContent = `Showing ${shown}${label} of ${rows.length} skills.`;
  });
}

// ---- 3. copy the resume as plain text --------------------------------------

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
      status.textContent = 'Resume copied as plain text.';
    } catch {
      status.textContent = 'The browser blocked copying. The PDF has the same text.';
    }
  });
}

setUpTabs();
setUpFilterStatus();
setUpCopy();
