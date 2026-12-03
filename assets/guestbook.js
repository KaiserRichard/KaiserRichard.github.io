// Guestbook: reads approved messages from and submits new ones to Cloud Firestore over its REST API.
// Access control lives in guestbook/firestore.rules (server side): new messages are stored unapproved,
// only approved ones can be read, fields and lengths are checked, and posts are throttled site-wide.
// The Firebase web API key is a public project identifier, not a secret; no admin credential is used here.
(() => {
  const box = document.getElementById('guestbook');
  if (!box) return;
  const form = box.querySelector('.gb-form');
  const list = box.querySelector('.gb-list');
  const empty = box.querySelector('.gb-empty');
  const status = box.querySelector('.gb-status');
  const loadState = box.querySelector('.gb-load');
  const submit = form.querySelector('button[type="submit"]');
  const nameField = form.elements.namedItem('name');
  const messageField = form.elements.namedItem('message');
  const counter = form.querySelector('.gb-count');
  const project = box.dataset.project;
  const key = box.dataset.key;
  const endpoint = (box.dataset.endpoint || 'https://firestore.googleapis.com').replace(/\/$/, '');
  const collection = box.dataset.collection || 'guestbook';
  const MAX_NAME = 40, MAX_MESSAGE = 500;
  const EMOJI = {robot: '🤖', heart: '❤️', rocket: '🚀', laptop: '💻'};
  const docs = `projects/${project}/databases/(default)/documents`;
  const url = action => `${endpoint}/v1/${docs}${action}?key=${encodeURIComponent(key)}`;

  function say(text, kind) {
    status.textContent = text;
    status.dataset.kind = kind || '';
  }

  function updateCount() {
    counter.textContent = `${messageField.value.length}/${MAX_MESSAGE}`;
  }
  messageField.addEventListener('input', updateCount);
  updateCount();

  if (!project || !key) {
    // Not connected yet: say so plainly instead of pretending to save anything.
    for (const field of form.elements) field.disabled = true;
    say('The guestbook is not connected yet, so messages cannot be sent at the moment.', 'info');
    loadState.textContent = '';
    empty.hidden = false;
    return;
  }

  const dateFormat = new Intl.DateTimeFormat(document.documentElement.lang || 'en', {year: 'numeric', month: 'short', day: 'numeric'});

  function card(doc) {
    const f = doc.fields || {};
    const name = (f.name && f.name.stringValue || '').trim() || 'Anonymous';
    const emoji = EMOJI[f.emoji && f.emoji.stringValue] || '';
    const when = f.createdAt && f.createdAt.timestampValue ? new Date(f.createdAt.timestampValue) : null;
    const li = document.createElement('li');
    li.className = 'gb-card';
    const head = document.createElement('p');
    head.className = 'gb-head';
    const who = document.createElement('strong');
    who.textContent = name;                       // textContent only: visitor text is never parsed as HTML
    head.appendChild(who);
    if (emoji) {
      const e = document.createElement('span');
      e.className = 'gb-emoji-tag';
      e.textContent = emoji;
      head.appendChild(e);
    }
    if (when && !isNaN(when)) {
      const time = document.createElement('time');
      time.dateTime = when.toISOString();
      time.textContent = dateFormat.format(when);
      head.appendChild(time);
    }
    const text = document.createElement('p');
    text.className = 'gb-text';
    text.textContent = (f.message && f.message.stringValue) || '';
    li.append(head, text);
    return li;
  }

  async function load() {
    loadState.textContent = 'Loading messages…';
    try {
      const response = await fetch(url(':runQuery'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({structuredQuery: {
          from: [{collectionId: collection}],
          where: {fieldFilter: {field: {fieldPath: 'approved'}, op: 'EQUAL', value: {booleanValue: true}}},
          orderBy: [{field: {fieldPath: 'createdAt'}, direction: 'DESCENDING'}],
          limit: 50,
        }}),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const rows = (await response.json()).filter(row => row.document).map(row => row.document);
      list.replaceChildren(...rows.map(card));
      empty.hidden = rows.length > 0;
      loadState.textContent = '';
    } catch (error) {
      loadState.textContent = 'Messages could not be loaded right now. Please try again later.';
    }
  }

  function randomId() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    return Array.from(bytes, b => chars[b % chars.length]).join('');
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = nameField.value.trim();
    const message = messageField.value.trim();
    const choice = form.querySelector('input[name="emoji"]:checked');
    const emoji = choice ? choice.value : 'robot';
    if (!message) { say('Please write a message first.', 'error'); messageField.focus(); return; }
    if (message.length > MAX_MESSAGE) { say(`Please keep the message under ${MAX_MESSAGE} characters.`, 'error'); return; }
    if (name.length > MAX_NAME) { say(`Please keep the name under ${MAX_NAME} characters.`, 'error'); return; }
    const id = randomId();
    const base = `projects/${project}/databases/(default)/documents`;
    submit.disabled = true;
    say('Sending…', 'busy');
    try {
      const response = await fetch(url(':commit'), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({writes: [
          {update: {name: `${base}/${collection}/${id}`, fields: {
            name: {stringValue: name}, message: {stringValue: message},
            emoji: {stringValue: emoji}, approved: {booleanValue: false}}},
           currentDocument: {exists: false},
           updateTransforms: [{fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME'}]},
          {update: {name: `${base}/meta/throttle`, fields: {msg: {stringValue: id}}},
           updateTransforms: [{fieldPath: 'last', setToServerValue: 'REQUEST_TIME'}]},
        ]}),
      });
      if (response.ok) {
        form.reset();
        updateCount();
        say('Thank you! Your message was received and will appear after it is approved.', 'ok');
      } else if (response.status === 403) {
        say('Someone just left a message. Please wait about 15 seconds and send again.', 'error');
      } else if (response.status === 429) {
        say('The guestbook is busy right now. Please try again in a few minutes.', 'error');
      } else {
        say('Your message could not be saved. Please try again later.', 'error');
      }
    } catch (error) {
      say('Network error: your message was not sent. Check your connection and try again.', 'error');
    } finally {
      submit.disabled = false;
    }
  });

  load();
})();
