'use strict';
// GLB load karna, ek size/rukh par lana aur material ke hisab se jodna (kam draw calls = kam lag)
SH.assets = (() => {
  const T = THREE, loader = new T.GLTFLoader().setMeshoptDecoder(MeshoptDecoder), cache = new Map(), baked = new Map(), mats = new Map();
  const failed = new Set();
  function load(name, tries = 2) {
    if (cache.has(name)) return cache.get(name);
    const p = new Promise((res, rej) => loader.load(`assets/${name}.glb`, res, undefined, rej))
      .catch(err => { cache.delete(name); if (tries > 0) return load(name, tries - 1); failed.add(name); throw err; });
    cache.set(name, p); return p;
  }
  const gltfs = {};
  async function need(names, onProgress) {
    let done = 0; const list = [...new Set(names)];
    await Promise.all(list.map(async n => { gltfs[n] = await load(n); onProgress && onProgress(++done / list.length); }));
  }
  function read(attr) { // quantized / interleaved attribute -> Float32 (three r147 getX khud denormalize karta hai)
    const n = attr.count, k = attr.itemSize, out = new Float32Array(n * k);
    const get = ['getX','getY','getZ','getW'];
    for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i*k+j] = attr[get[j]](i);
    return out;
  }
  function material(src, kit, std) {
    const c = src.color ? src.color.getHexString() : 'ffffff';
    // ek hi tasveer wale atlas ek material banein (kam draw calls)
    const mapKey = src.map ? (src.name === 'colormap' ? 'cm-' + kit : /^Atlas(\.\d+)?$/.test(src.name) && ['a_','x_','ro'].includes(kit) ? 'atlas' + (src.name === 'Atlas' ? 'Z' : 'P') : src.map.uuid) : '';
    const alpha = src.transparent || src.alphaTest > 0;
    const key = [std?'s':'l', c, mapKey, src.vertexColors, alpha, src.side, src.name && /glass|shield|windshield/i.test(src.name)].join('|');
    let m = mats.get(key);
    if (!m) {
      const o = { color: src.color ? src.color.clone() : new T.Color(0xffffff), map: src.map || null, vertexColors: src.vertexColors, side: src.side };
      m = std ? new T.MeshStandardMaterial({ ...o, roughness:.55, metalness:.15 }) : new T.MeshLambertMaterial(o);
      if (alpha) {
        if (/glass|windshield/i.test(src.name || '')) { m.transparent = true; m.opacity = .45; m.depthWrite = false; }
        else { m.alphaTest = .35; m.side = T.DoubleSide; }
      }
      m.name = src.name || ''; m.userData.key = key; mats.set(key, m);
    }
    return m;
  }
  function geometryFrom(mesh, matrix, start, count) {
    const g = mesh.geometry, out = new T.BufferGeometry();
    for (const [name, k] of [['position',3],['normal',3],['uv',2],['color',0]]) {
      const a = g.attributes[name]; if (!a) continue;
      out.setAttribute(name, new T.BufferAttribute(read(a), a.itemSize));
    }
    const idx = g.index ? Array.from(g.index.array) : [...Array(g.attributes.position.count).keys()];
    out.setIndex(start === undefined ? idx : idx.slice(start, start + count));
    if (!out.attributes.normal) out.computeVertexNormals();
    out.applyMatrix4(matrix);
    return out;
  }
  function merge(list) { // list: BufferGeometry[] jin ke attributes ek jaise hon
    let v = 0, i = 0; for (const g of list) { v += g.attributes.position.count; i += g.index.count; }
    const out = new T.BufferGeometry(), idx = v > 65535 ? new Uint32Array(i) : new Uint16Array(i);
    for (const name of Object.keys(list[0].attributes)) {
      const k = list[0].attributes[name].itemSize, a = new Float32Array(v * k); let o = 0;
      for (const g of list) { const s = g.attributes[name]; if (s) a.set(s.array, o); o += g.attributes.position.count * k; }
      out.setAttribute(name, new T.BufferAttribute(a, k));
    }
    let vo = 0, io = 0;
    for (const g of list) { const s = g.index.array; for (let j = 0; j < s.length; j++) idx[io++] = s[j] + vo; vo += g.attributes.position.count; }
    out.setIndex(new T.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
  }
  const sig = (m, g) => m.userData.key + ':' + Object.keys(g.attributes).map(n => n + g.attributes[n].itemSize).join(',');
  function mergeParts(parts) {
    const by = new Map();
    for (const p of parts) { const k = sig(p.mat, p.geo); if (!by.has(k)) by.set(k, { mat:p.mat, list:[] }); by.get(k).list.push(p.geo); }
    return [...by.values()].map(e => ({ mat:e.mat, geo: e.list.length === 1 ? e.list[0] : merge(e.list) }));
  }
  // jin gaariyon mein pahiye alag node nahi, un ke pahiye shakal se pehchan kar alag karo
  function islands(geo) {
    const p = geo.attributes.position.array, idx = geo.index.array, seen = new Map(), id = new Int32Array(p.length / 3), up = [];
    for (let i = 0; i < id.length; i++) {
      const k = Math.round(p[i*3]*500) + ',' + Math.round(p[i*3+1]*500) + ',' + Math.round(p[i*3+2]*500);
      let v = seen.get(k); if (v === undefined) { v = up.length; up.push(v); seen.set(k, v); } id[i] = v;
    }
    const find = a => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
    for (let t = 0; t < idx.length; t += 3) for (const j of [1,2]) { const a = find(id[idx[t]]), b = find(id[idx[t+j]]); if (a !== b) up[a] = b; }
    const out = new Map(), v = new T.Vector3();
    for (let t = 0; t < idx.length; t += 3) {
      const r = find(id[idx[t]]); let c = out.get(r); if (!c) out.set(r, c = { tris:[], box:new T.Box3() });
      c.tris.push(t); for (let j = 0; j < 3; j++) c.box.expandByPoint(v.fromArray(p, idx[t+j] * 3));
    }
    return [...out.values()];
  }
  function extract(geo, tris) {
    const idx = geo.index.array, map = new Map(), list = [], out = new T.BufferGeometry(), next = [];
    for (const t of tris) for (let j = 0; j < 3; j++) { const o = idx[t+j]; let n = map.get(o); if (n === undefined) { n = list.length; list.push(o); map.set(o, n); } next.push(n); }
    for (const [name, a] of Object.entries(geo.attributes)) {
      const k = a.itemSize, arr = new Float32Array(list.length * k);
      list.forEach((o, n) => { for (let j = 0; j < k; j++) arr[n*k+j] = a.array[o*k+j]; });
      out.setAttribute(name, new T.BufferAttribute(arr, k));
    }
    out.setIndex(next); out.computeBoundingBox(); return out;
  }
  function splitWheels(items) {
    const all = [];
    for (const it of items) for (const c of islands(it.geo)) { c.it = it; c.d = c.box.getSize(new T.Vector3()); c.c = c.box.getCenter(new T.Vector3()); all.push(c); }
    const quad = v => (v.x > 0 ? 1 : 0) + (v.z > 0 ? 2 : 0), seeds = [];
    for (const c of all) {
      const d = c.d; if (d.y < .45 || d.y > 1.5 || Math.abs(d.y - d.z) > d.y * .16 || d.x > d.y * .9 || d.x < .08 || Math.abs(c.c.x) < .35 || c.box.min.y > .2) continue;
      const q = quad(c.c); if (!seeds[q] || d.y > seeds[q].d.y) seeds[q] = c;
    }
    if (seeds.filter(Boolean).length < 4) return items;
    for (const c of all) {
      const q = quad(c.c), w = seeds[q], r = w.d.y / 2;
      if (Math.abs(c.c.y - w.c.y) < r * .6 && Math.abs(c.c.z - w.c.z) < r * .6 && Math.abs(c.c.x - w.c.x) < Math.max(w.d.x, .25) * .9 && c.d.y <= w.d.y * 1.05 && c.d.z <= w.d.y * 1.05) c.wheel = q;
    }
    const keys = [{}, {}, {}, {}], out = [];
    for (const it of items) {
      const mine = all.filter(c => c.it === it);
      if (!mine.some(c => c.wheel !== undefined)) { out.push(it); continue; }
      for (const q of [undefined, 0, 1, 2, 3]) {
        const tris = mine.filter(c => c.wheel === q).flatMap(c => c.tris);
        if (tris.length) out.push({ mat:it.mat, geo:extract(it.geo, tris), wheel:q === undefined ? null : keys[q] });
      }
    }
    return out;
  }
  /* template: { parts:[{mat,geo}], wheels:[{parts,center}], size:Vector3 }
     opts: height | length, yaw, std, wheels */
  function template(name, opts = {}) {
    const key = name + JSON.stringify(opts); if (baked.has(key)) return baked.get(key);
    const g = gltfs[name]; if (!g) throw new Error('asset not loaded: ' + name);
    const root = g.scene; root.updateMatrixWorld(true);
    const turn = new T.Matrix4().makeRotationY(opts.yaw || 0), kit = name.slice(0, 2);
    const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
    const box = new T.Box3(), tmp = new T.Box3(), items = [];
    for (const m of meshes) {
      const mw = turn.clone().multiply(m.matrixWorld);
      const list = Array.isArray(m.material) ? m.material : [m.material];
      list.forEach((src, i) => {
        const gr = Array.isArray(m.material) ? m.geometry.groups[i] : null;
        const geo = geometryFrom(m, mw, gr ? gr.start : undefined, gr ? gr.count : undefined);
        geo.computeBoundingBox(); box.union(tmp.copy(geo.boundingBox));
        let wheel = null;
        if (opts.wheels) for (let p = m; p && p !== root; p = p.parent) if (/^(wheel|[FR][LR]W|B_[RL]|Rad_)/i.test(p.name)) wheel = p;
        items.push({ mat: material(src, kit, opts.std), geo, wheel });
      });
    }
    const size = box.getSize(new T.Vector3()), center = box.getCenter(new T.Vector3());
    const s = opts.height ? opts.height / size.y : (opts.length || 1) / Math.max(size.x, size.z);
    const norm = new T.Matrix4().makeScale(s, s, s).multiply(new T.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z));
    for (const it of items) { it.geo.applyMatrix4(norm); it.geo.computeBoundingBox(); }
    // pahiye: sirf woh node jo sach mein pahiya lagta hai (patla x, gol y-z)
    let list2 = items;
    if (opts.wheels && new Set(items.filter(i => i.wheel).map(i => i.wheel)).size < 4) list2 = splitWheels(items);
    const groups = new Map();
    for (const it of list2) if (it.wheel) { if (!groups.has(it.wheel)) groups.set(it.wheel, []); groups.get(it.wheel).push(it); }
    const wheels = [], spots = [];
    for (const list of groups.values()) {
      const b = new T.Box3(); list.forEach(i => b.union(i.geo.boundingBox)); const c = b.getCenter(new T.Vector3()), r = b.getSize(new T.Vector3()).y / 2;
      const same = spots.find(s => Math.sign(s.c.x) === Math.sign(c.x) && Math.hypot(s.c.y - c.y, s.c.z - c.z) < Math.max(s.r, r) * .5);
      if (same) { same.list.push(...list); same.r = Math.max(same.r, r); } else spots.push({ c, r, list:[...list] });
    }
    for (const { list } of spots) {
      const b = new T.Box3(); list.forEach(i => b.union(i.geo.boundingBox));
      const d = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3());
      if (d.x < d.y * .95 && Math.abs(d.y - d.z) < d.y * .2 && Math.abs(c.x) > .2) {
        list.forEach(i => { i.geo.translate(-c.x, -c.y, -c.z); i.spin = true; });
        wheels.push({ parts: mergeParts(list), center: c, radius: d.y / 2 });
      }
    }
    const tpl = { parts: mergeParts(list2.filter(i => !i.spin)), wheels, size: size.multiplyScalar(s) };
    baked.set(key, tpl); return tpl;
  }
  function instance(tpl, { shadow = false } = {}) {
    const g = new T.Group(), add = (parts, p) => parts.forEach(q => { const m = new T.Mesh(q.geo, q.mat); m.castShadow = shadow; p.add(m); });
    add(tpl.parts, g); g.userData.wheels = [];
    for (const w of tpl.wheels) { const h = new T.Group(); h.position.copy(w.center); h.userData.r = w.radius; add(w.parts, h); g.add(h); g.userData.wheels.push(h); }
    g.userData.size = tpl.size; return g;
  }
  // animated (skinned) model: apna skeleton aur mixer
  // haddiyon wale model ka asli size (pehli animation ke pehle frame par), ek hi dafa naapte hain
  const boxes = new Map();
  function skinBox(name) {
    if (boxes.has(name)) return boxes.get(name);
    const g = gltfs[name], m = T.SkeletonUtils.clone(g.scene), mx = new T.AnimationMixer(m), b = new T.Box3(), v = new T.Vector3();
    mx.clipAction(g.animations[0]).play(); mx.setTime(0); m.updateMatrixWorld(true);
    m.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); o.boneTransform(i, v); b.expandByPoint(v.applyMatrix4(o.matrixWorld)); } });
    boxes.set(name, b); return b;
  }
  // fit: undefined = height se, 'skin' = haddiyon samet height se, 'span' = paron ki chorai se
  function animated(name, target, shadow, fit) {
    const g = gltfs[name]; const m = T.SkeletonUtils.clone(g.scene);
    g.scene.updateMatrixWorld(true);
    const b = fit ? skinBox(name) : new T.Box3().setFromObject(g.scene), size = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()), s = target / (fit === 'span' ? size.x : size.y);
    const inner = new T.Group(); inner.add(m); m.position.set(m.position.x - c.x, m.position.y - b.min.y, m.position.z - c.z);
    inner.scale.setScalar(s); const holder = new T.Group(); holder.add(inner);
    m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = shadow; } });
    const mixer = new T.AnimationMixer(m); let now = null;
    holder.userData.play = (re, once) => {
      const clip = g.animations.find(a => re.test(a.name)) || g.animations[0]; if (!clip) return;
      const act = mixer.clipAction(clip); if (act === now && !once) return;
      mixer.stopAllAction(); act.reset(); act.setLoop(once ? T.LoopOnce : T.LoopRepeat, Infinity); act.clampWhenFinished = !!once; act.play(); now = act;
    };
    holder.userData.mixer = mixer; holder.userData.size = size.multiplyScalar(s);
    return holder;
  }
  return { need, template, instance, animated, mergeParts, gltfs, failed };
})();
