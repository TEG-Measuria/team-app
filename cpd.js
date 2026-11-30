// Our Way: CPD log screen (board CP), for GOC registrants only. Registers on window.OW (see "feature hooks" in app.js).
// It sits beside MyGOC and never replaces it. Do this at work, in your paid hours.
(() => {
  'use strict';
  const OW = window.OW, { call, esc, eyebrow } = OW, S = () => OW.state();
  const CATS = ['Online course', 'Conference', 'Peer review', 'Other'];
  const FIELD = { done_on: 'cd', title: 'ct', provider: 'cp', amount: 'ca', unit: 'cu', category: 'cc', file: 'cf', cycle_start: 'cs', cycle_end: 'ce', target: 'cg' };
  const FILE_REFUSED = 'That file can’t be used. Send a PDF or a photo (JPG, PNG or iPhone HEIC) under 10 MB.';
  const ferr = (id) => S().msg && S().msg.field === id ? `<span class="err" role="alert">${esc(S().msg.text)}</span>` : '';
  const num = (n) => String(Math.round(n * 10) / 10);

  OW.SCREENS.cpd = {
    tab: 'cpd',
    async load() { const r = await call('cpd-list'); return r.status === 200 ? r.body : { error: true }; },
    view(d) {
      if (!d) return '<p class="cap">Loading…</p>';
      if (d.error) return '<div class="card"><p>CPD is for GOC registrants.</p></div>';
      const add = S().ctx.add, c = d.cycle, cyc = S().ctx.cyc;
      return `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('CPD')}<h1>Your CPD</h1>
        <p class="lead">Your own copy and evidence store. It sits beside MyGOC and never replaces it: your official record stays on MyGOC.</p></div>
        ${c ? `<section class="card"><h2>This cycle ${esc(c.text)} (your target)</h2><p>${esc(num(c.points))} points added this cycle · GOC cycle ${esc(c.start_text)} to ${esc(c.end_text)}</p>
          <p class="cap">The dates and the target are what you typed.</p><div class="btnrow"><button class="btn3" type="button" data-act="cpd-cycle-edit">${cyc ? 'Close' : 'Change my cycle'}</button></div></section>`
          : `<section class="card"><h2>This cycle</h2><p class="cap">Type your cycle dates and the points you are aiming for, and this page shows how far along you are. They are what you type: this site does not know the GOC’s figures.</p>
          <div class="btnrow"><button class="btn3" type="button" data-act="cpd-cycle-edit">${cyc ? 'Close' : 'Set my cycle and target'}</button></div></section>`}
        ${cyc ? `<form class="card" aria-label="Your cycle" data-form="cpd-cycle" novalidate><h2>Your cycle</h2><div class="grid2">
          <div class="field"><label for="cs">Cycle started</label><input id="cs" type="date" value="${esc(c ? c.start : '')}">${ferr('cs')}</div>
          <div class="field"><label for="ce">Cycle ends</label><input id="ce" type="date" value="${esc(c ? c.end : '')}">${ferr('ce')}</div>
          <div class="field"><label for="cg">Target (points)</label><input id="cg" inputmode="decimal" autocomplete="off" value="${esc(c ? num(c.target) : '')}">${ferr('cg')}</div></div>
          ${S().msg && !S().msg.field ? `<p class="err" role="alert">${esc(S().msg.text)}</p>` : ''}<button class="btn self-s" type="submit">Save</button></form>` : ''}
        <section class="card"><h2>Logged here</h2><p>${esc(num(d.points))} points and ${esc(num(d.hours))} hours.${d.last_added ? ` Last added ${esc(d.last_added)}.` : ''}</p>
          <p class="cap">The points and hours are what you type. This site does not know the GOC’s requirement or your cycle dates; check them on MyGOC.</p>
          <div class="btnrow"><button class="btn" type="button" data-act="cpd-new">${add ? 'Close' : 'Add CPD'}</button></div></section>
        ${S().ctx.done ? `<div class="ok" role="status">${esc(S().ctx.done)}</div>` : ''}
        ${add ? `<form class="card" aria-label="Add CPD" data-form="cpd-add" novalidate><h2>Add CPD</h2><div class="grid2">
          <div class="field"><label for="cd">Date</label><input id="cd" type="date">${ferr('cd')}</div>
          <div class="field"><label for="ct">What it was</label><input id="ct" autocomplete="off">${ferr('ct')}</div>
          <div class="field"><label for="cp">Who ran it</label><input id="cp" autocomplete="off">${ferr('cp')}</div>
          <div class="field"><label for="cc">Type</label><select id="cc">${CATS.map((c) => `<option>${esc(c)}</option>`).join('')}</select>${ferr('cc')}</div>
          <div class="field"><label for="ca">Points or hours</label><input id="ca" inputmode="decimal" autocomplete="off">${ferr('ca')}</div>
          <div class="field"><label for="cu">Counted in</label><select id="cu"><option value="points">Points</option><option value="hours">Hours</option></select>${ferr('cu')}</div></div>
          <div class="field"><label for="cf">Evidence (optional: PDF or a photo, up to 10 MB)</label><input id="cf" type="file" accept=".pdf,.jpg,.jpeg,.png,.heic,application/pdf,image/jpeg,image/png,image/heic">${ferr('cf')}</div>
          ${S().msg && !S().msg.field ? `<p class="err" role="alert">${esc(S().msg.text)}</p>` : ''}<button class="btn self-s" type="submit">Save</button></form>` : ''}
        ${d.entries.length ? `<div class="rows"><div class="row hd c5"><span>Date</span><span>What</span><span>Type</span><span>Amount</span><span>Evidence</span></div>${d.entries.map((e) => `<div class="row c5">
          <span><span class="k">Date</span>${esc(e.date)}</span><span><span class="k">What</span>${esc(e.title)}<br><span class="cap">${esc(e.provider)}</span></span><span><span class="k">Type</span>${esc(e.category)}</span>
          <span><span class="k">Amount</span>${esc(e.amount)}</span><span><span class="k">Evidence</span>${e.has_evidence ? `<button class="btn3" type="button" data-act="cpd-dl" data-id="${esc(e.id)}">Download</button>` : '<span class="cap">None</span>'}</span></div>`).join('')}</div>`
          : '<p class="cap">Nothing logged here yet.</p>'}
        <p class="cap">Do this at work, in your paid hours.</p>`;
    },
  };

  OW.ACTS['cpd-cycle-edit'] = () => { S().ctx.cyc = !S().ctx.cyc; S().msg = null; OW.render(); };
  OW.ACTS['cpd-new'] = () => { S().ctx.add = !S().ctx.add; S().msg = null; OW.render(); };
  OW.ACTS['cpd-dl'] = async (el) => {
    const r = await call('cpd-evidence', { id: el.dataset.id });
    if (r.status === 200) window.location.href = r.body.url; else { S().msg = { text: r.body.message }; OW.render(); }
  };
  const readB64 = (file) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(file); });
  OW.FORMS['cpd-cycle'] = async (_f, v) => {
    const r = await call('cpd-cycle', { cycle_start: v('cs'), cycle_end: v('ce'), target: v('cg') });
    if (r.status !== 200) { const k = Object.keys(r.body.fields || {})[0]; S().msg = { field: FIELD[k] || null, text: (r.body.fields || {})[k] || r.body.message }; return OW.render(); }
    S().data.cpd = (await call('cpd-list')).body; S().ctx = { done: 'Saved.' }; S().msg = null; OW.render();
  };
  OW.FORMS['cpd-add'] = async (f, v) => {
    const file = f.querySelector('#cf')?.files?.[0];
    if (file && file.size > 10 * 1024 * 1024) { S().msg = { field: 'cf', text: FILE_REFUSED }; return OW.render(); }
    const r = await call('cpd-add', { done_on: v('cd'), title: v('ct'), provider: v('cp'), category: v('cc'), amount: v('ca'), unit: v('cu'), file: file ? await readB64(file) : undefined });
    if (r.status !== 200) { const k = Object.keys(r.body.fields || {})[0]; S().msg = { field: FIELD[k] || null, text: (r.body.fields || {})[k] || r.body.message }; return OW.render(); }
    const again = await call('cpd-list');
    S().data.cpd = again.body; S().ctx = { done: 'Saved.' }; S().msg = null; OW.render();
  };
})();
