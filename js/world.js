'use strict';
// sarak, zameen, aasman, darakht: sab area ke hisab se
SH.world = (() => {
  const T = THREE, A = SH.assets;
  const CHUNKS = 9, ROADS = ['road_crack1','road_crack2'];
  // sarak ke mor aur utaar charhao: sirf dikhne mein jhukti hai, khel ka hisab seedha rehta hai
  const BEND = { value: new T.Vector2() };
  T.Material.prototype.onBeforeCompile = function (sh) {
    if (this.isMeshDepthMaterial || this.isMeshDistanceMaterial) return;
    sh.uniforms.uBend = BEND;
    const bend = '{ float bz = min(0.0, mvPosition.z + 14.0); mvPosition.xy += uBend * bz * bz; }';
    sh.vertexShader = 'uniform vec2 uBend;\n' + sh.vertexShader
      .replace('#include <project_vertex>', T.ShaderChunk.project_vertex.replace('gl_Position', bend + '\ngl_Position'))
      .replace('vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );', 'vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );\n' + bend);
  };
  let scene, groundMesh, groundMat, sky, skyCtx, skyTex, root, far, chunkLen = 14.4, chunks = [], offset = 0, areaIndex = -1, roadW = 14.4;
  const areaCache = new Map();
  let style = 0, built = 0;   // 0 = tooti sarak, 1 = saaf highway
  const key = i => i + ':' + style;
  function setStyle(n) { style = n ? 1 : 0; }

  // lambe triangles kaat do taake mor par sarak narmi se mure
  function subdivide(geo, maxZ) {
    const names = Object.keys(geo.attributes), src = names.map(n => geo.attributes[n]);
    const data = names.map((n, k) => Array.from(src[k].array)), P = data[names.indexOf('position')];
    const mids = new Map(), out = [], stack = Array.from(geo.index.array);
    const mid = (a, b) => { const key = a < b ? a + '_' + b : b + '_' + a; let m = mids.get(key);
      if (m === undefined) { m = P.length / 3; data.forEach((d, k) => { const s = src[k].itemSize; for (let j = 0; j < s; j++) d.push((d[a*s+j] + d[b*s+j]) / 2); }); mids.set(key, m); }
      return m; };
    while (stack.length) {
      const c = stack.pop(), b = stack.pop(), a = stack.pop(), e = [[a,b,c],[b,c,a],[c,a,b]];
      let best = null, len = maxZ;
      for (const t of e) { const d = Math.abs(P[t[0]*3+2] - P[t[1]*3+2]); if (d > len) { len = d; best = t; } }
      if (!best) { out.push(a, b, c); continue; }
      const m = mid(best[0], best[1]); stack.push(best[0], m, best[2], m, best[1], best[2]);
    }
    const g = new T.BufferGeometry();
    names.forEach((n, k) => g.setAttribute(n, new T.BufferAttribute(new Float32Array(data[k]), src[k].itemSize)));
    g.setIndex(out); g.computeBoundingSphere(); return g;
  }

  function init(s) {
    scene = s;
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; skyCtx = cv.getContext('2d');
    skyTex = new T.CanvasTexture(cv); skyTex.encoding = T.sRGBEncoding; scene.background = skyTex;
    loadSkies();
    scene.fog = new T.Fog(0xffffff, 45, 105);
    root = new T.Group(); far = new T.Group(); scene.add(root, far);
  }
  // sarak par bikhra malba: [model, height, rang]
  const FLAT = [['y_chunks',.2,0x555050],['y_planks',.1,0xa08060],['debris_plate',.08],['debris_bolt',.12],['y_chunks',.14,0x6a6460],['k_door',.14,0x8a6a5a,1]];
  const EDGE = [['x_cinder',.5],['x_pallet',.3],['x_wheel',.4],['x_barrier',1],['x_trash',.75],['k_bumper',.45,0x777070],['k_axle',.45,0x665a55],['x_rocks',.7],['y_chunks',.45,0x6a6460],['a_Traffic_Cone',.9],['a_Barrel',1.1]];
  const BIG = [['x_wreck',4.4],['x_armored',5],['x_truck',6],['x_couch',2.8],['kc_sedan',3.8],['kc_taxi',3.8]];
  const houses = i => i === 0 ? ['ki_a','ki_b','ki_d','ki_r','ki_t'] : ['ks_a','ks_b','ks_c','ks_e','ks_g'];
  function assetsFor(i) {
    const a = SH.AREAS[i];
    return [...SH.roads.models, 'q_cloud1', 'q_cloud2', 'q_cloud3', 'ground', ...ROADS, ...FLAT.map(p => p[0]), ...EDGE.map(p => p[0]), ...BIG.map(p => p[0]), ...a.backdrop.map(p => p[0]), ...a.near.map(p => p[0]), ...a.far.map(p => p[0]), ...(i === 0 ? ['c_city'] : []), ...houses(i)];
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

  function shade(mat, hex) {
    if (!hex) return mat;
    const key = mat.userData.key + '*' + hex;
    if (!tintCache.has(key)) { const m = mat.clone(); m.color.multiply(new T.Color(hex).convertSRGBToLinear()).multiplyScalar(1.6); m.userData.key = key; tintCache.set(key, m); }
    return tintCache.get(key);
  }
  function roadTile(name) {
    const src = A.template(name, { length: 1 }), k = roadW / src.size.x;
    const parts = src.parts.map(p => { const geo = p.geo.clone(); geo.scale(k, k * .5, k); return { geo, mat: p.mat }; });
    // asphalt ki satah y = .01 par (kai jagah naap kar beech wali qeemat)
    const meshes = parts.map(p => { p.geo.computeBoundingSphere(); return new T.Mesh(p.geo, p.mat); }), ys = [], ray = new T.Raycaster();
    for (const x of [-3.9, -2.2, 2.2, 3.9]) for (const z of [-6, -3.3, 0, 3.3, 6]) {
      ray.set(new T.Vector3(x, 20, z), new T.Vector3(0, -1, 0)); const h = ray.intersectObjects(meshes)[0]; if (h) ys.push(h.point.y);
    }
    ys.sort((a, b) => a - b); const surface = ys[ys.length >> 1] || 0;
    parts.forEach(p => { p.geo.translate(0, .01 - surface, 0); p.geo.computeBoundingSphere(); });
    // gaddha zameen ke model se neeche na jaye, warna neeche ki barf/ghaas jhaankti hai
    for (const p of parts) { const P = p.geo.attributes.position; for (let v = 0; v < P.count; v++) if (P.getY(v) < -.17) P.setY(v, -.17); p.geo.computeBoundingSphere(); }
    const len = src.size.z * k;
    return { parts: parts.map(p => ({ geo: subdivide(p.geo, 1.3), mat: p.mat })), len, map: heightMap(meshes, len) };
  }
  // asli jaisi pakki sarak: asphalt, lane ki lakeerein, ubhre kinaray aur footpath. Bilkul hamwar = smooth
  const LEN = 14.4, roadCache = new Map();
  function canvasMat(key, draw) {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); draw(x, rng(77));
    const map = new T.CanvasTexture(c); map.encoding = T.sRGBEncoding; map.anisotropy = 8;
    const m = new T.MeshLambertMaterial({ map }); m.userData.key = key; return m;
  }
  function grain(x, r, base, n) {
    x.fillStyle = base; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < n; i++) { const v = r() < .5 ? 0 : 255; x.fillStyle = `rgba(${v},${v},${v},${.03 + r() * .09})`; x.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
  }
  function cleanTile() {
    if (roadCache.size) return roadCache.get(0);
    const asphalt = canvasMat('road', (x, r) => {
      grain(x, r, '#44464c', 9000);
      const px = m => (m / 11 + .5) * 512;
      x.fillStyle = '#0000001e'; for (const lane of [-2.9, 0, 2.9]) for (const t of [-.7, .7]) x.fillRect(px(lane + t) - 12, 0, 24, 512);
      x.fillStyle = '#f2f2ea'; for (const e of [-4.95, 4.95]) x.fillRect(px(e) - 4, 0, 8, 512);
      x.fillStyle = '#ffd23f'; for (const l of [-1.45, 1.45]) for (const y of [20, 276]) x.fillRect(px(l) - 4, y, 8, 130);
    });
    const walk = canvasMat('walk', (x, r) => { grain(x, r, '#a9a49a', 4000); x.strokeStyle = '#0004'; x.lineWidth = 6; for (let i = 0; i <= 512; i += 128) { x.strokeRect(0, i, 512, 128); x.strokeRect(i, 0, 128, 512); } });
    const curb = canvasMat('curb', (x, r) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#e8e6e0' : '#c8382c'; x.fillRect(0, i * 64, 512, 64); } });
    const flatAt = (w, x, y, mat) => { const g = new T.PlaneGeometry(w, LEN, 2, 12); g.rotateX(-Math.PI / 2); g.translate(x, y, 0); return { geo:g, mat }; };
    const parts = [flatAt(11, 0, .01, asphalt)];
    for (const side of [-1, 1]) {
      parts.push(flatAt(1.6, side * 6.45, .1, walk));
      const g = new T.BoxGeometry(.3, .2, LEN, 1, 1, 12); g.translate(side * 5.55, .06, 0); parts.push({ geo:g, mat:curb });
    }
    const tile = { parts, len:LEN, map:{ nx:1, nz:1, h:new Float32Array(1), len:LEN } };
    roadCache.set(0, tile); return tile;
  }
  // sarak ke 3D model ki asli oonchai naap kar naqsha (gaddhe aur ubhre tukre), gaari isi par chalti hai
  const STEP = .3, HALF = 6;
  const maps = new Map();
  function heightMap(meshes, len) {
    const nx = Math.round(2 * HALF / STEP) + 1, nz = Math.round(len / STEP) + 1, h = new Float32Array(nx * nz);
    const ray = new T.Raycaster(), from = new T.Vector3(), down = new T.Vector3(0, -1, 0);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      from.set(-HALF + i * STEP, 20, -len / 2 + Math.min(j * STEP, len - .01)); ray.set(from, down);
      const hit = ray.intersectObjects(meshes)[0];
      h[i * nz + j] = hit ? Math.max(-.2, Math.min(.2, hit.point.y - .01)) : 0;
    }
    return { nx, nz, h, len };
  }
  function sample(m, x, z) {
    const i = Math.round((x + HALF) / STEP), j = Math.round((z + m.len / 2) / STEP);
    return i < 0 || j < 0 || i >= m.nx || j >= m.nz ? 0 : m.h[i * m.nz + j];
  }
  // duniya ke nuqte (x, z) par sarak ki oonchai
  function roadHeight(x, z) {
    if (river) return .05 * Math.sin(z * 1.6 + offset * 1.1) + .025 * Math.sin(x * 2 + offset * .6);
    const data = areaCache.get(areaIndex + ':' + built); if (!data) return 0;
    for (let c = 0; c < chunks.length; c++) {
      const lz = z - chunks[c].position.z; if (lz < -chunkLen / 2 || lz >= chunkLen / 2) continue;
      if (chunks[c].userData.kind !== 'base') return 0;
      const turned = c % 4 > 1 ? -1 : 1;
      let h = sample(data.tiles[c % data.tiles.length].map, x * turned, lz * turned);
      for (const b of data.bumps[c % data.variants.length]) if ((x - b.x) ** 2 + (lz - b.z) ** 2 < b.r * b.r) h = Math.max(h, b.h);
      return h;
    }
    return 0;
  }

  function build(i) {
    if (areaCache.has(key(i))) return areaCache.get(key(i));
    const a = SH.AREAS[i], tiles = style ? [cleanTile()] : ROADS.map(roadTile), len = tiles[0].len;
    const variants = [], bumps = [], litter = [], edges = [];
    for (let v = 0; v < 4; v++) {
      const r = rng(1000 + i * 97 + v * 31), parts = [], onRoad = [], onEdge = [];
      const place = (name, opts, x, z, ry, o = {}, into = parts) => {
        const tpl = A.template(name, opts);
        const q = new T.Quaternion().setFromEuler(new T.Euler(0, ry, o.lie ? Math.PI/2 : 0, 'YXZ'));
        const m = new T.Matrix4().compose(new T.Vector3(x, o.y || 0, z), q, new T.Vector3(1,1,1));
        for (const p of tpl.parts) { const geo = p.geo.clone(); geo.applyMatrix4(m); into.push({ geo, mat: o.shade ? shade(p.mat, o.shade) : tinted(p.mat, a.tint) }); }
      };
      const at = (k, n) => -len/2 + (k + r() * .8) * len / n;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 5; k++) { const p = pick(a.near, r); place(p[0], { height:p[1] * (.85 + r() * .3) }, side * (roadW/2 + 1.1 + r() * 3.2), at(k, 5), p[0] === 's_fence' ? Math.PI/2 : r() * 6.28); }
        for (let k = 0; k < 5; k++) { const p = pick(a.far, r); place(p[0], { height:p[1] * (.8 + r() * .4) }, side * (roadW/2 + 6 + r() * 12), at(k, 5), r() * 6.28); }
        // kinaray ka malba
        for (let k = 0; k < 5; k++) { const p = EDGE[r() * EDGE.length | 0]; place(p[0], { height:p[1] * (.8 + r() * .4) }, side * (5.6 + r() * 1.5), at(k, 5), r() * 6.28, { shade:p[2] }, onEdge); }
      }
      // ek tooti gaari ya sofa
      // registan mein har doosre hisse par ujra shehar, baqi par tooti gaari
      if (i === 0 && v % 2) place('c_city', { length:34 }, (v === 1 ? 1 : -1) * 27, 0, v === 1 ? -Math.PI/2 : Math.PI/2);
      else { const big = BIG[v % 2 ? v : (v + 4) % BIG.length]; place(big[0], { length:big[1] }, (v % 2 ? 1 : -1) * (7.3 + r() * .5), r() * 4 - 2, r() * 6.28, {}, onEdge); }
      // nayi buildings: har hisse mein aik, baari baari dono taraf
      { const list = houses(i), s = v < 2 ? -1 : 1; place(list[r() * list.length | 0], { height:4.5 + r() * 2 }, s * (15 + r() * 4), r() * 6 - 3, -s * Math.PI / 2); }
      // lanes mein chapta malba (gaari is ke upar chadh kar uchhalti hai)
      const bump = []; bumps.push(bump);
      for (let k = 0; k < (style ? 0 : 9); k++) {
        const p = FLAT[r() * FLAT.length | 0], opts = p[3] ? { length:.9 } : { height:p[1] }, x = r() * 9.6 - 4.8, z = at(k, 9);
        place(p[0], opts, x, z, r() * 6.28, { shade:p[2], lie:p[3], y:p[3] ? .08 : 0 }, onRoad);
        const size = A.template(p[0], opts).size;
        bump.push({ x, z, r: Math.max(.25, Math.min(.55, (size.x + size.z) / 4)), h: p[3] ? .14 : Math.min(.2, size.y) });
      }
      variants.push(A.mergeParts(parts)); litter.push(A.mergeParts(onRoad)); edges.push(A.mergeParts(onEdge));
    }
    const data = { variants, litter, bumps, tiles, len, edges };
    areaCache.set(key(i), data); return data;
  }

  const hazeCache = new Map();
  function hazy(mat, fog) {
    const key = mat.uuid + fog;
    if (!hazeCache.has(key)) { const m = mat.clone(); m.fog = false; m.emissive.set(fog).convertSRGBToLinear().multiplyScalar(.28); m.color.multiplyScalar(.75); hazeCache.set(key, m); }
    return hazeCache.get(key);
  }
  // aasman ki tasveerein (har area ki apni)
  const skies = [], loaded = [];
  function loadSkies() {
    SH.AREAS.forEach((a, i) => new T.TextureLoader().load(`sky/${a.id}.webp`, t => {
      t.encoding = T.sRGBEncoding; t.matrixAutoUpdate = true; skies[i] = t; if (areaIndex === i) scene.background = t;
    }));
  }
  // tasveer ka nichla kinara horizon par rahe, screen kisi bhi shakal ki ho
  const flat = new T.Vector3();
  function skyView(camera) {
    const t = scene.background; if (!t || !t.isTexture || t === skyTex) return;
    camera.updateMatrixWorld();
    camera.getWorldDirection(flat); flat.y = 0; flat.normalize().multiplyScalar(500).add(camera.position);
    const base = (flat.project(camera).y + 1) / 2 - .02, h = Math.max(.3, 1 - base);
    const rx = Math.min(1, camera.aspect / h / (t.image.width / t.image.height));
    t.repeat.set(rx, 1 / h); t.offset.set(Math.max(0, Math.min(1 - rx, (1 - rx) / 2 - BEND.value.x * 25)), -base / h);
  }
  function setArea(i) {
    const a = SH.AREAS[i];
    const g = skyCtx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, a.sky[0]); g.addColorStop(.3, a.sky[1]); g.addColorStop(.5, a.sky[2]); g.addColorStop(1, a.sky[2]);
    skyCtx.fillStyle = g; skyCtx.fillRect(0, 0, 4, 256); skyTex.needsUpdate = true;
    scene.fog.color.set(a.fog).convertSRGBToLinear();
    scene.background = skies[i] || skyTex;
    if (i === areaIndex && built === style) return;
    areaIndex = i; built = style;
    const data = build(i); chunkLen = data.len;
    root.clear(); chunks = [];
    for (let c = 0; c < CHUNKS; c++) {
      const grp = new T.Group();
      const road = new T.Group(); road.rotation.y = c % 4 > 1 ? Math.PI : 0; grp.add(road);
      for (const p of data.tiles[c % data.tiles.length].parts) { const m = new T.Mesh(p.geo, p.mat); m.receiveShadow = true; road.add(m); }
      const sc = new T.Group(); grp.add(sc); grp.userData.sc = sc;
      for (const p of data.variants[c % data.variants.length]) sc.add(new T.Mesh(p.geo, p.mat));
      const junk = new T.Group(); junk.visible = littered; grp.add(junk); grp.userData.junk = junk;
      for (const p of data.litter[c % data.litter.length]) junk.add(new T.Mesh(p.geo, p.mat));
      const edge = new T.Group(); grp.add(edge); for (const p of data.edges[c % data.edges.length]) edge.add(new T.Mesh(p.geo, p.mat));
      grp.userData.road = road; grp.userData.edge = edge; grp.userData.kinds = {}; grp.userData.kind = 'base'; grp.userData.n = c;
      root.add(grp); chunks.push(grp);
    }
    applyRiver();
    if (!littered) clearSpot();
    // zameen: nature kit ka ground tile, bara kiya hua
    if (!groundMesh) {
      const t = A.template('ground', { length: 1 });
      groundMat = new T.MeshLambertMaterial();
      const geo = t.parts[0].geo.clone(); geo.scale(260, 1, 260); groundMesh = new T.Mesh(subdivide(geo, 5), groundMat); groundMesh.position.set(0, -.19, -90); groundMesh.frustumCulled = false; groundMesh.receiveShadow = true; scene.add(groundMesh);
    }
    groundMat.color.set(a.ground).convertSRGBToLinear();
    // door ke pahar
    far.clear();
    a.backdrop.forEach(([name, x, h, z], n) => {
      const m = A.instance(A.template(name, { height: h }));
      // door ke pahar dhund mein gum na hon, bas thora halka rang
      m.traverse(o => { if (o.isMesh) { o.material = hazy(o.material, a.fog); o.frustumCulled = false; } });
      m.position.set(x, -h * .12, z); m.rotation.y = n * 1.7; far.add(m);
    });
    layout();
  }
  // ---- darya: sarak ki jagah pani (r_river ke tukre), kinaron par patthar, door jangi jahaz ----
  let river = false, fleet = null;
  let waterMat = null, bankMat = null;
  function wet() {
    const g = new T.Group(), put = (name, opts, mat, x, y, z, ry, sx = 1) => {
      const m = A.instance(A.template(name, opts)); if (mat) m.traverse(o => { if (o.isMesh) o.material = mat; });
      m.position.set(x, y, z); m.rotation.y = ry; m.scale.x = sx; g.add(m); };
    const n = 3, step = chunkLen / n;
    for (let k = 0; k < n; k++) for (let x = -5.4; x <= 5.5; x += 3.6) put('r_river', { length:step }, waterMat, x, .02, -chunkLen / 2 + step * (k + .5), (k + x > 0 ? Math.PI : 0), 3.7 / step);
    for (const s of [-1, 1]) for (let k = 0; k < 8; k++) put('rock', { height:.7 + (k * 37 % 5) * .12 }, bankMat, s * (7.4 + (k % 3) * .3), -.12, -chunkLen / 2 + k * chunkLen / 8, k * 2.3 + s);
    return g;
  }
  function applyRiver() {
    if (river && !waterMat) { waterMat = new T.MeshLambertMaterial({ color:0x14557c, emissive:0x02121f }); bankMat = new T.MeshLambertMaterial({ color:0x6d5a48 }); }
    for (const c of chunks) {
      const u = c.userData; dress(c, 'base'); u.road.visible = !river; u.edge.visible = !river; u.junk.visible = littered && !river;
      if (river && !u.water) { u.water = wet(); c.add(u.water); }
      if (u.water) u.water.visible = river;
    }
    if (fleet) { scene.remove(fleet); fleet = null; }
    if (river) {
      fleet = A.instance(A.template('ship', { length:34 })); fleet.position.set(-24, 0, -78); fleet.rotation.y = .5;
      fleet.traverse(o => { if (o.isMesh) o.frustumCulled = false; }); scene.add(fleet);
    }
  }
  function setRiver(on) { river = on; if (chunks.length) applyRiver(); }
  // menu mein sarak saaf rahe (gaari kisi patthar par khari na ho)
  let littered = false;
  function lanes(on) { littered = on; for (const c of chunks) c.userData.junk.visible = on && !river && c.userData.kind === 'base'; if (!on) clearSpot(); }
  // sarak ka woh hissa dhoondo jahan khari gaari ke neeche koi ubhra tukra na ho
  function clearSpot() {
    const data = areaCache.get(areaIndex + ':' + built); if (!data || !chunks.length) return;
    let best = 0, low = 1e9;
    for (let k = 0; k < 200 && low > .04; k++) {
      offset = k * .3; layout();
      let top = 0;
      chunks.forEach((c, n) => {
        const turned = n % 4 > 1 ? -1 : 1, map = data.tiles[n % data.tiles.length].map;
        for (let z = -2.7; z <= 2.7; z += .3) { const lz = z - c.position.z; if (lz < -chunkLen / 2 || lz >= chunkLen / 2) continue;
          for (let x = -1.8; x <= 2.5; x += .3) top = Math.max(top, sample(map, x * turned, lz * turned)); }
      });
      if (top < low) { low = top; best = offset; }
    }
    offset = best; layout();
  }
  // ---- safar: level ke dauran sarak ki qisam badalti rehti hai ----
  let route = null, k0 = 0;
  // hisse ka musalsal number: door se aane wale naye hisse ka number bara
  const serial = i => Math.floor((i * chunkLen + offset) / (CHUNKS * chunkLen)) * CHUNKS - i;
  function kindOf(i) {
    if (route === null || river) return 'base';
    let seq = SH.roads.SEQ[areaIndex];
    if (style) seq = seq.filter(k => k !== 'tooti');
    const k = seq[(Math.floor(Math.max(0, serial(i) - k0) / SH.roads.SEG) + route - 1) % seq.length];
    return k === 'tooti' ? 'base' : k;
  }
  function dress(c, kind) {
    const u = c.userData; if (u.kind === kind) return;
    if (u.kind !== 'base' && u.kinds[u.kind]) u.kinds[u.kind].visible = false;
    u.kind = kind;
    const base = kind === 'base';
    u.road.visible = u.edge.visible = base && !river; u.junk.visible = base && littered && !river;
    u.sc.visible = base || kind === 'pakki' || kind === 'mitti';
    if (base) return;
    if (!u.kinds[kind]) { const g = u.kinds[kind] = new T.Group(); for (const p of SH.roads.parts(kind, areaIndex, u.n % 4)) { const m = new T.Mesh(p.geo, p.mat); m.receiveShadow = true; g.add(m); } c.add(g); }
    u.kinds[kind].visible = true;
  }
  function setRoute(level) {
    route = level;
    if (!chunks.length) return;
    k0 = Math.min(...chunks.map((c, i) => serial(i))); layout();
  }
  // is jagah (z) par kaunsi sarak hai
  function kindAt(z) {
    let best = 'base', d = 1e9;
    for (const c of chunks) { const e = Math.abs(c.position.z - z); if (e < d) { d = e; best = c.userData.kind; } }
    return best;
  }
  function layout() {
    const total = CHUNKS * chunkLen;
    chunks.forEach((c, i) => { c.position.z = ((i * chunkLen + offset) % total) - total + chunkLen * 2; dress(c, kindOf(i)); });
  }
  function update(dz) {
    offset += dz; layout();
    BEND.value.set(.0042 * Math.sin(offset * .016) + .001 * Math.sin(offset * .041), .0007 * Math.sin(offset * .023 + 2) - .0003);
  }
  return { init, setStyle, setRoute, kindAt, lanes, setRiver, get river() { return river; }, showFar(v) { if (far) far.visible = v; }, assetsFor, setArea, update, skyView, roadHeight, bend: BEND.value, get area() { return areaIndex; }, get offset() { return offset; } };
})();
