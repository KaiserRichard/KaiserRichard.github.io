// Personal Timeline: renders project intervals from the JSON config in #timeline-data.
// Dates come from the project cards (build.py ME_PROJECTS); bars are sized from real month intervals.
(() => {
  const root = document.getElementById('timeline');
  const source = document.getElementById('timeline-data');
  if (!root || !source) return;
  let cfg;
  try { cfg = JSON.parse(source.textContent); } catch (error) { return; }

  const SVG = 'http://www.w3.org/2000/svg';
  const now = new Date();
  const [y0, m0] = cfg.axisStart.split('-').map(Number);
  const nowIndex = (now.getFullYear() - y0) * 12 + now.getMonth();           // months since axis start
  const total = nowIndex + 1;                                                // axis ends with the current month
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const todayFrac = (nowIndex + (now.getDate() - 0.5) / daysInMonth) / total;
  const idx = ({y, m}) => (y - y0) * 12 + (m - 1);
  const pct = value => `${(Math.max(0, Math.min(1, value)) * 100).toFixed(3)}%`;
  const fmt = point => point.m ? `${String(point.m).padStart(2, '0')}/${point.y}` : String(point.y);

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function heartOff() {  // Lucide "heart-off" (ISC licence)
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('class', 'tl-heart');
    for (const d of ['M2 2l20 20', 'M16.5 16.5 12 21l-7-7c-1.5-1.45-3-3.2-3-5.5a5.5 5.5 0 0 1 2.14-4.35',
                     'M8.76 3.1c1.15.22 2.13.78 3.24 1.9 1.5-1.5 2.74-2 4.5-2A5.5 5.5 0 0 1 22 8.5c0 2.29-1.51 4.04-3 5.5l-1.5 1.5']) {
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  }

  // Interval of a project on the axis, as fractions [a, b].
  function span(p) {
    if (p.precision === 'year') {
      const a = idx({y: p.start.y, m: 1}) / total;
      const b = p.end ? Math.min(1, (idx({y: p.end.y, m: 12}) + 1) / total) : todayFrac;
      return [a, b];
    }
    const a = idx(p.start) / total;
    const b = p.end ? (idx(p.end) + 1) / total : todayFrac;
    return [a, b];
  }

  const scroll = el('div', 'tl-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', 'Project timeline, scrollable');
  const chart = el('div', 'tl-chart');
  scroll.appendChild(chart);

  // Axis: year boundaries and quarter ticks.
  const axis = el('div', 'tl-row tl-axis-row');
  axis.appendChild(el('div', 'tl-label tl-axis-label'));
  const ticks = el('div', 'tl-track tl-axis');
  ticks.setAttribute('aria-hidden', 'true');
  const grid = el('div', 'tl-gridlines');
  grid.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < total; i++) {
    const month = (m0 - 1 + i) % 12;
    const year = y0 + Math.floor((m0 - 1 + i) / 12);
    if (month % 3) continue;
    const left = pct(i / total);
    const tick = el('span', month === 0 ? 'tl-tick tl-year' : 'tl-tick', month === 0 ? String(year) : `Q${month / 3 + 1}`);
    tick.style.left = left;
    ticks.appendChild(tick);
    const line = el('span', month === 0 ? 'tl-gl tl-gl-year' : 'tl-gl');
    line.style.left = left;
    grid.appendChild(line);
  }
  axis.appendChild(ticks);
  chart.appendChild(axis);

  const body = el('div', 'tl-body');
  const tracks = el('div', 'tl-overlay');
  tracks.appendChild(grid);
  const today = el('span', 'tl-today');
  today.style.left = pct(todayFrac);
  today.appendChild(el('span', 'tl-today-label', 'Today'));
  tracks.appendChild(today);
  body.appendChild(tracks);

  const tip = el('div', 'tl-tip');
  tip.setAttribute('role', 'tooltip');
  tip.id = 'tl-tip';
  tip.hidden = true;
  root.appendChild(tip);
  let tipOwner = null;

  function showTip(owner, lines) {
    tip.replaceChildren(...lines);
    tip.hidden = false;
    tipOwner = owner;
    owner.setAttribute('aria-describedby', 'tl-tip');
    const r = owner.getBoundingClientRect();
    const host = root.getBoundingClientRect();
    const w = tip.offsetWidth;
    let left = r.left - host.left + Math.min(r.width, 160) / 2 - w / 2;
    left = Math.max(0, Math.min(host.width - w, left));
    tip.style.left = `${left}px`;
    tip.style.top = `${r.bottom - host.top + 8}px`;
  }
  function hideTip() {
    if (tipOwner) tipOwner.removeAttribute('aria-describedby');
    tip.hidden = true;
    tipOwner = null;
  }

  function bindTip(target, build) {
    target.addEventListener('mouseenter', () => showTip(target, build()));
    target.addEventListener('mouseleave', () => { if (document.activeElement !== target) hideTip(); });
    target.addEventListener('focus', () => showTip(target, build()));
    target.addEventListener('blur', hideTip);
    // Touch: the first tap shows the details, a second tap follows the link.
    let touched = false;
    target.addEventListener('pointerdown', event => { touched = event.pointerType === 'touch'; });
    target.addEventListener('click', event => {
      if (touched && tipOwner !== target) { event.preventDefault(); showTip(target, build()); }
    });
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hideTip(); });
  document.addEventListener('pointerdown', event => {
    if (tipOwner && !tipOwner.contains(event.target) && !tip.contains(event.target)) hideTip();
  });
  scroll.addEventListener('scroll', hideTip, {passive: true});

  // Newest first: latest start on top; on equal starts, the one that ends later (or is still active) first.
  const startKey = p => idx({y: p.start.y, m: p.start.m || 1});
  const endKey = p => (p.end ? idx({y: p.end.y, m: p.end.m || 12}) : Infinity);
  const rows = [...cfg.projects].sort((a, b) => startKey(b) - startKey(a) || endKey(b) - endKey(a));
  for (const p of rows) {
    const active = !p.end || (p.precision !== 'year' && idx(p.end) >= nowIndex);
    const approx = p.precision === 'year';
    const status = approx ? 'Year-level dates (months not recorded)' : active ? 'Active' : 'Completed';
    const dates = approx ? `${p.start.y} – ${p.end ? p.end.y : 'Present'} (approx.)` : `${fmt(p.start)} – ${p.end ? fmt(p.end) : 'Present'}`;
    const row = el('div', 'tl-row');
    const label = el('a', 'tl-label');
    label.href = p.href;
    label.append(el('span', 'tl-name', p.name), el('span', 'tl-dates', dates));
    label.tabIndex = -1;  // the bar carries keyboard focus; the label is a pointer shortcut
    row.appendChild(label);
    const track = el('div', 'tl-track');
    const [a, b] = span(p);
    const bar = el('a', `tl-bar ${approx ? 'is-approx' : active ? 'is-active' : 'is-done'}`);
    bar.href = p.href;
    bar.style.left = pct(a);
    bar.style.width = pct(b - a);
    const pauses = (p.pauses || []).map(q => ({...q, text: `Paused ${fmt(q.start)} – ${fmt(q.end)}${q.reason ? ` (${q.reason})` : ''}`}));
    bar.setAttribute('aria-label', `${p.name}: ${dates}, ${status}${pauses.map(q => `; ${q.text}`).join('')}`);
    bindTip(bar, () => {
      const lines = [el('strong', '', p.name), el('span', 'tl-tip-dates', dates), el('span', 'tl-tip-status', status),
                     ...pauses.map(q => el('span', 'tl-tip-dates', q.text))];
      if (p.note) lines.push(el('span', 'tl-tip-note', p.note));
      return lines;
    });
    track.appendChild(bar);
    for (const q of pauses) {  // a visible break in the bar, drawn over it
      const gap = el('span', 'tl-pause', q.reason || '');
      gap.setAttribute('aria-hidden', 'true');
      gap.style.left = pct(idx(q.start) / total);
      gap.style.width = pct((idx(q.end) + 1 - idx(q.start)) / total);
      track.appendChild(gap);
    }
    row.appendChild(track);
    body.appendChild(row);
  }

  // Love Life: a configurable status row under a divider.
  const love = cfg.loveLife;
  if (love) {
    const offline = love.relationshipStatus === 'offline';
    const row = el('div', `tl-row tl-love${offline ? ' is-offline' : ''}`);
    const label = el('div', 'tl-label tl-love-label');
    label.appendChild(el('span', 'tl-love-name', love.label));
    label.appendChild(el('span', 'tl-love-period', love.period));
    row.appendChild(label);
    const track = el('div', 'tl-track');
    const a = idx({y: love.start.y, m: love.start.m}) / total;
    const lineBox = el('button', 'tl-love-line');
    lineBox.type = 'button';
    lineBox.style.left = pct(a);
    lineBox.style.width = pct(todayFrac - a);
    lineBox.setAttribute('aria-label', `${love.label}, ${love.period}: ${love.statusText}. ${love.joke}`);
    if (offline) {
      const gap = el('span', 'tl-love-gap');
      gap.style.left = pct(love.breakAt);
      gap.appendChild(heartOff());
      gap.appendChild(el('span', 'tl-love-status', love.statusText));
      lineBox.append(el('span', 'tl-love-seg tl-love-seg-a'), el('span', 'tl-love-seg tl-love-seg-b'), gap);
      lineBox.style.setProperty('--break', pct(love.breakAt));
    } else {
      lineBox.append(el('span', 'tl-love-seg tl-love-seg-full'));
    }
    bindTip(lineBox, () => [el('strong', '', love.diagnosticsTitle),
      ...love.diagnostics.map(([k, v]) => { const line = el('span', 'tl-diag'); line.append(el('span', 'tl-diag-k', `${k}:`), ` ${v}`); return line; })]);
    track.appendChild(lineBox);
    row.appendChild(track);
    body.appendChild(el('div', 'tl-divider'));
    body.appendChild(row);
  }

  chart.appendChild(body);
  root.querySelector('.tl-fallback')?.remove();
  root.appendChild(scroll);
  if (love) root.appendChild(el('p', 'tl-joke', love.joke));
  root.appendChild(tip);
  // Start scrolled to the present on narrow screens.
  requestAnimationFrame(() => {
    scroll.scrollLeft = scroll.scrollWidth;
    // Keep the Love Life break clear of the sticky label column.
    const gap = root.querySelector('.tl-love-gap');
    const label = root.querySelector('.tl-love-label');
    if (gap && label) {
      const hidden = label.getBoundingClientRect().right - gap.getBoundingClientRect().left + 6;
      if (hidden > 0) scroll.scrollLeft -= hidden;
    }
  });
})();
