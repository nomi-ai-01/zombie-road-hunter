// sarak ki alag alag qisme: asli CC0 textures (ambientCG) aur 3D models se
SH.roads = (() => {
  const T = THREE, A = SH.assets, L = 14.4, SEG = 80;   // aik ilaqa taqreeban aik minute (80 x 14.4 m)
  const SEQ = [
    ['tooti', 'mitti', 'ghati', 'pakki', 'pul', 'patthar'],
    ['tooti', 'pul', 'mitti', 'patthar', 'ghati', 'pakki'],
    ['tooti', 'mitti', 'pul', 'ghati', 'patthar', 'pakki']];
  const texes = new Map(), mats = new Map(), cache = new Map();
  function tex(name) {
    if (!texes.has(name)) { const t = new T.TextureLoader().load(`ui/t_${name}.webp`, x => { x.needsUpdate = true; });
      t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; texes.set(name, t); }
    return texes.get(name);
  }
  function mat(key, o) {
    if (!mats.has(key)) { const c = o.color !== undefined ? new T.Color(o.color).convertSRGBToLinear() : new T.Color(1, 1, 1);
      const m = new T.MeshLambertMaterial({ map:o.map ? tex(o.map) : null, color:c, transparent:!!o.opacity, opacity:o.opacity || 1, depthWrite:!o.opacity });
      m.userData.key = 'rd:' + key; mats.set(key, m); }
    return mats.get(key);
  }
  // chapti satah; texture har `tile` meter par dohrati hai (14.4 m ke hisse aapas mein jur jate hain)
  function flat(w, x, y, m, tile = 4.8) {
    const g = new T.PlaneGeometry(w, L, 2, 12); g.rotateX(-Math.PI / 2); g.translate(x, y, 0);
    const P = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / tile, -P.getZ(i) / tile);
    return { geo:g, mat:m };
  }
  function box(w, h, d, x, y, z, m) { const g = new T.BoxGeometry(w, h, d, 1, 1, Math.max(1, Math.ceil(d / 1.3))); g.translate(x, y, z); return { geo:g, mat:m }; }
  function model(out, name, opts, x, y, z, ry, hex) {
    const tpl = A.template(name, opts), M = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(1, 1, 1));
    for (const p of tpl.parts) { const geo = p.geo.clone(); geo.applyMatrix4(M); let m = p.mat;
      if (hex) { const key = 'tint:' + m.uuid + hex; if (!mats.has(key)) { const c = m.clone(); c.color.set(hex).convertSRGBToLinear(); c.userData.key = key; mats.set(key, c); } m = mats.get(key); }
      out.push({ geo, mat:m }); }
  }
  const GROUND = ['sand', 'mud', 'snow'];
  const EARTH = [0xffe2b8, 0xd8c8b0, 0xcfd9e6];
  const ROCK = [0xc9774a, 0x6f7560, 0xe4ecf5];
  function make(kind, area, v) {
    const p = [], dirt = mat('dirt' + area, { map:GROUND[area], color:EARTH[area] });
    const rut = mat('rut' + area, { color:area === 2 ? 0x7f93ad : 0x3a2616, opacity:.17 });
    const stone = mat('stone', { map:'stone', color:0xb8b0a4 }), white = mat('white', { color:0xf2f2ea }), yellow = mat('yellow', { color:0xffc93a });
    if (kind === 'pakki') {
      p.push(flat(11.2, 0, .012, mat('asphalt', { map:'asphalt' })));
      for (const s of [-1, 1]) {
        p.push(flat(1.7, s * 6.5, .1, stone, 2.4), flat(.16, s * 5.05, .018, white));
        for (let k = 0; k < 8; k++) p.push(box(.3, .22, 1.8, s * 5.5, .06, -L / 2 + .9 + k * 1.8, k % 2 ? white : mat('red', { color:0xc8382c })));
        for (let k = 0; k < 4; k++) model(p, 'x_barrier', { height:.9 }, s * 7.7, 0, -L / 2 + 1.8 + k * 3.6, Math.PI / 2);
        for (let k = 0; k < 2; k++) p.push(box(.14, .02, 3.4, s * 1.5, .02, -L / 2 + 3 + k * 7.2, yellow));
      }
      model(p, 'q_lamp', { height:4.6 }, v % 2 ? 7.2 : -7.2, 0, 0, v % 2 ? -Math.PI / 2 : Math.PI / 2);
    } else if (kind === 'patthar') {
      p.push(flat(12.4, 0, .012, stone, 3.6));
      for (const s of [-1, 1]) {
        p.push(box(.5, .3, L, s * 6.4, .1, 0, mat('kerb', { color:0x6d665c })), flat(2.2, s * 7.7, .02, dirt));
        model(p, 'q_wall', { length:7.2 }, s * 9.4, -.1, -3.6, Math.PI / 2); model(p, 'q_wall', { length:7.2 }, s * 9.4, -.1, 3.6, Math.PI / 2);
        model(p, 'q_lamp', { height:3.4 }, s * 7.3, 0, s * 3.6, -s * Math.PI / 2);
        if ((v + (s > 0 ? 1 : 0)) % 2) model(p, 'q_tower', { height:9 }, s * 8.5, -.1, 0, 0);
        else model(p, 'q_banner', { height:2.6 }, s * 8.5, 1, 0, -s * Math.PI / 2);
      }
    } else if (kind === 'mitti' || kind === 'ghati') {
      p.push(flat(14.5, 0, .012, dirt));
      for (const lane of [-2.9, 0, 2.9]) for (const t of [-.75, .75]) p.push(flat(.42, lane + t, .02, rut));
      for (const s of [-1, 1]) {
        for (let k = 0; k < 6; k++) model(p, 'n_stone_largeA', { height:.35 + ((k * 7 + v * 3) % 5) * .12 }, s * (6.1 + ((k + v) % 3) * .3), -.05, -L / 2 + (k + .5) * L / 6, k * 2.1 + v, ROCK[area]);
        if (kind === 'ghati') for (let k = 0; k < 4; k++) {
          const h = 4.2 + ((k * 5 + v * 3 + (s > 0 ? 2 : 0)) % 4) * 1.3;
          model(p, 'n_cliff_block_rock', { height:h }, s * (9.2 + ((k + v) % 2) * .8), -.2, -L / 2 + (k + .5) * L / 4, ((k + v) % 4) * Math.PI / 2, ROCK[area]);
          // chattanon ke aage nokeeli chattanein, taake deewar sapaat na lage
          if ((k + v) % 2) model(p, k % 3 ? 'n_rock_tallA' : 'n_rock_tallC', { height:2.4 + (k + v) % 3 }, s * 7.7, -.2, -L / 2 + k * L / 4 + .9, k * 1.9 + v, ROCK[area]);
        }
      }
    } else if (kind === 'pul') {
      p.push(flat(11.8, 0, .012, mat('planks', { map:'planks', color:0xc9a06c }), 3.6));
      const wood = mat('beam', { color:0x6b4428 }), water = mat('water', { color:area === 2 ? 0x5f9ec4 : 0x1d6f8e });
      for (const s of [-1, 1]) {
        p.push(flat(40, s * 25.9, -.13, water), box(.34, .36, L, s * 6, .05, 0, wood), box(.18, .18, L, s * 6.05, 1.05, 0, wood));
        for (let k = 0; k < 4; k++) p.push(box(.28, 1.25, .28, s * 6.05, .55, -L / 2 + 1.8 + k * 3.6, wood));
        model(p, 'n_stone_largeA', { height:1.1 + (v % 3) * .4 }, s * (9 + v % 2 * 3), -.5, s * (v - 1.5) * 3, v * 1.9, ROCK[area]);
      }
    }
    return A.mergeParts(p);
  }
  function parts(kind, area, v) {
    const key = kind + area + ':' + v;
    if (!cache.has(key)) cache.set(key, make(kind, area, v));
    return cache.get(key);
  }
  return { SEG, SEQ, parts, models:['q_wall', 'q_lamp', 'q_tower', 'q_banner', 'x_barrier', 'n_stone_largeA', 'n_cliff_block_rock', 'n_rock_tallA', 'n_rock_tallC'] };
})();
