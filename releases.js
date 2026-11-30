// Our Way: releases screens. R2 library (#/releases), R1 one release (#/release/<id>), X1 Vik's overview (#/publish), and the
// "Releases" lines on One person (L2). Registers its pages, actions and forms on window.OW (see "feature hooks" in app.js).
(() => {
  'use strict';
  const OW = window.OW, { esc, call } = OW;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const short = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return `${WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MON[m - 1]}`; };
  const head = (eyebrow, h, p) => `<div style="display:flex;flex-direction:column;gap:8px">${OW.eyebrow(eyebrow)}<h1>${h}</h1>${p ? `<p class="lead">${p}</p>` : ''}</div>`;
  const pill = (s) => `<span class="pill ${esc(s.tone)}">${esc(s.text)}</span>`;
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

  // ---------------------------------------------------------------- R2 library
  OW.SCREENS.releases = {
    load: () => call('releases', { all: !!OW.state().ctx.relall }).then((r) => r.body),
    view(d) {
      const S = OW.state(), q = (S.ctx.relq || '').toLowerCase();
      const bar = `<form class="btnrow" data-form="rel-search" novalidate style="align-items:flex-end"><div class="field" style="min-width:220px;flex:1"><label for="rq">Search</label><input id="rq" type="search" value="${esc(S.ctx.relq || '')}"></div>
        <div class="field"><label for="rs">Show</label><select id="rs" data-act="rel-show"><option value="">For me</option><option value="all"${S.ctx.relall ? ' selected' : ''}>All practices</option></select></div>
        <button class="btn2" type="submit">Search</button></form>`;
      const rows = ((d && d.releases) || []).filter((x) => !q || `${x.title} ${x.for}`.toLowerCase().includes(q));
      const list = !d ? '<p class="cap">Loading…</p>' : rows.length
        ? `<div class="rows"><div class="row hd c4"><span>Date</span><span>Release</span><span>For</span><span>You</span></div>${rows.map((x) => `<div class="row c4"><span><span class="k">Date</span>${esc(x.date)}</span>
          <span><span class="k">Release</span>${x.mine ? `<a href="#/release/${esc(x.id)}">${esc(x.title)}</a>` : esc(x.title)}</span><span><span class="k">For</span>${esc(x.for)}</span><span><span class="k">You</span>${pill(x.status)}</span></div>`).join('')}</div>`
        : `<p>${q ? `No releases match “${esc(S.ctx.relq)}”.` : 'No releases yet. They start arriving on a Release Friday.'}${q ? ' <a href="#/releases" data-act="rel-clear">Show all</a>' : ''}</p>`;
      return `${head('Releases', 'Every release, newest first', 'Rewatch anything, any time.')}${bar}${list}
        ${S.ctx.relall ? '<p class="cap">Releases for other practices are shown here so you can see what is out there. You are not asked to watch them.</p>' : ''}`;
    },
  };
  OW.ACTS['rel-show'] = async (el) => {
    const S = OW.state(); S.ctx.relall = el.value === 'all';
    const r = await call('releases', { all: S.ctx.relall }); if (r.status === 200) { S.data.releases = r.body; OW.render(); }
  };
  OW.ACTS['rel-clear'] = async () => { OW.state().ctx.relq = ''; OW.render(); };
  OW.FORMS['rel-search'] = async (f, v) => { OW.state().ctx.relq = v('rq'); OW.render(); };

  // ---------------------------------------------------------------- R1 one release
  OW.SCREENS.release = {
    tab: 'releases',
    load: (id) => call('release', { id }).then((r) => r.status === 200 ? r.body : { missing: true }),
    view(d) {
      if (!d) return '<p class="cap">Loading…</p>';
      if (d.missing) return `${head('Release', 'Not found')}<p><a href="#/releases">Back to Releases</a></p>`;
      const v = d.video, note = !v;
      const player = v ? (v.url ? `<video id="rel-video" crossorigin="anonymous" controls controlsList="nodownload" playsinline preload="metadata" data-item="${esc(d.id)}" data-pos="${d.position}" style="width:100%;aspect-ratio:16/9;border-radius:10px;background:#1A1712">
          <source src="${esc(v.url)}" type="video/mp4">${v.captions ? `<track kind="captions" src="${esc(v.captions)}" srclang="en" label="English" default>` : ''}</video>
          <p class="cap">Training video · ${mmss(v.seconds)} · captions on</p>` : '<p class="banner">The video could not be loaded. Read it as text below, or try again in a minute.</p>')
        : `<section class="card"><h3>Read the note to the end</h3><p class="cap">This release is a note only: there is no video. Scroll down the note to the end.</p></section>`;
      const tick = d.ticked ? `<div class="btnrow" style="align-items:center"><span class="pill done">Done</span><span class="cap">${esc(d.ticked)}</span></div>`
        : d.can_tick ? `<div style="display:flex;flex-direction:column;gap:8px"><button id="rel-tick" class="btn" type="button" data-act="rel-tick" data-id="${esc(d.id)}"${d.ready ? '' : ' disabled'}>${note ? 'I’ve read it and understood it' : 'I’ve watched it and understood it'}</button>
          <p class="cap" id="rel-hint">${d.ready ? 'You can tick now.' : note ? 'The tick opens when you reach the end of the note.' : 'The tick opens when the video ends.'}</p><p class="err" id="rel-msg" role="alert"></p></div>` : '';
      return `${head(`Release · ${esc(d.date)}`, esc(d.title), `For: ${esc(d.for)}`)}
        ${d.updated ? `<div class="banner"><strong>Updated ${esc(d.updated.on)}:</strong> ${d.updated.html}<br>You don’t need to watch again.</div>` : ''}
        <div class="grid2"><div style="display:flex;flex-direction:column;gap:14px;min-width:0">${player}${tick}
          <p class="cap">${d.due ? `<span class="pill ${d.due.overdue ? 'act' : 'due'}">${d.due.overdue ? 'Overdue since' : 'Due'} ${esc(d.due.text)}</span> ` : ''}Do this at work, in your paid hours.</p></div>
          <section class="card note" style="min-width:0">${d.summary ? `<p class="lead">${esc(d.summary)}</p>` : ''}${d.body}${note ? '<div id="rel-end" aria-hidden="true"></div>' : ''}</section></div>
        ${d.text_version ? `<details class="card"><summary><strong>Read the video as text</strong></summary>${d.text_version}</details>` : ''}
        <p><a href="#/releases">All releases</a></p>`;
    },
  };
  OW.ACTS['rel-tick'] = async (el) => {
    const msg = document.getElementById('rel-msg'); el.disabled = true; if (msg) msg.textContent = '';
    const r = await call('release-tick', { item: el.dataset.id });
    if (r.status === 200) { OW.go('home'); return; }
    if (msg) msg.textContent = r.status === 0 || r.status >= 500 ? 'Not saved. Check the internet connection and tap again.' : r.body.message;
    el.disabled = r.status === 409;
  };

  // The player reports each stretch it played in one piece (from -> to, seconds); the server credits at most 1.5x real time, so
  // dragging to the end opens nothing. The tick enables when the server says the video has really played.
  const unlock = () => { const b = document.getElementById('rel-tick'), h = document.getElementById('rel-hint'); if (b) b.disabled = false; if (h) h.textContent = 'You can tick now.'; };
  const seg = { from: 0, to: 0, sentAt: 0 };
  async function flush(v, force) {
    if (!force && seg.to <= seg.from) return;
    const from = seg.from, to = seg.to; seg.from = seg.to; seg.sentAt = to;
    const r = await call('watch', { item: v.dataset.item, from, to });
    if (r.status === 200 && r.body.done) unlock();
  }
  const media = (type, fn) => document.addEventListener(type, (e) => { const v = e.target; if (v && v.id === 'rel-video') fn(v, e); }, true);
  media('loadedmetadata', (v) => { const p = Number(v.dataset.pos) || 0; seg.from = seg.to = seg.sentAt = 0; if (p > 3 && p < v.duration - 3) v.currentTime = p; });
  media('play', (v) => { seg.from = seg.to = seg.sentAt = v.currentTime; flush(v, true); });
  media('timeupdate', (v) => {
    const t = v.currentTime;
    if (Math.abs(t - seg.to) > 2) { flush(v); seg.from = seg.to = seg.sentAt = t; return; }   // a jump: report what played before it, restart here
    seg.to = t; if (t - seg.sentAt >= 8) flush(v);
  });
  media('seeking', (v) => { flush(v); seg.from = seg.to = seg.sentAt = v.currentTime; });
  media('pause', (v) => flush(v));
  media('ended', (v) => { seg.to = v.duration; flush(v, true); });
  media('ratechange', (v) => { if (v.playbackRate > 1.5) v.playbackRate = 1.5; });
  // a note with no video: the end of the note scrolled into view
  setInterval(() => {
    const end = document.getElementById('rel-end'), b = document.getElementById('rel-tick');
    if (!end || !b || !b.disabled || end.dataset.sent || end.getBoundingClientRect().top > window.innerHeight) return;
    end.dataset.sent = '1';
    call('reached-end', { item: b.dataset.id }).then((r) => { if (r.status === 200 && r.body.done) unlock(); else delete end.dataset.sent; });
  }, 700);

  // ---------------------------------------------------------------- L2: one person's releases (their lead, or Vik)
  OW.PERSON_X.push(async (id) => {
    const r = await call('person-releases', { id });
    if (r.status !== 200) return '';
    return `<section class="card"><h2>Releases</h2>${r.body.releases.length ? `<div class="rows">${r.body.releases.map((x) => `<div class="row c3"><span><span class="k">Release</span>${esc(x.title)}</span><span><span class="k">When</span>${esc(x.when)}</span>
      <span><span class="k">Status</span><span class="pill ${esc(x.tone)}">${esc(x.status)}</span></span></div>`).join('')}</div>` : '<p class="cap">No releases for them yet.</p>'}</section>`;
  });

  // ---------------------------------------------------------------- X1 Vik's overview
  OW.SCREENS.publish = {
    roles: ['admin'],
    load: () => call('releases-overview').then((r) => r.body),
    view(d) {
      if (!d) return '<p class="cap">Loading…</p>';
      const list = d.releases || [];
      return `${head('Releases', 'Releases', 'The office publishes each release from the pack after you say “send it” on Release Friday. This page shows where each one stands.')}
        ${list.length ? `<div class="rows"><div class="row hd c4"><span>Goes live</span><span>Release</span><span>For</span><span>Where it stands</span></div>${list.map((x) => `<div class="row c4"><span><span class="k">Goes live</span>${esc(x.live || 'Not yet')}</span>
          <span><span class="k">Release</span>${esc(x.title)}</span><span><span class="k">For</span>${esc(x.for)}${x.live ? ` · ${x.people} people` : ''}</span><span><span class="k">Where it stands</span>${esc(x.stands)}</span></div>`).join('')}</div>` : '<p>No releases yet.</p>'}
        ${list.filter((x) => x.live).slice(0, 3).map((x) => `<section class="card"><h3>${esc(x.title)}</h3><p>${esc(x.stands)}. Due ${esc(short(x.due))}.${x.not_yet.length ? ` Not yet: ${x.not_yet.map((n) => `${n.n} at ${esc(n.practice)}`).join(', ')}.` : ''}</p>
          <p class="cap">Names are on each practice’s page for its lead. Nobody is chased automatically.</p><a href="#/release/${esc(x.id)}">See it as staff do</a></section>`).join('')}`;
    },
  };
})();
