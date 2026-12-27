// Takkar aur nuqsaan: chingariyan, gaari mein dent, latakte purze, aag, aur roshni ki chamak
SH.fx = (() => {
  const T = THREE, rnd = (a, b) => a + Math.random() * (b - a);
  let scene, tex = {}, live = [], free = [], car = null, clock = 0;
  const load = n => { const t = new T.TextureLoader().load(`ui/p_${n}.webp`, x => { x.needsUpdate = true; }); t.encoding = T.sRGBEncoding; return t; };
  const additive = (map, color) => new T.SpriteMaterial({ map, color, transparent:true, depthWrite:false, blending:T.AdditiveBlending });
  let sparkMat, hitMat, fireMats, smokeMat, dustMats;
  function init(s) {
    scene = s; for (const n of ['smoke', 'flame', 'spark', 'flame2']) tex[n] = load(n);
    sparkMat = additive(tex.spark, 0xffb040); hitMat = additive(tex.spark, 0xfff2c0);
    fireMats = [additive(tex.flame, 0xff8a20), additive(tex.flame2, 0xff5a10)];
    const soft = (color, opacity) => new T.SpriteMaterial({ map:tex.smoke, color, opacity, transparent:true, depthWrite:false });
    smokeMat = soft(0x2a2624, .7); dustMats = [soft(0xc9a477, .5), soft(0x8a6a48, .5), soft(0xf4f8ff, .6), soft(0xbfe4f2, .65)];
  }
  function add(mat, x, y, z, size, life, vx = 0, vy = 0, vz = 0, g = 0, grow = 0) {
    if (live.length >= 90) return;
    const s = free.pop() || new T.Sprite(mat); s.material = mat; s.position.set(x, y, z); s.scale.set(size, size, 1); scene.add(s);
    live.push({ s, t:0, life, size, vx, vy, vz, g, grow });
  }
  function burst(x, y, z, n, power) {
    for (let i = 0; i < n; i++) add(sparkMat, x, y, z, rnd(.45, 1), rnd(.25, .55), rnd(-power, power) * .8, rnd(1, power), rnd(-power, power) * .6, 24);
  }
  const impact = (x, y, z, size = 3) => { add(hitMat, x, y, z, size, .18); burst(x, y, z, 10, 9); };
  // tyre ke peeche dhool / barf / pani ke chheente (0 ret, 1 keechar, 2 barf, 3 pani)
  function dust(x, z, type, speed) { add(dustMats[type], x + rnd(-.15, .15), .3, z, rnd(.6, 1), rnd(.45, .7), rnd(-.8, .8), rnd(.6, 1.8), speed * .45, 0, 1.6); }
  // bara dhamaka: aag ke gole, uthta kala dhuan aur chingariyan
  function boom(x, y, z, size) {
    add(hitMat, x, y, z, size * 1.5, .14);
    for (let i = 0; i < 4; i++) add(fireMats[1], x + rnd(-.3, .3) * size, y + rnd(-.2, .3) * size, z, size * rnd(.4, .7), rnd(.25, .45), rnd(-1, 1), rnd(1, 3), 0, 0, 1.2);
    for (let i = 0; i < 3; i++) add(smokeMat, x + rnd(-.4, .4) * size, y + rnd(0, .4) * size, z, size * rnd(.45, .65), rnd(.7, 1.1), rnd(-.7, .7), rnd(1.5, 3), 3, 0, 1.3);
    burst(x, y, z, 8, 10);
  }
  function tick(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; p.t += dt; const k = p.t / p.life;
      p.vy -= p.g * dt; p.s.position.x += p.vx * dt; p.s.position.y = Math.max(.08, p.s.position.y + p.vy * dt); p.s.position.z += p.vz * dt;
      const w = p.size * (p.grow ? (1 + k * p.grow) * Math.min(1, (1 - k) * 3) : 1 - k * .7); p.s.scale.set(w, w, 1);
      if (k >= 1) { scene.remove(p.s); free.push(p.s); live.splice(i, 1); }
    }
  }
  function clear() { for (const p of live) { scene.remove(p.s); free.push(p.s); } live.length = 0; }
  // light: model ke apne material par chamak (nuqsaan ka jhatka)
  function glow(list, on, hex) {
    for (const [m, base] of list) if (m.emissive) { if (on) m.emissive.setHex(hex); else m.emissive.copy(base); }
  }
  // dent: asli model ke vertex chot ki jagah se andar dhans jate hain
  const HITS = [[.45, .5, .5], [-.45, .42, .5], [.1, .95, .2], [-.5, .5, -.1], [.5, .55, -.35]];
  const noise = (a, b, c) => { const v = Math.sin(a * 91.7 + b * 47.3 + c * 13.1) * 4375.85; return v - Math.floor(v) - .5; };
  function dentGeo(orig, size, n, strength) {
    const geo = orig.clone(), src = orig.attributes.position, pos = geo.attributes.position, R = size.x * .75;
    for (let i = 0; i < src.count; i++) {
      const x = src.getX(i), y = src.getY(i), z = src.getZ(i); let dx = 0, dy = 0, dz = 0;
      for (let h = 0; h < Math.min(n, HITS.length); h++) {
        const hx = HITS[h][0] * size.x, hy = HITS[h][1] * size.y, hz = HITS[h][2] * size.z, d = Math.hypot(x - hx, y - hy, z - hz);
        if (d >= R) continue;
        const w = 1 - d / R, ix = -hx, iy = size.y * .4 - hy, iz = -hz, len = Math.hypot(ix, iy, iz) || 1, push = w * strength;
        dx += ix / len * push + noise(x, y, z) * push * .35; dy += iy / len * push + noise(y, z, x) * push * .25; dz += iz / len * push + noise(z, x, y) * push * .35;
      }
      pos.setXYZ(i, x + dx, Math.max(0, y + dy), z + dz);
    }
    geo.computeVertexNormals(); geo.computeBoundingSphere(); return geo;
  }
  // kisi bhi gaari (instance) mein dent; wapas karne wala function lautata hai
  function dent(root, size, n, strength = .3) {
    const done = [];
    for (const m of root.children) if (m.isMesh) { const orig = m.geometry; m.geometry = dentGeo(orig, size, n, strength); done.push([m, orig]); }
    return () => { for (const [m, orig] of done) { m.geometry.dispose(); m.geometry = orig; } };
  }

  // ---- khiladi ki gaari ----
  function bind(holder, body, tpl, boat) { if (car && car.undo) car.undo(); car = { holder, body, size:tpl.size, level:0, boat, undo:null, extra:null }; }
  const dark = new Map();
  const piece = (name, opts) => { const o = SH.assets.instance(SH.assets.template(name, opts), { shadow:false });
    o.traverse(m => { if (!m.isMesh) return; let d = dark.get(m.material); if (!d) { d = m.material.clone(); d.color.multiplyScalar(.3); dark.set(m.material, d); } m.material = d; }); return o; };
  function setLevel(n) {
    car.level = n;
    if (car.undo) { car.undo(); car.undo = null; }
    if (car.extra) { car.holder.remove(car.extra); car.extra = null; }
    if (!n) return;
    car.undo = dent(car.body, car.size, n, [0, .23, .27, .32][n]);
    if (car.boat) return;
    const s = car.size, g = car.extra = new T.Group(), u = g.userData;
    // peeche ka bumper aik taraf se ukhar kar ghisat raha hai
    u.bumper = piece('k_bumper', { length:1.7 }); u.bumper.scale.setScalar(s.x / 2.35); u.bumper.position.set(s.x * .12, .22, s.z / 2 + .1); u.bumper.rotation.z = .24; g.add(u.bumper);
    if (n >= 2) {   // darwaza khula jhool raha hai
      const d = piece('k_door', { height:1 }), pivot = new T.Group(); d.position.z = d.userData.size.z / 2; pivot.add(d);
      pivot.position.set(-s.x / 2 - .02, s.y * .2, -s.z * .12); g.add(pivot); u.door = pivot;
    }
    if (n >= 3) u.fire = [0, 1, 2, 3].map(i => { const f = new T.Sprite(fireMats[i % 2]); f.position.set((i % 2 ? .38 : -.38), s.y * (i < 2 ? .82 : .66), i < 2 ? s.z * .34 : -s.z * .28); g.add(f); return f; });
    car.holder.add(g);
  }
  function damage(n, dt, speed) {
    if (!car) return;
    n = Math.max(0, Math.min(3, n));
    
    if (n !== car.level) setLevel(n);
    clock += dt;
    const u = car.extra && car.extra.userData; if (!u) return;
    u.bumper.rotation.z = .24 + Math.sin(clock * 19) * .05; u.bumper.position.y = .22 + Math.abs(Math.sin(clock * 23)) * .05;
    if (speed > 0 && Math.random() < dt * 14) add(sparkMat, car.holder.parent.position.x - car.size.x * .3, .12, car.size.z / 2 + .2, rnd(.25, .5), .25, rnd(-1, 1), rnd(1, 3), rnd(3, 8), 20);
    if (u.door) u.door.rotation.y = -(.55 + Math.sin(clock * 8) * .35);
    if (u.fire) u.fire.forEach((f, i) => { const k = .75 + Math.sin(clock * 17 + i * 2) * .25; f.scale.set(1.25 * k, 1.9 * k, 1); f.material.rotation = Math.sin(clock * 9 + i) * .15; });
  }
  return { init, burst, impact, dust, boom, tick, clear, glow, dent, bind, damage, smokeMap:() => tex.smoke };
})();
