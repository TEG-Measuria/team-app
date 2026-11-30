// Our Way: lessons screens. T0 Training list, T1 a lesson and its check, and the lesson pipeline section of X3 (Rules and exports).
// Registers its pages, actions and forms on window.OW (see "feature hooks" in app.js). Marking happens on the server only.
(() => {
  'use strict';
  const OW = window.OW, { call, esc, shell, eyebrow } = OW;
  const GROUP = { daily: 'Daily tasks', monthly: 'Monthly tasks', quarterly: 'Quarterly tasks', clinical: 'Clinical', optix: 'Optix', 'patient-journey': 'Patient journey' };
  const STAGE = { drafted: 'Drafted', with_owner: 'With owner', ready: 'Ready', live: 'Live' };
  const NEXT = { drafted: 'with_owner', with_owner: 'ready', ready: 'live' };
  const loading = '<p class="cap">Loading…</p>';

  // ---------------------------------------------------------------- T0 Training
  const row = (x) => {
    const done = x.state === 'done', late = x.state === 'overdue';
    const pill = done ? `<span class="pill done">Passed ${esc(x.passed_text)}</span>` : late ? `<span class="pill act">Overdue, was due ${esc(x.due_text)}</span>` : x.state === 'todo' ? `<span class="pill due">Due ${esc(x.due_text)}</span>`
      : x.state === 'waiting' ? `<span class="pill wait">Comes on ${esc(x.lands_text)}</span>` : '<span class="pill due">Optional</span>';
    return `<div class="todo"><div class="t"><span class="eyebrow">${esc(GROUP[x.group] || 'Lesson')}${x.minutes ? ` · ${esc(x.minutes)} min` : ''}</span><h3>${esc(x.title)}</h3><span class="cap">${esc(done && x.kind === 'optional' ? 'Optional refresher' : x.why)}</span></div>${pill}
      ${x.state === 'waiting' ? '' : `<a class="btn${done || x.state === 'optional' ? '2' : ''}" href="#/lesson/${esc(x.id)}">${done ? 'Retake' : x.state === 'optional' ? 'Open' : 'Start'}</a>`}</div>`;
  };
  const list = (a) => `<div style="display:flex;flex-direction:column;gap:12px">${a.map(row).join('')}</div>`;
  const training = (d) => {
    if (!d) return loading;
    const all = d.lessons || [], mine = all.filter((x) => x.audience !== 'lead'), lead = all.filter((x) => x.audience === 'lead');
    const todo = mine.filter((x) => x.state === 'todo' || x.state === 'overdue'), wait = mine.filter((x) => x.state === 'waiting');
    const rest = mine.filter((x) => x.state === 'done' || x.state === 'optional');
    return `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('Training')}<h1>Training</h1>
      <p class="lead">Lessons for your job. Each one is a short video or read, then a 5 question check: 4 right to pass. Do this at work, in your paid hours.</p></div>
      <section style="display:flex;flex-direction:column;gap:12px"><h2>${todo.length ? `Required: ${todo.length} to do` : 'Required: nothing to do'}</h2>${todo.some((x) => x.why === 'Updated way of working') ? '<p class="cap">The way we do this changed, so everyone in your job takes the new lesson.</p>' : ''}${todo.length ? list(todo) : ''}</section>
      ${wait.length ? `<section style="display:flex;flex-direction:column;gap:12px"><h2>Coming up</h2><p class="cap">No more than 2 new required lessons come on each fortnight.</p>${list(wait)}</section>` : ''}
      ${rest.length ? `<section style="display:flex;flex-direction:column;gap:12px"><h2>Optional and done</h2>${list(rest)}</section>` : ''}
      ${lead.length ? `<section style="display:flex;flex-direction:column;gap:12px"><h2>For leads</h2><p class="cap">These lessons are only shown to practice leads.</p>${list(lead)}</section>` : ''}
      ${all.length ? '' : '<p>No lessons for your job yet. They are added a few at a time; new ones appear on your page.</p>'}
      <p class="cap">New lessons arrive a few at a time on Release Fridays. They appear on your page when they are for you.</p>`;
  };

  // ---------------------------------------------------------------- T1 a lesson and its check
  let cur = null;        // the lesson open now: { id, done, sent, last, at }
  let chk = null;        // its check: { attempt, questions, result }
  const unlock = () => {
    if (!cur || cur.done) return;
    cur.done = true; if (OW.state().data.lesson) OW.state().data.lesson.can_check = true;
    const b = document.querySelector('[data-act="les-start"]'); if (b) { b.disabled = false; b.removeAttribute('disabled'); }
    const c = document.getElementById('les-locked'); if (c) c.textContent = 'The check is open.';
  };
  async function loadLesson(id) {
    chk = null; cur = null;
    const r = await call('lesson', { id });
    if (r.status !== 200) return { error: r.body.message || 'Not found.' };
    const d = r.body; cur = { id, done: d.done, sent: false, last: d.position || 0, at: 0 };
    if (d.has_video) { const m = await call('lesson-media', { id }); if (m.status === 200) d.media = m.body; }
    return d;
  }
  const checkView = (d) => {
    if (chk && chk.result && chk.result.passed) {
      const x = chk.result;
      return `<section class="card" role="status"><span class="pill done">Passed · ${x.score} of ${x.total}</span><h2>Well done. This is on your record.</h2>
        <div class="rows">${x.review.map((q, i) => `<div class="row" style="grid-template-columns:minmax(0,1fr)"><span><strong>${i + 1}. ${esc(q.prompt)}</strong></span><span>${esc(q.answer)}</span><span class="cap">${esc(String(q.explanation || '').replace(/^./, (c) => c.toUpperCase()))}</span></div>`).join('')}</div>
        <div class="btnrow"><a class="btn" href="#/home">Back to my page</a></div></section>`;
    }
    if (chk && chk.result) {
      const x = chk.result;
      return `<section class="card" role="status"><span class="pill wait">${x.score} of ${x.total} · not passed yet</span><h2>You need 4. These are the ones you missed.</h2>
        <p class="cap">The answers show once you pass.</p>
        <div class="rows">${x.wrong.map((q) => `<div class="row" style="grid-template-columns:minmax(0,1fr) auto"><span>${esc(q.prompt)}</span>${q.step ? `<button class="btn3" type="button" data-act="les-step" data-step="${esc(q.step)}">Look again: step ${esc(q.step)}</button>` : `<span class="cap">Look again: ${esc(q.step_ref || 'the lesson')}</span>`}</div>`).join('')}</div>
        <div class="btnrow"><button class="btn" type="button" data-act="les-start">Try again</button></div><p class="cap">You’ll get a fresh set of questions.</p></section>`;
    }
    if (chk && chk.questions) {
      return `<form class="card" aria-label="The check" data-form="les-check" novalidate><h2>The check</h2><p class="cap">5 questions. You need 4 right to pass. You can try again as often as you like.</p>
        ${chk.questions.map((q, i) => `<fieldset style="border:0;padding:0;margin:0;display:flex;flex-direction:column;gap:8px"><legend><strong>${i + 1}. ${esc(q.prompt)}</strong></legend>
          ${q.choices.map((c, k) => `<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="radio" name="q-${esc(q.id)}" value="${k}"> ${esc(c)}</label>`).join('')}</fieldset>`).join('')}
        ${chk.msg ? `<p class="err" role="alert">${esc(chk.msg)}</p>` : ''}<button class="btn" type="submit">Check my answers</button></form>`;
    }
    return `<section class="card"><h2>Take the 5 question check</h2><p class="cap">5 questions. You need 4 right to pass. You can try again as often as you like.</p>
      <div class="btnrow"><button class="btn" type="button" data-act="les-start"${d.can_check ? '' : ' disabled'}>Take the check</button></div>
      <p class="cap" id="les-locked">${d.can_check ? 'The check is open.' : d.has_video ? 'The check opens when the video ends.' : 'The check opens when you reach the last step.'}</p></section>`;
  };
  const lesson = (d) => {
    if (!d) return loading;
    if (d.error) return `<p>${esc(d.error)}</p><a href="#/training">Back to Training</a>`;
    if (!d.has_video) setTimeout(reachedEnd, 120);
    return `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow(`Training · ${esc(GROUP[d.group] || 'Lesson')}`)}<h1>${esc(d.title)}</h1>
      <p class="cap">${d.minutes ? `${esc(d.minutes)} minutes · ` : ''}${esc(d.why || '')}${d.due_text && d.state !== 'done' ? ` · due ${esc(d.due_text)}` : ''}. Do this at work, in your paid hours.</p></div>
      ${d.has_video ? (d.media && d.media.video ? `<video id="les-video" class="video" crossorigin="anonymous" controls controlsList="nodownload" playsinline preload="metadata" src="${esc(d.media.video)}">${d.media.captions ? `<track kind="captions" src="${esc(d.media.captions)}" srclang="en" label="English" default>` : ''}</video>` : '<div class="video">The video could not be loaded. Try again in a minute.</div>') : ''}
      ${d.text_version_html ? `<details class="card"><summary><strong>Text version of the video</strong></summary>${d.text_version_html}</details>` : ''}
      <section class="card les-body"><h2>The steps</h2>${d.body_html}</section>
      ${d.has_video ? '' : '<div id="les-end" aria-hidden="true" style="height:1px"></div>'}
      ${checkView(d)}<a href="#/training">Back to Training</a>`;
  };

  // no video: reaching the last step opens the check (the server records it)
  async function reachedEnd() {
    const m = document.getElementById('les-end');
    if (!m || !cur || cur.done || cur.sent || m.getBoundingClientRect().top > window.innerHeight) return;
    cur.sent = true;
    const r = await call('reached-end', { item: cur.id });
    if (r.status === 200 && r.body.done) unlock(); else cur.sent = false;
  }
  window.addEventListener('scroll', reachedEnd, { passive: true });

  // video: report what actually played (the server credits at most 1.5x real time; seeking ahead earns nothing)
  async function report(v) {
    if (!cur) return;
    const from = cur.last, to = v.currentTime; cur.last = to; cur.at = Date.now();
    const r = await call('watch', { item: cur.id, from, to });
    if (r.status === 200 && r.body.done) unlock();
  }
  const onVideo = (fn) => (e) => { if (e.target && e.target.id === 'les-video' && cur) fn(e.target, e); };
  document.addEventListener('loadedmetadata', onVideo((v) => { const p = OW.state().data.lesson; if (p && p.position && !cur.done) { v.currentTime = Math.min(p.position, v.duration || p.position); cur.last = v.currentTime; } }), true);
  document.addEventListener('play', onVideo((v) => { cur.last = v.currentTime; report(v); }), true);
  document.addEventListener('timeupdate', onVideo((v) => { if (!v.seeking && Date.now() - cur.at >= 5000) report(v); }), true);
  document.addEventListener('pause', onVideo((v) => report(v)), true);
  document.addEventListener('ended', onVideo((v) => report(v)), true);
  document.addEventListener('seeking', onVideo((v) => { cur.last = v.currentTime; cur.at = Date.now(); report(v); }), true);   // a seek moves the place and earns nothing

  OW.ACTS['les-start'] = async () => {
    const r = await call('check-start', { item: cur.id });
    chk = r.status === 200 ? { attempt: r.body.attempt, questions: r.body.questions } : { questions: [], msg: r.body.message };
    OW.render(); window.scrollTo(0, document.body.scrollHeight);
  };
  OW.ACTS['les-step'] = (el) => {
    const li = document.querySelectorAll('.les-body ol li')[Number(el.dataset.step) - 1];
    if (li) { li.scrollIntoView({ block: 'center' }); li.style.background = '#FBF3E1'; }
  };
  OW.FORMS['les-check'] = async (f) => {
    const answers = {};
    f.querySelectorAll('input[type=radio]:checked').forEach((i) => { answers[i.name.slice(2)] = Number(i.value); });
    const r = await call('check-submit', { attempt: chk.attempt, answers });
    if (r.status === 200) chk.result = r.body; else chk.msg = r.body.message;
    OW.render();
  };

  OW.SCREENS.training = { load: async () => (await call('lessons')).body, view: training };
  OW.SCREENS.lesson = { tab: 'training', load: loadLesson, view: lesson };

  // L2: one person's lessons (their lead, or Vik), so overdue ones are seen by name
  OW.PERSON_X.push(async (id) => {
    const r = await call('person-lessons', { id });
    if (r.status !== 200) return '';
    return `<section class="card"><h2>Training</h2>${r.body.lessons.length ? `<div class="rows">${r.body.lessons.map((x) => `<div class="row c3"><span><span class="k">Lesson</span>${esc(x.title)}</span><span><span class="k">When</span>${esc(x.when)}</span>
      <span><span class="k">Status</span><span class="pill ${esc(x.tone)}">${esc(x.status)}</span></span></div>`).join('')}</div>` : '<p class="cap">No required lessons for them yet.</p>'}</section>`;
  });

  // ---------------------------------------------------------------- X3 Rules and exports: the lesson pipeline (Vik only)
  const pipeline = (p) => {
    if (!p || !p.counts) return loading;
    const c = p.counts, err = OW.state().ctx.les_err;
    return `<section class="card"><h2>Lessons on the way</h2>
      <p>Drafted ${c.drafted} · With owner ${c.with_owner} · Ready for Release Friday ${c.ready} · Live ${c.live} of about 68 · Owner overdue ${p.owner_overdue} · Stalled ${p.stalled.length}</p>
      <p class="cap">Stalled means no change in 14 days. If that number is ever above 0 it goes on your own to-do list (RPM), never to staff.</p>
      ${p.stalled.length ? `<div class="rows">${p.stalled.map((x) => `<div class="row c3"><span>${esc(x.title)}</span><span class="cap">${esc(STAGE[x.stage])} for ${esc(x.days)} days</span><span class="cap">${esc(x.owner || 'No owner yet')}</span></div>`).join('')}</div>` : ''}
      ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
      <div class="rows">${(p.lessons || []).filter((x) => x.stage !== 'live').map((x) => `<div class="row c4"><span>${esc(x.title)}<br><span class="cap">${esc(GROUP[x.group] || '')} · ${esc(x.owner || 'no owner yet')}</span></span>
        <span><span class="pill ${x.stage === 'ready' ? 'wait' : 'due'}">${esc(STAGE[x.stage])}</span> <span class="cap">${esc(x.days)} d</span></span>
        <span class="cap">${x.signed_off ? 'Signed off by Vik' : 'Not signed off'}${x.group === 'clinical' ? (x.optom_checked ? ' · optometrist checked' : ' · optometrist not yet') : ''}</span>
        <span class="btnrow">${x.signed_off ? '' : `<button class="btn2" type="button" data-act="les-signoff" data-id="${esc(x.id)}">Sign off</button>`}
          ${x.group === 'clinical' && !x.optom_checked ? `<input id="opt-${esc(x.id)}" aria-label="Optometrist who checked it" placeholder="Optometrist" style="min-height:44px"><button class="btn2" type="button" data-act="les-optom" data-id="${esc(x.id)}">Record check</button>` : ''}
          ${NEXT[x.stage] ? `<button class="btn" type="button" data-act="les-stage" data-id="${esc(x.id)}" data-to="${NEXT[x.stage]}">Move to ${esc(STAGE[NEXT[x.stage]])}</button>` : ''}</span></div>`).join('')}</div>
      <h3>Lessons due a review</h3><p class="cap">Each lesson has an owner and a review date. ${p.stale && p.stale.length ? p.stale.map((x) => `${esc(x.title)} (was ${esc(x.review_by)})`).join(', ') + '.' : 'None are past it.'} A lesson past its date shows here as stale.</p></section>`;
  };
  const prev = OW.SCREENS.rules;   // the compliance and exports half of X3, if its script registered one
  const refresh = async () => { const S = OW.state(); S.data.rules = await OW.SCREENS.rules.load(); OW.render(); };
  OW.SCREENS.rules = {
    tab: prev && prev.tab, roles: ['admin'],
    load: async (a) => ({ base: prev && prev.load ? await prev.load(a) : undefined, pipeline: (await call('pipeline')).body }),
    view: (d, a) => (prev ? prev.view(d && d.base, a) : `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('Rules and exports')}<h1>Rules and exports</h1></div>`) + pipeline(d && d.pipeline),
  };
  const act = (route, body) => async () => {
    const r = await call(route, body()); OW.state().ctx.les_err = r.status === 200 ? null : r.body.message; await refresh();
  };
  OW.ACTS['les-signoff'] = (el) => act('lesson-signoff', () => ({ id: el.dataset.id, by: 'vik' }))();
  OW.ACTS['les-stage'] = (el) => act('lesson-stage', () => ({ id: el.dataset.id, stage: el.dataset.to }))();
  OW.ACTS['les-optom'] = (el) => act('lesson-signoff', () => ({ id: el.dataset.id, by: 'optometrist', name: (document.getElementById(`opt-${el.dataset.id}`) || {}).value || '' }))();
})();
