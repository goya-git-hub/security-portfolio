// Runs before the page is drawn, so a stored light or dark pick never flashes
// the other one first. front-door.js stores the pick.
try {
  const theme = sessionStorage.getItem('theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {}
