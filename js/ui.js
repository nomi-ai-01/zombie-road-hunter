'use strict';
(() => {
  const T = THREE, S = SH.save, G = SH.game, W = SH.world, A = SH.assets, au = SH.audio;
  const $ = id => document.getElementById(id);
  const screen = $('screen'), hud = $('hud');
  const state = { view:'loading', garageCar:0, lastLevel:1, endless:false, busy:false, adPaused:false };

  // ---- renderer ----
  let R;
  try { R = new T.WebGLRenderer({ antialias:true, powerPreference:'high-performance' }); }
  catch (e) { $('loading').innerHTML = '<p>Your browser could not start 3D graphics (WebGL).<br>Please update the browser and try again.</p>'; return; }
  R.outputEncoding = T.sRGBEncoding; $('stage').append(R.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, .5, 260);
  const hemi = new T.HemisphereLight(0xffffff, 0x6a5548, .66); scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d0, .85); sun.position.set(10, 13, 6); scene.add(sun);
  Object.assign(sun.shadow.camera, { left:-12, right:12, top:14, bottom:-30, near:1, far:60 }); sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0015;
  W.init(scene);

  let tier = 0, shadows = false;   // 0 High, 1 Medium, 2 Low
  function applyQuality(force) {
    const q = S.data.quality, had = shadows;
    tier = force ?? (q === 'low' ? 2 : 0);
    shadows = tier === 0;
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, [1.75, 1.4, 1.1][tier]));
    R.shadowMap.enabled = shadows; sun.castShadow = shadows;
    if (had !== shadows) scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    resize();
  }
  function resize() {
    const w = window.innerWidth || 1, h = window.innerHeight || 1;
    R.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = state.fov = Math.max(52, Math.min(82, 2 * Math.atan(.36 / camera.aspect) * 180 / Math.PI));
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  const crew = () => ['driver_' + S.data.driver];
  // ---- garage scene ----
  const gScene = new T.Scene(); gScene.background = new T.Color(0x18213d).convertSRGBToLinear();
  gScene.add(new T.HemisphereLight(0xffffff, 0x40385a, 1));
  const gl = new T.DirectionalLight(0xffffff, .9); gl.position.set(4, 8, 6); gScene.add(gl);
  const gCam = new T.PerspectiveCamera(40, 1, .1, 100), turn = new T.Group(); gScene.add(turn);
  let podium = false;
  let crewMixer = null;
  async function showGarageCar(i) {
    const c = SH.CARS[i];
    const gi = state.garageGun ?? S.data.gun, part = state.garagePart;
    await A.need([...G.carAssets(i, gi), 'road_crack1', ...crew()]);
    if (state.view !== 'garage' || state.garageCar !== i || (state.garageGun ?? S.data.gun) !== gi || state.garagePart !== part) return;
    turn.clear();
    const built = G.buildCar(i, gi); turn.add(built.group);
    crewMixer = null;
    const driver = A.animated(crew()[0], 1.65, false, 'skin');
    if (c.seat) { driver.position.set(c.seat[0], c.seat[1] - 1.65 * .49, c.seat[2]); driver.rotation.y = Math.PI; driver.userData.play(/Drive/); }
    else driver.visible = false;
    turn.add(driver); crewMixer = driver.userData.mixer; crewMixer.update(0);
    // garage ka farsh: tooti sarak ka 3D tukra, asphalt pahiyon ke neeche
    const road = A.instance(A.template('road_crack1', { length:7.5 })); road.scale.y = .3; road.updateMatrixWorld(true);
    const hit = new T.Raycaster(new T.Vector3(2.2, 9, 2.6), new T.Vector3(0, -1, 0)).intersectObject(road, true)[0];
    road.position.y = -(hit ? hit.point.y : 0) - .01; turn.add(road);
  }

  // ---- helpers ----
  let toastT = 0;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1600); }
  SH.onAch = a => { toast(`Trophy: ${a.name}  +${a.reward}`); au.sfx('fanfare'); };
  SH.onMission = m => { toast(`Mission complete! +${m.reward} coins`); au.sfx('pickup'); };
  const ICONS = ['shield','rocket','repair','nitro'];
  const img = (n, cls = 'ic') => `<img class="${cls}" src="ui/${n}.webp" alt="" draggable="false">`;
  const hearts = (n, lost = 0) => img('heart', 'hp').repeat(n) + img('heart', 'hp off').repeat(lost);
  const thumb = n => `<img class="thumb" src="ui/thumb/${n}.webp" alt="" draggable="false">`;
  const tile = (a, icon, label) => `<button class="tile" data-a="${a}">${img(icon, 'ti')}<span>${label}</span></button>`;
  const coins = () => S.data.coins.toLocaleString('en-US');
  const back = () => `<button class="back" data-a="home" aria-label="Back to menu">${img('home', 'bk')}</button>`;
  const wallet = () => `<div class="wallet">${coins()}</div>`;
  // ---- khatre ka alert aur screen hilna ----
  const alertBox = $('alert'); let alertT = 0;
  function warn(w) {
    $('toast').classList.remove('show');
    alertBox.querySelector('b').textContent = w.title; alertBox.querySelector('span').textContent = w.sub;
    alertBox.className = /RIGHT/.test(w.sub) ? 'right' : /MIDDLE/.test(w.sub) ? 'mid' : 'left';
    alertBox.hidden = true; void alertBox.offsetWidth; alertBox.hidden = false;   // animation dobara shuru ho
    clearTimeout(alertT); alertT = setTimeout(() => alertBox.hidden = true, 1300);
  }
  const quake = { t:0, len:.7, power:0 };
  function shakeScreen(power) {
    if (quake.t > 0 && quake.power * quake.t / quake.len > power) return;
    quake.power = power; quake.len = quake.t = .25 + power * .55;
  }
  function calm() { state.intro = 0; $('banner').hidden = true; $('pops').textContent = ''; $('combo').hidden = true; alertBox.hidden = true; quake.t = 0; hud.classList.remove('danger'); }
  function show(view, html, dim, actions = {}) {
    state.view = view; state.actions = actions;
    screen.className = (dim ? 'dim ' : '') + 'v-' + view; screen.innerHTML = html; screen.scrollTop = 0;
    hud.hidden = !['play','pause','pick'].includes(view);
  }
  screen.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    au.unlock(); au.sfx('click');
    const [name, arg] = b.dataset.a.split(':');
    const fn = state.actions[name] || common[name];
    if (fn) fn(arg === undefined ? undefined : +arg);
  });
  const btn = (a, label, cls = '', off = false) => `<button class="btn ${cls}" data-a="${a}"${off ? ' disabled' : ''}>${label}</button>`;
  const common = { home:() => home(), levels:() => levels(), garage:() => garage(), missions:() => missions(), settings:() => settings(), help:() => help(), credits:() => credits(), trophies:() => trophies(), records:() => trophies('records'), world:() => trophies('world'), daily:() => daily(), roads:() => roads(), roadsback:() => state.roadsFrom === 'settings' ? settings() : home() };

  // ---- loading ----
  const TIPS = ['Press HORN and traffic moves aside.', 'Green boxes give a life back.', 'Shoot barrels to blow up nearby enemies.', 'Upgrade Armor in the Garage for more lives.', 'Finish the level mission for bonus coins.', 'A x5 combo doubles your coins.', 'Watch for the red alert and steer away.', 'Short bursts keep your gun from overheating.'];
  async function loading(names, label) {
    const el = $('loading'); let shown = false;
    const timer = setTimeout(() => { shown = true; el.hidden = false; }, 150);
    el.querySelector('p').textContent = label; $('tip').textContent = 'TIP: ' + TIPS[Math.random() * TIPS.length | 0];
    try { await A.need(names, p => { el.querySelector('b').style.width = Math.round(p * 100) + '%'; }); clearTimeout(timer); el.hidden = true; return true; }
    catch (e) {
      clearTimeout(timer); el.hidden = false; console.warn(e);
      el.querySelector('p').innerHTML = 'Could not download the game files.<br>Check your connection.<br><br><button class="btn" id="retry">Try again</button>';
      await new Promise(res => $('retry').onclick = res);
      el.querySelector('p').textContent = label;
      return loading(names, label);
    }
  }

  // ---- screens ----
  const menuAssets = () => [...crew(), ...G.carAssets(), ...W.assetsFor(SH.level(S.data.unlocked).area)];
  async function home() {
    if (state.busy) return;
    G.stop(); calm(); $('bossbar').hidden = true;
    state.busy = true; show('loading', '', false); await loading(menuAssets(), 'Loading…'); state.busy = false;
    W.setWay(S.data.way); W.setArea(SH.level(S.data.unlocked).area); G.equip(); au.music('m_menu');
    show('home', `${wallet()}<h1><img class="logo" src="ui/logo.webp" alt="Sky Hunter Rally"></h1>
      <div class="push"></div>
      <div class="dock">
      ${btn('play', img('play') + (S.data.unlocked > 1 ? `PLAY · LEVEL ${S.data.unlocked}` : 'PLAY'), 'big')}
      <div class="tiles">${tile('levels','map','Levels')}${tile('garage','garage','Garage')}${tile('missions','missions','Missions')}${tile('endless','endless','Endless')}${tile('help','help','Help')}${tile('settings','settings','Settings')}</div>
      <div class="row two">${btn('daily', 'DAILY CHALLENGE' + (S.challenge().done ? ' ✓' : ''), 'small')}${btn('trophies', 'TROPHIES', 'small alt')}</div>
      ${btn('roads', 'ROAD: ' + roadName().toUpperCase(), 'alt small')}
      ${S.data.best ? `<p class="muted">BEST ${S.data.best.toLocaleString('en-US')}</p>` : ''}</div>`, false,
      { play:() => startRun(S.data.unlocked, false), endless:() => startRun(1, true), claim:() => { if (gift) { gift.take(); au.sfx('pickup'); toast(`+${gift.coins} coins`); gift = null; } screen.querySelector('.daily').remove(); screen.querySelector('.wallet').textContent = coins(); } });
    let gift = S.daily();
    if (gift) screen.insertAdjacentHTML('beforeend', `<div class="daily"><div class="card"><h2>DAILY REWARD</h2>${img('chest','dc')}<b class="amount">+${gift.coins}</b><div class="week">${[1,2,3,4,5,6,7].map(n => `<i class="${n < gift.streak ? 'had' : n === gift.streak ? 'now' : ''}"><small>DAY ${n}</small>${75 + n * 25}${n === 7 ? '<em>+ POWERS</em>' : ''}</i>`).join('')}</div>${btn('claim','Collect')}</div></div>`);
  }
  function levels() {
    const groups = SH.AREAS.map((area, k) => {
      let cells = '';
      for (let i = k * 10 + 1; i <= Math.min(SH.CONFIG.LEVELS, k * 10 + 10); i++) {
        const open = i <= S.data.unlocked, st = S.data.stars[i] || 0;
        cells += `<button style="--x:${[0, 62, 96, 62, 0, -62, -96, -62][(i - 1) % 8]}px" class="${i === S.data.unlocked ? 'now' : ''}${i % 10 === 6 ? ' water' : ''}${i % 5 === 0 ? ' boss' : ''}" data-a="go:${i}"${open ? '' : ' disabled'} aria-label="Level ${i}${open ? '' : ' locked'}">${open ? i : img('lock', 'lk')}<small>${st ? img('star', 'st').repeat(st) : i % 10 === 6 ? 'RIVER' : i % 5 === 0 ? 'BOSS' : ''}</small></button>`;
      }
      return `<div class="area"><div class="banner" style="background-image:url(ui/card_${area.id}.webp)"><b>${area.name}</b><span>Levels ${k * 10 + 1}–${k * 10 + 10}</span></div><div class="levels">${cells}</div></div>`;
    }).join('');
    show('levels', `${back()}${wallet()}<h2>LEVELS</h2>${groups}`, true, { go:i => startRun(i, false) });
    screen.querySelector('.levels .now')?.scrollIntoView({ block:'center' });
  }
  function daily() {
    const c = S.challenge(), mod = SH.MODS.find(m => m.id === c.mod);
    show('daily', `${back()}${wallet()}<div class="mid"><h2>DAILY CHALLENGE</h2>
      <div class="card daycard">${img('missions','dc')}<b>${mod.name}</b><span class="muted">${mod.info}</span><span>Level ${c.level} · short run + boss</span><span class="prize">${c.done ? '✓ REWARD COLLECTED' : 'REWARD +' + SH.CHALLENGE_REWARD}</span></div>
      ${btn('startday', img('play') + (c.done ? 'PLAY AGAIN' : 'START'), 'big')}<p class="muted">A new challenge every day</p></div>`, true,
      { startday:() => startRun(c.level, false, 0, { ...c }) });
  }
  function trophies(tab = 'awards') {
    const t = S.data.tot, got = SH.ACH.filter(a => S.data.ach[a.id]).length;
    const body = tab === 'world' ? worldBody() : tab === 'awards' ? SH.ACH.map(a => { const v = Math.min(a.n, t[a.stat] || 0), done = S.data.ach[a.id];
        return `<div class="card ach${done ? ' done' : ''}">${img(done ? 'star' : 'lock', 'medal')}<div class="info"><b>${a.name}</b><span class="muted">${a.info}</span><i class="bar"><b style="width:${done ? 100 : Math.round(100 * v / a.n)}%"></b></i></div><span class="prize">${done ? '✓' : '+' + a.reward}</span></div>`; }).join('')
      : `<div class="card"><h3>ENDLESS TOP 10</h3>${S.data.board.length ? S.data.board.map((x, k) => `<div class="line"><span>${k + 1}. ${x.date}</span><b>${x.score.toLocaleString('en-US')}</b></div>`).join('') : '<p class="muted">Play Endless mode to set a score.</p>'}</div>
        <div class="card"><h3>YOUR TOTALS</h3>${[['Enemies destroyed','kills'],['Birds shot','birds'],['Bosses beaten','bosses'],['Best combo (10+)','combo'],['Near misses','near'],['Daily wins','daily']].map(([n, k]) => `<div class="line"><span>${n}</span><b>${(t[k] || 0).toLocaleString('en-US')}</b></div>`).join('')}
        <div class="line"><span>Stars</span><b>${Object.values(S.data.stars).reduce((a, b) => a + b, 0)} / ${SH.CONFIG.LEVELS * 3}</b></div></div><p class="muted">Records are saved on this phone.</p>`;
    show('trophies', `${back()}${wallet()}<h2>TROPHIES</h2><div class="tabs three"><button class="tab${tab === 'awards' ? ' on' : ''}" data-a="trophies">Awards ${got}/${SH.ACH.length}</button><button class="tab${tab === 'records' ? ' on' : ''}" data-a="records">Records</button><button class="tab${tab === 'world' ? ' on' : ''}" data-a="world">World</button></div>${body}`, true, { worldsave, flag, flagyes });
    if (tab === 'world') loadWorld();
  }
  // ---- World Top 20 ----
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const worldBody = () => `<div class="card"><h3>YOUR NAME</h3>
      <div class="namerow"><input id="pname" type="text" maxlength="16" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="2 to 16 letters" value="${esc(S.data.name)}"><button class="btn" data-a="worldsave">${S.data.name ? 'Save' : 'Join'}</button></div>
      <p class="muted">${S.data.best ? `Your best: ${S.data.best.toLocaleString('en-US')}` : 'Play Endless mode to get on the list.'}<br>Your name and score are shown to everyone.</p></div>
    <div class="card"><h3>WORLD TOP 20</h3><div id="world"><p class="muted">Loading…</p></div></div>`;
  let worldAsk = 0, worldRows = [];
  // report: is phone par foran chhupao, aur server ko batao
  function flag(k) {
    const x = worldRows[k], box = $('world'); if (!x || !box) return;
    worldAsk++;
    box.innerHTML = `<p>Report and hide <b><bdi>${esc(x.name)}</bdi></b>?</p><div class="row two">${btn('flagyes:' + k, 'Report', 'small')}${btn('world', 'Cancel', 'small alt')}</div>`;
  }
  function flagyes(k) {
    const x = worldRows[k]; if (!x) return;
    S.data.hid.push(x.ref || x.name); S.write();
    if (x.ref) SH.online.report(x.ref).catch(e => console.warn(e));
    toast('Reported and hidden'); trophies('world');
  }
  async function loadWorld() {
    const ask = ++worldAsk;
    let html, sent = true;
    // score bhejna fail ho tab bhi list dikhao
    try { await SH.online.submit(); } catch (e) { sent = false; console.warn(e); }
    try {
      const list = await SH.online.top();
      worldRows = list.filter(x => !S.data.hid.includes(x.ref || x.name) && !S.rude(x.name));
      html = worldRows.length ? worldRows.map((x, k) => { const me = x.name === S.data.name && x.score === S.data.best;
        return `<div class="line${me ? ' me' : ''}"><span>${k + 1}. <bdi>${esc(x.name)}</bdi></span><b>${x.score.toLocaleString('en-US')}</b>${me ? '<i class="flag"></i>' : `<button class="flag" data-a="flag:${k}" aria-label="Report name">⚑</button>`}</div>`; }).join('') : '<p class="muted">No scores yet. Be the first!</p>';
      if (!sent) html += '<p class="muted">Your score could not be sent. Try again later.</p>';
    } catch (e) { console.warn(e); html = '<p class="muted">Cannot reach the leaderboard. Check your internet.</p><button class="btn alt" data-a="world">Try again</button>'; }
    const box = $('world');
    if (ask === worldAsk && state.view === 'trophies' && box) box.innerHTML = html;
  }
  function worldsave() {
    const input = $('pname'); if (!input) return;
    const name = S.cleanName(input.value);
    if (Array.from(name).length < 2) { toast('Name needs at least 2 letters'); return; }
    if (S.rude(name)) { toast('Please choose another name'); return; }
    S.data.name = name; S.write(); input.blur(); toast('Name saved'); trophies('world');
  }
  // level ke beech: 3 mein se 1 taqat
  function pick(list) {
    G.pause(true); setFire(false); drag.id = null;
    const at = performance.now();
    $('toast').classList.remove('show');
    show('pick', `<div class="mid"><h2>PICK A POWER</h2>${list.map((p, k) => `<button class="perk" data-a="take:${k}">${img(p.icon, 'pi')}<span><b>${p.name}</b><small>${p.info}</small></span></button>`).join('')}</div>`, true,
      // ghalti se lage hue tap se bachne ke liye thora intezar
      { take:k => { if (performance.now() - at < 500) return; G.perk(list[k].id); resume(); toast(list[k].name + '!'); } });
  }
  // internet ke baghair khelne ke liye sab files phone mein
  let saving = false;
  async function offline(button) {
    if (saving) return;
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller) { toast('Reload the game once, then try again'); return; }
    saving = true; let done = 0, failed = 0;
    const label = text => { const b = screen.querySelector('[data-a="offline"]'); if (b) b.textContent = text; };
    try {
      const files = await (await fetch('files.json', { cache:'no-cache' })).json();
      const queue = [...files];
      await Promise.all(Array.from({ length:4 }, async () => { while (queue.length) { const u = queue.shift(); try { const r = await fetch(u); if (!r.ok) failed++; else await r.arrayBuffer(); } catch (e) { failed++; } label(Math.round(100 * ++done / files.length) + '%'); } }));
    } catch (e) { failed++; }
    saving = false;
    if (failed) { toast('Download incomplete. Try again.'); label('Download'); }
    else { try { localStorage.setItem('shr_offline', '1'); } catch (e) {} toast('Ready to play offline!'); label('✓ Saved'); }
  }
  const offlineSaved = () => { try { return localStorage.getItem('shr_offline') === '1'; } catch (e) { return false; } };
  const TABS = [['cars','Cars'],['guns','Guns'],['parts','Parts'],['up','Upgrades'],['power','Power-ups'],['skins','Skins']];
  function garage(sel) {
    if (state.view !== 'garage') { state.tab = 'cars'; state.garageGun = undefined; state.garagePart = ''; }
    const i = state.garageCar = sel ?? (state.view === 'garage' ? state.garageCar : S.data.car);
    const c = SH.CARS[i], owned = S.data.cars.includes(i), using = S.data.car === i, tab = state.tab;
    const keep = screen.querySelector('.glist')?.scrollTop || 0, same = state.view === 'garage', row = screen.querySelector('.cars'), slide = row ? row.scrollLeft : 0;
    const pay = price => { if (S.data.coins < price) return false; S.data.coins -= price; au.sfx('pickup'); return true; };
    let body = '';
    if (tab === 'cars') {
      const st = G.stats(c);
      const cars = SH.CARS.map((x, k) => `<button class="chipcar${k === i ? ' on' : ''}" data-a="car:${k}">${thumb(x.id)}<b>${x.name}</b><small>${S.data.car === k ? '✓ IN USE' : S.data.cars.includes(k) ? 'OWNED' : '🔒 ' + x.price}</small></button>`).join('');
      body = `<div class="cars">${cars}</div>
        <div class="card"><div class="line">${btn('car:' + ((i + SH.CARS.length - 1) % SH.CARS.length), '◀','alt small')}<b>${c.name}</b>${btn('car:' + ((i + 1) % SH.CARS.length), '▶','alt small')}</div>
        <div class="line"><span>Lives</span><span>${hearts(st.lives)}</span></div><div class="line"><span>Steering</span><span>${st.handling}</span></div>
        ${st.bonus ? `<div class="line"><span>Coins</span><span>+${Math.round(st.bonus*100)}%</span></div>` : ''}${c.dmg ? `<div class="line"><span>Damage</span><span>+${c.dmg}</span></div>` : ''}
        ${using ? btn('none','✓ IN USE','',true) : owned ? btn('use','USE') : btn('buy', `BUY · ${c.price}`, '', S.data.coins < c.price)}</div>`;
    } else if (tab === 'guns') {
      body = SH.GUNS.map((g, k) => {
        const have = S.data.guns.includes(k), on = S.data.gun === k, see = (state.garageGun ?? S.data.gun) === k;
        return `<div class="card item${see ? ' on' : ''}"><div class="line"><button class="pic" data-a="look:${k}" aria-label="See ${g.name}">${thumb(g.model)}</button><div class="info"><button class="name" data-a="look:${k}"><b>${g.name}</b><span class="muted">💥 ${(g.dmg * (1 + .15 * (S.data.lv[k] || 0))).toFixed(1)} · ⚡ ${(1 / g.rate).toFixed(1)}</span></button>${have ? (S.data.lv[k] >= 3 ? '<span class="muted">MAX</span>' : btn('up:' + k, `UP ${(S.data.lv[k] || 0) + 1}/3 · ${200 * ((S.data.lv[k] || 0) + 1)}`, 'small alt', S.data.coins < 200 * ((S.data.lv[k] || 0) + 1))) : ''}${on ? btn('none','✓','small',true) : have ? btn('gun:' + k,'Equip','small alt') : btn('gun:' + k, `Buy · ${g.cost}`, 'small', S.data.coins < g.cost)}</div></div></div>`;
      }).join('');
    } else if (tab === 'parts') {
      body = SH.PARTS.map((p, k) => {
        const have = S.data.parts.own.includes(p.id), on = S.data.parts.on[p.slot] === p.id;
        return `<div class="card item${on ? ' on' : ''}"><div class="line"><span class="pic">${thumb(p.model)}</span><div class="info"><span class="name"><b>${p.name}</b><span class="muted">${p.info}</span></span>${on ? btn('part:' + k,'Remove','small alt') : have ? btn('part:' + k,'Fit','small') : btn('part:' + k, `Buy · ${p.price}`, 'small', S.data.coins < p.price)}</div></div></div>`;
      }).join('');
    } else if (tab === 'up') {
      body = SH.UPGRADES.map((u, k) => { const n = S.data.up[u.id], pic = [img('shield', 'thumb'), thumb('k_bumper'), thumb('k_whl_racing'), img('coin', 'thumb')][k];
        return `<div class="card item${n ? ' on' : ''}"><div class="line"><span class="pic">${pic}</span><div class="info"><span class="name"><b>${u.name}</b><span class="muted">${u.info}</span></span><span class="pips">${u.price.map((x, j) => `<i class="${j < n ? 'full' : ''}"></i>`).join('')}</span>${n >= u.price.length ? '<span class="muted">MAX</span>' : btn('boost:' + k, `Buy · ${u.price[n]}`, 'small', S.data.coins < u.price[n])}</div></div></div>`; }).join('');
    } else if (tab === 'skins') {
      const row = (title, list, one, many, col) => `<div class="muted">${title}</div>` + list.map((x, k) => `<div class="card item"><div class="line"><span style="width:34px;height:34px;border-radius:50%;border:2px solid #fff;background:#${x[1].toString(16).padStart(6,'0')}"></span><b style="flex:1">${x[0]}</b>${S.data[one] === k ? btn('none','Using','small',true) : S.data[many].includes(k) ? btn(one + ':' + k,'Use','small alt') : btn(one + ':' + k, `Buy · ${x[col]}`, 'small', S.data.coins < x[col])}</div></div>`).join('');
      body = row('Car colors', SH.PAINTS, 'paint', 'paints', 2) + row('Gun skins', SH.SKINS, 'skin', 'skins', 3);
    } else {
      const WHAT = ['7s protection','Hits all enemies','+1 life','5s super speed'];
      body = SH.POWERS.map((p, k) => `<div class="card item"><div class="line"><span class="pic">${img(ICONS[k], 'thumb')}</span><div class="info"><span class="name"><b>${p.name} × ${S.data.pw[k]}</b><span class="muted">${WHAT[k]}</span></span>${btn('pw:' + k, `Buy · ${p.price}`, 'small', S.data.coins < p.price || S.data.pw[k] >= 99)}</div></div></div>`).join('');
    }
    const tabs = `<div class="tabs">${TABS.map(([id, label]) => `<button class="tab${tab === id ? ' on' : ''}" data-a="tab_${id}">${label}</button>`).join('')}</div>`;
    const actions = {
      car:k => { state.garageCar = k; garage(k); },
      use:() => { S.data.car = i; S.write(); garage(i); },
      buy:() => { if (!S.data.cars.includes(i) && pay(c.price)) { S.data.cars.push(i); S.data.car = i; S.write(); } garage(i); },
      look:k => { state.garageGun = k; garage(i); },
      gun:k => { state.garageGun = k; if (S.data.guns.includes(k) || pay(SH.GUNS[k].cost)) { if (!S.data.guns.includes(k)) S.data.guns.push(k); S.data.gun = k; S.write(); } garage(i); },
      up:k => { const n = S.data.lv[k] || 0; if (n < 3 && pay(200 * (n + 1))) { S.data.lv[k] = n + 1; S.write(); } garage(i); },
      paint:k => { if (S.data.paints.includes(k) || pay(SH.PAINTS[k][2])) { if (!S.data.paints.includes(k)) S.data.paints.push(k); S.data.paint = k; S.write(); } garage(i); },
      skin:k => { if (S.data.skins.includes(k) || pay(SH.SKINS[k][3])) { if (!S.data.skins.includes(k)) S.data.skins.push(k); S.data.skin = k; S.write(); } garage(i); },
      boost:k => { const u = SH.UPGRADES[k], n = S.data.up[u.id]; if (n < u.price.length && pay(u.price[n])) { S.data.up[u.id] = n + 1; S.write(); } garage(i); },
      part:k => {
        const p = SH.PARTS[k], P = S.data.parts;
        if (P.on[p.slot] === p.id) delete P.on[p.slot];
        else if (P.own.includes(p.id) || pay(p.price)) { if (!P.own.includes(p.id)) P.own.push(p.id); P.on[p.slot] = p.id; }
        state.garagePart = JSON.stringify(P.on); S.write(); garage(i);
      },
      pw:k => { const p = SH.POWERS[k]; if (S.data.pw[k] < 99 && pay(p.price)) { S.data.pw[k]++; S.write(); } garage(i); },
      home:() => home()
    };
    for (const [id] of TABS) actions['tab_' + id] = () => { state.tab = id; if (id !== 'guns') state.garageGun = undefined; garage(i); screen.querySelector('.glist').scrollTop = 0; };
    show('garage', `${back()}${wallet()}<h2>GARAGE</h2><div class="stagegap" aria-hidden="true"></div>${tabs}<div class="glist">${body}</div>`, false, actions);
    if (same) screen.querySelector('.glist').scrollTop = keep;
    const nrow = screen.querySelector('.cars');
    if (nrow) { nrow.scrollLeft = slide; const sel = nrow.querySelector('.on'); if (sel) { const a = sel.offsetLeft - nrow.offsetLeft; if (a < nrow.scrollLeft || a + sel.offsetWidth > nrow.scrollLeft + nrow.clientWidth) nrow.scrollLeft = a - nrow.clientWidth / 2 + sel.offsetWidth / 2; } }
    showGarageCar(i).catch(e => { console.warn(e); toast('Could not load this car. Check your connection.'); });
  }
  function missions() {
    const list = S.missions().map(m => `<div class="card"><div class="line"><span>${m.text.replace('{n}', m.n)}</span><span style="color:#ffd54a">+${m.reward}</span></div>
      <i class="bar"><b style="width:${Math.round(100 * m.entry.v / m.n)}%"></b></i><div class="muted">${m.entry.done ? '✓ DONE' : `${m.entry.v} / ${m.n}`}</div></div>`).join('');
    show('missions', `${back()}${wallet()}<h2>MISSIONS</h2>${list}`, true);
  }
  const roadName = () => SH.ROADS.find(r => r[0] === S.data.way)[1];
  // sarak chunne wali screen: chuni hui sarak poore khel mein wahi rehti hai
  function roads() {
    if (!['roads'].includes(state.view)) state.roadsFrom = state.view;
    const top = screen.scrollTop, same = state.view === 'roads';
    show('roads', `<div class="mid"><h2>CHOOSE ROAD</h2><div class="rgrid">${SH.ROADS.map(([id, name, note], k) =>
      `<button class="rcard${S.data.way === id ? ' on' : ''}" data-a="pick:${k}"><img src="ui/road_${id}.webp" alt=""><b>${name}</b><small>${S.data.way === id ? '✓ SELECTED' : note}</small></button>`).join('')}</div>
      ${btn('roadsback','Back')}</div>`, true,
      { pick:k => { S.data.way = SH.ROADS[k][0]; S.write(); W.setWay(S.data.way); roads(); } });
    if (same) screen.scrollTop = top;
  }
  function settings(from) {
    if (from) state.settingsFrom = from; else if (!['settings','credits','roads'].includes(state.view)) state.settingsFrom = state.view;
    const d = S.data, back = () => state.settingsFrom === 'pause' ? pause() : home();
    const line = (label, a, val) => `<div class="line"><span>${label}</span>${btn(a, val, 'small alt')}</div>`;
    show('settings', `<div class="mid"><h2>SETTINGS</h2><div class="card">
      ${line('Road','roads', roadName())}${line('Camera','cam', {near:'Near',normal:'Normal',far:'Far'}[d.cam])}${line('Music','music', d.music ? 'On' : 'Off')}${line('Sound effects','sfx', d.sfx ? 'On' : 'Off')}${line('Vibration','vib', d.vib ? 'On' : 'Off')}
      ${line('Steering','sens', {0.7:'Slow',1:'Normal',1.4:'Fast'}[d.sens])}${line('Graphics','quality', {auto:'Auto',high:'High',low:'Low'}[d.quality])}${line('Driver','driver', d.driver === 'girl' ? 'Girl' : 'Boy')}${line('Race & Brake','pedals', d.pedals ? 'On' : 'Off')}${line('FPS meter','meter', d.meter ? 'On' : 'Off')}${line('Level length','len', d.len === 'short' ? 'Short (3 min)' : 'Full (8 min)')}${line('Play offline','offline', saving ? '…' : offlineSaved() ? '✓ Saved' : 'Download')}</div>
      <div class="row">${btn('credits','Credits','alt small')}${state.settingsFrom === 'pause' ? '' : btn('reset', state.confirmReset ? 'Tap again to erase' : 'Reset progress','alt small')}</div>
      ${btn('back','Back')}</div>`, true, {
      driver:async () => {
        if (state.busy) return;
        state.busy = true; d.driver = d.driver === 'girl' ? 'boy' : 'girl'; S.write();
        try { await A.need(crew()); G.equip(); } catch (e) { toast('Could not load the driver'); }
        state.busy = false; if (state.view === 'settings') settings();
      },
      pedals:() => { d.pedals = !d.pedals; S.write(); showPedals(); settings(); },
      meter:() => { d.meter = !d.meter; meter.min = 999; meterEl.textContent = 'FPS …'; S.write(); settings(); },
      len:() => { d.len = d.len === 'short' ? 'full' : 'short'; S.write(); if (state.settingsFrom === 'pause') toast('Applies from the next level'); settings(); },
      offline:() => offline(),
      cam:() => { d.cam = { near:'normal', normal:'far', far:'near' }[d.cam]; S.write(); settings(); },
      music:() => { d.music = !d.music; S.write(); au.refresh(); settings(); },
      sfx:() => { d.sfx = !d.sfx; S.write(); settings(); },
      vib:() => { d.vib = !d.vib; S.write(); settings(); },
      sens:() => { d.sens = { 0.7:1, 1:1.4, 1.4:.7 }[d.sens]; S.write(); settings(); },
      quality:() => { d.quality = { auto:'high', high:'low', low:'auto' }[d.quality]; S.write(); applyQuality(); fps.n = fps.t = fps.good = fps.ups = 0; settings(); },
      reset:() => { if (!state.confirmReset) { state.confirmReset = true; settings(); return; } state.confirmReset = false; S.reset(); showPedals(); toast('Progress erased'); home(); },
      back:() => { state.confirmReset = false; back(); }
    });
  }
  function credits() {
    show('credits', `<div class="mid"><h2>CREDITS</h2><div class="card muted" style="text-align:left">
      <p><b>Vehicles (CC BY 4.0):</b> Vehicle - Jeep Wrangler by Thcyrax; Stylized Jeep by wickedboo; Adventure Jeep by 3Dimentional; Offroad Jeep by M.Rehman; No Budget Soviet Jeep by Jorma Rysky; Jeep KJ Renegade by TintorettoArch; Willys Jeep US Army by Mateusz Woliński.</p>
      <p><b>Birds (CC BY 4.0, changed):</b> "Low Poly Bird (Animated)" by Charlie Tinley; "A bird" by supFOLLOWboy (wing animation added).</p>
      <p><b>Ostrich (CC BY 4.0, changed):</b> "ostrich" by ap-school (simplified, run animation added). <b>Ghost and zombies:</b> Quaternius.</p>
      <p><b>Sounds (freesound.org, CC BY 4.0, edited):</b> "Engine 3" by JustInvoke (freesound.org/s/446123); "evil trolls" by michellelindemann1 (freesound.org/s/523941). <b>CC0:</b> "Water Birds - 5" by SpaceJoe.</p>
      <p><b>City, trees, map, helicopter, boat and ship:</b> New models (CC BY 4.0, compressed and simplified): "Apocalyptic City" by ruslans3d (sky dome removed); "Abandoned City Desert Scene" by Kimbell Whatley (one tower); "Ancient Archaeology site on Khabur River" by Nate Loper (map picture); "Tree" and "oak trees" by DJMaesen; "Trees Low Poly" by Igor_K.; "Low Poly Helicopter" by lkopp; "Speed Boat 05" by agt14032013; "Low Poly Frigate Ship with Helicopter" by Duane’s Mind.</p>
      <p><b>Weather sounds (freesound.org, trimmed and converted):</b> "Wind steady loop" by heyheytheree (freesound.org/s/874077, CC BY 4.0); "Loud crackling thunder" by JoniHeinonen (freesound.org/s/169158, CC BY 3.0); "Soft Rain Loop" by _lynks (freesound.org/s/595717, CC0).</p>
      <p><b>Scenery (CC BY 4.0):</b> roadblock by LiliumLetifer; rock by Mykhailo Ohorodnichuk; trees by DJMaesen, Igor_K. and Nicholas-3D; Mountaintop by Matthew Burdette; Mountain Cabin by Alex Safayan.</p>
      <p><b>Road, wrecks and street junk (CC BY 4.0):</b> Zombie Apocalypse Kit by Quaternius; Low Poly PSX Truck by Jorma Rysky; Rocks by Cyprienxld.</p>
      <p><b>Snow and maple (CC BY 4.0, simplified):</b> Snow Trees Pack by EFX; Maple Trees by Jagobo.</p>
      <p><b>Traffic and new cars (CC0):</b> Kenney Car Kit. <b>Guns (CC0):</b> Kenney Blaster Kit. <b>Animals, dinosaurs, sea life, tanks (CC0):</b> Quaternius. <b>New sounds (CC0):</b> rubberduck. <b>Skeletons (CC0):</b> KayKit by Kay Lousberg. <b>Orc (CC0):</b> Kenney Mini Dungeon.</p><p><b>Font:</b> Lilita One by Juan Montoreano (SIL OFL 1.1).</p><p><b>Kits and impact sounds (CC0):</b> Kenney.</p><p><b>Driver characters:</b> AI generated.</p>
      <p><b>Music (CC BY 3.0 / 4.0, compressed):</b> "Air", "Themka", "Sweet Ice", "I didn't do it", "Fate" by Alexandr Zhelanov (soundcloud.com/alexandr-zhelanov).</p><p><b>Engine:</b> three.js (MIT).</p></div>
      ${btn('settings','Back')}</div>`, true);
  }
  function help() {
    show('help', `<div class="mid"><h2>HOW TO PLAY</h2><div class="card" style="text-align:left">
      <p>⇆ <b>Drag</b> / A D: steer</p>
      <p>🔴 <b>FIRE</b> / Space: shoot</p>
      <p>⚡ Power buttons: keys 1–4</p>
      <p>🟩 Green box: +1 life</p>
      <p>⚠ Red alert: move away</p>
      <p>📣 <b>HORN</b> / H: move traffic aside</p>
      <p>🎯 Barrels explode, ramps jump</p></div>
      ${btn('ok', 'OK')}</div>`, true,
      { ok:() => home() });
  }

  function intro(level, endless, from, chal) {
    const goal = G.state.goal, mod = chal && SH.MODS.find(m => m.id === chal.mod);
    state.intro = INTRO;
    banner(chal ? 'CHALLENGE' : endless ? 'ENDLESS' : `LEVEL ${level}`, mod ? `${mod.name}: ${mod.info}` : goal ? `Mission: ${goal.text}  +${goal.reward}` : 'Survive as long as you can', () => banner('GO!', from ? 'From checkpoint' : SH.AREAS[endless ? 0 : SH.level(level).area].name, null, 'go'));
  }
  // ---- pehli baar: khel ke andar sikhao ----
  const COACH = [
    { at:'', text:'Drag left or right to steer', done:c => c.moved > 2.5 },
    { at:'fire', text:'Hold FIRE to shoot', done:c => c.fired > .6 },
    { at:'bHorn', text:'Tap HORN to move traffic aside', done:() => G.state.hornT > 0 },
    { at:'powers', text:'Tap a power button when in trouble', done:c => S.data.pw.reduce((s, n) => s + n, 0) < c.powers || c.t > 7 },
    { at:'', text:'Red alert means move away. Go!', done:c => c.t > 2.5 },
  ];
  let coach = null;
  function coachStart() { G.state.coach = true; coach = { step:-1 }; coachNext(); }
  function coachNext() {
    document.querySelector('.glow')?.classList.remove('glow');
    const s = COACH[++coach.step];
    if (!s) { S.data.tut = true; S.write(); coachStop(); intro(state.lastLevel, state.endless, state.from, state.chal); return; }
    Object.assign(coach, { t:0, moved:0, fired:0, x:G.car.x, powers:S.data.pw.reduce((a, n) => a + n, 0) });
    $('coach').querySelector('b').textContent = s.text; $('coach').hidden = false;
    if (s.at) $(s.at).classList.add('glow');
  }
  function coachStop() { coach = null; G.state.coach = false; $('coach').hidden = true; document.querySelector('.glow')?.classList.remove('glow'); }
  function coachTick(dt) {
    if (!coach || state.view !== 'play' || !G.state.running) return;
    coach.t += dt; coach.moved += Math.abs(G.car.x - coach.x); coach.x = G.car.x;
    if (G.state.firing) coach.fired += dt;
    // har step kam az kam 1 second dikhe
    if (coach.t > 1 && COACH[coach.step].done(coach)) coachNext();
  }
  $('coachSkip').addEventListener('click', () => { au.sfx('click'); coach.step = COACH.length; coachNext(); });

  async function startRun(level, endless, from = 0, chal = null) {
    if (state.busy) return; state.busy = true;
    au.unlock(); G.stop(); calm();
    await SH.ads.show();
    show('loading', '', false);
    await loading(G.assetsFor(level, endless), endless ? 'Endless mode…' : `Level ${level}…`);
    state.busy = false; state.lastLevel = level; state.endless = endless; state.from = from; state.chal = chal; meter.min = 999; meterEl.textContent = 'FPS …';
    drag.id = null; setFire(false); $('bossbar').hidden = true;
    show('play', '', false);
    G.start(level, endless, from, chal); G.warm(() => R.compile(scene, camera));
    coachStop();
    if (!S.data.tut) coachStart();
    else intro(level, endless, from, chal); 
  }
  function pause() {
    if (!['play','settings','credits','roads'].includes(state.view) || G.state.over) return;
    G.pause(true); setFire(false); drag.id = null;
    show('pause', `<div class="mid"><h2>PAUSED</h2>${btn('resume', img('play') + 'Resume')}${btn('retry','Restart','alt')}${btn('opts','Settings','alt')}${btn('home', img('home') + 'Quit to menu','alt')}</div>`, true,
      { resume, retry:() => startRun(state.lastLevel, state.endless, state.from, state.chal), opts:() => settings('pause'), home:() => home() });
  }
  function resume() { show('play', '', false); G.pause(false); au.unlock(); }

  // jeet par 3D kaghaz ki barsat
  function confetti() {
    const box = document.createElement('div'); box.className = 'confetti';
    box.innerHTML = Array.from({ length:70 }, (_, i) => `<i style="left:${Math.random() * 100}%;background:${['#ffd23f','#ff5a4a','#55e07a','#5aa8ff','#ff77d0','#fff'][i % 6]};animation-delay:${(Math.random() * 1.6).toFixed(2)}s;animation-duration:${(2.2 + Math.random() * 1.8).toFixed(2)}s"></i>`).join('');
    screen.append(box); setTimeout(() => box.remove(), 6000);
  }
  function end(r) {
    setFire(false);
    setTimeout(() => {
      if (G.state.result !== r) return;   // player pehle hi aage ja chuka
      const stats = `<div class="card"><div class="line"><span>Score</span><b>${r.score.toLocaleString('en-US')}</b></div><div class="line"><span>Kills</span><b>${r.kills}</b></div>
        <div class="line"><span>Coins</span><b style="color:#ffd54a">+${r.coins}</b></div>${r.gift ? `<div class="line"><span>Gift</span><b>${r.gift}</b></div>` : ''}</div>`;
      const banner = (n, alt) => `<img class="titleart" src="ui/${n}.webp" alt="${alt}">`;
      const stars = n => `<div class="stars">${img('star','bs').repeat(n)}${img('star','bs off').repeat(3 - n)}</div>`;
      let head, main;
      if (r.endless) { head = `${r.record ? '<h2>NEW BEST!</h2>' : banner('gameover','Game over')}<p>Best: ${S.data.best.toLocaleString('en-US')}</p>`; main = btn('retry', img('play') + 'Play again','big') + btn('world', S.data.name ? 'WORLD TOP 20' : 'JOIN WORLD RANKING', 'alt');
        if (S.data.name) SH.online.submit().catch(e => console.warn(e)); }
      else if (r.chal) {
        if (r.win) { head = `<h2>CHALLENGE DONE!</h2>${r.first ? '' : '<p>Reward already collected today</p>'}`; main = btn('retry', img('play') + 'Play again','alt'); }
        else { head = `${banner('gameover','Game over')}<p>DAILY CHALLENGE</p>`; main = btn('retry', img('play') + 'TRY AGAIN','big'); }
      }
      else if (!r.win) { head = `${banner('gameover','Game over')}<p>LEVEL ${r.level}</p>`; main = r.from ? btn('cp', img('play') + `FROM ${r.from * 100}%`,'big') + btn('retry','RESTART','alt') : btn('retry', img('play') + 'TRY AGAIN','big'); }
      else if (r.level >= SH.CONFIG.LEVELS) { head = `<h2>YOU WIN!</h2>${stars(r.stars)}`; main = btn('endless', img('play') + 'Endless mode','big'); }
      else { head = `${banner('levelclear',`Level ${r.level} clear`)}<p>Level ${r.level}</p>${stars(r.stars)}`; main = btn('next', img('play') + 'Next level','big'); }
      const mission = r.mission ? `<div class="card mission ${r.mission[1] ? 'done' : ''}"><small>MISSION ${r.mission[1] ? 'COMPLETE' : 'FAILED'}</small><b>${r.mission[0]}</b>${r.mission[1] ? `<span>+${r.mission[2]}</span>` : ''}</div>` : '';
      const revive = !r.win && !G.state.revived ? btn('revive', `REVIVE · ${G.REVIVE}`, 'alt', S.data.coins < G.REVIVE) + (SH.ads.canReward ? btn('adrevive', 'REVIVE · WATCH AD') : '') : '';
      show(r.win ? 'complete' : 'over', `${wallet()}<div class="mid end">${head}${stats}${mission}${r.goals ? `<p class="muted">${r.goals.map(x => (x[1] ? '★ ' : '☆ ') + x[0]).join(' · ')}</p>` : ''}${revive}${main}
        <div class="tiles">${tile('garage','garage','Garage')}${r.win ? tile('retry','play','Replay') : tile('levels','map','Levels')}${tile('home','home','Menu')}</div></div>`, true, {
        retry:() => startRun(r.level, r.endless, 0, r.chal), cp:() => startRun(r.level, false, r.from), next:() => startRun(r.level + 1, false), endless:() => startRun(1, true),
        revive:() => { if (G.revive()) { show('play', '', false); au.unlock(); toast('Keep going!'); } },
        adrevive:async () => { if (await SH.ads.rewarded()) { if (G.state.result === r && G.revive(true)) { show('play', '', false); au.unlock(); toast('Keep going!'); } } else toast('No video available right now'); },
        garage:() => { G.stop(); calm(); au.music('m_menu'); garage(S.data.car); }, levels:() => { G.stop(); calm(); au.music('m_menu'); levels(); }, home:() => home(), world:() => { G.stop(); calm(); au.music('m_menu'); trophies('world'); } });
      if (r.win) { au.sfx('fanfare'); confetti(); }
    }, 700);
  }

  // ---- HUD ----
  const hudCache = {};
  const set = (id, v, prop = 'textContent') => { if (hudCache[id + prop] !== v) { hudCache[id + prop] = v; const el = id === 'goalT' ? document.querySelector('#goal b') : $(id); if (prop === 'width') el.style.width = v; else el[prop] = v; } };
  function drawHud() {
    const s = G.state; if (!s.cfg) return;
    const way = Math.min(100, Math.floor(100 * (s.dist || 0) / s.cfg.len));
    set('hLevel', s.endless ? 'ENDLESS' : `LEVEL ${s.level} · ${s.boss || s.bossDone ? 'BOSS' : way + '%'}`);
    set('hGoal', (s.endless ? Math.min(100, 100 * (1 - (s.nextBossKills - s.kills) / 35)) : way) + '%', 'width');
    set('hScore', s.score.toLocaleString('en-US'));
    set('hLives', hearts(Math.max(0, s.lives), Math.max(0, s.maxLives - s.lives)), 'innerHTML');
    set('hCoins', coins());
    { const g = $('goal'), o = s.goal; g.hidden = !o;
      if (o) { const v = Math.min(o.n, G.goalValue()); set('goalT', `${o.short} ${v}/${o.n}`); g.classList.toggle('done', v >= o.n); } }
    hud.classList.toggle('danger', s.lives === 1 && s.running);
    powerButtons.forEach((b, i) => { const h = `<img src="ui/${ICONS[i]}.webp" alt=""><span>${SH.POWERS[i].name}</span><b>${S.data.pw[i]}</b>`; if (b.innerHTML !== h) b.innerHTML = h; b.classList.toggle('empty', !S.data.pw[i]); });
  }
  const heatBar = document.querySelector('#heat b'), heatBox = $('heat');
  function banner(title, sub, then, cls = '') {
    const el = $('banner'); el.className = cls; el.querySelector('b').textContent = title; el.querySelector('small').textContent = sub;
    el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; el.onanimationend = () => { el.hidden = true; if (then) then(); };
  }
  const popV = new THREE.Vector3();
  function popText(d) {
    const box = $('pops'); if (box.childElementCount > 9) box.firstChild.remove();
    popV.set(d.x, d.y, d.z).project(camera); if (popV.z > 1) return;
    const el = document.createElement('span'); el.textContent = d.text; if (d.big) el.className = 'big';
    el.style.left = Math.max(8, Math.min(92, (popV.x + 1) * 50)) + '%'; el.style.top = Math.max(18, Math.min(78, (1 - popV.y) * 50)) + '%';
    el.onanimationend = () => el.remove(); box.append(el);
  }
  function events(type, data) {
    if (type === 'hud') drawHud();
    else if (type === 'area') banner(data.title, data.sub);
    else if (type === 'pick') pick(data);
    else if (type === 'frame') { $('goal').style.visibility = alertBox.hidden ? '' : 'hidden'; for (const [b, v] of pedals) b.classList.toggle('on', G.state.gas === v); $('speed').firstElementChild.textContent = G.state.kmh || 0; hud.classList.toggle('endless', !!G.state.endless); heatBar.style.width = (G.state.heat * 100).toFixed(0) + '%'; heatBox.classList.toggle('hot', G.state.hot); }
    else if (type === 'toast') toast(data);
    else if (type === 'warn') warn(data);
    else if (type === 'quake') shakeScreen(data);
    else if (type === 'pop') popText(data);
    else if (type === 'combo') { const c = $('combo'); c.hidden = !(data >= 2); if (!c.hidden) { c.innerHTML = `COMBO ×${data}${data >= 5 ? '<small>DOUBLE COINS</small>' : ''}`; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } }
    else if (type === 'music') au.music(data);
    else if (type === 'boss') { const el = $('bossbar'); el.hidden = !data; if (data) { el.querySelector('span').textContent = data.name; el.querySelector('b').style.width = Math.max(0, 100 * data.hp / data.maxHp) + '%'; } drawHud(); }
    else if (type === 'bump') state.shake = Math.max(state.shake, .12);
    else if (type === 'hurt') { const v = $('vignette'); v.classList.add('show'); setTimeout(() => v.classList.remove('show'), 120); state.shake = .3; }
    else if (type === 'end') { calm(); $('toast').classList.remove('show'); end(data); }
  }
  G.init(scene, events, [hemi, sun]);

  // ---- input ----
  document.querySelector('#goal small').textContent = 'MISSION';
  $('bHorn').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); au.unlock(); G.horn(); });
  const autoBtn = $('bAuto'), showAuto = () => { autoBtn.classList.toggle('on', S.data.auto); autoBtn.querySelector('b').textContent = S.data.auto ? 'ON' : 'OFF'; };
  autoBtn.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); au.unlock(); au.sfx('click'); S.data.auto = !S.data.auto; S.write(); showAuto(); });
  showAuto();
  const powerButtons = SH.POWERS.map((p, i) => {
    const b = document.createElement('button'); b.setAttribute('aria-label', p.name);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); G.usePower(i); });
    $('powers').append(b); return b;
  });
  // RACE / BRAKE: daba kar rakhein
  const pedals = [['bGas', 1], ['bBrake', -1]].map(([id, v]) => {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); au.unlock(); try { b.setPointerCapture(e.pointerId); } catch (_) {} G.gas = v; });
    for (const t of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(t, () => { if (G.state.gas === v) G.gas = 0; });
    return [b, v];
  });
  const showPedals = () => { for (const [b] of pedals) b.hidden = !S.data.pedals; };
  showPedals();
  const streaks = document.createElement('div');
  const ring = 'radial-gradient(ellipse at 50% 55%,transparent 38%,#000 85%)';
  streaks.style.cssText = `position:absolute;inset:0;pointer-events:none;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 45%,#fff0 0deg,#fff0 5deg,#fff9 5.6deg,#fff0 6.2deg,#fff0 11deg);-webkit-mask-image:${ring};mask-image:${ring}`;
  $('hud').prepend(streaks);
  const drag = { id:null, x:0 };
  const canvas = R.domElement;
  canvas.addEventListener('pointerdown', e => { au.unlock(); if (state.view === 'play') { drag.id = e.pointerId; drag.x = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch (_) {} } });
  canvas.addEventListener('pointermove', e => { if (e.pointerId !== drag.id) return; G.steerBy((e.clientX - drag.x) / Math.min(window.innerWidth, 800) * 19 * S.data.sens); drag.x = e.clientX; });
  const endDrag = e => { if (e.pointerId === drag.id) drag.id = null; };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
  const fire = $('fire');
  function setFire(v) { G.firing = v; fire.classList.toggle('on', v); }
  fire.addEventListener('pointerdown', e => { e.preventDefault(); au.unlock(); try { fire.setPointerCapture(e.pointerId); } catch (_) {} setFire(true); });
  for (const t of ['pointerup','pointercancel','lostpointercapture']) fire.addEventListener(t, () => setFire(false));
  window.addEventListener('contextmenu', e => e.preventDefault());
  $('bPause').addEventListener('click', () => { au.sfx('click'); pause(); });
  const keys = new Set();
  window.addEventListener('keydown', e => {
    // naam likhte waqt game ke buttons band
    if (e.target.tagName === 'INPUT') { if (e.key === 'Enter' && e.target.id === 'pname') worldsave(); return; }
    if (['ArrowLeft','ArrowRight','Space','ArrowUp','ArrowDown'].includes(e.code)) e.preventDefault();
    au.unlock();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyH') { if (state.view === 'play') G.horn(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { if (state.view === 'play') pause(); else if (state.view === 'pause') resume(); return; }
    if (state.view !== 'play') return;
    if (e.code === 'Space') setFire(true);
    if (e.code === 'ArrowUp' || e.code === 'KeyW') G.gas = 1;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') G.gas = -1;
    const i = ['Digit1','Digit2','Digit3','Digit4'].indexOf(e.code), n = ['Numpad1','Numpad2','Numpad3','Numpad4'].indexOf(e.code);
    if (i >= 0 || n >= 0) G.usePower(Math.max(i, n));
  });
  window.addEventListener('keyup', e => { keys.delete(e.code); if (e.code === 'Space') setFire(false); if (['ArrowUp','KeyW','ArrowDown','KeyS'].includes(e.code)) G.gas = 0; });
  window.addEventListener('blur', () => { keys.clear(); setFire(false); if (state.view === 'play') pause(); });
  document.addEventListener('visibilitychange', () => { au.hide(document.hidden); if (document.hidden && state.view === 'play') pause(); });
  // phone ka back button: game band hone ke bajaye pichli screen
  function goBack() {
    const v = state.view;
    if (v === 'play') pause(); else if (v === 'pause') resume();
    else if (v === 'roads') screen.querySelector('[data-a="roadsback"]')?.click();
    else if (v === 'settings' || v === 'credits' || v === 'help') screen.querySelector('[data-a="back"], [data-a="settings"], [data-a="ok"]')?.click();
    else if (['levels','garage','missions','trophies','daily','over','complete'].includes(v)) home();
    else if (v === 'pick') {}   // pehle taqat chuno
    else return false;
    return true;
  }
  let guard = false;
  const arm = () => { if (!guard) { guard = true; history.pushState({ shr:1 }, ''); } };
  window.addEventListener('pointerup', arm);
  window.addEventListener('popstate', () => { guard = false; if (goBack()) arm(); else if (state.view === 'loading') arm(); });
  SH.ads.set({ pause() { state.adPaused = true; au.mute(true); if (state.view === 'play') pause(); }, resume() { state.adPaused = false; au.mute(false); } });

  function keySteer(dt) {
    const d = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    if (d && state.view === 'play') G.steerBy(d * SH.CARS[S.data.car].handling * 1.5 * dt);
  }

  // khelte waqt screen band na ho (bina chhue bhi gaari chalti rehti hai)
  let lock = null, locking = false;
  setInterval(async () => {
    const want = state.view === 'play' && !document.hidden;
    if (want && !lock && !locking && navigator.wakeLock) {
      locking = true;
      try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (_) {}
      locking = false;
    } else if (!want && lock) { lock.release().catch(() => {}); lock = null; }
  }, 1000);
  // phone 3D graphics band kar de (screen kaali) to khud wapas lao
  let lostTimer = 0;
  R.domElement.addEventListener('webglcontextlost', e => {
    e.preventDefault(); if (state.view === 'play') pause(); toast('Reloading graphics…');
    const check = () => { if (document.hidden) lostTimer = setTimeout(check, 1000); else if (R.getContext().isContextLost()) location.reload(); };
    lostTimer = setTimeout(check, 4000);
  });
  R.domElement.addEventListener('webglcontextrestored', () => clearTimeout(lostTimer));

  // ---- main loop ----
  const INTRO = 2.4;
  const look = new T.Vector3(), fps = { n:0, t:0, good:0, ups:0 }, meter = { n:0, t:0, min:999, age:0 };
  const meterEl = $('fps');
  function measure(raw) {
    meterEl.hidden = !S.data.meter;
    const playing = state.view === 'play' && G.state.running;
    if (!playing || raw <= 0 || raw >= .5) { meter.n = meter.t = 0; return; }
    meter.n++; meter.t += raw;
    if (meter.t >= 1) {
      const now = Math.round(meter.n / meter.t); meter.min = Math.min(meter.min, now);
      meterEl.textContent = `FPS ${now} · LOWEST ${meter.min} · ${['HIGH','MEDIUM','LOW'][tier]}`;
      meter.n = meter.t = 0;
    }
  }
  // Auto graphics: slow phone par ek darja neeche, lambi der tez chale to wapas upar
  function autoQuality(raw) {
    if (S.data.quality !== 'auto' || state.view !== 'play' || raw >= .5) return;
    fps.n++; fps.t += raw;
    if (fps.t < 3) return;
    const avg = fps.n / fps.t; fps.n = fps.t = 0;
    if (avg < 45 && tier < 2) { applyQuality(tier + 1); fps.good = 0; }
    else if (avg > 57 && tier > 0 && fps.ups < 1) { if (++fps.good >= 6) { fps.ups++; fps.good = 0; applyQuality(tier - 1); } }
    else fps.good = 0;
  }
  let last = 0, clock = 0;
  function frame(ms) {
    const raw = Math.max(0, (ms - last) / 1000 || 0); last = ms;
    const dt = Math.min(raw, .05); clock += dt;
    au.engine(state.view === 'play' && G.state.running && !state.adPaused ? .8 + (G.state.v || G.state.cfg.speed) / 70 : 0);
    if (state.adPaused) return;
    if (state.view === 'garage') {
      turn.rotation.y += dt * .5;
      if (crewMixer) crewMixer.update(dt);
      const a = window.innerWidth / window.innerHeight; gCam.aspect = a;
      const d = (a < .8 ? 8.6 / Math.max(a, .42) * .74 : 9.5) * 1.13;
      gCam.position.set(0, d * .38, d); gCam.lookAt(0, -d * .085, 0);
      // gaari menu ke upar (ya landscape mein baayen) nazar aaye
      if (a > 1.2) { gCam.lookAt(0, .6, 0); gCam.setViewOffset(window.innerWidth, window.innerHeight, window.innerWidth * .24, 0, window.innerWidth, window.innerHeight); } else gCam.setViewOffset(window.innerWidth, window.innerHeight, 0, window.innerHeight * .02, window.innerWidth, window.innerHeight);
      gCam.updateProjectionMatrix();
      R.render(gScene, gCam); return;
    }
    if (state.view === 'loading') return;
    keySteer(dt);
    if (state.view !== 'pause' && state.view !== 'help' && !(['settings','credits','roads'].includes(state.view) && state.settingsFrom === 'pause')) {
      G.update(dt);
    }
    const playing = ['play','pause','pick','over','complete'].includes(state.view) || (state.view === 'help' && G.state.cfg) || state.settingsFrom === 'pause' && ['settings','credits','roads'].includes(state.view);
    { const run = state.view === 'play' && G.state.running && !state.adPaused, kind = run ? W.kindAt(0) : '';
      au.tyre(!run ? '' : G.state.river ? 'water' : kind === 'pul' ? 'wood' : kind === 'pakki' ? 'road' : kind === 'mitti' || kind === 'ghati' ? 'mud' : 'gravel', run ? (kind === 'patthar' ? 1.35 : kind === 'base' ? 1.1 : 1) * (.7 + G.state.cfg.speed / 55) : 0); }
    coachTick(dt);
    if (state.view !== 'pause') G.officerTick(dt, !!playing);
    if (playing) {
      const cx = G.car.x * .6;
      const [cy, cz] = { near:[4.3, 7.6], normal:[4.9, 8.8], far:[6.2, 11] }[S.data.cam];
      camera.position.set(cx, cy, cz); look.set(cx * .8, 1.15, -9);
      // race par nazara phailta hai taake raftar mehsoos ho
      const fov = state.fov + (state.view === 'play' ? Math.max(0, (G.state.thr || 1) - 1) * 13 : 0);
      const rush = state.view === 'play' && G.state.running ? Math.max(0, (G.state.thr || 1) - 1, G.state.nitro > 0 ? .85 : 0) : 0;
      streaks.style.opacity = Math.min(.55, rush * .65).toFixed(2); if (rush > .05) streaks.style.transform = `scale(${1 + Math.random() * .06})`;
      if (Math.abs(camera.fov - fov) > .05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 6); camera.updateProjectionMatrix(); }
      if (state.view === 'complete') { const a = Math.sin(clock * .45) * 1.15; camera.position.set(G.car.x + Math.sin(a) * 7.5, 3.1, Math.cos(a) * 7.5); look.set(G.car.x, .9, -.5); }
      else if (state.intro > 0 && state.view === 'play') {
        state.intro -= dt; const k = Math.max(0, state.intro / INTRO), e = k * k * (3 - 2 * k), a = 1.35 * e;
        camera.position.set(cx + Math.sin(a) * (cz - 2.3 * e), cy - 2.4 * e, Math.cos(a) * (cz - 2.3 * e)); look.set(cx * .8 * (1 - e) + G.car.x * e, 1.15 - .2 * e, -9 * (1 - e));
      }
      if (state.shake > 0) { state.shake -= dt; camera.position.x += (Math.random() - .5) * state.shake; camera.position.y += (Math.random() - .5) * state.shake; }
    } else { const a = Math.sin(clock * .25) * .12 + .6; const tall = window.innerHeight >= window.innerWidth, d = tall ? 10.2 : 7.8; camera.position.set(Math.sin(a) * d, tall ? 4.25 : 3.5, Math.cos(a) * d); look.set(0, 1.05, 0); }
    // menu mein gaari ko buttons se bachane ke liye tasveer upar (ya landscape mein baayen) khiskao
    { const w = window.innerWidth, h = window.innerHeight;
      if (playing) { if (camera.view && camera.view.enabled) camera.clearViewOffset(); }
      else if (w > h) camera.setViewOffset(w, h, w * .22, 0, w, h);
      else camera.setViewOffset(w, h, 0, h * .135, w, h); }
    camera.lookAt(look);
    if (playing && state.view === 'play' && quake.t > 0) {
      const k = quake.power * Math.max(0, quake.t / quake.len); quake.t -= dt;
      camera.position.x += (Math.random() - .5) * k * .55; camera.position.y += (Math.random() - .5) * k * .45; camera.rotateZ((Math.random() - .5) * k * .035);
    }
    W.skyView(camera);
    R.render(scene, camera);
    autoQuality(raw); measure(raw);
  }

  applyQuality();
  R.setAnimationLoop(frame);
  home();
  if (/[?&]debug\b/.test(location.search)) window.__sh = { SH, state, G, S, R, scene, camera, home, startRun, pause, resume };
})();
