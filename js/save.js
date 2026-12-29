'use strict';
SH.save = (() => {
  const fresh = () => ({ coins:0, car:0, cars:[0], gun:0, guns:null, parts:null, pw:[2,2,2,2], auto:true, daily:null, unlocked:1, stars:{}, best:0,
    tut:false, paint:0, paints:[0], skin:0, skins:[0], lv:{}, sens:1, way:'safar', cam:'normal', up:{}, music:true, sfx:true, vib:true, quality:'auto', mis:null, meter:false, len:'short', driver:'boy', pedals:true, tot:{}, ach:{}, board:[], chal:null, name:'', pid:'', hid:[] });
  // naam: control/ulte-direction wale huroof hata kar 16 tak
  const cleanName = v => Array.from(String(v || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 16).join('').trim();
  // gande alfaz: leet (0,1,3...) seedha kar ke dekho
  const BAD = /fuck|shit|bitch|cunt|nigg|faggot|rape|porn|penis|vagina|whore|slut|bastard|asshole|dick|pussy|chutiy|choot|bhosd|bhench|behench|benchod|madarch|maderch|gandu|gaand|harami|kanjar|randi|lund|lawda|lauda/;
  const rude = v => BAD.test(String(v).toLowerCase().replace(/[013457@$]/g, c => ({ 0:'o', 1:'i', 3:'e', 4:'a', 5:'s', 7:'t', '@':'a', $:'s' })[c]).replace(/[^a-z]/g, ''));
  const isId = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const newId = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  };
  let d = fresh();
  const int = (v, lo, hi, def) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : def;
  try {
    const raw = JSON.parse(localStorage.getItem(SH.CONFIG.SAVE_KEY));
    if (raw && typeof raw === 'object') d = Object.assign(d, raw);
  } catch (e) { /* kharab ya band storage: naya save */ }
  // kharab data game ko na tode
  d.coins = int(d.coins, 0, 1e9, 0);
  d.cars = Array.isArray(d.cars) ? d.cars.filter(i => SH.CARS[i]) : [0];
  if (!d.cars.includes(0)) d.cars.push(0);
  d.car = d.cars.includes(d.car) ? d.car : 0;
  d.gun = int(d.gun, 0, SH.GUNS.length - 1, 0);
  const tidy = () => {
    if (!Array.isArray(d.guns)) d.guns = Array.from({ length:d.gun + 1 }, (_, i) => i);   // purana save: pehle upgrade level tha
    d.guns = d.guns.filter(i => SH.GUNS[i]); if (!d.guns.includes(0)) d.guns.push(0);
    if (!d.guns.includes(d.gun)) d.gun = 0;
    const p = d.parts && typeof d.parts === 'object' ? d.parts : {};
    d.parts = { own:(Array.isArray(p.own) ? p.own : []).filter(id => SH.PARTS.some(x => x.id === id)), on:{} };
    for (const x of SH.PARTS) if (p.on && p.on[x.slot] === x.id && d.parts.own.includes(x.id)) d.parts.on[x.slot] = x.id;
  };
  tidy();
  for (const [one, many, list] of [['paint','paints',SH.PAINTS],['skin','skins',SH.SKINS]]) {
    d[many] = Array.isArray(d[many]) ? d[many].filter(i => list[i]) : [0]; if (!d[many].includes(0)) d[many].push(0);
    if (!d[many].includes(d[one])) d[one] = 0;
  }
  if (!SH.ROADS.some(r => r[0] === d.way)) d.way = 'safar';
  if (!['near','normal','far'].includes(d.cam)) d.cam = 'normal';
  delete d.road; delete d.roads;
  { const u = d.up && typeof d.up === 'object' ? d.up : {}; d.up = {}; for (const x of SH.UPGRADES) d.up[x.id] = int(u[x.id], 0, x.price.length, 0); }
  d.lv = d.lv && typeof d.lv === 'object' ? d.lv : {};
  d.sens = [.7,1,1.4].includes(d.sens) ? d.sens : 1;
  d.auto = d.auto !== false;
  d.pw = [0,1,2,3].map(i => int(d.pw && d.pw[i], 0, 99, 2));
  d.unlocked = int(d.unlocked, 1, SH.CONFIG.LEVELS, 1);
  d.stars = d.stars && typeof d.stars === 'object' ? d.stars : {};
  d.best = int(d.best, 0, 1e9, 0);
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const tidyMore = () => {
    d.len = d.len === 'full' ? 'full' : 'short';
    d.hid = (Array.isArray(d.hid) ? d.hid : []).filter(x => typeof x === 'string').slice(-200); d.driver = d.driver === 'girl' ? 'girl' : 'boy'; d.meter = !!d.meter;
    d.tot = obj(d.tot); d.ach = obj(d.ach); d.chal = d.chal && typeof d.chal === 'object' ? d.chal : null;
    d.board = (Array.isArray(d.board) ? d.board : []).filter(x => x && Number.isFinite(x.score)).slice(0, 10);
    d.name = cleanName(d.name); if (Array.from(d.name).length < 2) d.name = ''; d.pid = isId(d.pid) ? d.pid : '';
    // purane khiladi ki taraqqi bhi gino
    d.tot.levels = Math.max(d.tot.levels || 0, d.unlocked - 1); d.tot.endless = Math.max(d.tot.endless || 0, d.best);
  };
  tidyMore();
  const today = () => { const t = new Date(); return `${t.getFullYear()}-${t.getMonth()+1}-${t.getDate()}`; };
  const api = {
    get data() { return d; },
    cleanName,
    rude,
    playerId() { if (!d.pid) { d.pid = newId(); api.write(); } return d.pid; },
    write() { try { localStorage.setItem(SH.CONFIG.SAVE_KEY, JSON.stringify(d)); } catch (e) {} },
    reset() { const keep = { daily:d.daily, auto:d.auto, music:d.music, sfx:d.sfx, vib:d.vib, sens:d.sens, quality:d.quality, way:d.way, cam:d.cam, meter:d.meter, len:d.len, driver:d.driver, pedals:d.pedals, name:d.name, pid:d.pid, hid:d.hid }; d = Object.assign(fresh(), keep); tidy(); tidyMore(); api.write(); },
    // rozana inaam: har din aik dafa, lagatar din par zyada
    daily() {
      const day = t => `${t.getFullYear()}-${t.getMonth()+1}-${t.getDate()}`, now = new Date(), y = new Date(now.getTime() - 864e5);
      const last = d.daily && d.daily.day;
      if (last === day(now)) return null;
      const streak = last === day(y) ? (d.daily.streak || 0) % 7 + 1 : 1;
      return { streak, coins:75 + streak * 25, take() { d.daily = { day:day(now), streak }; d.coins += 75 + streak * 25; if (streak === 7) d.pw = d.pw.map(n => Math.min(99, n + 2)); api.write(); } };
    },
    // trophy ginti: add jama karta hai, max sab se bara rakhta hai
    stat(key, amount = 1, max = false) {
      d.tot[key] = max ? Math.max(d.tot[key] || 0, amount) : (d.tot[key] || 0) + amount;
      for (const a of SH.ACH) if (a.stat === key && !d.ach[a.id] && d.tot[key] >= a.n) { d.ach[a.id] = 1; d.coins += a.reward; api.write(); if (SH.onAch) SH.onAch(a); }
    },
    record(run, score) {
      if (score <= 0) return;
      const t = new Date(), old = d.board.findIndex(x => x.run === run); if (old >= 0) d.board.splice(old, 1);
      d.board.push({ run, score, date:`${t.getDate()}/${t.getMonth()+1}/${t.getFullYear()}` });
      d.board.sort((a, b) => b.score - a.score); d.board.length = Math.min(10, d.board.length);
    },
    challenge() {
      const day = today();
      if (!d.chal || d.chal.day !== day || !SH.MODS.some(m => m.id === d.chal.mod) || !(d.chal.level >= 1 && d.chal.level <= SH.CONFIG.LEVELS)) {
        const t = new Date(), seed = (t.getFullYear() * 372 + t.getMonth() * 31 + t.getDate()) * 7919;
        let level = 1 + seed % Math.max(1, d.unlocked); if (level % 10 === 6) level--;
        d.chal = { day, level, mod:SH.MODS[seed % SH.MODS.length].id, done:false }; api.write();
      }
      return d.chal;
    },
    // daily missions: tareekh ke hisab se 3
    missions() {
      const t = new Date(), day = `${t.getFullYear()}-${t.getMonth()+1}-${t.getDate()}`;
      if (!d.mis || d.mis.day !== day || !Array.isArray(d.mis.list)) {
        let seed = t.getFullYear()*372 + t.getMonth()*31 + t.getDate();
        const pool = SH.MISSIONS.map((_, i) => i), list = [];
        while (list.length < 3) { seed = (seed * 9301 + 49297) % 233280; list.push({ m: pool.splice(seed % pool.length, 1)[0], v:0, done:false }); }
        d.mis = { day, list }; api.write();
      }
      return d.mis.list.map(e => ({ ...SH.MISSIONS[e.m], entry:e }));
    },
    progress(id, amount = 1, absolute = false) {
      for (const m of api.missions()) {
        const e = m.entry; if (m.id !== id || e.done) continue;
        e.v = absolute ? Math.max(e.v, amount) : e.v + amount;
        if (e.v >= m.n) { e.v = m.n; e.done = true; d.coins += m.reward; if (SH.onMission) SH.onMission(m); }
        api.write();
      }
    }
  };
  return api;
})();
