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
    SH.sky.init(scene, car.group, lights); SH.fx.init(scene);
    for (const [k, file] of [['pit','pothole'],['oil','oil']]) {
      const map = new T.TextureLoader().load(`ui/${file}.webp`, t => { t.needsUpdate = true; }); map.encoding = T.sRGBEncoding;
      decal[k] = new T.MeshLambertMaterial({ map, transparent:true, depthWrite:false, emissive:k === 'oil' ? 0x14161c : 0x000000 });
    }
    lavaGlow = new T.MeshBasicMaterial({ map:glowTexture('rgba(255,235,90,1)','rgba(255,40,0,0)'), transparent:true, depthWrite:false });
    fireMat = new T.SpriteMaterial({ map:boomMap, transparent:true, depthWrite:false, blending:T.AdditiveBlending, opacity:.85 });
    magma = new T.MeshBasicMaterial({ color:0xff6a10 }); crust = new T.MeshLambertMaterial({ color:0x2a1a14, emissive:0x501400 });
    for (const x of [-.55, .55]) { const s = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(190,240,255,1)','rgba(30,120,255,0)'), blending:T.AdditiveBlending, depthWrite:false, transparent:true })); s.position.set(x, .7, 2); s.visible = false; car.group.add(s); jets.push(s); }
  }
  function setShadows(v) { shadow = v; }

  // ---- car aur gun ----
  function equip(ci = S.data.car, gi = S.data.gun, ride = st.river ? SH.BOAT : null) {
    const c = ride || SH.CARS[ci];
    car.body.clear(); const built = buildCar(ride || ci, gi, shadow); car.body.add(built.group); car.wheels = built.wheels; car.tpl = built.tpl;
    // nuqsaan dikhane ke liye is gaari ke apne material
    const own = new Map(); car.paint = []; car.glowList = []; car.lit = false;
    built.group.traverse(o => { if (!o.isMesh) return; let m = own.get(o.material); if (!m) { m = o.material.clone(); own.set(o.material, m); car.paint.push([m, o.material.color.clone()]); car.glowList.push([m, m.emissive ? m.emissive.clone() : null]); } o.material = m; });
    car.hurtLook = 0; SH.fx.bind(car.body, built.body, built.tpl, !!c.boat);
    if (!car.blob) { car.blob = new T.Mesh(markerGeo, shadowMat); car.blob.scale.set(3.4, 1, 5); car.blob.position.y = .04; car.group.add(car.blob); }
    // har pahiye ki jagah (suspension ke liye)
    for (const w of car.wheels) w.userData.y0 = w.position.y;
    car.points = car.wheels.length === 4 ? car.wheels.map(w => [w.position.x, w.position.z]) : [[-.8,-1.2],[.8,-1.2],[-.8,1.2],[.8,1.2]];
    car.ground = car.points.map(() => 0);
    car.gun = built.gun; car.muzzle = built.muzzle; car.gunZ = built.gunZ; car.blob.visible = !c.boat;
    flash.position.copy(car.muzzle);
    seatDriver(c);
    car.carIndex = ci; car.gunIndex = gi;
  }

  const skinMats = new Map();
  const fitted = slot => SH.PARTS.find(p => p.id === S.data.parts.on[slot]);
  // gaari + lage hue parts + gun. Khel aur garage dono yahi istemal karte hain
  function buildCar(ci, gi, cast = false) {
    const c = typeof ci === 'object' ? ci : SH.CARS[ci], G = SH.GUNS[gi], group = new T.Group();
    const tpl = A.template(c.id, { length:c.len || 3.7, yaw:c.yaw, std:true, wheels:!c.boat && !c.tracks });
    const body = A.instance(tpl, { shadow:cast }); group.add(body);
    const tint = (root, hex, glow) => { if (hex === 0xffffff) return; root.traverse(o => { if (!o.isMesh) return; const key = o.material.uuid + hex;
      if (!skinMats.has(key)) { const m = o.material.clone(); m.color.multiply(new T.Color(hex)); if (glow) m.emissive.set(glow); skinMats.set(key, m); } o.material = skinMats.get(key); }); };
    if (!c.boat) tint(body, SH.PAINTS[S.data.paint][1]);
    let wheels = body.userData.wheels;
    const tyre = !c.boat && fitted('tyre');
    if (tyre && wheels.length) wheels.forEach((w, i) => {
      const r = tpl.wheels[i].radius; w.clear();
      const t = A.instance(A.template(tyre.model, { height:r * 2.04 }), { shadow:cast }); t.position.y = -r * 1.02;
      if (w.position.x < 0) t.rotation.y = Math.PI;
      w.add(t);
    });
    const front = !c.boat && fitted('bumper');
    if (front) { const b = A.instance(A.template(front.model, { length:tpl.size.x * .82 }), { shadow:cast }); b.position.set(0, .36, -tpl.size.z / 2 + .08); group.add(b); }
    const wing = !c.boat && fitted('spoiler');
    if (wing) { const b = A.instance(A.template(wing.model, { length:tpl.size.x * .68 }), { shadow:cast }); const z = tpl.size.z * .36;
      body.updateMatrixWorld(true);   // piche ki chhat ki oonchai naap kar spoiler wahin rakho
      const hits = [-.5, 0, .5].map(x => new T.Raycaster(new T.Vector3(x, 9, z), new T.Vector3(0, -1, 0)).intersectObject(body, true)[0]).filter(Boolean);
      b.position.set(0, (hits.length ? Math.max(...hits.map(h => h.point.y)) : tpl.size.y * .6) - .05, z); group.add(b); }
    const gun = A.instance(A.template(G.model, { length:G.len }), { shadow:cast });
    tint(gun, SH.SKINS[S.data.skin][1], SH.SKINS[S.data.skin][2]);
    // gun ka dasta chhat ke andar, taake hawa mein na lage
    let h = c.gunAt ? c.gunAt[0] : tpl.size.y - gun.userData.size.y * .22 - .06; const gz = c.gunAt ? c.gunAt[1] : c.tracks ? .35 : .1;
    if (c.tracks) {   // tank: gun theek turret ke upar (antenna ki oonchai nahi)
      body.updateMatrixWorld(true);
      const hit = new T.Raycaster(new T.Vector3(0, 9, gz), new T.Vector3(0, -1, 0)).intersectObject(body, true)[0];
      if (hit) h = hit.point.y - .08;
    }
    gun.position.set(0, h, gz); group.add(gun);
    const muzzle = new T.Vector3(0, h + gun.userData.size.y * .7, gz - gun.userData.size.z / 2);
    return { group, body, wheels, gun, muzzle, tpl, gunZ:gz };
  }
  // is gaari/gun/parts ke liye kaun si files chahiye
  const carAssets = (ci = S.data.car, gi = S.data.gun) => [SH.CARS[ci].id, SH.GUNS[gi].model, ...Object.values(S.data.parts.on).map(id => SH.PARTS.find(p => p.id === id).model)];
  const stats = c => ({ handling:(c.handling + (S.data.parts.on.tyre === 'racing' ? 2 : 0)) * (1 + .12 * S.data.up.grip), lives:c.lives + (S.data.parts.on.tyre === 'truck' ? 1 : 0) + S.data.up.armor,
    bonus:c.bonus + (S.data.parts.on.spoiler ? .15 : 0) });

  // ---- driver: khuli gaari mein baitha, band gaari ho to menu mein saath khara ----
  const OFFICER = 1.65;
  let officer = null;
  function seatDriver(c) {
    const model = 'driver_' + S.data.driver;
    if (officer && officer.userData.model !== model) { if (officer.parent) officer.parent.remove(officer); officer = null; }
    if (!officer) { officer = A.animated(model, OFFICER, shadow, 'skin'); officer.userData.model = model; }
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
    if (o.userData.lit) light(o, false);
    o.userData.type = type; o.visible = true; o.position.set(0,0,0); o.rotation.set(0,0,0); o.scale.setScalar(1);
    scene.add(o); return o;
  }
  function light(o, on) { o.userData.lit = on; SH.fx.glow(o.userData.glow, on, 0x9a3020); }
  function release(o) { if (o.userData.restore) { o.userData.restore(); o.userData.restore = null; } scene.remove(o); const l = pool.get(o.userData.type); if (l && l.length < 24) l.push(o); }
  const HEIGHT = { ghost:1.7, zombie:2.3, zombie_green:2.2, zombie_skel:2.3, zombie_skel2:2.3 };
  // parinde paron ki chorai se, ostrich oonchai se
  const RIG = { bird_gull:['span', 3.2, 6], bird_goose:['span', 3.4, 1], ostrich:['skin', 2.8, 1], bird_eagle:['span', 3.8, 1], z_wasp:['skin', 1.8, 1] };
  // janwar (Quaternius, CC0): oonchai, taqat
  // machhliyan: [oonchai, chhalang]
  const FISH = { z_shark:[1.9, 1], z_dolphin:[1.3, 2], z_whale:[3.2, 1.5] };
  const BEAST = { z_bull:[2.4, 3.2], z_cow:[2.3, 3], z_horse:[2.6, 2.6], z_donkey:[2.1, 2.2], z_stag:[2.7, 2.6], z_deer:[2.2, 1.8], z_wolf:[1.9, 1.6], z_husky:[1.85, 1.4], z_fox:[1.3, 1], z_alpaca:[2.4, 2],
    z_snake:[1.7, .9], z_spider:[1.3, 1.1], z_rat:[1.1, .7], z_frog:[1.3, .8], z_raptor:[2.5, 2], z_stego:[3, 3.8], z_apato:[5.2, 6], z_para:[3, 3], z_shiba:[1.4, 1] };
  const beastList = i => [...new Set([...SH.BEASTS[i].run, ...SH.BEASTS[i].side])];
  function beast(type) {
    const o = A.animated(type, BEAST[type][0], shadow, 'skin'); o.userData.mixer.update(Math.random());
    return o;
  }
  // sarak ke kinare chalte phirte janwar: sirf manzar, takrate nahi
  const roam = []; let roamT = 2;
  // ---- zone: level ke har hisse mein naya ilaqa (gaon, shehar, qila, arena) ----
  // [naam, [model, lambai], sarak se doori, fasla, ghoomna]
  const ZONES = {
    village:{ name:'VILLAGE', items:[['q_house1',5.5,11],['q_stall1',3,8.4],['q_inn',6.5,11.5],['q_stall2',3,8.4],['q_house3',5.5,11],['q_mill',6.5,12]], gap:9 },
    city:   { name:'CITY',    items:[['q_tall1',9,13],['q_lamp',.8,7.6],['q_tall2',8,12.5],['q_lamp',.8,7.6],['q_tall3',8,12.5]], gap:8 },
    fort:   { name:'FORT',    items:[['q_wall',7,10],['q_wall',7,10],['q_tower',4,10],['q_wall',7,10],['q_watch',3.2,9]], gap:6.6 },
    arena:  { name:'ARENA',   items:[['q_wall',7,9.4],['q_banner',1.8,8],['q_wall',7,9.4],['q_watch',3.2,8.6],['q_wall',7,9.4],['q_tower',4,9.6]], gap:4.6 }
  };
  const ZONE_LIST = ['village','city','fort','arena'], ZONE_MODELS = ['q_gate', ...new Set(Object.values(ZONES).flatMap(z => z.items.map(i => i[0])))];
  const props = []; let zone = '', zoneRun = 0, zoneN = 0;
  function prop(type) {
    const it = Object.values(ZONES).flatMap(z => z.items).find(i => i[0] === type);
    return A.instance(A.template(type, type === 'q_gate' ? { length:19 } : { length:it[1] }), { shadow:false });
  }
  function zoneName() {
    if (st.river) return '';
    if (st.boss) return 'arena';
    const k = st.endless ? Math.floor(st.time / 60) % 5 : Math.floor(st.dist / st.cfg.len * 5);
    return k ? ZONE_LIST[(k - 1 + st.level + (st.zoneShift ??= Math.random() * 4 | 0)) % 4] : '';
  }
  function zoneTick(dt, speed) {
    const now = zoneName();
    if (now !== zone) {
      zone = now; zoneRun = 0; zoneN = 0;
      if (zone) {
        if (!['pul', 'ghati', 'patthar'].includes(W.kindAt(-88))) events('toast', ZONES[zone].name + ' ZONE');
        const o = make('q_gate'); o.position.set(0, -.2, -85); props.push(o); SH.audio.sfx('gong');
      }
    }
    if (zone && (zoneRun -= speed * dt) <= 0 && !['pul', 'ghati', 'patthar'].includes(W.kindAt(-88))) {
      const z = ZONES[zone]; zoneRun = z.gap;
      for (const side of [-1, 1]) {
        const [type, , x] = z.items[(zoneN + (side > 0 ? 2 : 0)) % z.items.length], o = make(type);
        o.position.set(side * x, 0, -88); o.rotation.y = -side * Math.PI / 2; props.push(o);
      }
      zoneN++;
    }
    for (const o of [...props]) { o.position.z += speed * dt; if (o.position.z > 12) { props.splice(props.indexOf(o), 1); release(o); } }
  }
  // tufan mein bijli sarak par bhi girti hai: pehle nishan, phir 1.3 second baad bijli
  let strike = null, strikeT = 15;
  function strikeTick(dt, speed) {
    if (SH.sky.mode !== 'storm' || st.over) return;
    if (!strike && (strikeT -= dt) <= 0) {
      strikeT = rnd(13, 20);
      const x = clamp(car.x + rnd(-.5, .5), -LIMIT, LIMIT), o = new T.Mesh(ringGeo, ringMat);
      o.position.set(x, .12, -1.5); fxGroup.add(o); strike = { o, x, t:1.3 };
      events('warn', { title:'LIGHTNING!', sub:'MOVE!' }); SH.audio.sfx('alarm'); vibrate(60);
    }
    if (strike) {
      strike.t -= dt; strike.o.scale.setScalar(1 + Math.sin(strike.t * 22) * .12);
      if (strike.t <= 0) {
        const x = strike.x; fxGroup.remove(strike.o); strike = null;
        SH.sky.bolt(x, -1.5); SH.audio.sfx('thunder'); sparks(x, .4, -1.5, 14, 8); events('quake', .7);
        if (Math.abs(car.x - x) < 1.3) hurt();
      }
    }
  }
  const ringGeo = new T.RingGeometry(.7, 1.3, 28).rotateX(-Math.PI / 2), ringMat = new T.MeshBasicMaterial({ color:0x9fd8ff, transparent:true, opacity:.85, depthWrite:false });
  // naya ilaqa: door se darwaza aata hai, gaari guzre to naam dikhta hai
  function areaTick() {
    if (st.river) return;
    const far = W.kindAt(-86), near = W.kindAt(0);
    if (st.kindFar && far !== st.kindFar && !st.boss) { const o = make('q_gate'); o.position.set(0, -.2, -80); props.push(o); }
    if (st.kindNear && near !== st.kindNear) { const id = near === 'base' ? 'tooti' : near; events('area', { title:SH.ROADS.find(r => r[0] === id)[1], sub:'New area' }); }
    st.kindFar = far; st.kindNear = near;
  }
  function roamers(dt, speed) {
    areaTick(); zoneTick(dt, speed); strikeTick(dt, speed);
    if ((roamT -= dt) <= 0 && roam.length < 3 && !st.river && !zone) {
      roamT = rnd(3, 6);
      const list = SH.BEASTS[st.cfg.area].side, type = list[Math.random() * list.length | 0], side = Math.random() < .5 ? -1 : 1;
      const o = make(type); o.position.set(side * rnd(6.3, 7.8), 0, -75); o.rotation.y = -side * rnd(.6, 1.6);
      o.userData.play(Math.random() < .5 ? /Eating/ : /Idle/); roam.push(o);
    }
    if (st.river) river(dt, speed);
    leapTick(dt, speed);
    for (const o of [...roam]) { o.userData.mixer.update(dt); o.position.z += speed * dt; if (o.position.z > 8) { roam.splice(roam.indexOf(o), 1); release(o); } }
  }
  const clearRoam = () => { props.forEach(release); props.length = 0; zone = ''; strike = null; strikeT = 15; roam.forEach(release); roam.length = 0; roamT = 2; leaps.forEach(f => release(f.o)); leaps.length = 0; leapT = 2; sharkT = 6; };
  const leaps = []; let leapT = 2, sharkT = 6;
  function fish(type) {
    const [h, , ] = FISH[type], o = A.animated(type, h, shadow, 'skin'); o.userData.mixer.update(Math.random()); return o;
  }
  function river(dt, speed) {
    if ((leapT -= dt) <= 0 && leaps.length < 3) {
      leapT = rnd(1.5, 3.5);
      const type = Math.random() < .15 ? 'z_whale' : Math.random() < .7 ? 'z_dolphin' : 'z_shark', side = Math.random() < .5 ? -1 : 1, o = make(type);
      o.position.set(side * (type === 'z_whale' ? rnd(10, 13) : rnd(6, 9)), -3, rnd(-55, -25)); o.userData.play(/Swim/); leaps.push({ o, t:0, dur:rnd(1.4, 2), top:FISH[type][1] });
    }
    if ((sharkT -= dt) <= 0) {
      sharkT = rnd(4, 7);
      const e = addEnemy('beast', 'z_shark', { x:rnd(-LIMIT+.6, LIMIT-.6), y:-.35, z:-68, hp:st.cfg.enemyHp * 2, hw:.8, coin:4, pts:30 });
      e.baseX = e.x; e.obj.userData.play(/Swim/);
      events('warn', { title:'SHARK!', sub:side(e.x) });
    }
  }
  function leapTick(dt, speed) {
    for (const f of [...leaps]) {
      f.t += dt; const k = f.t / f.dur; f.o.userData.mixer.update(dt);
      f.o.position.y = -2.5 + Math.sin(k * Math.PI) * (2.5 + f.top); f.o.position.z += speed * dt; f.o.rotation.x = -Math.cos(k * Math.PI) * .7;
      if (k >= 1 || f.o.position.z > 8) { leaps.splice(leaps.indexOf(f), 1); f.o.rotation.x = 0; release(f.o); }
    }
  }
  function rigged(model, size) {
    const [fit, , rate] = RIG[model], o = A.animated(model, size, shadow, fit);
    o.userData.mixer.timeScale = rate; o.userData.play(model === 'ostrich' ? /^Run$/ : /Fly/); o.userData.mixer.update(Math.random());
    return o;
  }
  function factory(type) {
    if (type.startsWith('boss:')) {
      const b = SH.boss(+type.slice(5)); 
      if (['ghost','brute','troll','heli'].includes(b.kind)) return A.animated(b.model, b.h, shadow, b.model.startsWith('z_') ? 'skin' : undefined);
      return rigged(b.model, b.kind === 'bird' ? b.h * 1.65 : b.h);
    }
    if (RIG[type]) return rigged(type, RIG[type][1]);
    if (ZONE_MODELS.includes(type)) return prop(type);
    if (FISH[type]) return fish(type);
    if (BEAST[type]) return beast(type);
    if (type === 'ghost' || type.startsWith('zombie')) return A.animated(type, HEIGHT[type], shadow);
    const spec = { rock:{height:1.7}, wall:{length:3}, roadblock:{length:3.4}, lifebox:{height:1.2}, bullet:{length:1}, debris_nut:{length:.16}, debris_bolt:{length:.24}, debris_plate:{length:.55}, debris_tire:{length:.6}, debris_shell:{height:.26}, k_door:{height:1}, k_bumper:{length:1.7}, x_wreck:{length:3.2}, x_couch:{length:2.7} }[type];
    if (type.startsWith('ammo:')) {
      const a = SH.AMMO[type.slice(5)], g = new T.Group();
      const m = A.instance(A.template(a.model, a.stand ? { height:a.size } : { length:a.size }));
      if (a.stand) m.rotation.x = -Math.PI/2; else m.position.y = -m.userData.size.y / 2;
      g.add(m);
      const glow = new T.Sprite(new T.SpriteMaterial({ map:glowTexture(`rgba(${a.color},.95)`, `rgba(${a.color},0)`), blending:T.AdditiveBlending, depthWrite:false, transparent:true }));
      glow.scale.set(1,1,1); glow.position.z = a.size * .5; g.add(glow);
      [[1.1,.55],[1.75,.36],[2.35,.22]].forEach(([z, w]) => { const t = new T.Sprite(glow.material); t.position.z = z; t.scale.set(w, w, 1); g.add(t); });
      return g;
    }
    if (type === 'barrel') { const g = new T.Group(), m = A.instance(A.template('a_Barrel', { height:1.5 }), { shadow });
      m.traverse(x => { if (x.isMesh) { x.material = redden(x.material); } }); g.add(m); return g; }
    if (type === 'bomb') { const g = new T.Group(), m = A.instance(A.template('gun_bomb', { height:1.25 }), { shadow }); g.add(m);
      const glow = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(255,60,30,1)','rgba(255,60,30,0)'), depthWrite:false, transparent:true })); glow.position.y = 1.35; glow.scale.set(.9,.9,1); g.add(glow); return g; }
    if (type === 'boulder') { const g = new T.Group(), m = A.instance(A.template('rock', { height:3 }), { shadow }); m.position.y = -1.5;
      m.traverse(x => { if (x.isMesh) x.material = snowMat; }); const spin = new T.Group(); spin.add(m); spin.position.y = 1.5; g.add(spin); return g; }
    if (type === 'bridge') return bridge();
    if (type.startsWith('traf:')) return liveCar(type.slice(5));
    if (type === 'pit' || type === 'oil') { const g = new T.Group(), m = new T.Mesh(markerGeo, decal[type]); m.scale.set(type === 'pit' ? 3.6 : 4, 1, type === 'pit' ? 2.8 : 3.2); m.position.y = type === 'pit' ? .13 : .12; g.add(m); return g; }
    if (type === 'lava') return lavaPit();
    if (type === 'heap') { const g = new T.Group(); [['y_chunks',.5,-.5,0],['y_chunks',.36,.55,.3],['y_planks',.2,.1,-.45]].forEach(([n,h,x,z], i) => { const m = A.instance(A.template(n, { height:h })); m.traverse(o => { if (o.isMesh) o.material = n === 'y_planks' ? wood : edge; }); m.position.set(x, 0, z); m.rotation.y = i * 2.1; g.add(m); }); return g; }
    if (type.startsWith('crash:')) return crashCar(type.slice(6));
    if (type === 'gun_smoke') {
      const g = new T.Group(), mat = new T.SpriteMaterial({ map:SH.fx.smokeMap(), color:0x4a4a52, transparent:true, depthWrite:false, rotation:rnd(0, 6) });
      const m = new T.Sprite(mat); m.scale.set(1.5, 1.5, 1); g.add(m); g.userData.mat = mat; return g;
    }
    if (type === 'coin') { const g = new T.Group(), c = new T.Group(), gold = new T.MeshLambertMaterial({ color:0xffc31f, emissive:0x6a4200 });
      const disc = new T.Mesh(new T.CylinderGeometry(.48,.48,.12,20), gold); disc.rotation.x = Math.PI/2; c.add(disc, new T.Mesh(new T.TorusGeometry(.46,.09,8,24), gold)); c.position.y = .8; g.add(c); return g; }
    if (type === 'magnet') { const g = new T.Group(), c = new T.Group(), red = new T.MeshLambertMaterial({ color:0xff3b30, emissive:0x550a05 }), tip = new T.MeshLambertMaterial({ color:0xeeeeff, emissive:0x333344 });
      c.add(new T.Mesh(new T.TorusGeometry(.6,.22,10,24,Math.PI), red)); for (const x of [-.6,.6]) { const m = new T.Mesh(new T.CylinderGeometry(.22,.22,.45,12), tip); m.position.set(x,-.22,0); c.add(m); } c.position.y = 1.2; g.add(c); return g; }
    if (type === 'lifebox') { const g = new T.Group(), m = A.instance(A.template('lifebox', spec), { shadow });
      const green = new T.MeshLambertMaterial({ color:0x35e05a, emissive:0x0c5a1c });
      m.traverse(x => { if (x.isMesh) x.material = green; }); g.add(m);
      const halo = new T.Sprite(new T.SpriteMaterial({ map:glowTexture('rgba(80,255,120,.7)','rgba(80,255,120,0)'), depthWrite:false, transparent:true })); halo.scale.set(3,3,1); halo.position.y = .6; g.add(halo); return g; }
    const g = new T.Group(); g.add(A.instance(A.template(type === 'debris_shell' ? 'bullet' : type, spec), { shadow })); return g;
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

  const WRECKS = ['x_wreck','x_truck','x_armored','car_soviet','car_stylized','car_adventure','kc_taxi','kc_sedan_sports','kc_van','kc_truck','kc_suv'], burnt = new Map();
  const burn = m => { let b = burnt.get(m); if (!b) { b = m.clone(); b.color.multiplyScalar(.6); burnt.set(m, b); } return b; };
  function crashCar(name) {
    const info = name === 'v_boat' ? SH.BOAT : SH.CARS.find(c => c.id === name);
    const m = A.instance(A.template(name, info ? { length:3.6, yaw:info.yaw, std:true, wheels:!info.boat } : { length:3.6 }), { shadow:false });
    if (name !== 'x_wreck') m.traverse(x => { if (x.isMesh) x.material = Array.isArray(x.material) ? x.material.map(burn) : burn(x.material); });
    const g = new T.Group(), tilt = new T.Group(); tilt.add(m); g.add(tilt);
    const box = new T.Box3().setFromObject(g); g.userData.half = [(box.max.x - box.min.x) / 2, (box.max.z - box.min.z) / 2];
    // ukhre hue purze aur engine se uthta dhuan
    if (name !== 'v_boat') [['debris_tire', .7, -1.35, .9], ['debris_plate', .7, 1.3, -1.1], ['debris_bolt', .45, .9, 1.7]].forEach(([n, len, x, z]) => {
      const d = A.instance(A.template(n, { length:len })); d.position.set(x, .02, z); d.rotation.y = x + z; g.add(d);
    });
    g.userData.puffs = [0, 1, 2].map(() => { const q = make('gun_smoke'); g.add(q); return q; });
    return g;
  }
  // ---- lava: zameen phat-ti hai, aag upar uthti aur wapas girti hai ----
  const decal = {};
  let lavaGlow, fireMat, magma, crust;
  function lavaPit() {
    const g = new T.Group(), disc = new T.Mesh(markerGeo, lavaGlow); disc.scale.set(3.6, 1, 3); disc.position.y = .14; g.add(disc);
    for (let i = 0; i < 9; i++) { const m = A.instance(A.template('rock', { height:.3 + (i % 3) * .1 })); m.traverse(o => { if (o.isMesh) o.material = crust; });
      const a = i / 9 * 6.283; m.position.set(Math.cos(a) * 1.25, -.05, Math.sin(a) * .95); m.rotation.y = a * 3; g.add(m); }
    const fire = [0,1,2,3].map(() => { const s = new T.Sprite(fireMat); g.add(s); return s; });
    const balls = [0,1,2,3].map(() => { const m = A.instance(A.template('rock', { height:.34 })); m.traverse(o => { if (o.isMesh) o.material = magma; }); g.add(m); return m; });
    g.userData.fire = fire; g.userData.balls = balls; return g;
  }
  function lavaTick(h) {
    const u = h.obj.userData, up = Math.max(0, Math.sin(h.t * 4));
    u.fire.forEach((s, i) => { const k = (i + 1) / 4; s.position.set(Math.sin(h.t * 7 + i * 2) * .25, .25 + up * 3.4 * k, 0); const w = (1.9 - k) * (.6 + up * .8); s.scale.set(w, w * 1.25, 1); });
    u.balls.forEach((m, i) => { const a = (h.t * .9 + i / 4) % 1; m.position.set((i - 1.5) * .55 * a * 1.6, Math.sin(a * Math.PI) * (2.4 + i * .5), Math.sin(i * 4) * a); m.rotation.x = a * 9; });
  }
  function spawnLava() {
    if (!freeLane(-70)) return false;
    const x = openLane(); if (x === null) return false;
    addHazard('lava', 'lava', { x, z:-72, hw:1, hl:.9, t:0 });
    events('warn', { title:'LAVA!', sub:side(x) }); SH.audio.sfx('alarm'); SH.audio.sfx('lava'); vibrate(60);
    return true;
  }
  // ---- patthar ki barish: aik lane mehfooz, baqi par lagatar ----
  function rockStorm() {
    const free = [-2.9, 0, 2.9].filter(x => !hazards.some(h => !h.passed && Math.abs(h.x - x) < 2.2));
    if (!free.length) return false;
    const safe = free[Math.random() * free.length | 0], lanes = [-2.9, 0, 2.9].filter(x => x !== safe);
    for (let i = 0; i < 9; i++) {
      const x = lanes[i % 2] + rnd(-.25,.25), z = -64 - i * 5.5;
      const h = addHazard('rock', 'rock', { x, z, y:15 + rnd(0,3), hw:.75, hl:.7, spin:rnd(2,5), sky:true, storm:true });
      h.marker = new T.Mesh(markerGeo, markerMat); h.marker.scale.set(3,1,3); h.marker.position.set(x,.06,z); fxGroup.add(h.marker);
    }
    events('warn', { title:'ROCK STORM!', sub:'SAFE: ' + side(safe) }); SH.audio.sfx('alarm'); events('quake', .7); vibrate(200);
    for (const k of ['rock','wall','car','traf','heap','raid','lava','barrel','slide','bridge','ground']) st.timers[k] = Math.max(st.timers[k] || 0, 6.5);
    return true;
  }
  // chalti gaari (sahi salamat), usi taraf ja rahi hai magar aahista
  function liveCar(name) {
    const info = name === 'v_boat' ? SH.BOAT : SH.CARS.find(c => c.id === name);
    const m = A.instance(A.template(name, { length:info.len || 3.6, yaw:info.yaw, std:true, wheels:!info.boat }), { shadow:false });
    const g = new T.Group(), tilt = new T.Group(); tilt.add(m); g.add(tilt);
    const box = new T.Box3().setFromObject(g); g.userData.half = [(box.max.x - box.min.x) / 2, (box.max.z - box.min.z) / 2];
    g.userData.wheels = m.userData.wheels; return g;
  }
  const TRAFFIC = ['car_stylized','car_adventure','car_renegade','car_soviet','car_offroad','kc_taxi','kc_sedan_sports','kc_suv_luxury','kc_police','kc_van','kc_ambulance','kc_firetruck','kc_race',
    'kc_sedan','kc_suv','kc_truck','kc_hatchback_sports','kc_truck_flat','kc_race_future','kc_delivery','kc_tractor','kc_garbage_truck'];
  // jis lane mein chalti gaari aage ho, wahan khari cheez na aaye (warna aar paar guzregi)
  const busy = x => hazards.some(h => h.own && !h.hit && Math.abs(h.x - x) < 2);
  const openLane = () => { const l = [-2.9, 0, 2.9].filter(x => !busy(x)); return l.length ? l[Math.random() * l.length | 0] : null; };
  function spawnTraffic() {
    if (!freeLane(-78)) return false;
    const name = st.river ? 'v_boat' : TRAFFIC[Math.random() * TRAFFIC.length | 0];
    const h = addHazard('car', 'traf:' + name, { x:((Math.random() * 3 | 0) - 1) * 2.9, z:-78, vx:0, hitT:0, own:st.cfg.speed * .45 });
    const [w, l] = h.obj.userData.half; h.hw = Math.min(1.25, w) - .1; h.hl = l - .15; h.obj.children[0].rotation.set(0,0,0);
    return true;
  }
  // peeche se tez raftar hamla: pehle khabardar, phir gaari nikalti hai
  function spawnRaider() {
    if (hazards.some(h => h.behind)) return false;
    const x = clamp(car.x, -LIMIT, LIMIT), name = st.river ? 'v_boat' : 'kc_police';
    const h = addHazard('car', 'traf:' + name, { x, z:30, vx:0, vz:-14, hitT:0, behind:true, passed:true });
    const [w, l] = h.obj.userData.half; h.hw = Math.min(1.25, w) - .1; h.hl = l - .15; h.obj.children[0].rotation.set(0,0,0);
    events('warn', { title:'ATTACK FROM BEHIND!', sub:side(x) }); SH.audio.sfx('alarm'); vibrate(90);
    return true;
  }
  function spawnHeap() {
    if (!freeLane(-70)) return false;
    const x = openLane(); if (x === null) return false;
    const kind = ['heap','pit','oil'][Math.random() * 3 | 0];
    addHazard('heap', kind, { x:x + rnd(-.4,.4), z:-70, hw:1, hl: kind === 'heap' ? .6 : .9, what:kind });
    return true;
  }
  function spawnCar() {
    if (!freeLane(-78)) return false;
    const at = openLane(); if (at === null) return false;
    const lane = at / 2.9, name = st.river ? 'v_boat' : WRECKS[Math.random() * WRECKS.length | 0];
    const h = addHazard('car', 'crash:' + name, { x:lane * 2.9, z:-78, vx:0, hitT:0 });
    const [w, l] = h.obj.userData.half, u = h.obj.children[0];
    h.hw = Math.min(1.25, w) - .1; h.hl = l - .15;
    h.obj.rotation.set(0, rnd(-.3,.3) + (Math.random() < .5 ? Math.PI : 0), 0); u.rotation.set(0, 0, rnd(-.07,.07));
    return true;
  }
  // takkar: jeep ruk jati hai, tooti gaari hilti hui side par khisak jati hai
  // gaari ka asli naap, taake takkar wahin ho jahan nazar aaye
  const halfW = () => car.tpl ? Math.min(1.12, car.tpl.size.x / 2) - .06 : CAR_HW;
  const halfL = () => car.tpl ? car.tpl.size.z / 2 - .05 : CAR_HL;
  const touching = h => Math.abs(h.z) < halfL() + h.hl && Math.abs(h.x - car.x) < halfW() + h.hw - .08;
  // takkar ke baad cheez gaari ke andar se nahi guzarti: aage ya side par dhakeli jati hai
  function keepOut(h, dt) {
    const w = halfW() + h.hw, l = halfL() + h.hl, dx = h.x - car.x;
    if (Math.abs(dx) >= w || Math.abs(h.z) >= l || (h.hy || 0) > 1.6) return;
    const s = h.side || (dx >= 0 ? 1 : -1);
    h.x += s * 16 * dt;
    if (h.z < -l * .45) h.z = -l; else h.x = car.x + s * w;
  }
  // deewar / patthar toot kar udta hai (gayab nahi hota)
  function knock(h) {
    const s = h.x >= car.x ? 1 : -1;
    h.knock = { vx:s * rnd(8, 11), vy:rnd(6, 9), vz:-rnd(9, 13), t:0 }; h.passed = true; h.side = s;
    if (h.marker) { fxGroup.remove(h.marker); h.marker = null; }
    shatter(h.x, 1, Math.min(h.z, -halfL()), h.kind === 'rock' ? null : 0x8d8a86, 14);
    SH.fx.impact((h.x + car.x) / 2, 1.1, -halfL(), 4);
  }
  // ---- 3D tukre aur zameen par phailta chakkar ----
  const chunkGeo = new T.IcosahedronGeometry(.22, 0), waveGeo = new T.RingGeometry(.75, 1, 28);
  const chunkMats = new Map(), chunks = [], rings = [];
  function shatter(x, y, z, color, n) {
    const hex = color ?? (W.area === 2 ? 0xdbe6ee : 0x9a6a45);
    if (!chunkMats.has(hex)) chunkMats.set(hex, new T.MeshLambertMaterial({ color:hex, flatShading:true }));
    for (let i = 0; i < n && chunks.length < 70; i++) {
      const m = new T.Mesh(chunkGeo, chunkMats.get(hex)), s = rnd(.5, 1.7); m.scale.set(s, s * rnd(.6, 1), s); m.position.set(x + rnd(-.5, .5), y + rnd(-.2, .6), z + rnd(-.4, .4)); fxGroup.add(m);
      chunks.push({ m, s, vx:rnd(-6, 6), vy:rnd(3, 10), vz:rnd(-6, 4), spin:rnd(-9, 9), life:rnd(.9, 1.6) });
    }
  }
  function shockwave(x, z, size) {
    const m = new T.Mesh(waveGeo, new T.MeshBasicMaterial({ color:0xffd9a0, transparent:true, depthWrite:false, side:T.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .12, z); fxGroup.add(m); rings.push({ m, t:0, size });
  }
  function fxTick(dt) {
    const scroll = st.cfg && st.running ? (st.v || st.cfg.speed) * (st.slow > 0 ? .25 : 1) : 0;
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i], p = c.m.position; c.vy -= 24 * dt; p.x += c.vx * dt; p.y += c.vy * dt; p.z += c.vz * dt;
      if (p.y < .12) { p.y = .12; c.vy = c.vy < -2 ? -c.vy * .4 : 0; c.vx *= .75; c.vz += (scroll - c.vz) * .5; }
      c.m.rotation.x += c.spin * dt; c.m.rotation.z += c.spin * .6 * dt;
      if ((c.life -= dt) < .3) c.m.scale.setScalar(c.s * Math.max(0, c.life / .3));
      if (c.life <= 0) { fxGroup.remove(c.m); chunks.splice(i, 1); }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.t += dt; const k = r.t / .45; r.m.position.z += scroll * dt; r.m.scale.setScalar(.4 + k * r.size); r.m.material.opacity = Math.max(0, .85 * (1 - k));
      if (k >= 1) { fxGroup.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); }
    }
  }
  // upar se gira patthar doosri gaari ko pichka deta hai
  function smashCar(h) {
    h.smashed = true; h.own = 0; h.dodge = 0; h.hy = .01; h.vy = 3.5; h.roll = rnd(-.6, .6);
    const body = h.obj.children[0].children[0];
    if (body && body.userData.size && !h.obj.userData.restore) h.obj.userData.restore = SH.fx.dent(body, body.userData.size, 5, .6);
    for (const t of ['k_door', 'debris_tire', 'debris_plate']) throwPart(t, h.x + rnd(-.6, .6), rnd(1, 1.6), h.z, Math.random() < .5 ? -1 : 1);
    boomAt(h.x, 1.4, h.z, 4); sparks(h.x, 1.4, h.z, 14, 9); SH.audio.sfx('crash'); SH.audio.sfx('boom'); events('quake', .6);
  }
  // patthar ke neeche jo bhi aaye: gaari, deewar, dushman
  function crushUnder(r) {
    const near = (x, z, w, l) => Math.abs(x - r.x) < w + .7 && Math.abs(z - r.z) < l + .7;
    for (const h of [...hazards]) {
      if (h === r || h.knock) continue;
      if (h.kind === 'car' && !h.smashed && !h.behind && near(h.x, h.z, h.hw, h.hl)) smashCar(h);
      else if (h.kind === 'wall' && near(h.x, h.z, h.hw, h.hl)) knock(h);
    }
    for (const e of [...enemies]) if (!e.boss && !e.air && !e.dead && near(e.x, e.z, e.hw, e.hw)) damage(e, 99);
  }
  // kabhi kabhi patthar seedha kisi gaari par girta hai
  function dropOnCar() {
    const list = hazards.filter(h => h.kind === 'car' && !h.hit && !h.smashed && !h.behind && h.z < -24 && h.z > -60 && !h.aimed);
    if (!list.length) return false;
    const h = list[Math.random() * list.length | 0]; h.aimed = true;
    const r = addHazard('rock', 'rock', { x:h.x, z:h.z, y:13, hw:.75, hl:.7, spin:4, sky:true, follow:h, fallAt:-99 });
    r.marker = new T.Mesh(markerGeo, markerMat); r.marker.scale.set(3, 1, 3); r.marker.position.set(r.x, .06, r.z); fxGroup.add(r.marker);
    return true;
  }
  function crash(h) {
    const through = st.shield > 0 || st.nitro > 0;
    h.hit = true; h.passed = true; h.side = h.x >= car.x ? 1 : -1;
    h.vx = h.side * (through ? 14 : 6.5); h.vf = through ? 14 : 9; h.spin = h.side * (through ? 6 : 3.4);
    h.vy = through ? 11 : 7.5; h.hy = 0; h.roll = -h.side * (through ? 9 : 5.5);
    const body = h.obj.children[0].children[0];
    if (body && body.userData.size && !h.obj.userData.restore) h.obj.userData.restore = SH.fx.dent(body, body.userData.size, 4, .55);
    for (const t of ['k_door', 'k_bumper', 'debris_tire', 'debris_plate']) throwPart(t, h.x + rnd(-.6,.6), rnd(.6,1.4), h.z + rnd(-.8,.8), h.side);
    h.z = Math.min(h.z, -(halfL() + h.hl) + .15);
    shatter((h.x + car.x) / 2, 1, -halfL(), 0x55514d, 10); shockwave((h.x + car.x) / 2, -halfL(), 4);
    SH.fx.impact((h.x + car.x) / 2, 1.2, -halfL(), 5); events('pop', { x:h.x, y:2.6, z:h.z, text:'CRASH!', big:true });
    if (!through && st.ram > 0) { st.ram--; events('toast', 'Ram bumper! ' + st.ram + ' left'); jolt(); }
    else if (!through) {
      st.slow = 1.5; ride.vy -= 1.5; ride.vp += 2.2; ride.vr += h.side * 1.2; hurt();
    }
    SH.audio.sfx('crash'); SH.audio.sfx('boom'); sparks((h.x + car.x) / 2, 1, -1.6, 16, 9); events('quake', through ? .5 : 1); vibrate(160);
  }

  function assetsFor(level, endless) {
    const list = ['lifebox','wall','roadblock','x_wreck','x_couch','rock','ghost','ostrich','zombie','zombie_green','zombie_skel','zombie_skel2','debris_nut','debris_bolt','debris_plate','debris_tire',
      'k_door','k_bumper','gun_smoke','gun_missile','a_Barrel','gun_bomb','r_river','r_bridge','r_path','a_Traffic_Cone', ...WRECKS, ...TRAFFIC, 'y_chunks', 'y_planks', 'v_boat', 'bullet', SH.AMMO[SH.GUNS[S.data.gun].ammo].model, ...carAssets()];
    if (!endless && SH.level(level).river) list.push('ship');
    if (endless) { list.push('brute', 'golem', 'brute_skel', 'orc', 'heli', 'z_trex', 'z_triceratops'); SH.AREAS.forEach(a => list.push(...a.birds)); SH.BEASTS.forEach((b, i) => list.push(...beastList(i))); list.push(...SH.FISH, ...ZONE_MODELS); SH.AREAS.forEach((a, i) => list.push(...W.assetsFor(i))); }
    else { const c = SH.level(level), b = SH.boss(level); list.push(...ZONE_MODELS, b.model, ...beastList(c.area), ...(c.river ? SH.FISH : []), ...SH.AREAS[c.area].birds, ...W.assetsFor(c.area)); }
    list.push('driver_' + S.data.driver);
    return list;
  }

  function clearAll() {
    for (const l of [enemies, hazards, bullets, pickups, debris, dying, puffs]) { for (const e of l) { release(e.obj); if (e.marker) fxGroup.remove(e.marker); } l.length = 0; }
    clearRoam(); fxGroup.clear(); for (const r of rings) r.m.material.dispose(); rings.length = chunks.length = 0; st.slow = 0; st.nitro = 0; st.air = 0; for (const j of jets) j.visible = false; st.combo = 0; st.comboT = 0;
  }

  function endlessCfg() {
    const d = Math.min(45, 4 + st.time / 11), n = Math.floor(d);
    const c = SH.level(n); c.area = W.area < 0 ? 0 : W.area; c.ghosts = c.ostriches = true; c.zombies = true; c.river = false;
    if (!c.wallEvery) c.wallEvery = 7; if (!c.groundEvery) c.groundEvery = 4;
    c.speed = Math.min(31, c.speed);
    // endless waqt ke saath mushkil hota rehta hai
    const k = Math.max(.45, 1 - st.time / 700);
    c.flyEvery *= k; c.groundEvery *= k; c.rockEvery *= k; c.wallEvery *= Math.max(.7, k);
    c.enemyHp += st.time / 120; return c;
  }

  function start(level, endless = false, from = 0, chal = null) {
    W.lanes(true);
    clearAll();
    st.endless = endless; st.level = level; st.time = 0;
    W.setWay(S.data.way); W.setArea(endless ? 0 : SH.level(level).area);
    st.cfg = endless ? endlessCfg() : SH.level(level);
    st.chal = endless ? null : chal; st.short = !endless && (!!chal || S.data.len === 'short');
    if (st.short) st.cfg.len = SH.SHORT_LEN;
    const mod = st.chal && st.chal.mod;
    if (mod === 'swarm') st.cfg.flyEvery *= .5;
    if (mod === 'rocks') st.cfg.rockEvery *= .45;
    if (mod === 'traffic') st.cfg.carEvery *= .45;
    const c = SH.CARS[S.data.car];
    st.river = !!st.cfg.river; W.setRiver(st.river); W.setRoute(endless ? 1 : level); st.kindNear = st.kindFar = null;
    equip(S.data.car, S.data.gun, st.river ? SH.BOAT : null);
    Object.assign(st, { running:true, over:false, result:null, score:0, lives:stats(c).lives, maxLives:stats(c).lives, kills:0, coinsRun:0, heat:0, hot:false,
      cool:0, shield:0, armor:S.data.parts.on.bumper ? 1 : 0, hitstop:0, wob:0, dustT:0, ram:S.data.up.ram, hornT:0, zoneShift:null, gas:0, thr:1, v:0, birds:0, bestCombo:0, goal:endless || chal ? null : SH.objective(level, st.short), smokeT:0, invul:1.5, firing:false, hitsTaken:0, boss:null, bossDone:false, endT:0, nextBossKills:30, areaTimer:75,
      timers:{ fly:1.2, ground:4, rock:4.5, wall:7, box:14 } });
    Object.assign(st, { magnet:0, coinT:3, magT:12, picked:0 });
    park();
    events('hud'); events('music', SH.AREAS[st.cfg.area].music);
    st.revived = false; st.weatherT = 30; st.weatherK = 0;
    st.timers.bridge = 22; st.timers.barrel = 6; st.timers.slide = 9; st.timers.car = 3.5; st.timers.traf = 9; st.timers.heap = 7; st.timers.raid = 14;
    if (st.river) events('toast', 'RIVER RUN!');
    weather(endless ? 'clear' : SH.weatherFor(level));
    Object.assign(st, { perks:{}, perkAsked:false, pickT:0, nearN:0, nearAt:-99, driftT:0, driftAt:-99, run:Date.now() });
    if (mod === 'frail') st.lives = st.maxLives = 2;
    if (mod === 'night') weather('night');
    st.from = endless ? 0 : from; st.dist = st.from * (st.cfg.len || 0); st.cp = Math.round(st.from * 5); st.coinFrac = 0; st.skid = 0;
    st.timers.storm = 30; st.timers.lava = 20;
  }
  function offerPerk() {
    const list = SH.PERKS.filter(p => p.id === 'heart' || !st.perks[p.id]).sort(() => Math.random() - .5).slice(0, 3);
    events('pick', list);
  }
  function perk(id) {
    if (!SH.PERKS.some(p => p.id === id)) return;
    st.perks[id] = true;
    if (id === 'heart') { st.maxLives++; st.lives++; }
    if (id === 'magnet') st.magnet = 1e9;
    st.invul = Math.max(st.invul, 1.5);
    SH.audio.sfx('pickup'); events('hud');
  }
  function weather(mode) {
    const name = SH.sky.set(st.cfg.area, mode); if (name) events('toast', name);
  }
  // har cheez pehle se aik dafa bana kar GPU par bhej do, taake khel ke beech atke nahi
  function warm(compile) {
    const types = ['rock','wall','lifebox','ghost','zombie','zombie_green','ostrich', ...SH.AREAS[st.cfg.area].birds, ...beastList(st.cfg.area), ...(st.cfg.river ? SH.FISH : ZONE_MODELS), 'barrel','bomb','gun_smoke',
      'debris_nut','debris_bolt','debris_plate','debris_tire', 'ammo:' + SH.GUNS[car.gunIndex].ammo, 'ammo:missile'];
    if (!st.endless) types.push('boss:' + st.level);
    const made = types.map(make);
    compile(); made.forEach(release);
  }
  function stop() {
    // beech mein chhorne par bhi coins aur best score save hon
    if (st.cfg) { if (st.endless && !st.over && st.score > 0) { if (st.score > S.data.best) S.data.best = st.score; S.progress('endless', st.score, true); S.stat('endless', st.score, true); S.record(st.run, st.score); st.over = true; } S.write(); }
    st.running = false; st.firing = false; W.setRoute(null); SH.fx.clear(); SH.fx.damage(0, 0, 0); SH.fx.glow(car.glowList || [], false); st.hitstop = st.wob = 0; clearAll(); st.boss = null; shieldMesh.visible = false; flash.visible = false; car.body.visible = true; park(); SH.sky.reset(); events('boss', null); events('combo', 0); if (st.river) { st.river = false; W.setRiver(false); if (carAssets().every(n => A.gltfs[n])) { equip(); park(); } } }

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
    // har dushman ke apne material, taake goli lagne par sirf wahi chamke
    if (!e.obj.userData.glow) { const own = new Map(), list = e.obj.userData.glow = [];
      e.obj.traverse(o => { if (!o.isMesh || !o.material.emissive) return; let m = own.get(o.material); if (!m) { m = o.material.clone(); own.set(o.material, m); list.push([m, m.emissive.clone()]); } o.material = m; }); }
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
    else if (st.time - (st.called || 0) > 30 || st.time < (st.called || 0)) { st.called = st.time; SH.audio.sfx('bird'); }
    return e;
  }
  const cry = t => t === 'z_wolf' || t === 'z_husky' ? 'howl' : ['z_bull','z_stag','z_raptor','z_stego'].includes(t) ? 'roar' : 'grunt';
  function spawnBeast(at) {
    const c = st.cfg, list = SH.BEASTS[c.area].run, type = list[Math.random() * list.length | 0], [h, tough] = BEAST[type];
    const e = addEnemy('beast', type, { x:at ?? rnd(-LIMIT+.6, LIMIT-.6), z:-68, hp:c.enemyHp * tough, hw:Math.min(.9, h * .34), coin:Math.round(2 + tough), pts:Math.round(10 + tough * 8) });
    e.baseX = e.x; e.obj.userData.play(/Gallop|Run|Walk/);
    if (at === undefined && (st.time - (st.roared || 0) > 9 || st.time < (st.roared || 0))) { st.roared = st.time; events('warn', { title:'WILD ANIMAL!', sub:side(e.x) }); SH.audio.sfx(cry(type)); }
    return e;
  }
  function spawnGround() {
    if (!st.river && Math.random() < .4) return spawnBeast();
    const c = st.cfg, opts = []; if (c.ostriches) opts.push('ostrich'); if (c.zombies) opts.push('zombie','zombie_green','zombie_skel','zombie_skel2');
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
    // level 3 ke baad kabhi do patthar aik saath (aik rasta hamesha khula)
    let where = side(h.x);
    const two = x === undefined && st.cfg.n >= 3 && Math.random() < .45;
    if (two) {
      const x2 = h.x > 0 ? h.x - 3.4 : h.x + 3.4;
      const g = addHazard('rock', 'rock', { x:clamp(x2, -LIMIT, LIMIT), y:16, z:-83, hw:.75, hl:.7, spin:rnd(2,5), sky:true });
      g.marker = new T.Mesh(markerGeo, markerMat); g.marker.scale.set(3,1,3); g.marker.position.set(g.x,.06,g.z); fxGroup.add(g.marker);
      if (side(g.x) !== where) where = [h.x, g.x].sort((a, b) => a - b).map(v => v < -1.4 ? 'LEFT' : v > 1.4 ? 'RIGHT' : 'MIDDLE').join(' + ');
    }
    events('warn', { title: two ? 'FALLING ROCKS!' : 'FALLING ROCK!', sub:where, icon:'rock' }); SH.audio.sfx('alarm'); vibrate(50);
    return true;
  }
  function spawnWall() {
    if (!freeLane(-75)) return false;
    // deewar, tooti gaari, sofa, roadblock: [model, aadhi chorai, aadhi lambai]
    const list = [['wall',1.45,.55]];
    if (st.cfg.n >= 3) list.push(['x_couch',1.3,.55]);
    if (st.cfg.n >= 12) list.push(['roadblock',1.65,.55]);
    const [type, hw, hl] = list[Math.random() * list.length | 0];
    const x = openLane(); if (x === null) return false;
    const h = addHazard('wall', type, { x, hw, hl });
    const size = new T.Box3().setFromObject(h.obj).getSize(new T.Vector3()); if (size.x > .5 && size.x < 4) h.hw = size.x / 2 - .05; if (size.z > .2 && size.z < 3) h.hl = size.z / 2;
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
    boomAt(e.x, 1.4, e.z, e.blast * 1.3); sparks(e.x, 1, e.z, 16, 11); shockwave(e.x, e.z, e.blast * .8); shatter(e.x, 1, e.z, 0x4a3a30, 12); SH.audio.sfx('boom'); vibrate(90); events('quake', .7);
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
  function jump() { st.air = .001; SH.audio.sfx('jump'); events('toast','Jump!'); }

  function startBoss(levelNo) {
    const b = SH.boss(levelNo);
    const type = 'boss:' + levelNo;
    const e = addEnemy(b.kind, type, { boss:true, air:!b.ground, x:0, y: b.ground ? 0 : 3, z:-62, hp:b.hp * (st.endless ? 1.1 : 1), hw: b.kind === 'bird' ? 1.5 : 1.7, coin: 30 + levelNo * 2, pts:300, attack:2.2, mode:'enter', name:b.name, ground:b.ground, pattern:3, model:b.model, queue:[] });
    if (b.kind === 'ghost') e.obj.userData.play(/Flying_Idle/);
    if (b.kind === 'brute' || b.kind === 'troll') e.obj.userData.play(/Walk|Run/);
    if (b.kind === 'bird') { e.obj.userData.play(/Fly/); SH.audio.sfx('bird'); }
    if (b.kind === 'ostrich') e.obj.userData.play(/^Run$/);
    if (b.kind === 'heli') e.rotors = ['Main_Rotor','Tail_Rotor'].map(n => e.obj.getObjectByName(n));
    if (big(e)) SH.audio.sfx('troll_roar');
    st.boss = e; events('boss', e); events('warn', { title:'BOSS COMING!', sub:b.name }); events('quake', .6); SH.audio.sfx('alarm'); vibrate(150); events('music', 'm_boss');
  }

  // ---- damage ----
  function sparks(x, y, z, n = 5, power = 7) {
    const kinds = ['debris_nut','debris_bolt','debris_plate'];
    SH.fx.burst(x, y, z, Math.min(n, 12), power);
    for (let i = 0; i < Math.ceil(n / 3) && debris.length < 60; i++) {
      const o = make(i === 0 && n > 8 ? 'debris_tire' : kinds[Math.random()*3|0]); o.position.set(x,y,z);
      debris.push({ obj:o, vx:rnd(-power,power)*.7, vy:rnd(1,power), vz:rnd(-power,power)*.5, life:rnd(.35,.7) });
    }
  }
  let boomMap = null;
  function boomAt(x, y, z, size) {
    // bare dhamake: aag wali tasveer
    const s = new T.Sprite(size >= 2.4 ? new T.SpriteMaterial({ map:boomMap, transparent:true, depthWrite:false, rotation:rnd(0, 6) }) : flashMat.clone()); s.position.set(x,y,z); s.scale.set(size,size,1); fxGroup.add(s);
    pops.push({ s, t:0, size });
    if (size >= 2.4) SH.fx.boom(x, y, z, size);
  }
  let pops = [];
  function addCoins(n) { n = Math.round(n * (1 + stats(SH.CARS[S.data.car]).bonus)); S.data.coins += n; st.coinsRun += n; return n; }

  function damage(e, amount) {
    if (e.dead) return;
    if (e.kind === 'barrel') { explode(e); return; }
    if (e.boss && e.weak > 0) amount *= 3;
    e.hp -= amount; e.punch = .12;
    events('pop', { x:e.x + rnd(-.4, .4), y:e.y + (e.boss ? 3.5 : 2), z:e.z, text:'-' + Math.round(Math.min(amount, e.hp + amount) * 10) });
    SH.fx.burst(e.x, e.y + 1, e.z + .5, 4, 6);
    sparks(e.x, e.y + 1, e.z, 2, 4);
    if (e.hp > 0) { SH.audio.sfx('hit'); if (e.boss) events('boss', e); return; }
    e.dead = true; enemies.splice(enemies.indexOf(e), 1); if (e.marker) fxGroup.remove(e.marker);
    st.score += e.pts; if (e.obj.userData.lit) light(e.obj, false); SH.fx.impact(e.x, e.y + 1, e.z, e.boss ? 8 : 2.6);
    st.combo = st.comboT > 0 ? st.combo + 1 : 1; st.bestCombo = Math.max(st.bestCombo, st.combo); if (e.kind === 'bird') { st.birds++; if (!e.boss) S.stat('birds'); } if (!e.boss) S.stat('kills'); if (st.combo >= 10) S.stat('combo', st.combo, true); events('hud'); st.comboT = 3.5; const x2 = st.combo >= 5 ? 2 : 1; if (st.combo % 5 === 0) SH.audio.sfx('combo');
    // level lamba hai, is liye har dushman ke coins thore (mayar wahi)
    st.coinFrac = (st.coinFrac || 0) + e.coin * x2 * (st.endless ? 1 : .35); const got = Math.floor(st.coinFrac); st.coinFrac -= got; if (got) addCoins(got); if (x2 > 1) st.score += e.pts; if (st.combo === 5) SH.audio.sfx('pickup'); events('combo', st.combo);
    sparks(e.x, e.y + 1, e.z, e.boss ? 24 : 7, e.boss ? 13 : 7); boomAt(e.x, e.y + 1, e.z, e.boss ? 9 : 2.6);
    SH.audio.sfx(e.boss ? 'boom' : 'kill');
    if (e.boss) {
      if (e.orb) fxGroup.remove(e.orb);
      if (e.strike) { fxGroup.remove(e.strike); e.strike = null; }
      // bara boss wahin gire jahan nazar aaye
      if (big(e)) { e.obj.position.z = Math.min(e.z, -13); e.obj.userData.play(/Death/, true); SH.audio.sfx('troll_die'); dying.push({ obj:e.obj, z:e.z, life:1.7, still:true }); } else release(e.obj);
      st.boss = null; events('boss', null); S.stat('bosses'); S.progress('boss'); vibrate(120);
      if (st.endless) { st.pickT = 2; st.nextBossKills = st.kills + 35; events('toast', 'Boss down! +' + e.pts); events('music', SH.AREAS[st.cfg.area].music); }
      else { st.bossDone = true; st.endT = big(e) ? 1.8 : 1.4; }
    } else {
      st.kills++;
      S.progress(e.air ? 'fly' : 'ground');
      if (e.obj.userData.mixer && (e.kind === 'zombie' || e.kind === 'beast')) { e.obj.userData.play(/Death/, true); dying.push({ obj:e.obj, z:e.z, life:.9 }); if (e.kind === 'beast') SH.audio.sfx('grunt'); }
      else dying.push({ obj:e.obj, z:e.z, life:.45, tumble:true });
    }
    events('hud');
  }
  function vibrate(ms) { if (S.data.vib && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
  function hurt() {
    if (!st.running || st.coach || st.invul > 0 || st.shield > 0 || st.nitro > 0 || st.air > 0 || st.over || st.bossDone) return false;
    st.combo = 0; st.comboT = 0; events('combo', 0);
    if (st.armor > 0) { st.armor = 0; st.invul = 1.4; jolt(); events('pop', { x:car.x, y:2.6, z:0, text:'BUMPER!', big:true }); SH.audio.sfx('crash'); vibrate(60); events('toast','Steel bumper took the hit!'); sparks(car.x, .8, -1.8, 10, 6); return true; }
    st.lives--; st.hitsTaken++; st.invul = 1.4; jolt(); events('pop', { x:car.x, y:2.8, z:0, text:'-1 ❤', big:true }); breakPart(st.maxLives - st.lives); SH.audio.sfx('hurt'); vibrate(90); events('hurt'); events('hud');
    sparks(car.x, 1.2, 0, 8, 6);
    if (st.lives <= 0) finish(false);
    return true;
  }
  // jhatka: aik lamhe ko waqt thehre, gaari uchhle aur lehraaye
  function jolt() {
    st.hitstop = .16; st.wob = .7; ride.vp += rnd(1, 2); ride.vr += rnd(-1.8, 1.8); ride.vy -= 1.6;
    SH.fx.impact(car.x, 2.2, .6, 4.5);
  }
  // ---- gaari ka nuqsaan: hissa toot kar urta hai, rang kala parta hai, dhuaan nikalta hai ----
  function breakPart(n) {
    const type = ['k_door','k_bumper','debris_tire','debris_plate','debris_plate'][Math.max(0, Math.min(n - 1, 4))];
    const o = make(type), side = Math.random() < .5 ? -1 : 1; o.position.set(car.x + side * .9, 1.2, -.2);
    debris.push({ obj:o, vx:side * rnd(3,6), vy:rnd(6,9), vz:rnd(2,5), life:2.2 });
    throwPart('debris_tire', car.x - side * .9, .6, .8, -side); throwPart('debris_plate', car.x, 1.6, -.4, side);
  }
  function throwPart(type, x, y, z, side) {
    if (debris.length >= 60) return;
    const o = make(type); o.position.set(x, y, z);
    debris.push({ obj:o, vx:side * rnd(2,6), vy:rnd(5,10), vz:rnd(-4,6), life:2 });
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
  const goalValue = () => !st.goal ? 0 : ({ kills:st.kills, birds:st.birds, coins:st.picked, combo:st.bestCombo })[st.goal.type];
  // tyre ka ghoomna: har frame ki had, warna tez raftar par pahiya ulta ya atakta nazar aata hai
  const roll = (w, v, dt) => Math.min(v * dt / (w.userData.r || .45), dt * 19, .34);
  // horn: aage wali chalti gaari raasta chhor deti hai; khari (kharab) gaari nahi hilti
  function horn() {
    if (!st.running || st.hornT > 0) return false;
    st.hornT = 2.5; SH.audio.sfx('horn'); events('pop', { x:car.x, y:3, z:-1, text:'BEEP!' }); shockwave(car.x, -3, 2.5);
    for (const h of hazards) if (h.kind === 'car' && (h.own || h.behind) && !h.hit && h.z < -2 && h.z > -50 && Math.abs(h.x - car.x) < 2.6) h.dodge = h.x >= car.x ? (h.x > 2 ? -1 : 1) : (h.x < -2 ? 1 : -1);
    return true;
  }
  function finish(win) {
    if (st.over) return;
    st.over = true; st.running = false; st.firing = false; flash.visible = false; car.body.visible = true; shieldMesh.visible = false;
    const res = { win, chal:st.chal, from: win || st.endless || st.chal ? 0 : st.cp / 5, level:st.level, endless:st.endless, score:st.score, kills:st.kills, coins:st.coinsRun, stars:0, gift:null, record:false };
    if (st.endless) {
      if (st.score > S.data.best) { S.data.best = st.score; res.record = true; }
      S.progress('endless', st.score, true); S.stat('endless', st.score, true); S.record(st.run, st.score);
    } else if (win && st.chal) {
      if (!st.chal.done) { st.chal.done = true; if (S.data.chal && S.data.chal.day === st.chal.day) S.data.chal.done = true; S.data.coins += SH.CHALLENGE_REWARD; res.coins += SH.CHALLENGE_REWARD; res.first = true; S.stat('daily'); }
    } else if (win) {
      res.coins += addCoins((80 + st.level * 6) * (st.short ? .5 : 1));
      res.goals = [['Level clear', true], ['Max 4 hits', st.hitsTaken <= 4], [`Road coins ${Math.min(st.picked, 15)}/15`, st.picked >= 15]];
      res.stars = res.goals.filter(x => x[1]).length;
      if (st.goal) { const met = goalValue() >= st.goal.n; res.mission = [st.goal.text, met, st.goal.reward]; if (met) res.coins += addCoins(st.goal.reward); }
      if (st.from > 0) res.stars = Math.min(2, res.stars);
      S.data.stars[st.level] = Math.max(S.data.stars[st.level] || 0, res.stars);
      S.data.unlocked = Math.max(S.data.unlocked, Math.min(SH.CONFIG.LEVELS, st.level + 1));
      const k = Math.random() * 3 | 0; S.data.pw[k] = Math.min(99, S.data.pw[k] + 1); res.gift = SH.POWERS[k].name;
      S.progress('level'); S.stat('levels', st.level, true);
    }
    S.write(); st.result = res;
    events('boss', null); events('end', res);
  }

  const REVIVE = 150;
  function revive(free = false) {
    if (!st.over || st.revived || !st.result || st.result.win || !free && S.data.coins < REVIVE) return false;
    if (!free) S.data.coins -= REVIVE; S.write(); st.revived = true; st.over = false; st.running = true; st.result = null;
    st.lives = st.maxLives; st.invul = 3; st.heat = 0; st.hot = false;
    for (const e of [...enemies]) if (!e.boss) { enemies.splice(enemies.indexOf(e),1); release(e.obj); if (e.marker) fxGroup.remove(e.marker); } else if (e.mode !== 'enter') { e.mode = 'back'; if (e.strike) { fxGroup.remove(e.strike); e.strike = null; } }
    for (const h of [...hazards]) removeHazard(h);
    if (st.boss) events('boss', st.boss);
    events('hud'); return true;
  }

  // ---- input ----
  function steerBy(dx) { if (st.running && !(st.skid > 0)) car.tx = clamp(car.tx + dx, -LIMIT, LIMIT); }
  function usePower(i) {
    if (!st.running || S.data.pw[i] < 1) return false;
    if (st.chal && st.chal.mod === 'nopower') { events('toast','No power-ups in this challenge'); return false; }
    if (i === 2 && st.lives >= st.maxLives) { events('toast','Lives are already full'); return false; }
    if (i === 0 && st.shield > 0) return false;
    if (i === 3 && st.nitro > 0) return false;
    if (i === 1 && !enemies.some(e => e.z > -70) && !hazards.some(h => h.kind !== 'bridge' && h.z > -60 && h.z < 0)) { events('toast','No target yet'); return false; }
    S.data.pw[i]--; 
    if (i === 3) { shockwave(car.x, 1, 3); st.nitro = 5; events('toast','NITRO!'); SH.audio.sfx('nitro'); vibrate(120); events('quake', .5); }
    if (i === 0) { st.shield = 7; events('toast','Shield on'); SH.audio.sfx('shield'); shockwave(car.x, 0, 3); }
    if (i === 2) { st.lives++; events('toast','+1 life'); SH.audio.sfx('life'); shockwave(car.x, 0, 2.5); sparks(car.x, 1.4, -.5, 10, 6); }
    if (i === 1) {
      events('toast','Rocket strike!'); SH.audio.sfx('rocket'); SH.audio.sfx('boom'); vibrate(80);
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
    st.cool = gun.rate; st.heat += gun.heat * (st.perks.cool ? .5 : 1); if (st.heat >= 1) { st.heat = 1; st.hot = true; events('toast','Gun overheated!'); SH.audio.sfx('overheat'); }
    const near = enemies.filter(e => e.z <= 0 && e.z >= -58).map(e => [-e.z + Math.abs(e.x - car.x) * 1.6 + (e.boss ? 14 : 0), e]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    const dmg = gun.dmg * (1 + .15 * (S.data.lv[car.gunIndex] || 0)) + SH.CARS[car.carIndex].dmg, opt = { dmg:dmg * (st.perks.fire ? 1.7 : 1), splash:st.perks.fire ? Math.max(gun.splash || 0, 1.6) : gun.splash };
    if (gun.mode === 'twin') for (const s of [-.4, .4]) fireAmmo(gun.ammo, car.x + s, near[0] || null, opt);
    else if (gun.mode === 'spread') [0,1,2].forEach(k => fireAmmo(gun.ammo, car.x, near[k] || near[0] || null, { ...opt, aimX:car.x + (k - 1) * 9 }));
    else fireAmmo(gun.ammo, car.x, near[0] || null, opt);
    if (st.perks.double) for (const s of [-.95, .95]) fireAmmo(gun.ammo, car.x + s, near[1] || near[0] || null, { ...opt, dmg:opt.dmg * .6 });
    SH.audio.sfx('shot');
    if (debris.length < 40) { const o = make('debris_shell'); o.position.set(car.x + .25, car.muzzle.y, car.muzzle.z + .9);
      debris.push({ obj:o, vx:rnd(2,3.5), vy:rnd(2,4), vz:rnd(1,3), life:.55 }); }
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
    if (st.hitstop > 0) { st.hitstop -= dt; dt *= .3; }   // takkar ka lamha aahista
    // asraat hamesha chalte hain
    for (let i = debris.length - 1; i >= 0; i--) { const d = debris[i]; d.vy -= 22 * dt; const p = d.obj.position; p.x += d.vx*dt; p.y += d.vy*dt; p.z += d.vz*dt; if (p.y < .1) { p.y = .1; if (d.vy < -2) { d.vy *= -.45; d.vx *= .7; SH.fx.burst(p.x, .15, p.z, 2, 3); } else d.vy = 0; d.vz += ((st.cfg ? (st.v || st.cfg.speed) * .8 : 0) - d.vz) * Math.min(1, dt * 6); } const spinK = p.y > .12 ? 1 : .15; d.obj.rotation.x += 9*dt*spinK; d.obj.rotation.y += 7*dt*spinK; if ((d.life -= dt) < 0) { release(d.obj); debris.splice(i,1); } }
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; const k = p.t / .28; p.s.scale.setScalar(p.size * (.5 + k)); p.s.material.opacity = Math.max(0, 1 - k); if (k >= 1) { fxGroup.remove(p.s); p.s.material.dispose(); pops.splice(i,1); } }
    for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.life -= dt; if (st.cfg && !d.still) d.obj.position.z += (st.v || st.cfg.speed) * dt; const u = d.obj.userData; if (u.mixer) u.mixer.update(dt); if (d.tumble) { d.obj.rotation.x += 10*dt; d.obj.scale.multiplyScalar(Math.max(0, 1 - 2.5*dt)); } if (d.life < 0) { release(d.obj); dying.splice(i,1); } }
    puffTick(dt); fxTick(dt);
    SH.fx.tick(dt);
    if (!st.running) return;

    st.time += dt;
    if (st.endless) {
      if ((st.areaTimer -= dt) < 0 && !st.boss) { st.areaTimer = 75; const next = (W.area + 1) % 3; W.setArea(next); events('toast', SH.AREAS[next].name); events('music', SH.AREAS[next].music); }
      st.cfg = endlessCfg();
    }
    if (st.slow > 0) st.slow -= dt;
    // takkar ke baad gaari rukti hai aur dheere dheere raftar pakarti hai
    const pace = st.slow > 0 ? clamp(1 - st.slow / 1.1, .04, 1) : 1;
    // race/brake: raftar aahista aahista badalti hai; nitro ke waqt brake nahi
    st.thr += ((st.gas > 0 ? 1.85 : st.gas < 0 ? .55 : 1) - st.thr) * Math.min(1, dt * 6);
    const thr = st.nitro > 0 ? 1 : st.thr, rdt = dt * thr;
    const c = st.cfg, speed = c.speed * (st.nitro > 0 ? 2.1 : thr) * pace;
    st.v = speed;
    W.update(speed * dt); SH.sky.update(dt, speed); st.kmh = Math.round(speed * 3.6);
    // pahiyon ke peeche: sarak ke hisab se dhool, barf ya pani
    if ((st.dustT -= dt) < 0) {
      st.dustT = .05;
      const kind = W.kindAt(1.5), snow = W.area === 2;
      const type = st.river ? 3 : kind === 'mitti' || kind === 'ghati' ? (snow ? 2 : W.area) : kind === 'base' && snow ? 2 : -1;
      if (type >= 0) for (const s of [-.85, .85]) SH.fx.dust(car.x + s, 2, type, speed);
      if (st.gas < 0) for (const s of [-.85, .85]) SH.fx.dust(car.x + s, 1.8, W.area === 2 ? 2 : 0, speed);
    } roamers(dt, speed);
    if (st.endless && (st.weatherT -= dt) < 0) { st.weatherT = 28; weather(['storm','night','clear'][st.weatherK++ % 3]); }
    if (st.nitro > 0) st.nitro -= dt;
    for (const j of jets) { j.visible = st.nitro > 0; if (j.visible) j.scale.setScalar(rnd(1, 1.8)); }
    if (st.combo && (st.comboT -= dt) <= 0) { st.combo = 0; events('combo', 0); }

    if (st.skid > 0) st.skid -= dt;
    // car: pehle aage ke pahiye murte hain, phir gaari us taraf jati hai
    const h = stats(SH.CARS[car.carIndex]).handling * 1.5;
    const prev = car.x, diff = car.tx - car.x, want = clamp(diff * 14, -h, h);
    car.vx = (car.vx || 0) + (want - (car.vx || 0)) * (1 - Math.exp(-dt * 20));
    car.x += Math.abs(car.vx * dt) >= Math.abs(diff) ? diff : car.vx * dt;
    const vx = (car.x - prev) / Math.max(dt, 1e-4);
    // drift: tez mor kaatne par inaam
    if (Math.abs(vx) > h * .7 && !st.air && !(st.skid > 0)) {
      st.driftT += dt;
      for (const s of [-.85, .85]) if (Math.random() < .5) SH.fx.dust(car.x + s, 1.6, W.area === 2 ? 2 : W.area, speed);
      if (st.driftT > .26 && st.time - st.driftAt > 4) { st.driftAt = st.time; st.score += 25; events('toast','DRIFT! +25'); events('hud'); }
    } else st.driftT = 0;
    car.group.position.x = car.x;
    car.lean = (car.lean || 0) + (-vx * .009 - (car.lean || 0)) * Math.min(1, dt*10);
    car.body.rotation.z = car.lean;
    car.body.rotation.y += (clamp(-vx * .026, -.27, .27) - car.body.rotation.y) * Math.min(1, dt*9);
    car.steer = (car.steer || 0) + (clamp(-want * .06, -.5, .5) - (car.steer || 0)) * Math.min(1, dt*14);
    if (st.skid > 0) car.body.rotation.y = Math.sin(st.skid * 14) * .45 * st.skid;
    if (st.wob > 0) { st.wob -= dt; car.body.rotation.y = Math.sin(st.wob * 19) * .34 * Math.max(0, st.wob); }
    drive(dt);
    if (st.air > 0) {   // ramp se chhalang
      st.air += dt; const k = st.air / 1.1;
      if (k >= 1) { st.air = 0; car.body.rotation.x = 0; ride.vy = -2.5; SH.audio.sfx('bump'); SH.audio.sfx('land'); shockwave(car.x, 0, 3); for (const s of [-1, 1]) SH.fx.dust(car.x + s, 1, W.area === 2 ? 2 : 0, st.v || st.cfg.speed); events('quake', .45); sparks(car.x, .3, 1, 10, 6); st.invul = Math.max(st.invul, 0); }
      else { car.body.position.y = Math.sin(k * Math.PI) * 3.2; car.body.rotation.x = Math.cos(k * Math.PI) * .2; }
    }
    for (const w of car.wheels) { w.rotation.order = 'YXZ'; w.rotation.x -= roll(w, speed, dt); w.rotation.y = w.position.z < 0 ? car.steer : 0; }
    paint(st.maxLives - st.lives); smoke(dt, st.maxLives - st.lives);
    st.invul -= dt; st.shield -= dt;
    const lit = st.invul > 0 && st.shield <= 0 && Math.floor(st.invul * 9) % 2 === 1;
    if (lit !== car.lit) { car.lit = lit; SH.fx.glow(car.glowList, lit, 0x8a1408); }
    SH.fx.damage(st.lives >= st.maxLives ? 0 : st.lives <= 1 ? 3 : Math.min(2, st.maxLives - st.lives), dt, speed);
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
    if (flash.visible) { flash.scale.setScalar(rnd(1,1.5)); car.gun.position.z = car.gunZ + .1; } else car.gun.position.z += (car.gunZ - car.gun.position.z) * Math.min(1, dt*20);

    // boss / goal
    if (!st.boss && !st.bossDone) {
      if (!st.endless && st.dist >= c.len) startBoss(st.level);
      else if (st.endless && st.kills >= st.nextBossKills) startBoss(1 + (Math.random() * 10 | 0) + W.area * 10);
    }
    // safar: har paanchwen hisse par checkpoint (aik life wapas)
    if (!st.endless && !st.bossDone && !st.boss) {
      st.dist += dt * pace * (st.nitro > 0 ? 2 : thr);
      const q = Math.min(4, Math.floor(st.dist / c.len * 5));
      if (q > st.cp) { st.cp = q; if (st.lives < st.maxLives) st.lives++; events('toast', 'CHECKPOINT ' + q + '/4'); SH.audio.sfx('check'); shockwave(car.x, -2, 5); for (const s of [-3.5, 3.5]) sparks(s, 1.5, -6, 14, 9); events('hud'); }
      if ((st.hudT = (st.hudT || 0) - dt) <= 0) { st.hudT = .4; events('hud'); }
      if (!st.perkAsked && st.dist >= c.len * .5 && !st.air) { st.perkAsked = true; offerPerk(); }
    }
    if (st.pickT > 0 && !st.boss && (st.pickT -= dt) <= 0) { if (st.air) st.pickT = .1; else offerPerk(); }
    // spawn
    const t = st.timers;
    // level aage barhne ke saath tez
    const hurry = st.endless ? 1 : 1.15 - Math.min(1, st.dist / c.len) * .35;
    if (!st.boss && !st.bossDone) {
      if ((t.fly -= dt) <= 0) { t.fly = c.flyEvery * hurry * rnd(.8,1.25); spawnFlyer(); }
      if (c.groundEvery && (t.ground -= rdt) <= 0) { t.ground = c.groundEvery * hurry * rnd(.8,1.3); spawnGround(); }
      if ((t.rock -= rdt) <= 0) t.rock = spawnRock() ? c.rockEvery * rnd(.8,1.3) : .5;
      if ((t.car -= rdt) <= 0) t.car = pace < 1 || spawnCar() ? c.carEvery * rnd(.8,1.3) : .7;
      if (c.wallEvery && (t.wall -= rdt) <= 0) t.wall = spawnWall() ? c.wallEvery * rnd(.8,1.3) : .7;
    }
    if (!st.boss && !st.bossDone && !(c.len && st.dist > c.len - 6)) {
      if ((t.storm -= dt) <= 0) t.storm = rockStorm() ? rnd(32, 45) : 2;
      if (!st.river && (t.lava -= dt) <= 0) t.lava = spawnLava() ? rnd(16, 24) : 1.5;
    }
    if (!st.boss && !st.bossDone) {
      if ((t.smash = (t.smash ?? 6) - dt) <= 0) t.smash = dropOnCar() ? rnd(5, 9) : 1;
      if ((t.barrel -= dt) <= 0 && c.n >= 2) t.barrel = spawnBarrel() ? rnd(7, 11) : 1;
      if (c.area === 2 && !st.river && (t.slide -= dt) <= 0) t.slide = spawnSlide() ? rnd(10, 15) : 1;
      if (c.n >= 3 && (t.traf -= rdt) <= 0) t.traf = pace < 1 || !spawnTraffic() ? 1 : rnd(7, 10);
      if (!st.river && (t.heap -= rdt) <= 0) t.heap = spawnHeap() ? rnd(8, 12) : 1;
      if (c.n >= 7 && (t.raid -= dt) <= 0) t.raid = spawnRaider() ? rnd(15, 22) : 2;
      if (c.n >= 5 && !st.river && (t.bridge -= dt) <= 0) t.bridge = spawnBridge() ? rnd(24, 34) : 1;
      if (hazards.some(h => h.kind === 'bridge' && h.z < 3)) for (const k of ['ground','wall','rock','barrel','slide','car','traf','heap','raid','lava','storm']) t[k] = Math.max(t[k], .8);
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
      } else if (e.kind === 'beast') {
        e.z += (speed + 4) * .85 * dt; e.x = clamp(e.baseX + Math.sin(e.t*1.4) * .7, -LIMIT, LIMIT);
      } else e.z += speed * (e.kind === 'barrel' ? 1 : .92) * dt;
      const p = e.obj.position; p.set(e.x, e.y, e.z);
      if (e.kind === 'bird' && !e.boss) { p.y += Math.sin(e.t*7)*.18; e.obj.rotation.z = Math.sin(e.t*2.5)*.12; e.obj.rotation.x = e.locked ? .4 : .08; }
      e.punch -= dt; e.obj.scale.setScalar(e.punch > 0 ? 1.12 : 1); if (e.punch > 0 !== !!e.obj.userData.lit) light(e.obj, e.punch > 0);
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
      if (!hazards.includes(hz)) continue;
      if (hz.knock) {   // tooti cheez hawa mein ghoomti hui
        const k = hz.knock; k.t += dt; k.vy -= 24 * dt; hz.x += k.vx * dt; hz.y = Math.max(.1, hz.y + k.vy * dt); hz.z += k.vz * dt; hz.hy = hz.y; keepOut(hz, dt);
        hz.obj.position.set(hz.x, hz.y, hz.z); hz.obj.rotation.x -= 7 * dt; hz.obj.rotation.z -= hz.side * 6 * dt;
        if (k.t > 1.1) removeHazard(hz);
        continue;
      }
      if (hz.follow) { if (hazards.includes(hz.follow) && !hz.follow.hit) { hz.x = hz.follow.x; hz.z = hz.follow.z; } else hz.follow = null; }
      if (!hz.judged && !hz.hit && ['car','wall','rock'].includes(hz.kind) && hz.z > .5 && hz.z < 4) {
        hz.judged = true; const gap = Math.abs(hz.x - car.x) - (halfW() + hz.hw - .08);
        if (gap >= 0 && gap < .9 && !st.air && st.invul <= 0) {
          st.nearN = st.time - st.nearAt < 6 ? st.nearN + 1 : 1; st.nearAt = st.time;
          const pts = 50 * Math.min(5, st.nearN); st.score += pts; SH.audio.sfx('whoosh'); sparks(hz.x + Math.sign(car.x - hz.x) * hz.hw, .8, 0, 6, 4); addCoins(st.nearN >= 3 ? 2 : 1); S.stat('near');
          events('toast', st.nearN > 1 ? `NEAR MISS x${st.nearN}! +${pts}` : 'NEAR MISS! +50'); events('hud'); }
      }
      if (!hz.follow) hz.z += (hz.own && !hz.hit ? speed - hz.own : hz.vz ?? speed) * dt * (hz.kind !== 'bridge' && hz.vz && st.nitro > 0 ? 1.6 : 1);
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
        if (!hz.entered && Math.abs(hz.x) < 7) { hz.entered = true; SH.audio.sfx('rockfall'); SH.audio.sfx('rockbreak'); events('quake', .8); }
        if (hz.entered) sparks(hz.x, .5, hz.z - .5, 1, 3);
      }
      if (hz.kind === 'rock') {
        if (hz.y < 1.7 && hz.sky && !hz.crushed) { hz.crushed = true; crushUnder(hz); if (hz.follow) { hz.follow = null; shatter(hz.x, 1.4, hz.z, null, 14); removeHazard(hz); continue; } }
        if (hz.y > .15) { if (hz.sky && !hz.whistled && hz.z > (hz.fallAt ?? -50)) { hz.whistled = true; SH.audio.sfx('rockfall'); } hz.vy = (hz.vy || 0) - 30 * dt; if (hz.z > (hz.fallAt ?? -50)) hz.y = Math.max(.15, hz.y + hz.vy * dt); else hz.vy = 0; if (hz.y <= .15) land(hz); }
        else hz.obj.children[0].rotation.x += dt * (hz.spin || 2);
        if (hz.marker) { hz.marker.position.z = hz.z; hz.marker.scale.x = hz.marker.scale.z = 2.6 + Math.sin(st.time*10)*.4; }
      }
      if (hz.kind === 'lava') {
        hz.t += dt; hz.obj.position.set(hz.x, 0, hz.z); lavaTick(hz);
        if (!hz.used && !st.air && Math.abs(hz.z) < CAR_HL + hz.hl - .2 && Math.abs(hz.x - car.x) < CAR_HW + hz.hw - .3) {
          hz.used = true; if (hurt()) { ride.vy += 3; boomAt(car.x, 1, -1, 4); SH.audio.sfx('boom'); events('quake', .9); } if (st.over) return;
        }
        if (hz.z > 3) hz.passed = true;
        if (hz.z > 9) removeHazard(hz);
        continue;
      }
      if (hz.kind === 'heap') {
        hz.obj.position.set(hz.x, 0, hz.z);
        if (!hz.used && !st.air && Math.abs(hz.z) < CAR_HL + hz.hl - .2 && Math.abs(hz.x - car.x) < CAR_HW + hz.hw - .3) {
          hz.used = true;
          if (hz.what === 'oil') {   // phisalna: kuch der steering bekaar
            if (st.shield <= 0 && st.nitro <= 0) { st.skid = 1.1; car.tx = clamp(car.x + (car.x > 0 ? -3.4 : 3.4), -LIMIT, LIMIT); events('toast', 'OIL!'); SH.audio.sfx('skid'); SH.audio.sfx('mud'); }
            SH.audio.sfx('splash'); vibrate(80);
          } else {
            ride.vy += hz.what === 'pit' ? -2.8 : 2.4; ride.vp -= 1.6; if (st.nitro <= 0) st.slow = Math.max(st.slow || 0, hz.what === 'pit' ? .85 : .55);
            sparks(car.x, .4, -1.2, 8, 5); SH.audio.sfx('bump'); if (['mitti','ghati'].includes(W.kindAt(0))) SH.audio.sfx('mud'); events('quake', hz.what === 'pit' ? .65 : .45); vibrate(60);
          }
        }
        if (hz.z > 3) hz.passed = true;
        if (hz.z > 9) removeHazard(hz);
        continue;
      }
      if (hz.kind === 'car') {
        if (hz.dodge && !hz.hit) { hz.x = clamp(hz.x + hz.dodge * dt * 7, -4.3, 4.3); hz.obj.position.x = hz.x; }
        if (hz.own || hz.behind) for (const w of hz.obj.userData.wheels) w.rotation.x -= roll(w, hz.behind ? speed + 14 : hz.own, dt);
        if (hz.smashed && !hz.hit) {   // dab kar uchhalti hai
          hz.vy -= 24 * dt; hz.hy = Math.max(0, (hz.hy || 0) + hz.vy * dt); if (hz.hy === 0 && hz.vy < -2) hz.vy *= -.3;
          hz.obj.rotation.z += (hz.roll * (hz.hy > 0 ? .35 : .15) - hz.obj.rotation.z) * Math.min(1, dt * 8);
        }
        if (hz.hit) {
          hz.hitT += dt; const k = Math.exp(-hz.hitT * 2.2);
          hz.x += hz.vx * k * dt; hz.z -= hz.vf * k * dt; hz.obj.rotation.y += hz.spin * k * dt;
          hz.vy -= 24 * dt; hz.hy = Math.max(0, hz.hy + hz.vy * dt);
          if (hz.hy > 0) hz.obj.rotation.z += hz.roll * dt;
          else {
            if (hz.vy < -4) { hz.vy *= -.35; hz.roll *= .5; SH.fx.burst(hz.x, .3, hz.z, 10, 7); SH.audio.sfx('crash'); } else hz.vy = 0;
            const flat = Math.round(hz.obj.rotation.z / 6.2832) * 6.2832; hz.obj.rotation.z += (flat - hz.obj.rotation.z) * Math.min(1, dt * 7);
          }
          hz.obj.children[0].rotation.z = Math.sin(hz.hitT * 28) * .16 * k;
          if (hz.hitT < .6 && Math.random() < .5) sparks(hz.x, .4, hz.z, 1, 4);
          keepOut(hz, dt);
        }
        hz.obj.position.set(hz.x, hz.hy || 0, hz.z);
        (hz.obj.userData.puffs || []).forEach((q, j) => { const a = (performance.now() / 1300 + j / 3) % 1; q.position.set(Math.sin(a * 4 + j) * .25, 1.1 + a * 2.1, -.4); q.scale.setScalar(.8 + a * 1.8); q.userData.mat.opacity = .75 * (1 - a); });
        if (!hz.hit && !st.air && touching(hz)) { crash(hz); if (st.over) return; }
        if (hz.z > 3) hz.passed = true;
        if (hz.behind ? hz.z < -80 : hz.z > 9 || hz.z < -110) removeHazard(hz);
        continue;
      }
      hz.obj.position.set(hz.x, hz.y, hz.z);
      // chhoote hi toot kar udta hai, chahe bachao (shield) chalu ho ya nahi
      if (!st.air && touching(hz) && hz.y < 2) {
        knock(hz); sparks(hz.x, 1, -halfL(), 8); SH.audio.sfx('crash');
        hurt(); if (st.over) return;
        continue;
      }
      if (hz.z > 3) hz.passed = true;
      if (hz.z > 6) removeHazard(hz);
    }

    // sarak par coins aur magnet
    st.magnet -= dt; st.coinT -= dt; st.magT -= dt; st.hornT -= dt;
    const drop = (type, x, z) => { const o = make(type); o.position.set(x, 0, z); pickups.push({ obj:o, x, z, type }); };
    if (!st.bossDone && st.coinT <= 0) { st.coinT = rnd(4, 6); const x = (openLane() ?? 0); for (let i = 0; i < 6; i++) drop('coin', x, -72 - i * 3); }
    if (!st.bossDone && st.magT <= 0) { st.magT = rnd(20, 28); drop('magnet', openLane() ?? 0, -96); }
    // boxes
    for (const k of [...pickups]) {
      k.z += speed * dt; k.obj.position.z = k.z; k.obj.children[0].rotation.y += dt * 2.5;
      if (k.type === 'coin' && (st.magnet > 0 && k.z > -18 || S.data.up.magnet && k.z > -4 - 3 * S.data.up.magnet && Math.abs(k.x - car.x) < 1 + S.data.up.magnet)) { k.x += (car.x - k.x) * Math.min(1, dt * 9); k.z += (0 - k.z) * Math.min(1, dt * 5); }
      k.obj.position.x = k.x;
      const got = Math.abs(k.z) < CAR_HL + .5 && Math.abs(k.x - car.x) < CAR_HW + .7;
      if (got && k.type === 'coin') { st.picked++; addCoins(2); SH.audio.sfx('coin'); sparks(k.x, .9, k.z, 4, 3); events('hud'); }
      else if (got && k.type === 'magnet') { st.magnet = Math.max(st.magnet, 9); events('toast','MAGNET!'); SH.audio.sfx('magnet'); shockwave(car.x, 0, 2.5); }
      else if (got) {
        if (st.lives < st.maxLives) { st.lives++; events('toast','+1 life'); } else events('toast','+' + addCoins(10) + ' coins');
        SH.audio.sfx('life'); shockwave(car.x, 0, 2.5); sparks(car.x, 1.4, -.5, 10, 6); S.progress('box'); S.write(); events('hud');
      }
      if (got || k.z > 7) { pickups.splice(pickups.indexOf(k),1); release(k.obj); }
    }

    if (st.bossDone && (st.endT -= dt) <= 0) finish(true);
    events('frame');
  }

  // patthar zameen par gira: dhamaka, poori screen hilti hai, gaari uchhalti hai
  function land(h) {
    sparks(h.x, .3, h.z, h.sky ? 12 : 4, 4);
    shatter(h.x, .3, h.z, null, h.sky ? 9 : 4); if (h.sky) { shockwave(h.x, h.z, 3.6); for (const s of [-.8, .8]) SH.fx.dust(h.x + s, h.z, W.area === 2 ? 2 : 0, st.cfg.speed); }
    if (h.sky) { boomAt(h.x, .8, h.z, 4); SH.audio.sfx('thud'); SH.audio.sfx('rockfall'); SH.audio.sfx('rockbreak'); SH.audio.sfx('boom'); vibrate(180); events('quake', 1); ride.vy += 1.8; ride.vr += (h.x < car.x ? 1 : -1) * .5; }
    else if (h.z > -35) { SH.audio.sfx('rockfall'); events('quake', .3); }
  }

  const big = e => e.kind === 'troll' || e.kind === 'brute';
  function updateBoss(e, dt) {
    const enraged = e.hp < e.maxHp * .5;
    // weak point: har 7 second baad 2.5 second ke liye hara gola, tab damage 3 guna
    if (!e.orb) { e.orb = new T.Mesh(new T.IcosahedronGeometry(.6, 1), new T.MeshBasicMaterial({ color:0x39ff6a, wireframe:true })); fxGroup.add(e.orb); e.weakT = 5; }
    if (e.mode === 'fight' && (e.weakT -= dt) <= 0) { e.weakT = 7; e.weak = 2.5; events('toast','WEAK POINT! 3x damage'); SH.audio.sfx('weak'); }
    e.weak -= dt; e.orb.visible = e.weak > 0; e.orb.position.set(e.x, e.y + (e.ground ? 3 : 1.6), e.z + 1.8); e.orb.rotation.y += dt * 4;
    const baseZ = e.ground ? -23 : -21, baseY = e.ground ? 0 : 2.4;
    for (let i = e.queue.length - 1; i >= 0; i--) if ((e.queue[i].t -= dt) <= 0) e.queue.splice(i, 1)[0].run();
    if (e.mode === 'enter') { e.z += 22 * dt; if (e.z >= baseZ) { e.z = baseZ; e.mode = 'fight'; } }
    else if (e.mode === 'fight') {
      e.x += (Math.sin(e.t * (enraged ? 1.3 : .9)) * 3.3 - e.x) * Math.min(1, dt*2);
      e.y = baseY + (e.ground ? 0 : Math.sin(e.t*2.5) * .5);
      if ((e.attack -= dt) <= 0) {
        e.attack = Math.max(1.15, (3 - st.cfg.n * .03) * (big(e) ? .74 : .84)) * (enraged ? .78 : 1);
        if (big(e) && e.pattern % 4 === 0) e.extra = .6;   // giant ek ke baad doosra patthar bhi phenkta hai
        const n = e.pattern++ % 4;
        if (n === 0 && e.pattern > 1) special(e);   // har boss ka apna khaas hamla; hamesha nikalne ka rasta rehta hai
        else if (n === 1 && st.cfg.n >= 4) { // do lane, ek khali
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
      e.z -= 22 * dt; e.y += (baseY - e.y) * Math.min(1, dt*3); if (e.z <= baseZ) { e.z = baseZ; e.mode = 'fight'; if (e.again > 0) { e.again--; e.pattern = 2; e.attack = .15; } }
    }
    if (e.rotors) { spin(e.rotors[0], UP, dt * 22); spin(e.rotors[1], SIDE, dt * 30); e.obj.rotation.z = -e.x * .04; e.obj.rotation.x = e.mode === 'charge' ? .3 : .08; }
    if (e.kind === 'bird') { e.obj.rotation.z = Math.sin(e.t*2)*.1; e.obj.rotation.x = e.mode === 'charge' ? .5 : .1; }
    if (e.kind === 'ostrich') e.obj.userData.mixer.timeScale = e.mode === 'charge' ? 1.3 : e.mode === 'warn' ? 1 : .8;
    if (e.dead && e.strike) fxGroup.remove(e.strike);
  }
  function special(e) {
    const gap = (Math.random() * 3 | 0) - 1, lanes = [-1,0,1].filter(l => l !== gap);
    const later = (t, run) => e.queue.push({ t, run });
    const swing = () => { if (big(e) && e.mode === 'fight') { e.obj.userData.play(/Attack|Punch/, true); SH.audio.sfx('troll_hit'); e.swingT = 1.05; events('quake', .4); } };
    // seedha udne wala parinda (gaari ka peecha nahi karta)
    const straight = x => { const f = spawnFlyer(x); f.locked = true; f.tx = x; };
    let name, sub = 'DODGE';
    if (e.model === 'z_trex') { name = 'T-REX CHARGE'; sub = 'THREE TIMES'; e.again = 2; e.pattern = 2; e.attack = .15; SH.audio.sfx('troll_roar'); }
    else if (e.model === 'z_triceratops') { name = 'STAMPEDE'; [...lanes, lanes[0]].forEach((l, i) => later(i * .55, () => { const b = spawnBeast(l * 3); b.z = -52; })); }
    else if (e.model === 'orc') { name = 'BOULDER BARRAGE'; sub = 'KEEP MOVING'; for (let i = 0; i < 5; i++) later(i * .5, () => { throwRock(clamp(car.x, -LIMIT, LIMIT), e); swing(); }); }
    else if (e.kind === 'ghost') { name = 'GHOST SWARM'; sub = 'SHOOT THEM'; for (const x of [-3, 0, 3]) spawnFlyer(x); later(.9, () => { spawnFlyer(-2); spawnFlyer(2); }); }
    else if (e.kind === 'ostrich') { name = st.cfg.n > 10 ? 'TRIPLE CHARGE' : 'DOUBLE CHARGE'; e.again = st.cfg.n > 10 ? 2 : 1; e.pattern = 2; e.attack = .15; }
    else if (e.kind === 'bird') { name = 'BIRD WAVE'; sub = 'FIND THE GAP'; lanes.forEach((l, i) => { straight(l * 3); later(.5 + i * .15, () => straight(l * 3)); }); }
    else if (e.kind === 'heli') {
      name = 'CARPET BOMB'; sub = 'WEAVE'; lanes.forEach(l => throwRock(l * 3, e));
      const next = gap === 0 ? (Math.random() < .5 ? -1 : 1) : 0;
      later(1.1, () => [-1,0,1].filter(l => l !== next).forEach(l => throwRock(l * 3, e)));
    } else {
      name = 'GROUND SMASH'; sub = 'LAVA CRACKS'; lanes.forEach(l => throwRock(l * 3, e)); events('quake', .6);
      later(.9, () => { const x = clamp(car.x, -LIMIT, LIMIT); addHazard('lava', 'lava', { x, z:-34, hw:1, hl:.9, t:0 }); SH.audio.sfx('lava'); });
    }
    events('warn', { title:name + '!', sub });
  }
  const UP = new T.Vector3(0,1,0), SIDE = new T.Vector3(1,0,0), turnQ = new T.Quaternion(), parentQ = new T.Quaternion(), axisV = new T.Vector3();
  function spin(o, axis, a) {
    if (!o) return; o.parent.getWorldQuaternion(parentQ).invert(); axisV.copy(axis).applyQuaternion(parentQ).normalize();
    o.quaternion.premultiply(turnQ.setFromAxisAngle(axisV, a));
  }
  function throwRock(x, e, dz = 0) {
    const h = addHazard('rock', e.kind === 'heli' ? 'bomb' : 'rock', { x, z:e.z + 2 + dz, y:5, hw:.75, hl:.7, spin:6, fallAt:-99, vz: 17 + st.cfg.n * .2 });
    h.marker = new T.Mesh(markerGeo, markerMat); h.marker.scale.set(3,1,3); h.marker.position.set(x,.06,h.z); fxGroup.add(h.marker);
  }

  return { init, warm, perk, revive, REVIVE, buildCar, carAssets, stats, horn, goalValue, officerTick, setShadows, equip, assetsFor, start, stop, update, steerBy, usePower, state:st, car,
    set firing(v) { st.firing = v && st.running; },
    set gas(v) { const was = st.gas; st.gas = st.running ? v : 0; if (st.gas !== was && st.gas) { SH.audio.sfx(st.gas > 0 ? 'whoosh' : 'brake'); if (st.gas > 0) shockwave(car.x, 2.5, 1.6); } },
    set targetX(v) { car.tx = clamp(v, -LIMIT, LIMIT); },
    get lists() { return { enemies, hazards, bullets, pickups, debris }; },
    pause(v) { if (!st.over && st.cfg) { st.running = !v; if (v) { st.firing = false; st.gas = 0; } } } };
})();
