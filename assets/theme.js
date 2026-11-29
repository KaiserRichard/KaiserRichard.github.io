(() => {
  try {
    const saved = localStorage.getItem('portfolio-theme');
    if (saved === 'light') document.documentElement.dataset.theme = 'light';
  } catch (error) {}
})();
