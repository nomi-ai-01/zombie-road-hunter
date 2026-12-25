'use strict';
// Poora gameplay. DOM se alag: UI ko events ke zariye batata hai.
SH.game = (() => {
  const T = THREE, A = SH.assets, S = SH.save, W = SH.world;
  const LIMIT = SH.CONFIG.ROAD_LIMIT, CAR_HW = .95, CAR_HL = 1.7;
  let scene, events = () => {}, shadow = true;
  const car = { group:null, body:null, gun:null, muzzle:null, x:0, tx:0, carIndex:-1, gunIndex:-1 };
  let shieldMesh, flash, fxGroup, lifeBarGroup;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const st = {
    running:false, endless:false, level:1, cfg:null, score:0, lives:3, maxLives:3, kills:0, coinsRun:0,
    heat:0, hot:false, cool:0, shield:0, invul:0, firing:false, time:0, over:false, hitsTaken:0,
    boss:null, bossDone:false, endT:0, timers:{}, nextBossKills:0, areaTimer:0, result:null
  };
  let enemies = [], hazards = [], bullets = [], pickups = [], debris = [], dying = [], puffs = [];
  const pool = new Map();

  function glowTexture(inner, outer) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32,32,2,32,32,32); g.addColorStop(0, inner); g.addColorStop(1, outer);
    x.fillStyle = g; x.fillRect(0,0,64,64); return new T.CanvasTexture(c);
  }
  let flashMat, markerGeo, markerMat, strikeMat, shadowMat, shadowGeo;

  const jets = [];
  function init(s, ev, lights) {
    scene = s; events = ev;
    car.group = new T.Group(); car.body = new T.Group(); car.group.add(car.body); scene.add(car.group);
    shieldMesh = new T.Mesh(new T.SphereGeometry(2.5, 20, 14), new T.MeshBasicMaterial({ color:0x6fe3ff, transparent:true, opacity:.22, depthWrite:false }));
    shieldMesh.position.y = 1; shieldMesh.scale.set(.85,.8,1.1); shieldMesh.visible = false; car.group.add(shieldMesh);
    flashMat = new T.SpriteMaterial({ map: glowTexture('rgba(255,250,200,1)','rgba(255,140,20,0)'), blending:T.AdditiveBlending, depthWrite:false, transparent:true });
    flash = new T.Sprite(flashMat); flash.visible = false; car.group.add(flash);
    markerGeo = new T.PlaneGeometry(1,1,1,24); markerGeo.rotateX(-Math.PI/2);
    markerMat = new T.MeshBasicMaterial({ map: glowTexture('rgba(255,40,20,.95)','rgba(255,40,20,0)'), transparent:true, depthWrite:false });
    strikeMat = markerMat.clone();
    shadowMat = new T.MeshBasicMaterial({ map: glowTexture('rgba(0,0,0,.6)','rgba(0,0,0,0)'), transparent:true, depthWrite:false });
    fxGroup = new T.Group(); scene.add(fxGroup);
    boomMap = new T.TextureLoader().load('ui/explosion.webp', t => { t.encoding = T.sRGBEncoding; t.needsUpdate = true; });
    SH.sky.init(scene, car.group, lights);
    for (const x of [-.55, .55]) { const s = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(190,240,255,1)','rgba(30,120,255,0)'), blending:T.AdditiveBlending, depthWrite:false, transparent:true })); s.position.set(x, .7, 2); s.visible = false; car.group.add(s); jets.push(s); }
  }
  function setShadows(v) { shadow = v; }

  // ---- car aur gun ----
  function equip(ci = S.data.car, gi = S.data.gun) {
    const c = SH.CARS[ci];
    car.body.clear(); const built = buildCar(ci, gi, shadow); car.body.add(built.group); car.wheels = built.wheels; car.tpl = built.tpl;
    // nuqsaan dikhane ke liye is gaari ke apne material
    const own = new Map(); car.paint = [];
    built.group.traverse(o => { if (!o.isMesh) return; let m = own.get(o.material); if (!m) { m = o.material.clone(); own.set(o.material, m); car.paint.push([m, o.material.color.clone()]); } o.material = m; });
    car.hurtLook = 0;
    if (!car.blob) { car.blob = new T.Mesh(markerGeo, shadowMat); car.blob.scale.set(3.4, 1, 5); car.blob.position.y = .04; car.group.add(car.blob); }
    // har pahiye ki jagah (suspension ke liye)
    for (const w of car.wheels) w.userData.y0 = w.position.y;
    car.points = car.wheels.length === 4 ? car.wheels.map(w => [w.position.x, w.position.z]) : [[-.8,-1.2],[.8,-1.2],[-.8,1.2],[.8,1.2]];
    car.ground = car.points.map(() => 0);
    car.gun = built.gun; car.muzzle = built.muzzle;
    flash.position.copy(car.muzzle);
    seatDriver(c);
    car.carIndex = ci; car.gunIndex = gi;
  }

  const fitted = slot => SH.PARTS.find(p => p.id === S.data.parts.on[slot]);
  // gaari + lage hue parts + gun. Khel aur garage dono yahi istemal karte hain
  function buildCar(ci, gi, cast = false) {
    const c = SH.CARS[ci], G = SH.GUNS[gi], group = new T.Group();
    const tpl = A.template(c.id, { length:3.7, yaw:c.yaw, std:true, wheels:true });
    const body = A.instance(tpl, { shadow:cast }); group.add(body);
    let wheels = body.userData.wheels;
    const tyre = fitted('tyre');
    if (tyre && wheels.length) wheels.forEach((w, i) => {
      const r = tpl.wheels[i].radius; w.clear();
      const t = A.instance(A.template(tyre.model, { height:r * 2.04 }), { shadow:cast }); t.position.y = -r * 1.02;
      if (w.position.x < 0) t.rotation.y = Math.PI;
      w.add(t);
    });
    const front = fitted('bumper');
    if (front) { const b = A.instance(A.template(front.model, { length:tpl.size.x * .82 }), { shadow:cast }); b.position.set(0, .36, -tpl.size.z / 2 + .08); group.add(b); }
    const wing = fitted('spoiler');
    if (wing) { const b = A.instance(A.template(wing.model, { length:tpl.size.x * .68 }), { shadow:cast }); const z = tpl.size.z * .36;
      body.updateMatrixWorld(true);   // piche ki chhat ki oonchai naap kar spoiler wahin rakho
      const hits = [-.5, 0, .5].map(x => new T.Raycaster(new T.Vector3(x, 9, z), new T.Vector3(0, -1, 0)).intersectObject(body, true)[0]).filter(Boolean);
      b.position.set(0, (hits.length ? Math.max(...hits.map(h => h.point.y)) : tpl.size.y * .6) - .05, z); group.add(b); }
    const gun = A.instance(A.template(G.model, { length:G.len }), { shadow:cast });
    // gun ka dasta chhat ke andar, taake hawa mein na lage
    const h = tpl.size.y - gun.userData.size.y * .22 - .06; gun.position.set(0, h, .1); group.add(gun);
    const muzzle = new T.Vector3(0, h + gun.userData.size.y * .7, .1 - gun.userData.size.z / 2);
    return { group, wheels, gun, muzzle, tpl };
  }
  // is gaari/gun/parts ke liye kaun si files chahiye
  const carAssets = (ci = S.data.car, gi = S.data.gun) => [SH.CARS[ci].id, SH.GUNS[gi].model, ...Object.values(S.data.parts.on).map(id => SH.PARTS.find(p => p.id === id).model)];
  const stats = c => ({ handling:c.handling + (S.data.parts.on.tyre === 'racing' ? 2 : 0), lives:c.lives + (S.data.parts.on.tyre === 'truck' ? 1 : 0),
    bonus:c.bonus + (S.data.parts.on.spoiler ? .15 : 0) });

  // ---- police driver: khuli gaari mein baitha, band gaari ho to menu mein saath khara ----
  const OFFICER = 1.65;
  let officer = null;
  function seatDriver(c) {
    if (!SH.CONFIG.TRIPO_MODELS) return;
    if (!officer) officer = A.animated('police', OFFICER, shadow, 'skin');
    officer.rotation.y = Math.PI; officer.userData.seat = c.seat || null;
    if (c.seat) { officer.position.set(c.seat[0], c.seat[1] - OFFICER * .49, c.seat[2]); car.body.add(officer); officer.userData.play(/Drive/); }
    else { officer.position.set(1.9, 0, .7); officer.rotation.y = .6; car.group.add(officer); officer.userData.play(/Idle/); }
  }
  function officerTick(dt, playing) {
    if (!officer) return;
    officer.visible = !!officer.userData.seat || !playing;
    officer.userData.mixer.update(dt);
  }

  // ---- suspension: chaaron pahiye sarak ke model ki oonchai par ----
  const ride = { y:0, vy:0, pitch:0, vp:0, roll:0, vr:0, wait:0 };
  function spring(key, vel, target, dt) {
    ride[vel] += ((target - ride[key]) * 190 - ride[vel] * 13) * dt; ride[key] += ride[vel] * dt;
  }
  function drive(dt) {
    let sum = 0, front = 0, rear = 0, left = 0, right = 0, spanZ = 0, spanX = 0, jolt = 0;
    const h = car.points.map(([x, z], i) => {
      const y = W.roadHeight(car.x + x, z); jolt = Math.max(jolt, Math.abs(y - car.ground[i])); car.ground[i] = y;
      sum += y / 4; if (z < 0) front += y / 2; else rear += y / 2; if (x < 0) left += y / 2; else right += y / 2;
      spanZ += Math.abs(z) / 2; spanX += Math.abs(x) / 2; return y;
    });
    // thori si injan ki tharthari, taake seedhi sarak par bhi zinda lage
    const idle = Math.sin(st.time * 23) * .006;
    for (let t = dt; t > 0; t -= 1/60) {
      const s = Math.min(t, 1/60);
      spring('y', 'vy', sum * 1.4 + idle, s);
      spring('pitch', 'vp', Math.atan2(front - rear, spanZ) * 1.5, s);
      spring('roll', 'vr', Math.atan2(right - left, spanX) * 1.5, s);
    }
    car.body.position.y = ride.y; car.body.rotation.x = ride.pitch;
    car.body.rotation.z += ride.roll;
    // pahiye apni jagah upar neeche: har pahiya zameen ko chhuta rahe
    car.wheels.forEach((w, i) => {
      if (h.length !== car.wheels.length) return;
      const [x, z] = car.points[i], body = ride.y - z * ride.pitch + x * ride.roll;
      w.position.y = w.userData.y0 + clamp(h[i] - body, -.14, .14);
    });
    ride.wait -= dt;
    if (jolt > .09 && ride.wait <= 0) { ride.wait = .45; SH.audio.sfx('bump'); events('bump', jolt); }
  }

  // ---- object pool ----
  function make(type) {
    let list = pool.get(type); if (!list) pool.set(type, list = []);
    let o = list.pop();
    if (!o) o = factory(type);
    o.userData.type = type; o.visible = true; o.position.set(0,0,0); o.rotation.set(0,0,0); o.scale.setScalar(1);
    scene.add(o); return o;
  }
  function release(o) { scene.remove(o); const l = pool.get(o.userData.type); if (l && l.length < 24) l.push(o); }
  const HEIGHT = { ghost:1.7, zombie:2.3, zombie_green:2.2 };
  // parinde paron ki chorai se, ostrich oonchai se
  const RIG = { bird_gull:['span', 3.2, 6], bird_goose:['span', 3.4, 1], ostrich:['skin', 2.8, 1] };
  function rigged(model, size) {
    const [fit, , rate] = RIG[model], o = A.animated(model, size, shadow, fit);
    o.userData.mixer.timeScale = rate; o.userData.play(model === 'ostrich' ? /^Run$/ : /Fly/); o.userData.mixer.update(Math.random());
    return o;
  }
  function factory(type) {
    if (type.startsWith('boss:')) {
      const b = SH.boss(+type.slice(5)); 
      if (['ghost','brute','troll'].includes(b.kind)) return A.animated(b.model, b.h, shadow);
      return rigged(b.model, b.kind === 'bird' ? b.h * 1.65 : b.h);
    }
    if (RIG[type]) return rigged(type, RIG[type][1]);
    if (type === 'ghost' || type.startsWith('zombie')) return A.animated(type, HEIGHT[type], shadow);
    const spec = { rock:{height:1.7}, wall:{length:3}, roadblock:{length:3.4}, lifebox:{height:1.2}, bullet:{length:1}, debris_nut:{length:.35}, debris_bolt:{length:.45}, debris_plate:{length:.6}, debris_tire:{length:.6}, k_door:{height:1}, k_bumper:{length:1.7}, x_wreck:{length:3.2}, x_couch:{length:2.7} }[type];
    if (type.startsWith('ammo:')) {
      const a = SH.AMMO[type.slice(5)], g = new T.Group();
      const m = A.instance(A.template(a.model, a.stand ? { height:a.size } : { length:a.size }));
      if (a.stand) m.rotation.x = -Math.PI/2; else m.position.y = -m.userData.size.y / 2;
      g.add(m);
      const glow = new T.Sprite(new T.SpriteMaterial({ map:glowTexture(`rgba(${a.color},.95)`, `rgba(${a.color},0)`), blending:T.AdditiveBlending, depthWrite:false, transparent:true }));
      glow.scale.set(1,1,1); glow.position.z = a.size * .5; g.add(glow); return g;
    }
    if (type === 'barrel') { const g = new T.Group(), m = A.instance(A.template('a_Barrel', { height:1.5 }), { shadow });
      m.traverse(x => { if (x.isMesh) { x.material = redden(x.material); } }); g.add(m); return g; }
    if (type === 'bomb') { const g = new T.Group(), m = A.instance(A.template('gun_bomb', { height:1.25 }), { shadow }); g.add(m);
      const glow = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(255,60,30,1)','rgba(255,60,30,0)'), depthWrite:false, transparent:true })); glow.position.y = 1.35; glow.scale.set(.9,.9,1); g.add(glow); return g; }
    if (type === 'boulder') { const g = new T.Group(), m = A.instance(A.template('rock', { height:3 }), { shadow }); m.position.y = -1.5;
      m.traverse(x => { if (x.isMesh) x.material = snowMat; }); const spin = new T.Group(); spin.add(m); spin.position.y = 1.5; g.add(spin); return g; }
    if (type === 'bridge') return bridge();
    if (type === 'gun_smoke') {
      const g = new T.Group(), m = A.instance(A.template('gun_smoke', { height:.6 })); g.add(m);
      const mat = m.children[0].material.clone(); mat.transparent = true; mat.depthWrite = false; mat.color.set(0x55565c);
      m.traverse(x => { if (x.isMesh) x.material = mat; }); g.userData.mat = mat; return g;
    }
    if (type === 'lifebox') { const g = new T.Group(), m = A.instance(A.template('lifebox', spec), { shadow });
      const green = new T.MeshLambertMaterial({ color:0x35e05a, emissive:0x0c5a1c });
      m.traverse(x => { if (x.isMesh) x.material = green; }); g.add(m);
      const halo = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(80,255,120,.7)','rgba(80,255,120,0)'), depthWrite:false, transparent:true })); halo.scale.set(3,3,1); halo.position.y = .6; g.add(halo); return g; }
    const g = new T.Group(); g.add(A.instance(A.template(type, spec), { shadow })); return g;
  }

  let red = null;
  const redden = m => red || (red = Object.assign(m.clone(), { color:new T.Color(2.6, .35, .22) }));
  const snowMat = new T.MeshLambertMaterial({ color:0xf2f7ff, emissive:0x334455, flatShading:true });
  const water = new T.MeshLambertMaterial({ color:0x12517f, emissive:0x04203c }), wood = new T.MeshLambertMaterial({ color:0xa06a38, emissive:0x1c0f05 }), edge = new T.MeshLambertMaterial({ color:0x4a3524 });
  // toota pul: sarak ke aar-paar nadi, aik lane par lakri ka ramp, baqi pul ke toote hisse
  function bridge() {
    const g = new T.Group(), part = (name, opts, mat) => { const m = A.instance(A.template(name, opts)); m.traverse(x => { if (x.isMesh) x.material = mat; }); return m; };
    for (let x = -9; x <= 9; x += 4.5) { const w = part('r_river', { length:4.5 }, water); w.position.set(x, .06, -1.6); g.add(w); }
    for (const z of [.75, -3.95]) for (let x = -8; x <= 8; x += 1.9) { const r = part('rock', { height:.45 }, edge); r.position.set(x + Math.sin(x * 7) * .3, -.08, z); r.rotation.y = x * 3; g.add(r); }
    const ramp = new T.Group(), deck = part('r_path', { length:4.4 }, wood); deck.scale.set(1.1, 3, 1); ramp.add(deck);
    for (const x of [-2.5, 2.5]) for (const z of [-1.8, 1.8]) { const c = A.instance(A.template('a_Traffic_Cone', { height:1.1 })); c.position.set(x, -.3 - z * .36, z); ramp.add(c); }
    ramp.rotation.x = .34; ramp.position.set(0, .7, 2.6); g.add(ramp);
    const stubs = [];
    for (let i = 0; i < 2; i++) { const b = part('r_bridge', { length:2.6 }, wood); b.scale.set(1, .8, .55); b.position.y = .05; g.add(b); stubs.push(b); }
    g.userData = { ramp, stubs }; return g;
  }

  function assetsFor(level, endless) {
    const list = ['lifebox','wall','roadblock','x_wreck','x_couch','rock','ghost','ostrich','zombie','zombie_green','debris_nut','debris_bolt','debris_plate','debris_tire',
      'k_door','k_bumper','gun_smoke','gun_missile','a_Barrel','gun_bomb','r_river','r_bridge','r_path','a_Traffic_Cone', SH.AMMO[SH.GUNS[S.data.gun].ammo].model, ...carAssets()];
    if (endless) { list.push('brute'); if (SH.CONFIG.TRIPO_MODELS) list.push('troll'); SH.AREAS.forEach(a => list.push(...a.birds)); SH.AREAS.forEach((a, i) => list.push(...W.assetsFor(i))); }
    else { const c = SH.level(level), b = SH.boss(level); list.push(b.model, ...SH.AREAS[c.area].birds, ...W.assetsFor(c.area)); }
    if (SH.CONFIG.TRIPO_MODELS) list.push('police');
    return list;
  }

  function clearAll() {
    for (const l of [enemies, hazards, bullets, pickups, debris, dying, puffs]) { for (const e of l) { release(e.obj); if (e.marker) fxGroup.remove(e.marker); } l.length = 0; }
    fxGroup.clear(); st.nitro = 0; st.air = 0; for (const j of jets) j.visible = false; st.combo = 0; st.comboT = 0;
  }

  function endlessCfg() {
    const d = Math.min(45, 4 + st.time / 11), n = Math.floor(d);
    const c = SH.level(n); c.area = W.area < 0 ? 0 : W.area; c.ghosts = c.ostriches = true; c.zombies = true;
    c.speed = Math.min(31, c.speed);
    // endless waqt ke saath mushkil hota rehta hai
    const k = Math.max(.45, 1 - st.time / 700);
    c.flyEvery *= k; c.groundEvery *= k; c.rockEvery *= k; c.wallEvery *= Math.max(.7, k);
    c.enemyHp += st.time / 120; return c;
  }

  function start(level, endless = false) {
    W.lanes(true);
    clearAll();
    st.endless = endless; st.level = level; st.time = 0;
    W.setArea(endless ? 0 : SH.level(level).area);
    st.cfg = endless ? endlessCfg() : SH.level(level);
    const c = SH.CARS[S.data.car];
    equip();
    Object.assign(st, { running:true, over:false, result:null, score:0, lives:stats(c).lives, maxLives:stats(c).lives, kills:0, coinsRun:0, heat:0, hot:false,
      cool:0, shield:0, armor:S.data.parts.on.bumper ? 1 : 0, smokeT:0, invul:1.5, firing:false, hitsTaken:0, boss:null, bossDone:false, endT:0, nextBossKills:30, areaTimer:75,
      timers:{ fly:1.2, ground:4, rock:4.5, wall:7, box:14 } });
    park();
    events('hud'); events('music', SH.AREAS[st.cfg.area].music);
    st.revived = false; st.weatherT = 30; st.weatherK = 0;
    st.timers.bridge = 22; st.timers.barrel = 6; st.timers.slide = 9;
    weather(endless ? 'clear' : SH.weatherFor(level));
  }
  function weather(mode) {
    const name = SH.sky.set(st.cfg.area, mode); if (name) events('toast', name);
  }
  function stop() {
    // beech mein chhorne par bhi coins aur best score save hon
    if (st.cfg) { if (st.endless && !st.over && st.score > S.data.best) S.data.best = st.score; S.write(); }
    st.running = false; st.firing = false; clearAll(); st.boss = null; shieldMesh.visible = false; flash.visible = false; car.body.visible = true; park(); SH.sky.reset(); events('boss', null); events('combo', 0); }

  // gaari ko sidha aur sarak ke beech mein khara karo (menu ke liye)
  function park() {
    W.lanes(false);
    car.x = car.tx = 0; car.lean = 0; car.vx = 0; car.steer = 0; car.group.position.set(0,0,0);
    if (car.body) { car.body.position.set(0,0,0); car.body.rotation.set(0,0,0); }
    Object.assign(ride, { y:0, vy:0, pitch:0, vp:0, roll:0, vr:0, wait:0 });
    for (const w of car.wheels || []) { w.position.y = w.userData.y0; w.rotation.set(0,0,0); }
    paint(0);
  }

  // ---- spawn ----
  function addEnemy(kind, type, o) {
    const e = Object.assign({ kind, obj:make(type), x:0, y:0, z:-70, hp:1, t:rnd(0,9), punch:0, hw:.8, air:false, locked:false, scale:1 }, o);
    e.maxHp = e.hp; e.obj.position.set(e.x, e.y, e.z);
    if (!e.air && !e.boss) { const s = new T.Mesh(markerGeo, shadowMat); s.scale.set(2,1,2); s.position.set(e.x,.05,e.z); fxGroup.add(s); e.marker = s; }
    else if (!e.boss) { const s = new T.Mesh(markerGeo, shadowMat); s.scale.set(1.6,1,1.6); fxGroup.add(s); e.marker = s; }
    enemies.push(e); return e;
  }
  function spawnFlyer(x) {
    const c = st.cfg, birds = SH.AREAS[c.area].birds;
    const ghost = c.ghosts && Math.random() < .3;
    const type = ghost ? 'ghost' : birds[Math.random() * birds.length | 0];
    const e = addEnemy(ghost ? 'ghost' : 'bird', type, { air:true, x: x ?? rnd(-LIMIT, LIMIT), y:rnd(3, 4.6), z:-66, hp:c.enemyHp * (ghost ? 1.6 : 1), hw:.8, coin: ghost ? 3 : 2, pts: ghost ? 20 : 10 });
    e.baseX = e.x; if (ghost) e.obj.userData.play(/Flying_Idle/);
    else if (st.time - (st.called || 0) > 6 || st.time < (st.called || 0)) { st.called = st.time; SH.audio.sfx('bird'); }
  }
  function spawnGround() {
    const c = st.cfg, opts = []; if (c.ostriches) opts.push('ostrich'); if (c.zombies) opts.push('zombie','zombie_green');
    if (!opts.length) return;
    const type = opts[Math.random() * opts.length | 0], ost = type === 'ostrich';
    const e = addEnemy(ost ? 'ostrich' : 'zombie', type, { x:rnd(-LIMIT+.5, LIMIT-.5), z:-68, hp:c.enemyHp * (ost ? 2 : 2.4), hw: ost ? .7 : .75, coin: ost ? 4 : 3, pts: ost ? 25 : 20 });
    e.baseX = e.x; e.obj.userData.play(ost ? /^Run$/ : /Walk$|\|Walk|Run/);
  }
  function freeLane(z) { // wall aur rock kabhi poora rasta band na karein
    return !hazards.some(h => !h.passed && Math.abs(h.z - z) < 13);
  }
  function addHazard(kind, type, o) {
    const h = Object.assign({ kind, obj:make(type), x:0, y:0, z:-75, hw:1, hl:.6, fall:0 }, o);
    h.obj.position.set(h.x, h.y, h.z); hazards.push(h); return h;
  }
  const side = x => x < -1.4 ? '◀ LEFT SIDE' : x > 1.4 ? 'RIGHT SIDE ▶' : 'MIDDLE';
  function spawnRock(x) {
    if (!freeLane(-75)) return false;
    const h = addHazard('rock', 'rock', { x: x ?? (Math.random() < .5 ? clamp(car.x + rnd(-1,1), -LIMIT, LIMIT) : rnd(-LIMIT, LIMIT)), y:16, hw:.75, hl:.7, spin:rnd(2,5) });
    h.marker = new T.Mesh(markerGeo, markerMat); h.marker.scale.set(3,1,3); h.marker.position.set(h.x,.06,h.z); fxGroup.add(h.marker);
    h.sky = true;
    events('warn', { title:'FALLING ROCK!', sub:side(h.x), icon:'rock' }); SH.audio.sfx('alarm'); vibrate(50);
    return true;
  }
  function spawnWall() {
    if (!freeLane(-75)) return false;
    // deewar, tooti gaari, sofa, roadblock: [model, aadhi chorai, aadhi lambai]
    const list = [['wall',1.45,.55]];
    if (st.cfg.n >= 3) list.push(['x_wreck',1.5,.95], ['x_couch',1.3,.55]);
    if (st.cfg.n >= 12) list.push(['roadblock',1.65,.55]);
    const [type, hw, hl] = list[Math.random() * list.length | 0];
    const lane = (Math.random() * 3 | 0) - 1;
    addHazard('wall', type, { x: lane * 2.9, hw, hl });
    return true;
  }

  function spawnBarrel() {
    if (!freeLane(-70)) return false;
    const bomb = Math.random() < .35;
    addEnemy('barrel', bomb ? 'bomb' : 'barrel', { x:rnd(-LIMIT+.6, LIMIT-.6), z:-68, hp:1, hw:.6, coin:2, pts:15, blast: bomb ? 9 : 7 });
    return true;
  }
  function explode(e) {
    e.dead = true; const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i,1); if (e.marker) fxGroup.remove(e.marker); release(e.obj);
    boomAt(e.x, 1.4, e.z, e.blast * 1.3); sparks(e.x, 1, e.z, 16, 11); SH.audio.sfx('boom'); vibrate(90); events('quake', .7);
    st.score += e.pts; addCoins(e.coin);
    for (const o of [...enemies]) if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < e.blast) damage(o, o.boss ? 10 : 8);
    for (const h of [...hazards]) if (h.kind !== 'bridge' && Math.hypot(h.x - e.x, h.z - e.z) < e.blast) { sparks(h.x,1,h.z,6); removeHazard(h); }
    events('hud');
  }
  function spawnSlide() {   // barf ka tooda side se aata hai
    if (!freeLane(-55)) return false;
    const side = Math.random() < .5 ? -1 : 1, x = side * 10.5, z = -48, tx = clamp(car.x, -LIMIT, LIMIT), eta = -z / (st.cfg.speed * .85);
    addHazard('slide', 'boulder', { x, z, hw:1.1, hl:1.1, vz:st.cfg.speed * .85, vx:(tx - x) / eta });
    events('warn', { title:'AVALANCHE!', sub: side < 0 ? '◀ FROM THE LEFT' : 'FROM THE RIGHT ▶', icon:'rock' }); SH.audio.sfx('alarm'); events('quake', .5); vibrate(120);
    return true;
  }
  function spawnBridge() {
    if (hazards.some(h => !h.passed && h.z < -20) || enemies.some(e => e.kind === 'barrel')) return false;
    const lane = ((Math.random() * 3 | 0) - 1) * 2.7;
    const h = addHazard('bridge', 'bridge', { x:0, z:-92, hw:20, hl:1.9, lane });
    const u = h.obj.userData; u.ramp.position.x = lane;
    [-2.7, 0, 2.7].filter(x => x !== lane).forEach((x, i) => u.stubs[i].position.set(x, .05, 2.2));
    events('warn', { title:'BROKEN BRIDGE!', sub:'TAKE THE RAMP · ' + side(lane) }); SH.audio.sfx('alarm');
    return true;
  }
  function jump() { st.air = .001; SH.audio.sfx('nitro'); events('toast','Jump!'); }

  function startBoss(levelNo) {
    const b = SH.boss(levelNo);
    const type = 'boss:' + levelNo;
    const e = addEnemy(b.kind, type, { boss:true, air:!b.ground, x:0, y: b.ground ? 0 : 3, z:-62, hp:b.hp * (st.endless ? 1.1 : 1), hw: b.kind === 'bird' ? 1.5 : 1.7, coin: 30 + levelNo * 2, pts:300, attack:2.2, mode:'enter', name:b.name, ground:b.ground, pattern:0 });
    if (b.kind === 'ghost') e.obj.userData.play(/Flying_Idle/);
    if (b.kind === 'brute' || b.kind === 'troll') e.obj.userData.play(/Walk|Run/);
    if (b.kind === 'bird') { e.obj.userData.play(/Fly/); SH.audio.sfx('bird'); }
    if (b.kind === 'ostrich') e.obj.userData.play(/^Run$/);
    if (big(e)) SH.audio.sfx('troll_roar');
    st.boss = e; events('boss', e); events('warn', { title:'BOSS COMING!', sub:b.name }); events('quake', .6); SH.audio.sfx('alarm'); vibrate(150); events('music', 'm_boss');
  }

  // ---- damage ----
  function sparks(x, y, z, n = 5, power = 7) {
    const kinds = ['debris_nut','debris_bolt','debris_plate'];
    for (let i = 0; i < n && debris.length < 60; i++) {
      const o = make(i === 0 && n > 8 ? 'debris_tire' : kinds[Math.random()*3|0]); o.position.set(x,y,z);
      debris.push({ obj:o, vx:rnd(-power,power)*.7, vy:rnd(1,power), vz:rnd(-power,power)*.5, life:rnd(.35,.7) });
    }
  }
  let boomMap = null;
  function boomAt(x, y, z, size) {
    // bare dhamake: aag wali tasveer
    const s = new T.Sprite(size >= 2.4 ? new T.SpriteMaterial({ map:boomMap, transparent:true, depthWrite:false, rotation:rnd(0, 6) }) : flashMat.clone()); s.position.set(x,y,z); s.scale.set(size,size,1); fxGroup.add(s);
    pops.push({ s, t:0, size });
  }
  let pops = [];
  function addCoins(n) { n = Math.round(n * (1 + stats(SH.CARS[S.data.car]).bonus)); S.data.coins += n; st.coinsRun += n; return n; }

  function damage(e, amount) {
    if (e.dead) return;
    if (e.kind === 'barrel') { explode(e); return; }
    e.hp -= amount; e.punch = .12;
    sparks(e.x, e.y + 1, e.z, 2, 4);
    if (e.hp > 0) { SH.audio.sfx('hit'); if (e.boss) events('boss', e); return; }
    e.dead = true; enemies.splice(enemies.indexOf(e), 1); if (e.marker) fxGroup.remove(e.marker);
    st.score += e.pts;
    st.combo = st.comboT > 0 ? st.combo + 1 : 1; st.comboT = 3.5; const x2 = st.combo >= 5 ? 2 : 1;
    addCoins(e.coin * x2); if (x2 > 1) st.score += e.pts; if (st.combo === 5) SH.audio.sfx('pickup'); events('combo', st.combo);
    sparks(e.x, e.y + 1, e.z, e.boss ? 24 : 7, e.boss ? 13 : 7); boomAt(e.x, e.y + 1, e.z, e.boss ? 9 : 2.6);
    SH.audio.sfx(e.boss ? 'boom' : 'kill');
    if (e.boss) {
      if (e.strike) { fxGroup.remove(e.strike); e.strike = null; }
      // bara boss wahin gire jahan nazar aaye
      if (big(e)) { e.obj.position.z = Math.min(e.z, -13); e.obj.userData.play(/Death/, true); SH.audio.sfx('troll_die'); dying.push({ obj:e.obj, z:e.z, life:1.7, still:true }); } else release(e.obj);
      st.boss = null; events('boss', null); S.progress('boss'); vibrate(120);
      if (st.endless) { st.nextBossKills = st.kills + 35; events('toast', 'Boss down! +' + e.pts); events('music', SH.AREAS[st.cfg.area].music); }
      else { st.bossDone = true; st.endT = big(e) ? 1.8 : 1.4; }
    } else {
      st.kills++;
      S.progress(e.air ? 'fly' : 'ground');
      if (e.obj.userData.mixer && e.kind === 'zombie') { e.obj.userData.play(/Death/, true); dying.push({ obj:e.obj, z:e.z, life:.9 }); }
      else dying.push({ obj:e.obj, z:e.z, life:.45, tumble:true });
    }
    events('hud');
  }
  function vibrate(ms) { if (S.data.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
  function hurt() {
    if (!st.running || st.invul > 0 || st.shield > 0 || st.nitro > 0 || st.air > 0 || st.over) return false;
    st.combo = 0; st.comboT = 0; events('combo', 0);
    if (st.armor > 0) { st.armor = 0; st.invul = 1.4; SH.audio.sfx('crash'); vibrate(60); events('toast','Steel bumper took the hit!'); sparks(car.x, .8, -1.8, 10, 6); return true; }
    st.lives--; st.hitsTaken++; st.invul = 1.4; breakPart(st.maxLives - st.lives); SH.audio.sfx('hurt'); vibrate(90); events('hurt'); events('hud');
    sparks(car.x, 1.2, 0, 8, 6);
    if (st.lives <= 0) finish(false);
    return true;
  }
  // ---- gaari ka nuqsaan: hissa toot kar urta hai, rang kala parta hai, dhuaan nikalta hai ----
  function breakPart(n) {
    const type = ['k_door','k_bumper','debris_tire','debris_plate','debris_plate'][Math.min(n - 1, 4)];
    const o = make(type), side = Math.random() < .5 ? -1 : 1; o.position.set(car.x + side * .9, 1.2, -.2);
    debris.push({ obj:o, vx:side * rnd(3,6), vy:rnd(6,9), vz:rnd(2,5), life:1.3 });
  }
  function paint(n) {
    if (car.hurtLook === n) return; car.hurtLook = n;
    const k = Math.max(.42, 1 - n * .17);
    for (const [m, base] of car.paint || []) m.color.copy(base).multiplyScalar(k);
  }
  function smoke(dt, n) {
    if (n > 0 && (st.smokeT -= dt) <= 0 && puffs.length < 14) {
      st.smokeT = Math.max(.09, .34 - n * .06);
      const o = make('gun_smoke'); o.position.set(car.x + rnd(-.4,.4), 1.35, -1.25); puffs.push({ obj:o, t:0 });
    }
  }
  function puffTick(dt) {
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.t += dt; const k = p.t / .9;
      p.obj.position.y += 2.2 * dt; p.obj.position.z += 4 * dt; p.obj.scale.setScalar(.4 + k * 1.3); p.obj.userData.mat.opacity = Math.max(0, .75 * (1 - k));
      if (k >= 1) { release(p.obj); puffs.splice(i,1); }
    }
  }
  function finish(win) {
    if (st.over) return;
    st.over = true; st.running = false; st.firing = false; flash.visible = false; car.body.visible = true; shieldMesh.visible = false;
    const res = { win, level:st.level, endless:st.endless, score:st.score, kills:st.kills, coins:st.coinsRun, stars:0, gift:null, record:false };
    if (st.endless) {
      if (st.score > S.data.best) { S.data.best = st.score; res.record = true; }
      S.progress('endless', st.score, true);
    } else if (win) {
      res.coins += addCoins(30 + st.level * 3);
      res.stars = st.hitsTaken === 0 ? 3 : st.hitsTaken === 1 ? 2 : 1;
      S.data.stars[st.level] = Math.max(S.data.stars[st.level] || 0, res.stars);
      S.data.unlocked = Math.max(S.data.unlocked, Math.min(SH.CONFIG.LEVELS, st.level + 1));
      const k = Math.random() * 3 | 0; S.data.pw[k] = Math.min(99, S.data.pw[k] + 1); res.gift = SH.POWERS[k].name;
      S.progress('level');
    }
    S.write(); st.result = res;
    events('boss', null); events('end', res);
  }

  const REVIVE = 150;
  function revive() {
    if (!st.over || st.revived || !st.result || st.result.win || S.data.coins < REVIVE) return false;
    S.data.coins -= REVIVE; S.write(); st.revived = true; st.over = false; st.running = true; st.result = null;
    st.lives = st.maxLives; st.invul = 3; st.heat = 0; st.hot = false;
    for (const e of [...enemies]) if (!e.boss) { enemies.splice(enemies.indexOf(e),1); release(e.obj); if (e.marker) fxGroup.remove(e.marker); } else if (e.mode !== 'enter') { e.mode = 'back'; if (e.strike) { fxGroup.remove(e.strike); e.strike = null; } }
    for (const h of [...hazards]) removeHazard(h);
    if (st.boss) events('boss', st.boss);
    events('hud'); return true;
  }

  // ---- input ----
  function steerBy(dx) { if (st.running) car.tx = clamp(car.tx + dx, -LIMIT, LIMIT); }
  function usePower(i) {
    if (!st.running || S.data.pw[i] < 1) return false;
    if (i === 2 && st.lives >= st.maxLives) { events('toast','Lives are already full'); return false; }
    if (i === 0 && st.shield > 0) return false;
    if (i === 3 && st.nitro > 0) return false;
    S.data.pw[i]--; 
    if (i === 3) { st.nitro = 5; events('toast','NITRO!'); SH.audio.sfx('nitro'); vibrate(120); events('quake', .5); }
    if (i === 0) { st.shield = 7; events('toast','Shield on'); SH.audio.sfx('pickup'); }
    if (i === 2) { st.lives++; events('toast','+1 life'); SH.audio.sfx('pickup'); }
    if (i === 1) {
      events('toast','Rocket strike!'); SH.audio.sfx('boom'); vibrate(80);
      const targets = enemies.filter(e => e.z > -70);
      targets.forEach((e, k) => fireAmmo('missile', car.x + (k % 2 ? .8 : -.8), e, { dmg:e.boss ? 14 : 99, speed:55, big:true }));
      for (const x of [-2.6, 2.6]) fireAmmo('missile', car.x + x * .3, null, { dmg:0, speed:60, aimX:car.x + x });
      for (const h of [...hazards]) if (h.kind !== 'bridge' && h.z > -60 && h.z < 0) { boomAt(h.x, 1, h.z, 4); sparks(h.x,1,h.z,6); removeHazard(h); }
    }
    S.progress('power'); S.write(); events('hud'); return true;
  }
  function removeHazard(h) { const i = hazards.indexOf(h); if (i < 0) return; hazards.splice(i,1); release(h.obj); if (h.marker) fxGroup.remove(h.marker); }

  function fireAmmo(kind, x, target, o = {}) {
    const obj = make('ammo:' + kind); obj.position.set(x, car.muzzle.y, car.muzzle.z);
    bullets.push({ obj, target, x:o.aimX ?? x, dmg:o.dmg, splash:o.splash || 0, speed:o.speed || SH.AMMO[kind].speed, big:o.big });
  }
  function shoot() {
    const gun = SH.GUNS[car.gunIndex];
    st.cool = gun.rate; st.heat += gun.heat; if (st.heat >= 1) { st.heat = 1; st.hot = true; events('toast','Gun overheated!'); }
    const near = enemies.filter(e => e.z <= 0 && e.z >= -58).map(e => [-e.z + Math.abs(e.x - car.x) * 1.6 + (e.boss ? 14 : 0), e]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    const dmg = gun.dmg + SH.CARS[car.carIndex].dmg, opt = { dmg, splash:gun.splash };
    if (gun.mode === 'twin') for (const s of [-.4, .4]) fireAmmo(gun.ammo, car.x + s, near[0] || null, opt);
    else if (gun.mode === 'spread') [0,1,2].forEach(k => fireAmmo(gun.ammo, car.x, near[k] || near[0] || null, { ...opt, aimX:car.x + (k - 1) * 9 }));
    else fireAmmo(gun.ammo, car.x, near[0] || null, opt);
    SH.audio.sfx('shot');
  }
  function hitBy(b, e, at) {
    if (e) damage(e, b.dmg);
    if (b.big || b.splash) { boomAt(at.x, at.y, at.z, b.big ? 4.5 : b.splash * 1.2); SH.audio.sfx('crash'); }
    if (!b.splash) return;
    for (const o of [...enemies]) if (o !== e && !o.dead && Math.hypot(o.x - at.x, o.z - at.z) < b.splash) damage(o, b.dmg * .6);
    for (const h of [...hazards]) if (h.kind === 'rock' && Math.hypot(h.x - at.x, h.z - at.z) < b.splash) { sparks(h.x,1,h.z,6); removeHazard(h); }
  }

  // ---- update ----
  const aim = new T.Vector3(), dir = new T.Vector3(), Z = new T.Vector3(0,0,-1);
  function update(dt) {
    // asraat hamesha chalte hain
    for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i]; d.vy -= 22 * dt; const p = d.obj.position; p.x += d.vx*dt; p.y = Math.max(.1, p.y + d.vy*dt); p.z += d.vz*dt; d.obj.rotation.x += 9*dt; d.obj.rotation.y += 7*dt; if ((d.life -= dt) < 0) { release(d.obj); debris.splice(i,1); } }
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; const k = p.t / .28; p.s.scale.setScalar(p.size * (.5 + k)); p.s.material.opacity = Math.max(0, 1 - k); if (k >= 1) { fxGroup.remove(p.s); p.s.material.dispose(); pops.splice(i,1); } }
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.life -= dt; if (st.cfg && !d.still) d.obj.position.z += st.cfg.speed * dt; const u = d.obj.userData; if (u.mixer) u.mixer.update(dt); if (d.tumble) { d.obj.rotation.x += 10*dt; d.obj.scale.multiplyScalar(Math.max(0, 1 - 2.5*dt)); } if (d.life < 0) { release(d.obj); dying.splice(i,1); } }
    puffTick(dt);
    if (!st.running) return;

    st.time += dt;
    if (st.endless) {
      if ((st.areaTimer -= dt) < 0 && !st.boss) { st.areaTimer = 75; const next = (W.area + 1) % 3; W.setArea(next); events('toast', SH.AREAS[next].name); events('music', SH.AREAS[next].music); }
      st.cfg = endlessCfg();
    }
    const c = st.cfg, speed = c.speed * (st.nitro > 0 ? 2.1 : 1);
    W.update(speed * dt); SH.sky.update(dt, speed);
    if (st.endless && (st.weatherT -= dt) < 0) { st.weatherT = 28; weather(['storm','night','clear'][st.weatherK++ % 3]); }
    if (st.nitro > 0) st.nitro -= dt;
    for (const j of jets) { j.visible = st.nitro > 0; if (j.visible) j.scale.setScalar(rnd(1, 1.8)); }
    if (st.combo && (st.comboT -= dt) <= 0) { st.combo = 0; events('combo', 0); }

    // car: pehle aage ke pahiye murte hain, phir gaari us taraf jati hai
    const h = stats(SH.CARS[car.carIndex]).handling;
    const prev = car.x, diff = car.tx - car.x, want = clamp(diff * 9, -h, h);
    car.vx = (car.vx || 0) + (want - (car.vx || 0)) * Math.min(1, dt * 11);
    car.x += Math.abs(car.vx * dt) >= Math.abs(diff) ? diff : car.vx * dt;
    const vx = (car.x - prev) / Math.max(dt, 1e-4);
    car.group.position.x = car.x;
    car.lean = (car.lean || 0) + (-vx * .009 - (car.lean || 0)) * Math.min(1, dt*10);
    car.body.rotation.z = car.lean;
    car.body.rotation.y += (clamp(-vx * .026, -.27, .27) - car.body.rotation.y) * Math.min(1, dt*9);
    car.steer = (car.steer || 0) + (clamp(-want * .06, -.5, .5) - (car.steer || 0)) * Math.min(1, dt*14);
    drive(dt);
    if (st.air > 0) {   // ramp se chhalang
      st.air += dt; const k = st.air / 1.1;
      if (k >= 1) { st.air = 0; car.body.rotation.x = 0; ride.vy = -2.5; SH.audio.sfx('bump'); events('quake', .45); sparks(car.x, .3, 1, 10, 6); st.invul = Math.max(st.invul, 0); }
      else { car.body.position.y = Math.sin(k * Math.PI) * 3.2; car.body.rotation.x = Math.cos(k * Math.PI) * .2; }
    }
    for (const w of car.wheels) { w.rotation.order = 'YXZ'; w.rotation.x -= speed * dt / .55; w.rotation.y = w.position.z < 0 ? car.steer : 0; }
    paint(st.maxLives - st.lives); smoke(dt, st.maxLives - st.lives);
    st.invul -= dt; st.shield -= dt;
    car.body.visible = st.invul <= 0 || st.shield > 0 || Math.floor(st.invul * 12) % 2 === 0;
    shieldMesh.visible = st.shield > 1.5 || (st.shield > 0 && Math.floor(st.shield * 8) % 2 === 0);

    // gun
    st.cool -= dt;
    if (st.heat > .82) st.rest = true; else if (st.heat < .45) st.rest = false;
    const auto = S.data.auto && !st.rest && enemies.some(e => e.z < 0 && e.z > -55);
    const firing = st.firing || auto;
    st.heat = Math.max(0, st.heat - dt * (firing && !st.hot ? .19 : .45));
    if (st.hot && st.heat < .3) st.hot = false;
    if (firing && !st.hot && st.cool <= 0) shoot();
    flash.visible = firing && !st.hot && st.cool > SH.GUNS[car.gunIndex].rate - .05;
    if (flash.visible) { flash.scale.setScalar(rnd(1,1.5)); car.gun.position.z = .2; } else car.gun.position.z += (.1 - car.gun.position.z) * Math.min(1, dt*20);

    // boss / goal
    if (!st.boss && !st.bossDone) {
      if (!st.endless && st.kills >= c.goal) startBoss(st.level);
      else if (st.endless && st.kills >= st.nextBossKills) startBoss(1 + (Math.random() * 10 | 0) + W.area * 10);
    }
    // spawn
    const t = st.timers;
    if (!st.boss && !st.bossDone) {
      if ((t.fly -= dt) <= 0) { t.fly = c.flyEvery * rnd(.8,1.25); spawnFlyer(); }
      if (c.groundEvery && (t.ground -= dt) <= 0) { t.ground = c.groundEvery * rnd(.8,1.3); spawnGround(); }
      if ((t.rock -= dt) <= 0) t.rock = spawnRock() ? c.rockEvery * rnd(.8,1.3) : .5;
      if (c.wallEvery && (t.wall -= dt) <= 0) t.wall = spawnWall() ? c.wallEvery * rnd(.8,1.3) : .7;
    }
    if (!st.boss && !st.bossDone) {
      if ((t.barrel -= dt) <= 0 && c.n >= 2) t.barrel = spawnBarrel() ? rnd(7, 11) : 1;
      if (c.area === 2 && (t.slide -= dt) <= 0) t.slide = spawnSlide() ? rnd(10, 15) : 1;
      if (c.n >= 5 && (t.bridge -= dt) <= 0) t.bridge = spawnBridge() ? rnd(24, 34) : 1;
      if (hazards.some(h => h.kind === 'bridge' && h.z < 3)) for (const k of ['ground','wall','rock','barrel','slide']) t[k] = Math.max(t[k], .8);
    }
    if (!st.bossDone && (t.box -= dt) <= 0) {
      t.box = st.lives < st.maxLives ? 13 : 24;
      if (freeLane(-72)) { const o = make('lifebox'); const x = rnd(-LIMIT+.5, LIMIT-.5); o.position.set(x,.2,-72); pickups.push({ obj:o, x, z:-72 }); } else t.box = 1;
    }

    // enemies
    for (const e of [...enemies]) {
      if (e.dead || st.over) continue;
      e.t += dt; const u = e.obj.userData; if (u.mixer) u.mixer.update(dt);
      if (e.boss) updateBoss(e, dt);
      else if (e.air) {
        e.z += (speed * .55 + 6) * dt;
        if (!e.locked && e.z > -30) { e.locked = true; e.tx = clamp(car.x + rnd(-.4,.4), -LIMIT, LIMIT); e.obj.userData.type === 'ghost' && e.obj.userData.play(/Fast_Flying/); }
        if (e.locked) { e.x += (e.tx - e.x) * Math.min(1, dt*2.4); e.y += (1 - e.y) * Math.min(1, dt*1.7); }
        else if (e.kind === 'ghost') e.x = clamp(e.baseX + Math.sin(e.t*2.2) * 2, -LIMIT, LIMIT);
      } else if (e.kind === 'ostrich') {
        e.z += (speed + 5) * .82 * dt; e.x = clamp(e.baseX + Math.sin(e.t*3) * 1.5, -LIMIT, LIMIT);
        e.y = 0;
      } else e.z += speed * (e.kind === 'barrel' ? 1 : .92) * dt;
      const p = e.obj.position; p.set(e.x, e.y, e.z);
      if (e.kind === 'bird' && !e.boss) { p.y += Math.sin(e.t*7)*.18; e.obj.rotation.z = Math.sin(e.t*2.5)*.12; e.obj.rotation.x = e.locked ? .4 : .08; }
      e.punch -= dt; e.obj.scale.setScalar(e.punch > 0 ? 1.12 : 1);
      if (e.marker) e.marker.position.set(e.x, .05, e.z);
      if (!e.boss) {
        if (Math.abs(e.z) < CAR_HL && Math.abs(e.x - car.x) < CAR_HW + e.hw - .2 && e.y < 2.6 && !(st.air > 0 && e.y < 1.2)) {
          if (e.kind === 'barrel') { hurt(); if (st.over) return; explode(e); continue; }
          if (st.nitro > 0) { damage(e, 99); SH.audio.sfx('crash'); continue; }
          hurt(); if (st.over) return;
          enemies.splice(enemies.indexOf(e),1); release(e.obj); if (e.marker) fxGroup.remove(e.marker); sparks(e.x, 1, e.z, 6); SH.audio.sfx('crash');
        } else if (e.z > 6) { enemies.splice(enemies.indexOf(e),1); release(e.obj); if (e.marker) fxGroup.remove(e.marker); }
      }
    }
    if (st.over) return;

    // bullets
    for (const b of [...bullets]) {
      const p = b.obj.position, e = b.target && !b.target.dead && enemies.includes(b.target) ? b.target : null;
      if (e) aim.set(e.x, e.y + (e.boss ? e.obj.userData.size?.y * .45 || 2 : .8), e.z); else aim.set(b.x, p.y, -80);
      dir.subVectors(aim, p); const d = dir.length(), mv = b.speed * dt;
      let gone = false;
      if (d <= mv + (e ? e.hw * .5 : .5)) { gone = true; if (e) hitBy(b, e, { x:e.x, y:e.y + 1, z:e.z }); else if (b.splash) hitBy(b, null, aim); }
      else { dir.divideScalar(d); p.addScaledVector(dir, mv); b.obj.quaternion.setFromUnitVectors(Z, dir); }
      if (!gone && !e && b.splash && p.z < -55) { gone = true; hitBy(b, null, p); }
      if (gone || p.z < -75 || p.z > 5) { bullets.splice(bullets.indexOf(b),1); release(b.obj); }
      if (st.over) return;
    }

    // hazards
    for (const hz of [...hazards]) {
      hz.z += (hz.vz ?? speed) * dt * (hz.kind !== 'bridge' && hz.vz && st.nitro > 0 ? 1.6 : 1);
      if (hz.kind === 'bridge') {
        hz.obj.position.set(0, 0, hz.z);
        const ramp = hz.z + 2.6;
        if (!st.air && !hz.used && ramp > -1.6 && ramp < 1.6 && (Math.abs(car.x - hz.lane) < 1.9 || st.nitro > 0)) { hz.used = true; jump(); }
        if (!st.air && !hz.used && !hz.fell && hz.z - 1.6 > -1.2) {   // pani mein gire
          hz.fell = true; SH.audio.sfx('splash'); sparks(car.x, .4, -1, 16, 8); ride.vy -= 3; events('quake', .8); hurt(); if (st.over) return;
        }
        if (hz.z > 3) hz.passed = true;
        if (hz.z > 12) removeHazard(hz);
        continue;
      }
      if (hz.kind === 'slide') {
        hz.x += hz.vx * dt * (st.nitro > 0 ? 1.6 : 1); const u = hz.obj.children[0]; u.rotation.z -= hz.vx * dt * .6; u.rotation.x += dt * 4;
        if (!hz.entered && Math.abs(hz.x) < 7) { hz.entered = true; SH.audio.sfx('boom'); events('quake', .8); }
        if (hz.entered) sparks(hz.x, .5, hz.z - .5, 1, 3);
      }
      if (hz.kind === 'rock') {
        if (hz.y > .15) { hz.vy = (hz.vy || 0) - 30 * dt; if (hz.z > (hz.fallAt ?? -50)) hz.y = Math.max(.15, hz.y + hz.vy * dt); else hz.vy = 0; if (hz.y <= .15) land(hz); }
        else hz.obj.children[0].rotation.x += dt * (hz.spin || 2);
        if (hz.marker) { hz.marker.position.z = hz.z; hz.marker.scale.x = hz.marker.scale.z = 2.6 + Math.sin(st.time*10)*.4; }
      }
      hz.obj.position.set(hz.x, hz.y, hz.z);
      if (Math.abs(hz.z) < CAR_HL + hz.hl - .2 && Math.abs(hz.x - car.x) < CAR_HW + hz.hw - .2 && hz.y < 2) {
        const took = hurt(); if (st.over) return;
        if (took || st.shield > 0 || st.nitro > 0) { sparks(hz.x, 1, hz.z, 8); SH.audio.sfx('crash'); removeHazard(hz); continue; }
      }
      if (hz.z > 3) hz.passed = true;
      if (hz.z > 6) removeHazard(hz);
    }

    // boxes
    for (const k of [...pickups]) {
      k.z += speed * dt; k.obj.position.z = k.z; k.obj.children[0].rotation.y += dt * 2.5;
      const got = Math.abs(k.z) < CAR_HL + .5 && Math.abs(k.x - car.x) < CAR_HW + .7;
      if (got) {
        if (st.lives < st.maxLives) { st.lives++; events('toast','+1 life'); } else events('toast','+' + addCoins(10) + ' coins');
        SH.audio.sfx('pickup'); S.progress('box'); S.write(); events('hud');
      }
      if (got || k.z > 7) { pickups.splice(pickups.indexOf(k),1); release(k.obj); }
    }

    if (st.bossDone && (st.endT -= dt) <= 0) finish(true);
    events('frame');
  }

  // patthar zameen par gira: dhamaka, poori screen hilti hai, gaari uchhalti hai
  function land(h) {
    sparks(h.x, .3, h.z, h.sky ? 12 : 4, 4);
    if (h.sky) { boomAt(h.x, .8, h.z, 4); SH.audio.sfx('boom'); SH.audio.sfx('crash'); vibrate(180); events('quake', 1); ride.vy += 1.8; ride.vr += (h.x < car.x ? 1 : -1) * .5; }
    else if (h.z > -35) { SH.audio.sfx('crash'); events('quake', .3); }
  }

  const big = e => e.kind === 'troll' || e.kind === 'brute';
  function updateBoss(e, dt) {
    const enraged = e.hp < e.maxHp * .5;
    const baseZ = e.ground ? -23 : -21, baseY = e.ground ? 0 : 2.4;
    if (e.mode === 'enter') { e.z += 22 * dt; if (e.z >= baseZ) { e.z = baseZ; e.mode = 'fight'; } }
    else if (e.mode === 'fight') {
      e.x += (Math.sin(e.t * (enraged ? 1.3 : .9)) * 3.3 - e.x) * Math.min(1, dt*2);
      e.y = baseY + (e.ground ? 0 : Math.sin(e.t*2.5) * .5);
      if ((e.attack -= dt) <= 0) {
        e.attack = Math.max(1.15, (3 - st.cfg.n * .03) * (big(e) ? .74 : .84)) * (enraged ? .78 : 1);
        if (big(e) && e.pattern % 4 === 0) e.extra = .6;   // giant ek ke baad doosra patthar bhi phenkta hai
        const n = e.pattern++ % 4;
        if (n === 1 && st.cfg.n >= 4) { // do lane, ek khali
          const gap = (Math.random()*3|0) - 1;
          for (const lane of [-1,0,1]) if (lane !== gap) throwRock(lane * 3, e);
        } else if (n === 2 && st.cfg.n >= 2) { // jhapatta
          e.mode = 'warn'; e.wait = 1; e.tx = car.x; e.strike = new T.Mesh(markerGeo, strikeMat); e.strike.scale.set(4,1,30); e.strike.position.set(e.tx,.07,-9); fxGroup.add(e.strike);
          events('warn', { title:'ATTACK! MOVE AWAY', sub:side(e.tx) }); SH.audio.sfx('alarm');
          if (big(e)) e.obj.userData.play(/Idle/);
          if (e.kind === 'ostrich') e.obj.userData.play(/Peck/, true);
        } else if (n === 3 && e.kind !== 'ostrich') { spawnFlyer(-3); spawnFlyer(3); }
        else throwRock(clamp(car.x, -LIMIT, LIMIT), e);
        if (big(e) && e.mode === 'fight') { e.obj.userData.play(/Attack|Punch/, true); SH.audio.sfx('troll_hit'); e.swingT = 1.05; events('quake', .4); }
      }
      if (e.extra > 0 && (e.extra -= dt) <= 0 && e.mode === 'fight' && st.cfg.n >= 10) throwRock(clamp(car.x, -LIMIT, LIMIT), e);
      if (e.swingT > 0 && (e.swingT -= dt) <= 0 && e.mode === 'fight') e.obj.userData.play(/Walk|Run/);
    } else if (e.mode === 'warn') {
      e.x += (e.tx - e.x) * Math.min(1, dt*5);
      if ((e.wait -= dt) <= 0) { e.mode = 'charge'; e.struck = false; events('quake', big(e) ? .7 : .35); if (big(e)) { e.obj.userData.play(/Run/); SH.audio.sfx('troll_roar'); } if (e.kind === 'ostrich') e.obj.userData.play(/^Run$/); e.swung = false; if (e.kind === 'ghost') e.obj.userData.play(/Headbutt|Fast/); }
    } else if (e.mode === 'charge') {
      e.z += 30 * dt; e.y += (0 - e.y) * Math.min(1, dt*5);
      if (big(e) && !e.swung && e.z > -12) { e.swung = true; e.obj.userData.play(/Attack|Punch/, true); }
      if (!e.struck && e.z > -3 && Math.abs(e.x - car.x) < CAR_HW + e.hw - .5) { e.struck = true; hurt(); if (st.over) return; }
      if (e.z >= -2) { e.mode = 'back'; if (e.strike) { fxGroup.remove(e.strike); e.strike = null; } if (e.kind === 'ghost') e.obj.userData.play(/Flying_Idle/); if (big(e)) e.obj.userData.play(/Walk|Run/); }
    } else if (e.mode === 'back') {
      e.z -= 22 * dt; e.y += (baseY - e.y) * Math.min(1, dt*3); if (e.z <= baseZ) { e.z = baseZ; e.mode = 'fight'; }
    }
    if (e.kind === 'bird') { e.obj.rotation.z = Math.sin(e.t*2)*.1; e.obj.rotation.x = e.mode === 'charge' ? .5 : .1; }
    if (e.kind === 'ostrich') e.obj.userData.mixer.timeScale = e.mode === 'charge' ? 1.3 : e.mode === 'warn' ? 1 : .8;
    if (e.dead && e.strike) fxGroup.remove(e.strike);
  }
  function throwRock(x, e) {
    const h = addHazard('rock', 'rock', { x, z:e.z + 2, y:5, hw:.75, hl:.7, spin:6, fallAt:-99, vz: 17 + st.cfg.n * .2 });
    h.marker = new T.Mesh(markerGeo, markerMat); h.marker.scale.set(3,1,3); h.marker.position.set(x,.06,h.z); fxGroup.add(h.marker);
  }

  return { init, revive, REVIVE, buildCar, carAssets, stats, officerTick, setShadows, equip, assetsFor, start, stop, update, steerBy, usePower, state:st, car,
    set firing(v) { st.firing = v && st.running; },
    set targetX(v) { car.tx = clamp(v, -LIMIT, LIMIT); },
    get lists() { return { enemies, hazards, bullets, pickups, debris }; },
    pause(v) { if (!st.over && st.cfg) { st.running = !v; if (v) st.firing = false; } } };
})();
