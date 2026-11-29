(() => {
  const root = document.documentElement;
  const theme = document.getElementById('theme');
  theme.value = root.dataset.theme || 'dark';
  theme.parentElement.hidden = false;
  theme.addEventListener('change', () => {
    if (theme.value === 'dark') delete root.dataset.theme;
    else root.dataset.theme = 'light';
    try { localStorage.setItem('portfolio-theme', theme.value); } catch (error) {}
  });

  const clips = document.querySelectorAll('video[data-src]');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new Set();
  const manuallyPaused = new WeakSet();

  function prepare(clip) {
    if (!clip.hasAttribute('src')) {
      clip.muted = true;
      clip.src = clip.dataset.src;
    }
  }

  function sync(clip) {
    const onscreen = visible.has(clip) && !document.hidden;
    clip.autoplay = onscreen && !reduced.matches && !manuallyPaused.has(clip);
    if (onscreen) prepare(clip);
    if (clip.autoplay) clip.play().catch(() => {});
    else if (!onscreen && !clip.paused) clip.pause();
  }

  function syncMotion() {
    for (const clip of clips) {
      if (reduced.matches && clip.autoplay && !clip.paused) clip.pause();
      sync(clip);
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio >= 0.18) visible.add(entry.target);
        else visible.delete(entry.target);
        sync(entry.target);
      }
    }, {threshold: 0.18});
    for (const clip of clips) {
      clip.autoplay = false;
      clip.addEventListener('focus', () => prepare(clip));
      clip.addEventListener('pause', () => {
        if (visible.has(clip) && !document.hidden && !reduced.matches) {
          manuallyPaused.add(clip);
          clip.autoplay = false;
        }
      });
      clip.addEventListener('play', () => manuallyPaused.delete(clip));
      observer.observe(clip);
    }
    document.addEventListener('visibilitychange', () => clips.forEach(sync));
    reduced.addEventListener('change', syncMotion);
  } else {
    for (const clip of clips) {
      clip.autoplay = false;
      for (const event of ['focus', 'pointerdown']) clip.addEventListener(event, () => prepare(clip), {once: true});
    }
  }

  let plotly;
  const graphs = [];

  function loadPlotly() {
    if (!plotly) {
      plotly = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const timeout = window.setTimeout(() => { script.remove(); reject(new Error('Chart library timed out')); }, 8000);
        script.src = 'https://cdn.jsdelivr.net/npm/plotly.js-dist-min@2.35.2/plotly.min.js';
        script.onload = () => {
          clearTimeout(timeout);
          if (window.Plotly) resolve(window.Plotly);
          else reject(new Error('Chart library unavailable'));
        };
        script.onerror = () => { clearTimeout(timeout); reject(new Error('Chart library unavailable')); };
        document.head.appendChild(script);
      }).catch(error => { plotly = undefined; throw error; });
    }
    return plotly;
  }

  function chartColors() {
    const styles = getComputedStyle(root);
    const color = name => styles.getPropertyValue(name).trim();
    return {paper_bgcolor: color('--surface'), plot_bgcolor: color('--surface'),
      'font.color': color('--fg'), 'xaxis.gridcolor': color('--line'), 'yaxis.gridcolor': color('--line'),
      'xaxis.zerolinecolor': color('--line'), 'yaxis.zerolinecolor': color('--line')};
  }

  function recolorCharts() {
    for (const chart of graphs) window.Plotly.relayout(chart, chartColors());
  }

  theme.addEventListener('change', recolorCharts);
  for (const button of document.querySelectorAll('.chart-button')) {
    button.hidden = false;
    button.addEventListener('click', () => {
      const section = button.closest('.interactive');
      const graph = section.querySelector('.chart');
      const status = section.querySelector('.chart-status');
      button.disabled = true;
      status.textContent = 'Loading chart…';
      loadPlotly().then(library => {
        const data = JSON.parse(section.querySelector('[data-chart]').textContent);
        graph.hidden = false;
        return library.newPlot(graph, data.traces, {
          autosize: true, margin: {l: 56, r: 14, t: 24, b: 72}, height: 350,
          colorway: ['#d56530', '#2b8f92', '#8169b5'], font: {family: 'IBM Plex Sans, sans-serif'},
          xaxis: {title: {text: data.x}, automargin: true}, yaxis: {title: {text: data.y}, automargin: true},
          legend: {orientation: 'h', y: 1.12}
        }, {responsive: true, displaylogo: false, displayModeBar: false});
      }).then(() => {
        graphs.push(graph);
        recolorCharts();
        status.textContent = 'Interactive chart loaded.';
        button.hidden = true;
      }).catch(() => {
        graph.hidden = true;
        status.textContent = 'Interactive chart unavailable. The archived plots are still available.';
        button.disabled = false;
      });
    });
  }

  const progressCards = [...document.querySelectorAll('.progress-card')];
  const projectFilters = [...document.querySelectorAll('[data-progress-project]')];
  const toolFilters = [...document.querySelectorAll('[data-progress-filter]')];
  let selectedProject = 'all';
  let selectedTool = 'all';
  function filterProgress() {
    for (const card of progressCards) {
      const projectMatch = selectedProject === 'all' || card.dataset.project === selectedProject;
      const toolMatch = selectedTool === 'all' || card.dataset.tools.split('|').includes(selectedTool);
      card.classList.toggle('is-hidden', !(projectMatch && toolMatch));
    }
  }
  for (const button of projectFilters) button.addEventListener('click', () => {
    selectedProject = button.dataset.progressProject;
    projectFilters.forEach(item => item.classList.toggle('is-active', item === button));
    filterProgress();
  });
  for (const button of toolFilters) button.addEventListener('click', () => {
    selectedTool = button.dataset.progressFilter;
    toolFilters.forEach(item => item.classList.toggle('is-active', item === button));
    filterProgress();
  });
})();
