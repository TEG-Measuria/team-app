// TEG team site screens: sign in (A1), My page (A2: cards from me.todo), My record (A3), My practice / Group (L1), One person
// (L2), People (X2), Privacy note (P1). Feature screens (releases, compliance, CPD, lessons) register through window.OW (see "feature hooks").
(() => {
  'use strict';
  const API = window.TEAM_API;
  const app = document.getElementById('app');
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const store = (st) => ({ get(k) { try { return st.getItem(k); } catch { return null; } }, set(k, v) { try { st.setItem(k, v); } catch {} }, del(k) { try { st.removeItem(k); } catch {} } });
  const LS = store(window.localStorage), SS = store(window.sessionStorage);
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (!LS.get('team.client')) LS.set('team.client', rnd());
  const qs = new URLSearchParams(location.search);
  const host = location.hostname, devPractice = qs.get('practice');
  const IDLE_MS = 10 * 60 * 1000;
  const JOB = { dispensing: 'Dispensing', reception: 'Reception', optometrist: 'Optometrist', manager: 'Manager', other: 'Other' };
  const RECEPTION = { ko: 'reception@kings-eyecare.co.uk', cg: 'reception@culverandglass.co.uk', hc: 'reception@harrisoncoley.co.uk', re: 'reception@ryleyandevans.co.uk' };
  const PAGE = { home: 'My page', record: 'My record', practice: 'My practice', people: 'People', person: 'One person' };

  let S = { boot: null, me: null, screen: 'loading', ctx: {}, msg: null, lastPing: 0, lastAct: Date.now() };

  // ---------------------------------------------------------------- server
  const session = () => SS.get('team.session') || LS.get('team.session');
  function saveSession(tok, kind) { SS.del('team.session'); LS.del('team.session'); (kind === 'pc' ? SS : LS).set('team.session', tok); }
  function dropSession() { SS.del('team.session'); LS.del('team.session'); }
  async function call(route, body = {}) {
    let r;
    try {
      r = await fetch(`${API}/${route}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-team-session': session() || '', 'x-team-device': LS.get('team.device') || '', 'x-team-client': LS.get('team.client') },
        body: JSON.stringify({ ...body, host, practice: devPractice || undefined }) });
    } catch { return { status: 0, body: { error: 'network', message: 'No connection. Check the internet and try again.' } }; }
    const j = await r.json().catch(() => ({ error: 'server', message: 'Something went wrong. Try again in a minute.' }));
    if (r.status === 401 && j.error === 'no_session' && S.me) { signedOut(j.why); }
    return { status: r.status, body: j };
  }

  // ---------------------------------------------------------------- shells
  const logo = () => S.boot?.practice ? `<img class="logo" src="${window.TEAM_BASE || ''}assets/${esc(S.boot.practice.logo)}.png" alt="${esc(S.boot.practice.name)}">` : '';
  const privacyLink = `<a class="btn3 self-c" href="#/privacy">How we use your record</a>`;
  const signinPage = (inner) => `<div class="signin">${logo()}<div class="card">${inner}</div></div>`;
  const head = (h, p) => `<div class="head"><h1>${h}</h1>${p ? `<p class="cap">${p}</p>` : ''}</div>`;
  const field = (id, label, o = {}) => `<div class="field"><label for="${id}">${label}</label><input id="${id}" name="${id}" ${o.type ? `type="${o.type}"` : ''} ${o.num ? 'inputmode="numeric" autocomplete="one-time-code" maxlength="7"' : ''} ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.val ? `value="${esc(o.val)}"` : ''} ${o.auto ? `autocomplete="${o.auto}"` : ''}>${S.msg && S.msg.field === id ? `<span class="err" role="alert">${esc(S.msg.text)}</span>` : ''}</div>`;
  const msgLine = () => S.msg && !S.msg.field ? `<p class="err" role="alert">${esc(S.msg.text)}</p>` : '';
  const first = (d) => String(d || '').split(' ')[0];
  const ini = (d) => String(d || '').replace(/\./g, '').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  // ---------------------------------------------------------------- feature hooks (B0): web/releases.js, compliance.js, cpd.js, lessons.js
  // OW.SCREENS[route] = { tab?, roles?, load?: async (arg) => data, view: (data, arg) => html }   a signed-in page at #/route/arg,
  //   drawn inside the shell (tab = which nav tab is lit, default the route; roles default all; data is undefined while loading)
  // OW.ACTS[name] = async (el, event) => {}  for data-act="name" (click; change on a select)
  // OW.FORMS[name] = async (form, v) => {}   for data-form="name"; v(id) = trimmed value of #id
  const FEATURES = {}, ACTS = {}, FORMS = {}, PERSON_X = [], PRACTICE_X = [];   // PERSON_X: async (personId) => html for One person (L2); PRACTICE_X: async (practiceCode) => html for My practice / Group (L1)
  // nav tabs per role (boards A2, CP, L1, X1); a tab shows once its screen exists; CPD only for GOC registrants
  const TABS = {
    staff: [['home', 'My page'], ['releases', 'Releases'], ['training', 'Training'], ['compliance', 'Compliance'], ['cpd', 'CPD'], ['record', 'My record']],
    lead: [['home', 'My page'], ['releases', 'Releases'], ['training', 'Training'], ['compliance', 'Compliance'], ['cpd', 'CPD'], ['practice', 'My practice'], ['record', 'My record']],
    admin: [['practice', 'Group'], ['publish', 'Releases'], ['people', 'People'], ['rules', 'Rules and exports'], ['home', 'My page']],
  };
  const tabs = (me) => TABS[me.person.role].filter(([k]) => (PAGES[k] || FEATURES[k]) && (k !== 'cpd' || me.person.registrant));

  function shell(tab, inner) {
    const me = S.me;
    const lg = me.practice ? `<img class="logo" src="${window.TEAM_BASE || ''}assets/${esc(me.practice.logo)}.png" alt="${esc(me.practice.name)}">` : logo();
    return `<div class="page"><header class="top">${lg}<span class="eyebrow"><span class="dash" aria-hidden="true"></span>Our Way</span>
      <nav aria-label="Main" style="display:flex;flex-wrap:wrap;gap:4px 18px">${tabs(me).map(([k, n]) => `<a class="tab${k === tab ? ' on' : ''}" href="#/${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>
      <span class="who"><span class="ini" aria-hidden="true">${esc(ini(me.person.display))}</span><span>${esc(me.person.display)}</span><button class="btn3" type="button" data-act="signout">Sign out</button></span></header>
      <main class="main">${inner}</main></div>`;
  }
  // L1 lead line (board Progress): who has something overdue, or that nobody has
  const lead1 = (people) => {
    const od = people.filter((x) => (x.standing || []).some((c) => c.overdue)), n = od.length;
    return n ? `${n} ${n === 1 ? 'person has' : 'people have'} something overdue: ${od.map((x) => esc(x.display)).join(', ')} Have a word when you next see them.` : `Everyone is up to date. ${people.length} ${people.length === 1 ? 'person' : 'people'}, nothing overdue.`;
  };
  const cellLabels = (people) => [...new Set(people.flatMap((x) => (x.standing || []).map((c) => c.label)))];   // L1 columns come from the modules
  const eyebrow = (t) => `<span class="eyebrow"><span class="dash" aria-hidden="true"></span>${t}</span>`;
  // a record section from the server: rows of { title, when, note? }
  const recRows = (a, none) => a && a.length ? `<div class="rows">${a.map((x) => `<div class="row c3"><span>${esc(x.title)}</span><span class="cap">${esc(x.when)}</span><span class="cap">${esc(x.note || '')}</span></div>`).join('')}</div>` : `<p>${none}</p>`;

  // ---------------------------------------------------------------- sign-in screens (board A1)
  const SCREENS = {
    loading: () => `<p class="cap" style="padding:48px 16px;text-align:center">Loading…</p>`,
    nohost: () => signinPage(head('Not an Our Way address', 'This address is not set up for Our Way.')),
    trust: () => signinPage(`${head('Set up this computer', 'This computer isn’t set up for Our Way yet. Type the practice email and we’ll send a code to it.')}
      <form data-form="trust" novalidate>${field('pe', 'Practice email (or a lead’s own email)', { type: 'email', ph: RECEPTION[S.boot.practice.code] || 'reception@…', auto: 'email' })}${msgLine()}
      <button class="btn" type="submit" style="width:100%">Send the code</button></form>
      <a class="btn3" href="#" data-act="own">On your own phone? Use your own email</a>${privacyLink}`),
    trustcode: () => signinPage(`${head('Check the practice inbox', `We sent a 6-digit code to ${esc(S.ctx.email)}. It works for 10 minutes.`)}
      <form data-form="trustcode" novalidate>${field('tc', 'Code', { num: true, ph: '6 digits' })}${msgLine()}<button class="btn" type="submit" style="width:100%">Set up this computer</button></form>
      ${again('trust')}
      <p class="cap center">It stays set up while it is used and drops off after 30 days unused. Each person still signs in as themselves. ${esc(S.boot.lead)}${S.boot.lead === 'Vik' ? '' : ' and Vik'} can see every computer set up and sign one out.</p>${privacyLink}`),
    names: () => signinPage(`${head('Who are you?', esc(S.boot.practice.short))}${msgLine()}
      <div class="names">${S.boot.names.map((n) => `<button class="name" type="button" data-act="pick" data-id="${esc(n.id)}">${esc(n.display)}<span class="arrow" aria-hidden="true">&#8594;</span></button>`).join('')}</div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:center"><a class="btn3" href="#" data-act="own">Not on the list? Use your own email</a><span class="cap">No email? Ask ${esc(S.boot.lead)} for a set-up code.</span></div>${privacyLink}`),
    pin: () => signinPage(`${head(`Hi ${esc(first(S.ctx.display))}`, 'Type your PIN')}
      <form data-form="pin" novalidate>${field('pin', 'Your 6-digit PIN', { type: 'password', num: true, ph: '6 digits', auto: 'off' })}${msgLine()}<button class="btn" type="submit" style="width:100%">Sign in</button></form>
      <div style="display:flex;flex-direction:column;gap:2px;align-items:center"><a class="btn3" href="#" data-act="names">Not ${esc(first(S.ctx.display))}?</a>
      <a class="btn3" href="#" data-act="setup">I have a set-up code</a><a class="btn3" href="#" data-act="forgot">Forgot your PIN?</a></div>${privacyLink}`),
    locked_all: () => signinPage(`${head('Sign-in paused for 1 hour', `Email me a code to unlock now, or ask ${esc(S.boot.lead)} for a set-up code. We pause sign-in on every computer after several wrong PINs, so nobody can guess yours.`)}
      <button class="btn" type="button" data-act="forgot">Email me a code</button><a class="btn3 self-c" href="#" data-act="setup">I have a set-up code</a>
      <p class="cap center">${esc(S.boot.lead)} can give you a set-up code in person. Either way, you choose a new PIN afterwards.</p><a class="btn3 self-c" href="#" data-act="names">Back to the names</a>${privacyLink}`),
    locked_here: () => signinPage(`${head('Paused on this computer', `This computer opens again for ${esc(first(S.ctx.display))} in 15 minutes. We pause after several wrong PINs, so nobody can guess yours.`)}
      <p class="cap center">Only this computer is paused. You can still sign in on another one. If you’ve forgotten your PIN, get a code by email or ask ${esc(S.boot.lead)} for a set-up code.</p>
      <button class="btn" type="button" data-act="forgot">Email me a code</button><a class="btn3 self-c" href="#" data-act="setup">I have a set-up code</a><a class="btn3 self-c" href="#" data-act="names">Back to the names</a>${privacyLink}`),
    device_locked: () => signinPage(`${head('This computer is paused for 15 minutes', 'This computer opens again in 15 minutes. We pause after several wrong PINs, so nobody can guess a PIN.')}
      <p class="cap center">You can still sign in on another computer, or with your own email on your phone.</p><button class="btn" type="button" data-act="own">Use my own email</button>${privacyLink}`),
    own: () => signinPage(`${head('Sign in', 'Type your own email. We’ll send you a code.')}
      <form data-form="own" novalidate>${field('em', 'Your email', { type: 'email', ph: 'you@example.com', auto: 'email', val: S.ctx.email })}${msgLine()}<button class="btn" type="submit" style="width:100%">Send my code</button></form>
      ${S.boot.trusted ? '<a class="btn3 self-c" href="#" data-act="names">Back to the names</a>' : '<a class="btn3 self-c" href="#" data-act="trustscreen">Set up this practice computer instead</a>'}${privacyLink}`),
    owncode: () => signinPage(`${head('Check your email', `We sent a 6-digit code to ${esc(S.ctx.to)}. It works for 10 minutes.`)}
      <form data-form="owncode" novalidate>${field('oc', 'Code', { num: true, ph: '6 digits' })}${msgLine()}<button class="btn" type="submit" style="width:100%">Sign in</button></form>
      ${again('own')}<p class="cap center">${S.ctx.forgot ? 'After the code you choose a new PIN.' : 'On your own phone, you’ll stay signed in for 30 days.'}</p>${privacyLink}`),
    setpin: () => signinPage(`${head('Choose your PIN', 'You’ll use it on the practice computers. Keep it to yourself.')}
      ${S.me?.reset_notice ? `<p class="banner">Your PIN was reset with a set-up code from ${esc(S.me.reset_notice.by)} at ${esc(S.me.reset_notice.at)}.</p>` : ''}
      <form data-form="setpin" novalidate>${field('p1', 'New 6-digit PIN', { type: 'password', num: true, ph: '6 digits', auto: 'new-password' })}${field('p2', 'Type it again', { type: 'password', num: true, ph: '6 digits', auto: 'new-password' })}${msgLine()}
      <button class="btn" type="submit" style="width:100%">Save and carry on</button></form><p class="cap center">Not 123456, not your birthday. You can change it any time.</p>${privacyLink}`),
    resume: () => signinPage(`${head('You were signed out', 'Nobody used this computer for 10 minutes.')}
      <form data-form="resume" novalidate><p class="cap" style="margin-bottom:14px">${esc(first(S.ctx.display))}, type your PIN to go straight back to <strong>${esc(PAGE[S.ctx.route] || 'your page')}</strong>, where you left off.</p>
      ${field('pin', 'Your 6-digit PIN', { type: 'password', num: true, ph: '6 digits', auto: 'off' })}${msgLine()}<button class="btn" type="submit" style="width:100%">Carry on</button></form>
      <a class="btn3 self-c" href="#" data-act="names">Not ${esc(first(S.ctx.display))}?</a>${privacyLink}`),
    setup: () => signinPage(`${head('Set-up code', 'Your lead gave you a code. It works once, for 24 hours.')}
      <p class="center"><strong>${esc(S.ctx.display)}</strong></p><a class="btn3 self-c" href="#" data-act="names">Not ${esc(first(S.ctx.display))}?</a>
      <form data-form="setup" novalidate>${field('sc', 'Set-up code', { num: true, ph: '6 digits' })}${msgLine()}<button class="btn" type="submit" style="width:100%">Carry on</button></form>${privacyLink}`),
    invitebad: () => signinPage(`${head('That link has run out', `Set-up links work once, for 24 hours. Ask ${esc(S.boot?.lead || 'your lead')} for a set-up code, or sign in with your own email.`)}<button class="btn" type="button" data-act="own">Use my own email</button>${privacyLink}`),
  };
  function again(kind) {
    const wait = Math.max(0, 60 - Math.floor((Date.now() - (S.ctx.sentAt || 0)) / 1000));
    if (wait > 0) { setTimeout(() => { if (S.screen === (kind === 'trust' ? 'trustcode' : 'owncode')) render(); }, wait * 1000 + 50); return `<p class="cap center">Didn’t get it? Check spam; you can ask again in ${wait} seconds.</p>`; }
    return `<p class="cap center">Didn’t get it? Check spam, or <button class="btn3" type="button" data-act="${kind === 'trust' ? 'resendtrust' : 'resendown'}">send a new code</button>.</p>`;
  }

  // ---------------------------------------------------------------- signed-in pages
  const PAGES = {
    // board A2: the cards come from the server (me.todo, sorted by due), whatever module made them
    home() {
      const me = S.me, n = me.reset_notice, todo = me.todo || [], fn = esc(first(me.person.display));
      const card = (t) => `<div class="todo"><div class="t"><span class="eyebrow">${esc(t.eyebrow)}</span><h3>${esc(t.title)}</h3>${t.caption ? `<span class="cap">${esc(t.caption)}</span>` : ''}</div>
        ${t.pill ? `<span class="pill ${esc(t.pill.tone)}">${esc(t.pill.text)}</span>` : ''}<a class="btn" href="${/^#\/[\w/-]*$/.test(t.href) ? esc(t.href) : '#/home'}">${esc(t.button)}</a></div>`;
      const w = me.welcome;   // board A2 starter view: first 30 days
      return shell('home', w ? `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('Welcome')}<h1>Welcome to ${esc(me.person.practice_short || 'the team')}, ${fn}</h1>
        <p class="lead">You started on ${esc(w.started)}. Here’s what to do in your first 30 days. Your lead, ${esc(me.lead)}, will go through it with you. Do this at work, in your paid hours.</p></div>
        <div class="card" style="gap:10px"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>${w.done} of ${w.total} done</strong>${w.by ? `<span class="cap">${esc(w.by)}</span>` : ''}</div>
        <div class="bar" role="img" aria-label="${w.done} of ${w.total} done"><span style="width:${Math.round(100 * w.done / (w.total || 1))}%"></span></div></div>
        ${n ? `<p class="banner">Your PIN was reset with a set-up code from ${esc(n.by)} at ${esc(n.at)}. If that wasn’t you, tell Vik.</p>` : ''}
        ${todo.map(card).join('')}
        <p class="cap"><a href="#/record">See your record</a></p>` : `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('My page')}
        ${todo.length ? `<h1>You have ${todo.length} ${todo.length === 1 ? 'thing' : 'things'} to do</h1><p class="lead">Hi ${fn}. Do these at work, in your paid hours.</p>`
          : `<h1>You’re up to date</h1><p class="lead">Nothing to do. Thanks, ${fn}.</p>`}</div>
        ${n ? `<p class="banner">Your PIN was reset with a set-up code from ${esc(n.by)} at ${esc(n.at)}. If that wasn’t you, tell Vik.</p>` : ''}
        ${todo.map(card).join('')}
        ${me.person.role === 'admin' ? '' : '<p class="cap"><a href="#/record">See your record</a></p>'}`);
    },
    record() {
      const me = S.me, p = me.person, sub = S.ctx.sub;
      return shell('record', `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('My record')}<h1>${esc(p.display)}</h1>
        <p class="lead">${[p.practice_short, JOB[p.job] + (p.registrant ? ' · GOC registrant' : ''), p.start_date ? `started ${p.start_date}` : null].filter(Boolean).map(esc).join(' · ')}. Everything you have been told, trained on and kept up to date with.</p></div>
        <div class="grid2">${[['Told', 'releases', 'Releases: none yet. They start arriving on a Release Friday.'], ['Trained', 'lessons', 'Lessons: none yet.'], ['Up to date', 'compliance', 'Compliance: none yet.']]
          .concat(p.registrant ? [['CPD', 'cpd', 'CPD: none logged yet.']] : []).map(([h, k, none]) => `<section class="card"><h2>${h}</h2>${recRows((S.data.record || {})[k], none)}</section>`).join('')}</div>
        <section class="card"><h2>Your sign-in</h2><p class="cap">${me.pin ? `PIN last changed ${esc(me.pin.changed)}, ${esc(me.pin.how)}${me.pin.how.endsWith('.') ? '' : '.'}` : 'No PIN yet.'} Signed in on: ${me.sessions.map((s) => esc(s.label) + (s.current ? ' (this one)' : '')).join(', ')}.</p>
        <div class="btnrow"><button class="btn2" type="button" data-act="everywhere">Sign out everywhere</button><button class="btn3" type="button" data-act="sub" data-sub="chpin">Change my PIN</button>
        <button class="btn3" type="button" data-act="sub" data-sub="dl">Download my record</button><a class="btn3" href="#/privacy">How we use this</a></div></section>
        ${sub === 'chpin' ? `<form class="card" aria-label="Change my PIN" data-form="chpin" novalidate><h2>Change my PIN</h2>
          ${S.ctx.byCode ? field('ec', 'Code from your email', { num: true, ph: '6 digits' }) : field('cp0', 'Your current PIN', { type: 'password', num: true, ph: '6 digits', auto: 'current-password' })}
          ${field('cp1', 'New 6-digit PIN', { type: 'password', num: true, ph: '6 digits', auto: 'new-password' })}${msgLine()}
          <div class="btnrow"><button class="btn" type="submit">Save my new PIN</button>${S.ctx.byCode ? '' : '<button class="btn3" type="button" data-act="reauthcode">Forgot it? Email me a code instead</button>'}</div></form>` : ''}
        ${sub === 'dl' ? `<form class="card" aria-label="Download my record" data-form="dl" novalidate><h2>Download my record</h2>
          ${S.ctx.byCode ? field('ec', 'Code from your email', { num: true, ph: '6 digits' }) : field('dp', 'Type your PIN again', { type: 'password', num: true, ph: '6 digits', auto: 'current-password' })}${msgLine()}
          <p class="cap">On a shared computer the file goes to its Downloads folder: delete it after.</p>
          <div class="btnrow"><button class="btn" type="submit">Download</button>${S.ctx.byCode ? '' : '<button class="btn3" type="button" data-act="reauthcode">No PIN to hand? Email me a code</button>'}</div></form>` : ''}
        ${sub === 'out' ? `<div class="card" role="status"><p>Signed out on every computer and phone except this one.</p></div>` : ''}
        ${sub === 'saved' ? `<div class="ok" role="status">Your new PIN is saved.</div>` : ''}`);
    },
    practice() {
      const d = S.data.practice, me = S.me, admin = me.person.role === 'admin';
      if (!d) return shell('practice', '<p class="cap">Loading…</p>');
      const title = admin ? (d.practice ? d.practice.short : 'All practices') : d.practice.short;
      return shell('practice', `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow(admin ? 'Group' : 'My practice')}<h1>${esc(title)}</h1>
        <p class="lead">${lead1(d.people)}</p></div>
        ${admin ? `<div class="field" style="max-width:260px"><label for="gp">Practice</label><select id="gp" data-act="grouppick"><option value="">All practices</option>${S.data.practices.map((p) => `<option value="${p.code}"${d.practice?.code === p.code ? ' selected' : ''}>${esc(p.short)}</option>`).join('')}</select></div>` : ''}
        <div class="rows"><div class="row hd cx" style="--cols:${3 + cellLabels(d.people).length}"><span>Person</span><span>Job</span><span>Signed in yet</span>${cellLabels(d.people).map((l) => `<span>${esc(l)}</span>`).join('')}</div>
        ${d.people.map((x) => `<div class="row cx" style="--cols:${3 + cellLabels(d.people).length}"><span><span class="k">Person</span><a href="#/person/${esc(x.id)}">${esc(x.display)}</a></span><span><span class="k">Job</span>${esc(JOB[x.job])}${x.role === 'lead' ? ' (lead)' : ''}</span>
          <span><span class="k">Signed in yet</span><span class="pill ${x.signed_in_yet ? 'done' : 'due'}">${x.signed_in_yet ? 'Yes' : 'Not yet'}</span></span>${cellLabels(d.people).map((l) => { const c = (x.standing || []).find((y) => y.label === l); return `<span><span class="k">${esc(l)}</span>${c ? `<span class="pill ${esc(c.tone)}">${esc(c.text)}</span>` : ''}</span>`; }).join('')}</div>`).join('')}</div>
        ${(S.data.practiceX || []).join('')}
        <section class="card"><h2>Computers set up${d.practice ? ` at ${esc(d.practice.short)}` : ''}</h2>
        ${S.data.devices.length ? `<div class="rows">${S.data.devices.map((v) => `<div class="row c3"><span>${esc(v.label)}</span><span class="cap">Set up ${esc(v.trusted)} by ${esc(v.trusted_by)}; last used ${esc(v.last_used)}</span>
          <span>${S.ctx.confirm === v.id ? `<span class="btnrow"><button class="btn2" type="button" data-act="devout" data-id="${esc(v.id)}">Yes, sign it out</button><button class="btn3" type="button" data-act="nodevout">Keep</button></span>`
            : `<button class="btn3" type="button" data-act="askdevout" data-id="${esc(v.id)}">Sign one out</button>`}</span></div>`).join('')}</div>` : '<p class="cap">No computers set up yet.</p>'}
        <p class="cap">Signing a computer out ends every sign-in on it; it then needs the practice email again.</p></section>`);
    },
    person() {
      const t = S.data.person, me = S.me;
      if (!t) return shell(me.person.role === 'admin' ? 'people' : 'practice', '<p class="cap">Loading…</p>');
      const code = S.ctx.code;
      return shell(me.person.role === 'admin' ? 'people' : 'practice', `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('One person')}<h1>${esc(t.display)}</h1>
        <p class="lead">${esc(JOB[t.job])}${t.role === 'lead' ? ' · practice lead' : ''}${t.registrant ? ' · GOC registrant' : ''}${t.start_date ? ` · started ${esc(t.start_date)}` : ''} · ${t.signed_in_yet ? 'has signed in' : 'has not signed in yet'}${t.last_day ? ` · last day ${esc(t.last_day)}` : ''}</p></div>
        ${code ? `<section class="card" role="status"><h2>Set-up code for ${esc(code.for)}</h2><p class="bigcode">${esc(code.code.slice(0, 3))} ${esc(code.code.slice(3))}</p>
          <p>Shown once. Give it to ${esc(first(code.for))} in person. It works once, within 24 hours, and lets them choose a new PIN. Their old PIN stops working when they use it.</p>
          <p class="cap">No message is sent. ${esc(first(code.for))} sees it next time they sign in.</p></section>` : ''}
        ${msgLine()}
        <div class="btnrow">${t.can_give_code && !code ? `<button class="btn" type="button" data-act="givecode">Give ${esc(first(t.display))} a set-up code</button>` : ''}
        ${me.person.role === 'admin' ? `<button class="btn2" type="button" data-act="endfor" data-id="${esc(t.id)}">End all of ${esc(first(t.display))}’s sign-ins</button><button class="btn3" type="button" data-act="reinvite" data-id="${esc(t.id)}">Send the invite again</button>` : ''}</div>
        ${S.ctx.done ? `<div class="ok" role="status">${esc(S.ctx.done)}</div>` : ''}
        ${(S.data.personX || []).join('')}
        <a href="#/${me.person.role === 'admin' ? 'people' : 'practice'}">Back</a>`);
    },
    people() {
      const d = S.data.people, sub = S.ctx.sub;
      if (!d) return shell('people', '<p class="cap">Loading…</p>');
      const pf = S.ctx.pf || '', sf = S.ctx.sf || '';
      const shown = d.people.filter((x) => (!pf || x.practice === pf) && (!sf || (sf === 'Leaving' ? x.status.startsWith('Leaving') : x.status === sf)));
      const pill = (s) => s === 'Up to date' ? 'done' : s === 'Starting' ? 'wait' : s === 'Overdue' ? 'act' : 'due';
      const opts = d.people.map((x) => `<option value="${esc(x.id)}">${esc(x.display)} (${esc(x.practice_short)})</option>`).join('');
      return shell('people', `<div style="display:flex;flex-direction:column;gap:8px">${eyebrow('People')}<h1>${d.people.length} people across ${d.practices.length} practices</h1>
        <p class="lead">${d.practices.map((p) => `${esc(p.short)} ${d.counts[p.code] || 0}`).join(' · ')}. Kept in step with the new-starter and leaver checklists; add someone here only if they were missed.</p></div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:end"><div class="field" style="flex:0 1 240px"><label for="pf">Practice</label><select id="pf" data-act="filter"><option value="">All practices</option>${d.practices.map((p) => `<option value="${p.code}"${pf === p.code ? ' selected' : ''}>${esc(p.short)}</option>`).join('')}</select></div>
        <div class="field" style="flex:0 1 240px"><label for="sf">Status</label><select id="sf" data-act="filter"><option value="">Everyone</option>${['Overdue', 'Starting', 'Invited', 'Leaving'].map((s) => `<option${sf === s ? ' selected' : ''}>${s}</option>`).join('')}</select></div></div>
        <div class="rows"><div class="row hd c4"><span>Name</span><span>Practice</span><span>Job</span><span>Status</span></div>
        ${shown.map((x) => `<div class="row c4"><span><span class="k">Name</span><a href="#/person/${esc(x.id)}">${esc(x.display)}</a></span><span><span class="k">Practice</span>${esc(x.practice_short)}</span>
          <span><span class="k">Job</span>${esc(JOB[x.job])}${x.registrant ? ' · GOC registrant' : ''}${x.role === 'lead' ? ' · practice lead' : ''}</span><span><span class="k">Status</span><span class="pill ${pill(x.status)}">${esc(x.status)}</span></span></div>`).join('')}</div>
        <p class="cap">Showing ${shown.length} of ${d.people.length} (${pf ? esc(d.practices.find((p) => p.code === pf).short) : 'all practices'}, ${sf ? esc(sf.toLowerCase()) : 'everyone'}), in practice order.</p>
        <div class="btnrow"><button class="btn" type="button" data-act="sub" data-sub="add">Add a person</button><button class="btn2" type="button" data-act="sub" data-sub="end">End all of a person’s sign-ins</button><button class="btn2" type="button" data-act="sub" data-sub="leaver">Record a leaver</button></div>
        ${S.ctx.done ? `<div class="ok" role="status">${esc(S.ctx.done)}</div>` : ''}
        ${sub === 'add' ? ((a) => `<form class="card" aria-label="Add a person" data-form="add" novalidate><h2>Add a person</h2><div class="grid2">
          ${field('fn', 'Full name', { auto: 'off', val: a.fn })}${field('dn', 'Shown as', { ph: 'First name and initial', auto: 'off', val: a.dn })}
          <div class="field"><label for="ap">Practice</label><select id="ap">${d.practices.map((p) => `<option value="${p.code}"${a.ap === p.code ? ' selected' : ''}>${esc(p.short)}</option>`).join('')}</select></div>
          <div class="field"><label for="aj">Job</label><select id="aj">${[['reception', 'Reception'], ['dispensing', 'Dispensing'], ['optometrist', 'Optometrist'], ['manager', 'Manager']].map(([v, t]) => `<option value="${v}"${a.aj === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
          ${field('ae', 'Their own email (optional)', { type: 'email', auto: 'off', val: a.ae })}${field('as', 'Start date', { type: 'date', val: a.as })}</div>
          <label class="cap"><input type="checkbox" id="ar"${a.ar ? ' checked' : ''}> GOC registrant (shows CPD)</label><label class="cap"><input type="checkbox" id="al"${a.al ? ' checked' : ''}> Practice lead</label>${msgLine()}
          <button class="btn self-s" type="submit">Add and send the invite</button><p class="cap">No email? Their lead gives them a set-up code instead.</p></form>`)(S.ctx.add || {}) : ''}
        ${sub === 'end' ? `<form class="card" aria-label="End all of a person’s sign-ins" data-form="end" novalidate><h2>End all of a person’s sign-ins</h2>
          <div class="field"><label for="ew">Who</label><select id="ew">${opts}</select></div>${msgLine()}<button class="btn self-s" type="submit">End their sign-ins</button>
          <p class="cap">They are signed out on every computer and phone at once. Their PIN still works next time.</p></form>` : ''}
        ${sub === 'leaver' ? `<form class="card" aria-label="Record a leaver" data-form="leaver" novalidate><h2>Record a leaver</h2>
          <div class="field"><label for="lw">Who</label><select id="lw">${opts}</select></div>${field('ld', 'Last day', { type: 'date' })}${msgLine()}
          <p class="cap">Sign-in stops after the last day. Their own email and PIN are deleted when the leaver checklist archives them (after their last payroll). Their record is kept for 6 years after leaving, then deleted.</p>
          <button class="btn self-s" type="submit">Save</button></form>` : ''}`);
    },
  };

  // ---------------------------------------------------------------- privacy note (board P1), open to all
  const PRIVACY = () => `<div class="page">${S.me ? '' : `<div style="padding:24px 16px 0;display:flex;justify-content:center">${logo()}</div>`}
    <main class="main privacy" style="max-width:760px">${eyebrow('Privacy')}<h1>How we use your Our Way record</h1><p class="lead">For everyone who works at The Eyecare Group practices.</p>
    <section class="card"><h2>Who sees it</h2><p>You, your practice lead and Vik. Nobody else. When you finish something, your name may be thanked in the fortnightly team message. Nobody is ever named for not having done something.</p></section>
    <section class="card"><h2>What we keep</h2><p>Your name, practice and job; the releases you have watched; your lesson scores; your compliance items and the certificates you upload; and, if you are a GOC registrant, your CPD. Your own email (only to send you codes) and a scrambled copy of your PIN.</p></section>
    <section class="card"><h2>Why we keep it</h2><p>Your training, release and compliance record is part of your job: we need it under your employment contract and to meet our legal duties (health and safety, and the NHS Data Security and Protection Toolkit). Sign-in logs are kept to keep the site secure.</p></section>
    <section class="card"><h2>What we log, for security only</h2><p>Every sign-in: the time, which computer or phone, and the network address. We keep that for 12 months. Every time a lead or Vik opens your record or downloads an export, that is logged too. When Vik asks for a report, records can be read to prepare it; every read is logged.</p></section>
    <section class="card"><h2>The old training hub records</h2><p>The old training hub kept about 1,250 quiz answers with names and emails (in Microsoft Forms), the Masterlist spreadsheet and a copy made on 9 Oct 2026. They are not on this site. We keep a short list of who completed which old lesson and when (no scores, no emails) for 2 years, then delete it. The quiz answers, the Masterlist and the 9 Oct copy are deleted around 1 March 2027, once that list has been checked against them.</p></section>
    <section class="card"><h2>How long we keep it</h2><p>While you work here and 6 years after you leave, then it is deleted, the same as HR records. Your own email and PIN are deleted when you leave.</p></section>
    <section class="card"><h2>Our suppliers</h2><p>Supabase (the database, in London), Resend (the sign-in emails) and GitHub (the website).</p></section>
    <section class="card"><h2>Your rights</h2><p>You can see and download your record any time from My record. You can ask Vik to correct anything that is wrong. Questions or complaints: tell Vik, or contact the ICO (ico.org.uk).</p></section>
    <section class="card"><h2>What this is not</h2><p>We do not use this to track your hours or where you are. It is not monitoring.</p></section>
    <a href="#/${S.me ? 'record' : ''}" data-act="back">Back</a></main></div>`;

  // ---------------------------------------------------------------- render + routing
  function render() {
    const h = location.hash;
    if (h === '#/privacy') { app.innerHTML = PRIVACY(); window.scrollTo(0, 0); return; }
    if (S.me && !S.me.must_set_pin) {
      const [, route, arg] = h.match(/^#\/(\w+)(?:\/([\w-]+))?/) || [];
      const role = S.me.person.role;
      const allowed = (role === 'admin' ? ['practice', 'people', 'home', 'person'] : role === 'lead' ? ['home', 'practice', 'record', 'person'] : ['home', 'record'])
        .concat(Object.keys(FEATURES).filter((k) => !FEATURES[k].roles || FEATURES[k].roles.includes(role)));
      const r = allowed.includes(route) ? route : role === 'admin' ? 'people' : 'home';
      if (r !== route) { history.replaceState(null, '', `#/${r}`); }
      if (S.route !== r || S.arg !== arg) { S.route = r; S.arg = arg; S.ctx = {}; S.msg = null; S.data = {}; load(r, arg); }
      app.innerHTML = PAGES[r] ? PAGES[r]() : shell(FEATURES[r].tab || r, FEATURES[r].view(S.data[r], S.arg));
    } else if (S.me && S.me.must_set_pin) { S.screen = 'setpin'; app.innerHTML = SCREENS.setpin(); }
    else app.innerHTML = SCREENS[S.screen]();
    const f = app.querySelector('[aria-invalid="true"], .err') ? app.querySelector('form input') : app.querySelector('form input:not([type=checkbox])');
    if (f && document.activeElement?.tagName !== 'INPUT' && !S.me) f.focus();
  }
  async function load(route, arg) {
    const me = S.me;
    if (FEATURES[route] && FEATURES[route].load) {
      const d = await FEATURES[route].load(arg);
      if (S.route === route && S.arg === arg) { S.data[route] = d; render(); }
    } else if (route === 'home') {   // fresh cards each visit
      const r = await call('me'); if (r.status === 200 && S.route === 'home') { S.me = r.body; render(); }
    } else if (route === 'record') {
      const r = await call('record'); if (r.status === 200 && S.route === 'record') { S.data.record = r.body; render(); }
    } else if (route === 'practice') {
      const pr = S.ctx.gp || '';
      const [a, b] = await Promise.all([call('practice-people', { practice: pr }), call('devices', { practice: pr })]);
      if (a.status === 200) { S.data.practice = a.body; S.data.devices = b.body.devices || []; S.data.practices = (await practicesList()); render(); S.data.practiceX = await Promise.all(PRACTICE_X.map((f) => f(pr).catch(() => ''))); if (S.route === 'practice') render(); }
    } else if (route === 'people') {
      const r = await call('people'); if (r.status === 200) { S.data.people = r.body; render(); }
    } else if (route === 'person') {
      const r = await call('person', { id: arg }); if (r.status === 200) { S.data.person = r.body; render(); S.data.personX = await Promise.all(PERSON_X.map((f) => f(arg).catch(() => ''))); if (S.route === 'person') render(); } else { S.msg = { text: r.body.message }; S.data.person = { display: 'Not found', job: 'other' }; render(); }
    }
    return me;
  }
  let _pl = null;
  async function practicesList() { if (S.me.person.role !== 'admin') return []; if (_pl) return _pl; const r = await call('people'); _pl = r.body.practices || []; return _pl; }

  function go(screen, ctx = {}) { S.screen = screen; S.ctx = { ...S.ctx, ...ctx }; S.msg = null; render(); }
  function signedIn(body) {
    saveSession(body.session, body.me.kind);
    S.me = body.me; S.route = null; S.msg = null; S.lastAct = Date.now();
    const resume = JSON.parse(SS.get('team.resume') || 'null');
    SS.del('team.resume');
    if (resume && resume.id === body.me.person.id && resume.route) location.hash = resume.route; else if (!location.hash.startsWith('#/') || location.hash.startsWith('#/privacy')) location.hash = '#/home';
    render();
  }
  function signedOut(why) {
    const me = S.me; dropSession(); S.me = null; S.route = null; S.data = {};
    if (why === 'idle' && me && me.kind === 'pc' && S.boot?.trusted) {
      SS.set('team.resume', JSON.stringify({ id: me.person.id, display: me.person.display, route: location.hash }));
      S.ctx = { id: me.person.id, display: me.person.display, route: (location.hash.match(/^#\/(\w+)/) || [])[1] }; S.screen = 'resume';
    } else { S.ctx = {}; S.screen = S.boot?.trusted ? 'names' : 'trust'; }
    history.replaceState(null, '', location.pathname + location.search);
    render();
  }
  const pinError = (r, okScreen) => {
    if (r.status === 423) { go(r.body.error === 'locked_all' ? 'locked_all' : r.body.error === 'device_locked' ? 'device_locked' : 'locked_here'); return; }
    if (r.body.error === 'not_trusted') { S.boot.trusted = false; go('trust'); return; }
    S.msg = { field: 'pin', text: r.body.message }; S.screen = okScreen; render();
  };
  const digits = (v) => String(v || '').replace(/\D/g, '');

  // ---------------------------------------------------------------- actions
  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]'); if (!el || el.tagName === 'SELECT') return;
    const a = el.dataset.act;
    if (a === 'back') return;
    e.preventDefault();
    if (a === 'own') return go('own', { forgot: false });
    if (a === 'forgot') return go('own', { forgot: true });   // only "Forgot PIN" lets an email code set a new PIN
    if (a === 'trustscreen') return go('trust');
    if (a === 'names') { SS.del('team.resume'); return go(S.boot.trusted ? 'names' : 'trust'); }
    if (a === 'pick') { const n = S.boot.names.find((x) => x.id === el.dataset.id); return go('pin', { id: n.id, display: n.display }); }
    if (a === 'setup') return go('setup');
    if (a === 'resendtrust') { const r = await call('device-code', { email: S.ctx.email }); if (r.status === 200) go('trustcode', { sentAt: Date.now() }); else { S.msg = { text: r.body.message }; render(); } return; }
    if (a === 'resendown') { const r = await call('email-code', { email: S.ctx.email }); if (r.status === 200) go('owncode', { sentAt: Date.now() }); else { S.msg = { text: r.body.message }; render(); } return; }
    if (a === 'signout') { await call('sign-out'); SS.del('team.resume'); dropSession(); S.me = null; S.route = null; history.replaceState(null, '', location.pathname + location.search); await boot(); return; }
    if (a === 'everywhere') { const r = await call('sign-out-everywhere'); if (r.status === 200) { S.me = r.body; S.ctx = { sub: 'out' }; render(); } return; }
    if (a === 'sub') { S.ctx = { ...S.ctx, sub: S.ctx.sub === el.dataset.sub ? null : el.dataset.sub, byCode: false, done: null }; S.msg = null; render(); return; }
    if (a === 'reauthcode') { const r = await call('reauth-code'); if (r.status === 200) { S.ctx.byCode = true; S.msg = { text: `We sent a code to ${r.body.to}.` }; } else S.msg = { text: r.body.message }; render(); return; }
    if (a === 'givecode') { const r = await call('setup-code', { person_id: S.data.person.id }); if (r.status === 200) S.ctx.code = r.body; else S.msg = { text: r.body.message }; render(); return; }
    if (a === 'endfor') { const r = await call('end-sessions', { id: el.dataset.id }); S.ctx.done = r.status === 200 ? 'Done: they are signed out everywhere.' : r.body.message; render(); return; }
    if (a === 'reinvite') { const r = await call('invite', { id: el.dataset.id }); S.ctx.done = r.status === 200 ? (r.body.invited ? 'Invite sent.' : 'The invite could not be sent (test mode or email trouble); it is in the log.') : r.body.message; render(); return; }
    if (a === 'askdevout') { S.ctx.confirm = el.dataset.id; render(); return; }
    if (a === 'nodevout') { S.ctx.confirm = null; render(); return; }
    if (a === 'devout') { await call('device-out', { id: el.dataset.id }); S.ctx.confirm = null; S.data = {}; await load('practice'); return; }
    if (Object.hasOwn(ACTS, a)) return ACTS[a](el, e);
  });
  app.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.act === 'filter') { S.ctx.pf = app.querySelector('#pf').value; S.ctx.sf = app.querySelector('#sf').value; render(); }
    if (el.dataset.act === 'grouppick') { S.ctx.gp = el.value; await load('practice'); }
    if (el.tagName === 'SELECT' && Object.hasOwn(ACTS, el.dataset.act || '')) await ACTS[el.dataset.act](el, e);
  });
  app.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, k = f.dataset.form, v = (id) => (f.querySelector('#' + id)?.value ?? '').trim();
    const btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
    try {
      if (k === 'trust') { const email = v('pe'); const r = await call('device-code', { email }); if (r.status === 200) go('trustcode', { email, to: r.body.to, sentAt: Date.now() }); else { S.msg = { field: 'pe', text: r.body.message }; render(); } }
      if (k === 'trustcode') {
        const r = await call('device-verify', { email: S.ctx.email, code: digits(v('tc')) });
        if (r.status === 200) { LS.set('team.device', r.body.device_token); await boot(); } else { S.msg = { field: 'tc', text: r.body.message }; render(); }
      }
      if (k === 'pin' || k === 'resume') {
        const r = await call('pin', { person_id: S.ctx.id, pin: digits(v('pin')) });
        if (r.status === 200) signedIn(r.body); else if (r.body.error === 'no_pin') { S.msg = { text: r.body.message }; go('setup'); S.msg = { text: r.body.message }; render(); } else pinError(r, k);
      }
      if (k === 'own') { const email = v('em'); const r = await call('email-code', { email }); if (r.status === 200) go('owncode', { email, to: r.body.to, sentAt: Date.now() }); else { S.msg = { field: 'em', text: r.body.message }; render(); } }
      if (k === 'owncode') { const r = await call('email-verify', { email: S.ctx.email, code: digits(v('oc')), forgot: !!S.ctx.forgot }); if (r.status === 200) signedIn(r.body); else { S.msg = { field: 'oc', text: r.body.message }; render(); } }
      if (k === 'setup') { const r = await call('setup-verify', { person_id: S.ctx.id, code: digits(v('sc')) }); if (r.status === 200) signedIn(r.body); else { S.msg = { field: 'sc', text: r.body.message }; render(); } }
      if (k === 'setpin') {
        const r = await call('set-pin', { pin: digits(v('p1')), pin2: digits(v('p2')) });
        if (r.status === 200) { S.me = r.body; location.hash = '#/home'; S.route = null; render(); } else { S.msg = { field: r.body.error === 'mismatch' ? 'p2' : 'p1', text: r.body.message }; render(); }
      }
      if (k === 'chpin') {
        const body = S.ctx.byCode ? { email_code: digits(v('ec')) } : { current: digits(v('cp0')) };
        const r = await call('change-pin', { ...body, pin: digits(v('cp1')) });
        if (r.status === 200) { S.me = r.body; S.ctx = { sub: 'saved' }; S.msg = null; render(); }
        else { S.msg = { field: r.body.fields?.current ? 'cp0' : ['invalid', 'trivial', 'mismatch'].includes(r.body.error) ? 'cp1' : S.ctx.byCode ? 'ec' : 'cp0', text: r.body.message }; render(); }
      }
      if (k === 'dl') {
        const body = S.ctx.byCode ? { email_code: digits(v('ec')) } : { current: digits(v('dp')) };
        const r = await call('record-download', body);
        if (r.status === 200) { downloadRecord(r.body); S.ctx = {}; S.msg = null; render(); } else { S.msg = { field: S.ctx.byCode ? 'ec' : 'dp', text: r.body.message }; render(); }
      }
      if (k === 'add') {
        const r = await call('person-add', { full_name: v('fn'), display_name: v('dn'), practice: v('ap'), job: v('aj'), own_email: v('ae'), start_date: v('as'), registrant: f.querySelector('#ar').checked, lead: f.querySelector('#al').checked });
        if (r.status === 200) { S.ctx = { done: `${r.body.display} added.${r.body.invited ? ' The invite is on its way.' : ' No invite sent: their lead gives them a set-up code.'}` }; S.msg = null; await load('people'); }
        else { S.ctx.add = { fn: v('fn'), dn: v('dn'), ap: v('ap'), aj: v('aj'), ae: v('ae'), as: v('as'), ar: f.querySelector('#ar').checked, al: f.querySelector('#al').checked };   // keep what was typed
          const fk = Object.keys(r.body.fields || {})[0]; S.msg = { field: { full_name: 'fn', own_email: 'ae' }[fk] || null, text: (r.body.fields || {})[fk] || r.body.message }; render(); }
      }
      if (k === 'end') { const r = await call('end-sessions', { id: v('ew') }); S.ctx = { done: r.status === 200 ? 'Done: they are signed out everywhere.' : r.body.message }; render(); }
      if (k === 'leaver') { const r = await call('person-leaver', { id: v('lw'), last_day: v('ld') }); if (r.status === 200) { S.ctx = { done: 'Last day saved.' }; await load('people'); } else { S.msg = { field: 'ld', text: r.body.message }; render(); } }
      if (Object.hasOwn(FORMS, k)) await FORMS[k](f, v);
    } finally { if (btn && document.body.contains(btn)) btn.disabled = false; }
  });

  function downloadRecord(d) {
    const rows = (a, cols) => a.length ? `<table><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${a.map((x) => `<tr>${cols.map((c) => `<td>${esc(x[c.toLowerCase()])}</td>`).join('')}</tr>`).join('')}</table>` : '<p>None yet.</p>';
    const p = d.person;
    const html = `<!doctype html><meta charset="utf-8"><title>My Our Way record</title><style>body{font-family:Arial,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#1A1712}td,th{border:1px solid #ccc;padding:4px 8px;text-align:left;font-size:13px}table{border-collapse:collapse;width:100%}</style>
      <h1>My Our Way record</h1><p>Made ${esc(d.made)}.</p><h2>About me</h2><table>${Object.entries(p).map(([k, x]) => `<tr><th>${esc(k.replace(/_/g, ' '))}</th><td>${esc(x === true ? 'yes' : x === false ? 'no' : x ?? '')}</td></tr>`).join('')}</table>
      ${[['Releases', 'releases'], ['Lessons', 'lessons'], ['Compliance', 'compliance'], ['CPD', 'cpd']].map(([h, k]) => `<h2>${h}</h2>${rows(d[k] || [], ['Title', 'When', 'Note'])}`).join('')}
      ${Object.entries(d.held || {}).map(([k, a]) => `<h2>Held: ${esc(k.replace(/_/g, ' '))}</h2>${a.length ? `<table><tr>${Object.keys(a[0]).map((c) => `<th>${esc(c.replace(/_/g, ' '))}</th>`).join('')}</tr>${a.map((x) => `<tr>${Object.keys(a[0]).map((c) => `<td>${esc(x[c] !== null && typeof x[c] === 'object' ? JSON.stringify(x[c]) : x[c] ?? '')}</td>`).join('')}</tr>`).join('')}</table>` : '<p>None yet.</p>'}`).join('')}
      <h2>Sign-ins</h2>${rows(d.signins, ['When', 'Where'])}<h2>Everything logged about my record</h2>${rows(d.log, ['When', 'Who', 'What'])}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    a.download = `team-site-record-${p.shown_as.replace(/[^A-Za-z]+/g, '-')}.html`;
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---------------------------------------------------------------- idle: 10 minutes on a practice computer (server enforces too)
  const activity = () => {
    S.lastAct = Date.now();
    if (S.me && Date.now() - S.lastPing > 60_000) { S.lastPing = Date.now(); call('ping'); }
  };
  ['click', 'keydown', 'touchstart', 'scroll'].forEach((ev) => window.addEventListener(ev, activity, { passive: true }));
  setInterval(() => { if (S.me && S.me.kind !== 'phone' && Date.now() - S.lastAct > IDLE_MS) { call('sign-out'); signedOut('idle'); } }, 15_000);
  window.addEventListener('hashchange', () => render());

  // ---------------------------------------------------------------- start
  async function boot() {
    const r = await call('boot');
    if (r.status === 404) { S.screen = 'nohost'; render(); return; }
    if (r.status !== 200) { app.innerHTML = signinPage(head('Our Way can’t be reached', esc(r.body.message || 'Try again in a minute.'))); return; }
    S.boot = r.body;
    const inv = location.hash.match(/^#invite=([0-9a-f-]{36})\.(\d{6})$/);
    if (inv) {
      history.replaceState(null, '', location.pathname + location.search);
      const v = await call('setup-verify', { person_id: inv[1], code: inv[2] });
      if (v.status === 200) return signedIn(v.body);
      return go('invitebad');
    }
    if (r.body.me) { S.me = r.body.me; S.route = null; render(); return; }
    dropSession();
    const resume = JSON.parse(SS.get('team.resume') || 'null');
    if (resume && r.body.trusted && r.body.names.some((n) => n.id === resume.id)) { S.ctx = { id: resume.id, display: resume.display, route: (resume.route.match(/^#\/(\w+)/) || [])[1] }; S.screen = 'resume'; render(); return; }
    S.screen = r.body.trusted ? 'names' : 'trust'; S.ctx = {}; render();
  }
  // what the feature scripts use (they load after this file and register before the first page is drawn)
  window.OW = { call, shell, esc, go: (route) => { location.hash = `#/${route}`; }, SCREENS: FEATURES, ACTS, FORMS, PERSON_X, PRACTICE_X, tabs, render, eyebrow, state: () => S };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
