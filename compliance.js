// Our Way: compliance screens. C1 My compliance (#/compliance), C2 one item (#/compitem/<id>), and the compliance part of
// Rules and exports for Vik (DSPT register, items list, certificates to check). Registers on window.OW (see "feature hooks" in app.js).
// A certificate is never shown inside the page: it is only ever downloaded, through a 60-second link.
(() => {
  'use strict';
  const OW = window.OW, { call, esc, eyebrow } = OW, S = () => OW.state();
  const REASONS = ['The date is not readable', 'It is the wrong certificate', 'The name does not match'];
  const ACCEPT = '.pdf,.jpg,.jpeg,.png,.heic,application/pdf,image/jpeg,image/png,image/heic';
  const FILE_REFUSED = 'That file can’t be used. Send a PDF or a photo (JPG, PNG or iPhone HEIC) under 10 MB.';
  const lc = (s) => String(s || '').charAt(0).toLowerCase() + String(s || '').slice(1);
  const pill = (tone, text) => `<span class="pill ${esc(tone)}">${esc(text)}</span>`;
  const msg = () => S().msg && !S().msg.field ? `<p class="err" role="alert">${esc(S().msg.text)}</p>` : '';
  const ferr = (id) => S().msg && S().msg.field === id ? `<span class="err" role="alert">${esc(S().msg.text)}</span>` : '';
  const reload = () => { S().route = null; OW.render(); };
  const fail = (r, field) => { S().msg = { field: field || null, text: r.body.message || 'Something went wrong. Try again.' }; OW.render(); };
  const NEEDS = ['due', 'renew', 'overdue', 'rejected'];

  // ---- lead / Vik: certificates to check and who is overdue (own practice for a lead, everyone for Vik)
  // training done in person (video and tick items): the person sees it as recorded by their lead
  const recordHtml = (r) => !r || !r.items.length || !r.people.length ? '' : `<form class="card" aria-label="Record it" data-form="comp-record" novalidate><h2>Record training done in person</h2>
    <div class="grid2"><div class="field"><label for="rp">Who</label><select id="rp">${r.people.map((x) => `<option value="${esc(x.id)}">${esc(x.name)}${x.practice ? ` · ${esc(x.practice)}` : ''}</option>`).join('')}</select></div>
    <div class="field"><label for="ri">What</label><select id="ri">${r.items.map((x) => `<option value="${esc(x.id)}">${esc(x.title)}</option>`).join('')}</select></div>
    <div class="field"><label for="rd">Day it was done</label><input id="rd" type="date">${ferr('rd')}</div></div>${msg()}
    <p class="cap">They will see that you recorded it. You can’t record your own.</p><button class="btn self-s" type="submit">Record it</button></form>`;
  const certsHtml = (checks) => `<section class="card"><h2>Certificates to check</h2>${checks.length ? `<div class="rows">${checks.map((x) => `<div class="row c3">
      <span><span class="k">Certificate</span>${esc(x.person)} · ${esc(x.practice)}<br><span class="cap">${esc(x.item)}, dated ${esc(x.issued_on)}, uploaded ${esc(x.uploaded)}</span></span>
      <span><button class="btn3" type="button" data-act="comp-dl" data-id="${esc(x.id)}">Download (PDF or photo)</button></span>
      <span class="btnrow"><button class="btn" type="button" data-act="comp-ok" data-id="${esc(x.id)}">It’s right: mark checked</button>
        <select aria-label="Why it is not right">${REASONS.map((t) => `<option>${esc(t)}</option>`).join('')}</select><button class="btn2" type="button" data-act="comp-no" data-id="${esc(x.id)}">Not right</button></span></div>`).join('')}</div>`
    : '<p class="cap">Nothing is waiting for a check.</p>'}${msg()}<p class="cap">You can’t check your own certificate. Every check is written to the audit log.</p></section>`;
  const checksHtml = (c) => !c ? '' : `${certsHtml(c.checks)}
    ${recordHtml(c.record)}
    <section class="card"><h2>Overdue</h2>${c.overdue.length ? c.overdue.map((x) => `<p>${esc(x.person)}: ${esc(x.item)}, ${esc(lc(x.text))}.</p>`).join('') + '<p class="cap">Have a word when you next see them. Nobody is chased automatically.</p>' : '<p class="cap">Nothing is overdue.</p>'}</section>`;

  // ---- L1 / L2 (boards Progress and Person): the same certificate check and Record it, from the one comp-checks route
  OW.PRACTICE_X.push(async (practice) => { const r = await call('comp-checks', practice ? { practice } : {}); return r.status === 200 && r.body.checks.length ? certsHtml(r.body.checks) : ''; });
  OW.PERSON_X.push(async (id) => {
    const r = await call('person-compliance', { id });
    if (r.status !== 200) return '';
    return `<section class="card"><h2>Compliance</h2>${r.body.items.length ? `<div class="rows">${r.body.items.map((x) => `<div class="row c3"><span><span class="k">Item</span>${esc(x.title)}</span><span><span class="k">When</span>${esc(x.when)}</span>
      <span><span class="k">Status</span>${pill(x.tone, x.status)}</span></div>`).join('')}</div>` : '<p class="cap">Nothing to keep up to date for them yet.</p>'}</section>`;
  });
  OW.PERSON_X.push(async (id) => {
    const r = await call('comp-checks');
    if (r.status !== 200) return '';
    const mine = r.body.checks.filter((x) => x.person_id === id);
    return (mine.length ? certsHtml(mine) : '') + recordHtml({ items: r.body.record.items, people: r.body.record.people.filter((x) => x.id === id) });
  });

  // ---- C1
  const act = (x) => x.state === 'rejected' ? 'Upload again' : x.state === 'renew' ? 'Renew' : x.state === 'due' || x.state === 'overdue' ? (x.proof === 'certificate' ? 'Upload' : 'Start') : 'View';
  OW.SCREENS.compliance = {
    tab: 'compliance',
    async load() {
      const list = await call('comp-list');
      return { list: list.body, checks: S().me.person.role === 'staff' ? null : (await call('comp-checks')).body };
    },
    view(d) {
      if (!d) return '<p class="cap">Loading…</p>';
      const items = d.list.items || [], needs = items.filter((x) => NEEDS.includes(x.state)), wait = items.filter((x) => x.state === 'wait').length;
      return `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('Compliance')}<h1>Your compliance record</h1>
        <p class="lead">${needs.length ? `${needs.length} ${needs.length === 1 ? 'item needs' : 'items need'} you.` : 'Everything is up to date.'}${wait ? ` ${wait} waiting for a check.` : ''} Do these at work, in your paid hours.</p></div>
        ${items.length ? `<div class="rows"><div class="row hd c4"><span>Item</span><span>How often</span><span>Last done</span><span>Status</span></div>${items.map((x) => `<div class="row c4">
          <span><span class="k">Item</span>${esc(x.title)}</span><span><span class="k">How often</span>${esc(x.how)}</span><span><span class="k">Last done</span>${esc(x.last_done ? `${x.last_done}${x.renews ? ` · renews ${x.renews}` : ''}` : 'Not yet')}</span>
          <span><span class="k">Status</span>${pill(x.tone, x.text)} <a href="#/compitem/${esc(x.id)}">${esc(act(x))}</a></span></div>`).join('')}</div>` : '<p class="cap">Nothing to keep up to date yet.</p>'}
        ${checksHtml(d.checks)}`;
    },
  };

  // ---- C2
  const evRow = (e) => `<div class="row c3"><span>Certificate dated ${esc(e.issued_on)}</span><span class="cap">Uploaded ${esc(e.uploaded)}</span><span>${e.status === 'checked' ? pill('done', 'Checked') : e.status === 'rejected' ? pill('act', 'Not accepted') + ` <span class="cap">${esc(e.reason)}</span>` : pill('wait', 'Waiting for a check')}</span></div>`;
  OW.SCREENS.compitem = {
    tab: 'compliance',
    async load(id) { const r = await call('comp-item', { id }); return r.status === 200 ? r.body : { error: r.body.message || 'Not found.' }; },
    view(d) {
      if (!d) return '<p class="cap">Loading…</p>';
      if (d.error) return `<div class="card"><p>${esc(d.error)}</p></div><a href="#/compliance">Back to my compliance</a>`;
      const st = d.status, done = S().ctx.done, link = /^https:\/\//.test(d.source_url || '') ? d.source_url : null;
      const video = d.video ? `<video controls preload="metadata" playsinline crossorigin="anonymous" data-item="${esc(d.id)}" src="${esc(d.video.url)}" style="width:100%;border-radius:10px">${d.video.captions ? `<track kind="captions" src="${esc(d.video.captions)}" srclang="en" label="English" default>` : ''}</video>
        ${d.text_html ? `<details><summary>Read the text version</summary>${d.text_html}</details>` : ''}` : '';
      const upload = `<form class="card" aria-label="Upload a certificate" data-form="comp-upload" novalidate><h2>${link ? '2. ' : ''}Upload the certificate</h2>
        <div class="field"><label for="cf">File (PDF or a photo, up to 10 MB)</label><input id="cf" name="cf" type="file" accept="${ACCEPT}">${ferr('cf')}</div>
        <div class="field"><label for="cd">Date on the certificate</label><input id="cd" name="cd" type="date">${ferr('cd')}</div>${msg()}
        <button class="btn self-s" type="submit">Upload</button><p class="cap">A lead or Vik checks it. Until then it shows as waiting. Only PDFs and photos are accepted.</p></form>`;
      const tick = `<div class="card"><h2>${d.proof === 'tick' && d.video ? esc(d.title) : 'Read and confirm'}</h2>${d.video ? video : ''}${link ? `<p><a class="btn2" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open the document</a></p>` : ''}
        <button class="btn" type="button" data-act="comp-confirm" id="tickbtn"${d.video && !d.play_done ? ' disabled' : ''}>${d.video ? 'I’ve watched it and know what to do' : 'I’ve read it and know what to do'}</button>
        ${d.video && !d.play_done ? '<p class="cap">The tick opens when the video ends.</p>' : ''}${msg()}</div>`;
      return `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow(`Compliance · ${d.every.toLowerCase()}`)}<h1>${esc(d.title)}</h1>
        <p class="lead">${esc(st.text)}${st.state === 'wait' ? '' : '.'} ${esc(d.summary || '')}</p></div>
        ${st.rejected ? `<p class="banner">${esc(st.rejected.message)}</p>` : ''}
        ${done ? `<div class="ok" role="status">${esc(done)}</div>` : ''}
        ${d.body_html ? `<div class="card">${d.body_html}</div>` : ''}
        ${d.proof === 'certificate' ? `${link ? `<div class="card"><h2>1. Do the course</h2><a class="btn2" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open the course</a></div>` : ''}${st.state === 'wait' ? '' : upload}`
          : d.proof === 'tick' ? (st.state === 'done' ? '' : tick) : '<div class="card"><p>This one is a lesson with a check. Find it in <a href="#/training">Training</a>.</p></div>'}
        ${d.evidence.length ? `<section class="card"><h2>Your uploads</h2><div class="rows">${d.evidence.map(evRow).join('')}</div></section>` : ''}
        <p class="cap">Do this at work, in your paid hours.</p><a href="#/compliance">Back to my compliance</a>`;
    },
  };

  // ---- actions
  const refreshItem = async (note) => { const r = await call('comp-item', { id: S().arg }); if (r.status === 200) S().data.compitem = r.body; S().ctx.done = note; S().msg = null; OW.render(); };
  const readB64 = (file) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(file); });
  OW.FORMS['comp-upload'] = async (f, v) => {
    const file = f.querySelector('#cf')?.files?.[0];
    if (!file || file.size > 10 * 1024 * 1024) { S().msg = { field: 'cf', text: file ? FILE_REFUSED : 'Choose a file to upload.' }; return OW.render(); }
    const r = await call('comp-upload', { item: S().arg, issued_on: v('cd'), file: await readB64(file) });
    if (r.status !== 200) return fail(r, r.body.fields?.issued_on ? 'cd' : r.body.fields?.file ? 'cf' : null);
    await refreshItem(`Thanks. ${S().data.compitem?.lead || 'Your lead'} or Vik will check it; until then it shows as waiting.`);
  };
  OW.ACTS['comp-confirm'] = async () => {
    const r = await call('comp-confirm', { item: S().arg });
    if (r.status !== 200) return fail(r);
    await refreshItem('Done. Thank you.');
  };
  OW.ACTS['comp-dl'] = async (el) => { const r = await call('comp-download', { evidence: el.dataset.id }); if (r.status === 200) window.location.href = r.body.url; else fail(r); };
  const decide = async (el, accept, reason) => {
    const r = await call('comp-check', { evidence: el.dataset.id, accept, reason });
    if (r.status === 200) reload(); else fail(r);
  };
  OW.FORMS['comp-record'] = async (f, v) => {
    const r = await call('comp-record', { person: v('rp'), item: v('ri'), date: v('rd') });
    if (r.status !== 200) return fail(r, r.body.fields && r.body.fields.date ? 'rd' : null);
    reload();
  };
  OW.ACTS['comp-ok'] = (el) => decide(el, true);
  OW.ACTS['comp-no'] = (el) => decide(el, false, el.closest('.row').querySelector('select').value);

  // the video report: each stretch played, so the tick opens only when the video has actually played (B0 rule; skipping ahead earns nothing)
  const app = document.getElementById('app'), rep = { id: null, pos: null, at: 0 };
  ['play', 'pause', 'ended', 'timeupdate'].forEach((ev) => app.addEventListener(ev, async (e) => {
    const v = e.target;
    if (!v || v.tagName !== 'VIDEO' || !v.dataset.item || (ev === 'timeupdate' && Date.now() - rep.at < 8000)) return;
    const t = Math.floor(v.currentTime || 0), from = rep.id === v.dataset.item && rep.pos != null ? rep.pos : t;
    rep.id = v.dataset.item; rep.pos = t; rep.at = Date.now();
    const r = await call('watch', { item: v.dataset.item, from, to: t });
    if (r.status === 200 && r.body.done) { const b = app.querySelector('#tickbtn'); if (b) b.removeAttribute('disabled'); }
  }, true));

  // ---- Rules and exports (Vik): the DSPT register, the list of items, certificates to check
  let X = null;
  const section = () => `<section class="card"><h2>DSPT register</h2><p>Everyone, every item, date done, renews on, evidence. A spreadsheet (CSV). Every download is logged, naming you.</p>
      <p class="cap">Saved to your work folder. Delete it when done (within 30 days).</p>
      <div class="btnrow"><button class="btn" type="button" data-act="comp-dspt">Download</button></div>${S().ctx.exported ? `<div class="ok" role="status">${esc(S().ctx.exported)}</div>` : ''}${S().ctx.dsptErr ? `<p class="err" role="alert">${esc(S().ctx.dsptErr)}</p>` : ''}</section>
    ${X ? `<section class="card"><h2>Compliance items</h2><div class="rows"><div class="row hd c4"><span>Item</span><span>Who</span><span>How often</span><span>Proof</span></div>${X.rules.items.map((x) => `<div class="row c4">
        <span><span class="k">Item</span>${esc(x.title)}</span><span><span class="k">Who</span>${esc(x.who)}</span><span><span class="k">How often</span>${esc(x.every)}</span><span><span class="k">Proof</span>${esc(x.proof)}</span></div>`).join('')}</div></section>${checksHtml(X.checks)}` : ''}`;
  OW.ACTS['comp-dspt'] = async () => {
    const r = await call('dspt-export');
    S().ctx.dsptErr = r.status === 200 ? null : r.body.message;
    if (r.status === 200) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([r.body.csv], { type: 'text/csv;charset=utf-8' })); a.download = r.body.filename;
      document.body.appendChild(a); a.click(); a.remove();
      S().ctx.exported = `Downloaded ${r.body.rows} rows (${r.body.made}). ${r.body.note}`;
    }
    OW.render();
  };
  const loadX = async () => { const [a, b] = await Promise.all([call('comp-rules'), call('comp-checks')]); X = a.status === 200 && b.status === 200 ? { rules: a.body, checks: b.body } : null; };
  // X3 (Rules and exports) is shared with the lesson pipeline: this is its compliance and exports half; lessons.js adds the pipeline on top
  OW.SCREENS.rules = { roles: ['admin'], tab: 'rules', load: loadX, view: () => `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('Rules and exports')}<h1>Compliance items and exports</h1>
    <p class="lead">What everyone must keep up to date, and the file for the DSPT.</p></div>${section()}` };
})();
