'use strict';
// mausam (ret ka toofan, barish, barf) aur raat: dhund, roshni, zarre, headlight
SH.sky = (() => {
  const T = THREE, W = SH.world;
  let scene, hemi, sun, base, group, drops = null, beams, mode = 'clear', area = 0, t = 0, flashT = 0, nextFlash = 6, dot, dust, flake;
  const STORM = [
    { kind:'sand', name:'SANDSTORM!', fog:0xcf9c63, near:12, far:60, amb:'wind' },
    { kind:'rain', name:'HEAVY RAIN!', fog:0x6f828c, near:16, far:68, amb:'rain' },
    { kind:'snow', name:'SNOWSTORM!', fog:0xd5deea, near:12, far:58, amb:'wind' }
  ];
  function tex(draw, w = 64, h = 64) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return new T.CanvasTexture(c); }
  const load = (url, color) => new T.TextureLoader().load(url, x => { if (color) { x.encoding = T.sRGBEncoding; x.needsUpdate = true; } });
  function init(s, carGroup, lights) {
    dust = load('ui/dust.webp'); flake = load('ui/snowflake.webp'); 
    scene = s; [hemi, sun] = lights; base = { h:hemi.intensity, s:sun.intensity, hc:hemi.color.clone() };
    dot = tex(x => { const g = x.createRadialGradient(32,32,1,32,32,31); g.addColorStop(0,'rgba(255,255,255,1)'); g.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0,0,64,64); });
    group = new T.Group(); scene.add(group);
    sunLight = new T.PointLight(0xbfd8ff, 0, 140); sunLight.position.set(0, 18, -30); scene.add(sunLight);
    stars = starField(); stars.visible = false; scene.add(stars);
    // headlight: do roshni ki pattiyan sarak par
    const beam = tex(x => {
      const g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, 'rgba(255,240,190,.75)'); g.addColorStop(.6, 'rgba(255,235,170,.3)'); g.addColorStop(1, 'rgba(255,230,160,0)');
      x.filter = 'blur(6px)'; x.fillStyle = g; x.beginPath(); x.moveTo(52, 256); x.lineTo(76, 256); x.lineTo(122, 6); x.lineTo(6, 6); x.fill();
    }, 128, 256);
    const mat = new T.MeshBasicMaterial({ map:beam, transparent:true, depthWrite:false, blending:T.AdditiveBlending, fog:false });
    const geo = new T.PlaneGeometry(1, 1, 1, 24); geo.rotateX(-Math.PI / 2);
    beams = new T.Group(); beams.visible = false; carGroup.add(beams);
    for (const x of [-.7, .7]) { const m = new T.Mesh(geo, mat); m.scale.set(4, 1, 21); m.position.set(x * 1.5, .09, -12.2); beams.add(m); }
  }
  // ---- 3D badal ----
  const clouds = []; let sunLight, stars, cloudMat;
  const CLOUD = { clear:[0xffffff, .55, 8], storm:[0x4a5468, 1, 26], night:[0x27305a, .9, 10] };
  function starField() {
    const N = 320, P = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { P[i*3] = (Math.random() - .5) * 260; P[i*3+1] = 6 + Math.random() * 70; P[i*3+2] = -115 - Math.random() * 20; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3));
    return new T.Points(g, new T.PointsMaterial({ color:0xffffff, size:1.6, sizeAttenuation:false, fog:false }));
  }
  function skyClouds() {
    const [color, op, n] = CLOUD[mode];
    if (!cloudMat) {
      if (!SH.assets.gltfs.q_cloud1) return;
      cloudMat = new T.MeshLambertMaterial({ transparent:true, fog:false, emissive:0x000000 });
      for (let i = 0; i < 26; i++) {
        const o = SH.assets.instance(SH.assets.template('q_cloud' + (1 + i % 3), { length:14 + Math.random() * 16 }));
        o.traverse(m => { if (m.isMesh) { m.material = cloudMat; m.frustumCulled = false; } });
        scene.add(o); clouds.push(o);
      }
    }
    cloudMat.color.set(color).convertSRGBToLinear(); cloudMat.emissive.copy(cloudMat.color).multiplyScalar(mode === 'clear' ? .45 : .25); cloudMat.opacity = op;
    clouds.forEach((o, i) => {
      o.visible = i < n;
      const storm = mode === 'storm';
      o.position.set((Math.random() - .5) * (storm ? 110 : 150), (storm ? 7 : 12) + Math.random() * (storm ? 16 : 14), -65 - Math.random() * 35);
      o.scale.set(1, storm ? .6 : .5, 1);
    });
  }
  // ---- bijli: ooper badal se zameen tak toota phota 3D rasta ----
  const bolts = []; let segGeo, boltMat;
  function bolt(x, z) {
    if (!segGeo) { segGeo = new T.CylinderGeometry(1, 1, 1, 5, 1, true); boltMat = new T.MeshBasicMaterial({ color:0xeaf4ff, fog:false }); }
    const g = new T.Group(), up = new T.Vector3(0, 1, 0);
    const seg = (a, b, r) => { const d = b.clone().sub(a), m = new T.Mesh(segGeo, boltMat); m.position.copy(a).add(b).multiplyScalar(.5); m.scale.set(r, d.length(), r); m.quaternion.setFromUnitVectors(up, d.normalize()); g.add(m); };
    const path = (from, to, steps, r, fork) => {
      let p = from.clone();
      for (let i = 1; i <= steps; i++) {
        const q = from.clone().lerp(to, i / steps); if (i < steps) q.add(new T.Vector3((Math.random() - .5) * 2.6, (Math.random() - .5), (Math.random() - .5)));
        seg(p, q, r);
        if (fork && Math.random() < .3) path(q, q.clone().add(new T.Vector3((Math.random() - .5) * 9, -3 - Math.random() * 4, 0)), 3, r * .45, false);
        p = q;
      }
    };
    path(new T.Vector3(x + (Math.random() - .5) * 5, 24, z), new T.Vector3(x, 0, z), 11, .11, true);
    scene.add(g); bolts.push({ g, t:.3 });
    sunLight.position.set(x, 12, z + 3); sunLight.intensity = 5;
  }
  function skyTick(dt) {
    if (!cloudMat) skyClouds();
    for (const o of clouds) if (o.visible) { o.position.x += dt * (mode === 'storm' ? 5 : 1); if (o.position.x > 80) o.position.x = -80; }
    for (const b of [...bolts]) { b.t -= dt; b.g.visible = b.t > .18 || b.t < .12; if (b.t <= 0) { scene.remove(b.g); bolts.splice(bolts.indexOf(b), 1); } }
    if (sunLight.intensity > 0) sunLight.intensity = Math.max(0, sunLight.intensity - dt * 16);
  }
  const BOX = { x:18, y:13, z0:-42, z1:8 };
  const rx = () => (Math.random() * 2 - 1) * BOX.x, ry = () => Math.random() * BOX.y, rz = () => BOX.z0 + Math.random() * (BOX.z1 - BOX.z0);
  function particles(kind) {
    const N = kind === 'sand' ? 650 : kind === 'rain' ? 520 : 650, per = kind === 'rain' ? 2 : 1;
    const P = new Float32Array(N * per * 3), seed = new Float32Array(N);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3));
    for (let i = 0; i < N; i++) { seed[i] = Math.random(); put(P, i, per, rx(), ry(), rz()); }
    const obj = kind === 'rain'
      ? new T.LineSegments(g, new T.LineBasicMaterial({ color:0xd5ecff, transparent:true, opacity:.55 }))
      : new T.Points(g, new T.PointsMaterial({ map: kind === 'sand' ? dust : flake, transparent:true, depthWrite:false, color: kind === 'sand' ? 0xe9b06a : 0xffffff, size: kind === 'sand' ? .42 : .42, opacity: kind === 'sand' ? .55 : .95 }));
    obj.frustumCulled = false; return { obj, P, seed, per, N, kind };
  }
  function put(P, i, per, x, y, z) { let k = i * per * 3; P[k] = x; P[k+1] = y; P[k+2] = z; if (per === 2) { P[k+3] = x + .12; P[k+4] = y + .85; P[k+5] = z - .1; } }
  function move(dt, speed) {
    const { P, seed, per, N, kind } = drops;
    for (let i = 0; i < N; i++) {
      const k = i * per * 3, s = seed[i]; let x = P[k], y = P[k+1], z = P[k+2] + speed * dt * .6;
      if (kind === 'rain') { y -= (19 + s * 8) * dt; x -= 2.5 * dt; }
      else if (kind === 'snow') { y -= (2 + s * 2.5) * dt; x += (3.5 + Math.sin(t * 2 + s * 20) * 2) * dt; }
      else { x += (13 + s * 12) * dt; y += Math.sin(t * 3 + s * 30) * 1.4 * dt; }
      if (y < 0) y += BOX.y; if (x > BOX.x) x -= 2 * BOX.x; if (x < -BOX.x) x += 2 * BOX.x; if (z > BOX.z1) z -= BOX.z1 - BOX.z0;
      put(P, i, per, x, y, z);
    }
    drops.obj.geometry.attributes.position.needsUpdate = true;
  }
  function reset() {
    if (drops) { group.remove(drops.obj); drops.obj.geometry.dispose(); drops.obj.material.dispose(); drops = null; }
    mode = 'clear'; hemi.intensity = base.h; sun.intensity = base.s; hemi.color.copy(base.hc);
    beams.visible = false; scene.fog.near = 45; scene.fog.far = 105; W.showFar(true); SH.audio.ambient('');
    stars.visible = false; bolts.forEach(b => scene.remove(b.g)); bolts.length = 0; sunLight.intensity = 0; skyClouds();
  }
  // 'clear' | 'storm' | 'night'; W.setArea ke baad bulao. Wapas: alert ke liye naam
  function set(a, m) {
    reset(); area = a; mode = m; W.setArea(a);
    if (m === 'storm') {
      const s = STORM[a]; scene.fog.color.set(s.fog).convertSRGBToLinear(); scene.fog.near = s.near; scene.fog.far = s.far;
      scene.background = new T.Color(a === 1 ? 0x252d40 : s.fog).convertSRGBToLinear(); W.showFar(false); skyClouds(); nextFlash = 2.5;
      drops = particles(s.kind); group.add(drops.obj); SH.audio.ambient(s.amb);
      if (s.kind === 'rain') { hemi.intensity = base.h * .75; sun.intensity = base.s * .3; hemi.color.set(0xc8dcff); }
      return s.name;
    }
    if (m === 'night') {
      scene.fog.color.set(0x0a1330).convertSRGBToLinear(); scene.fog.near = 26; scene.fog.far = 88;
      scene.background = new T.Color(0x0a1330).convertSRGBToLinear(); W.showFar(false); stars.visible = true; skyClouds();
      hemi.intensity = base.h * .55; sun.intensity = base.s * .22; hemi.color.set(0x8fa8ff); beams.visible = true;
      return 'NIGHT DRIVE';
    }
    return '';
  }
  function update(dt, speed) {
    t += dt;
    if (drops) move(dt, speed);
    skyTick(dt);
    if (mode === 'storm') {   // bijli
      if ((nextFlash -= dt) < 0) { nextFlash = 2.5 + Math.random() * 4; flashT = .35; SH.audio.sfx('thunder'); bolt((Math.random() < .5 ? -1 : 1) * (7 + Math.random() * 16), -40 - Math.random() * 35); }
      if (flashT > 0) { flashT -= dt; hemi.intensity = base.h * (flashT > 0 && Math.floor(flashT * 18) % 2 ? 2.3 : area === 1 ? .75 : 1); }
    }
  }
  return { init, set, update, reset, bolt, get mode() { return mode; } };
})();
SH.weatherFor = n => [3, 6, 9].includes(n % 10) ? 'storm' : [4, 8].includes(n % 10) || n === 30 ? 'night' : 'clear';
