(() => {
  const roadmap = document.querySelector('[data-roadmap]');
  const filters = roadmap.querySelector('[data-roadmap-filters]');
  const chart = roadmap.querySelector('[data-roadmap-chart]');
  const count = roadmap.querySelector('[data-roadmap-count]');
  const empty = roadmap.querySelector('[data-roadmap-empty]');
  const tables = roadmap.querySelectorAll('[data-area-section]');
  const rows = roadmap.querySelectorAll('[data-task]');
  const selection = { area: 'all', status: 'all' };

  function update() {
    let visible = 0;
    for (const row of rows) {
      const areaMatches = selection.area === 'all' || selection.area === row.dataset.area;
      const statusMatches = selection.status === 'all'
        ? row.dataset.status !== 'cut'
        : selection.status === row.dataset.status;
      row.hidden = !(areaMatches && statusMatches);
      if (!row.hidden && row.tagName === 'TR') visible += 1;
    }
    for (const table of tables) table.hidden = !table.querySelector('tbody tr:not([hidden])');
    count.textContent = visible === 1 ? '1 task' : visible + ' tasks';
    empty.hidden = visible !== 0;
    chart.hidden = visible === 0;
    chart.scrollTop = 0;
  }

  filters.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const group = button.closest('fieldset');
    selection[group.dataset.filter] = button.value;
    for (const chip of group.querySelectorAll('button')) {
      chip.setAttribute('aria-pressed', String(chip === button));
    }
    update();
  });

  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const start = Date.parse(roadmap.dataset.start);
  const end = Date.parse(roadmap.dataset.end);
  if (today >= start && today < end) {
    chart.dataset.today = '';
    chart.style.setProperty('--today', (100 * (today - start) / (end - start)) + '%');
  }
  update();
  filters.hidden = false;
})();
