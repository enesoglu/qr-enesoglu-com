try {
  const theme = localStorage.getItem('qr-enesoglu-com:theme');
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
} catch {
  /* Storage may be unavailable; CSS media query handles device theme. */
}
