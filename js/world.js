'use strict';
// sarak, zameen, aasman, darakht: sab area ke hisab se
SH.world = (() => {
  const T = THREE, A = SH.assets;
  const CHUNKS = 8;
  let scene, groundMat, groundMesh, sky, skyCtx, skyTex, root, far, chunkLen = 14.4, chunks = [], offset = 0, areaIndex = -1, roadW = 14.4;
  const areaCache = new Map();

  function init(s) {
    scene = s;
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; skyCtx = cv.getContext('2d');
    skyTex = new T.CanvasTexture(cv); skyTex.encoding = T.sRGBEncoding; scene.background = skyTex;
    scene.fog = new T.Fog(0xffffff, 45, 105);
    root = new T.Group(); far = new T.Group(); scene.add(root, far);
  }
  function assetsFor(i) {
    const a = SH.AREAS[i];
    return ['road','ground', a.backdrop, ...a.near.map(p => p[0]), ...a.far.map(p => p[0])];
  }
  function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function pick(list, r) {
    let total = 0; for (const p of list) total += p[2];
    let v = r() * total; for (const p of list) if ((v -= p[2]) <= 0) return p; return list[0];
  }
  function tinted(mat, tint) {
    const c = mat.color;
    const leaf = c.g > c.r * 1.15 && c.g > .15, stone = !mat.map && !leaf && Math.abs(c.r - c.g) < .08 && Math.abs(c.g - c.b) < .1;
    const to = !mat.map && (leaf ? tint.leaf : stone ? tint.stone : null);
    if (!to) return mat;
    const key = mat.userData.key + '>' + to;
    if (!tintCache.has(key)) { const m = mat.clone(); m.color.set(to).convertSRGBToLinear(); m.userData.key = key; tintCache.set(key, m); }
    return tintCache.get(key);
  }
  const tintCache = new Map();

  function build(i) {
    if (areaCache.has(i)) return areaCache.get(i);
    const a = SH.AREAS[i];
    const src = A.template('road', { length: 1 });
    const scale = roadW / src.size.x;
    const variants = [];
    for (let v = 0; v < 4; v++) {
      const r = rng(1000 + i * 97 + v * 31), parts = [];
      const place = (name, height, x, z, ry) => {
        const tpl = A.template(name, { height });
        const m = new T.Matrix4().compose(new T.Vector3(x, 0, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0), ry), new T.Vector3(1,1,1));
        for (const p of tpl.parts) { const geo = p.geo.clone(); geo.applyMatrix4(m); parts.push({ geo, mat: tinted(p.mat, a.tint) }); }
      };
      for (const side of [-1, 1]) {
        for (let k = 0; k < 5; k++) { const p = pick(a.near, r); place(p[0], p[1] * (.85 + r() * .3), side * (roadW/2 + .9 + r() * 3.2), -chunkLen/2 + (k + r() * .8) * chunkLen / 5, p[0] === 's_fence' ? Math.PI/2 : r() * 6.28); }
        for (let k = 0; k < 4; k++) { const p = pick(a.far, r); place(p[0], p[1] * (.8 + r() * .4), side * (roadW/2 + 6 + r() * 11), -chunkLen/2 + (k + r() * .9) * chunkLen / 4, r() * 6.28); }
      }
      variants.push(A.mergeParts(parts));
    }
    const tile = src.parts.map(p => { const geo = p.geo.clone(); geo.scale(scale, scale, scale); return { geo, mat: p.mat }; });
    const tb = new T.Box3(); tile.forEach(p => { p.geo.computeBoundingBox(); tb.union(p.geo.boundingBox); });
    // asphalt ki satah (beech mein) y = 0 par
    const probe = new T.Raycaster(new T.Vector3(1.3, 20, 1.7), new T.Vector3(0, -1, 0));
    const hit = probe.intersectObjects(tile.map(p => new T.Mesh(p.geo, p.mat)))[0];
    const surface = hit ? hit.point.y : tb.min.y;
    tile.forEach(p => p.geo.translate(0, .01 - surface, 0));
    const data = { variants, tile, len: tb.max.z - tb.min.z };
    areaCache.set(i, data); return data;
  }

  function setArea(i) {
    const a = SH.AREAS[i];
    const g = skyCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, a.sky[0]); g.addColorStop(.3, a.sky[1]); g.addColorStop(.5, a.sky[2]); g.addColorStop(1, a.sky[2]);
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true;
    scene.fog.color.set(a.fog).convertSRGBToLinear();
    if (i === areaIndex) return;
    areaIndex = i;
    const data = build(i); chunkLen = data.len;
    root.clear(); chunks = [];
    for (let c = 0; c < CHUNKS; c++) {
      const grp = new T.Group();
      for (const p of data.tile) { const m = new T.Mesh(p.geo, p.mat); m.receiveShadow = true; grp.add(m); }
      for (const p of data.variants[c % data.variants.length]) grp.add(new T.Mesh(p.geo, p.mat));
      root.add(grp); chunks.push(grp);
    }
    // zameen: nature kit ka ground tile, bara kiya hua
    if (!groundMesh) {
      const t = A.template('ground', { length: 1 });
      groundMat = new T.MeshLambertMaterial();
      groundMesh = new T.Mesh(t.parts[0].geo, groundMat); groundMesh.scale.set(260, 1, 260); groundMesh.position.set(0, -.12, -90); groundMesh.receiveShadow = true; scene.add(groundMesh);
    }
    groundMat.color.set(a.ground).convertSRGBToLinear();
    // door ke pahar
    far.clear();
    const spots = a.backdrop === 'n_rock_tallC'
      ? [[-42,26,-112],[-22,15,-118],[30,30,-115],[52,20,-100],[-60,18,-85],[62,24,-72],[6,11,-125]]
      : a.backdrop === 'cabin' ? [[-44,17,-112],[34,21,-118],[-70,14,-70],[68,15,-75]]
      : [[-40,30,-118],[36,36,-120],[-66,26,-78],[66,24,-80],[2,18,-132]];
    spots.forEach(([x, h, z], n) => {
      const m = A.instance(A.template(a.backdrop, { height: h }));
      m.position.set(x, -1, z); m.rotation.y = n * 1.7; far.add(m);
    });
    layout();
  }
  function layout() {
    const total = CHUNKS * chunkLen;
    chunks.forEach((c, i) => { c.position.z = ((i * chunkLen + offset) % total) - total + chunkLen * 2; });
  }
  function update(dz) { offset += dz; layout(); }
  return { init, assetsFor, setArea, update, get area() { return areaIndex; }, get offset() { return offset; } };
})();
