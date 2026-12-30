'use strict';
SH.audio = (() => {
  const names = ['shot','hit','hurt','boom','crash','kill','bird','troll_roar','troll_hit','troll_die','bump','nitro','splash','thunder',
    'lava','howl','roar','grunt','rocket','horn','fanfare'];
  const vol = { shot:.28, hit:.4, hurt:.9, boom:.8, crash:.8, pickup:.8, click:.6, kill:.55, bird:.2, troll_roar:1, troll_hit:.9, troll_die:1, bump:.45, alarm:.5, nitro:.8, splash:.8, thunder:.9, rockfall:.85, rockbreak:.7, lava:.8, howl:.6, roar:.7, grunt:.6, rocket:.85, horn:.55, fanfare:.8 };
  let eng = null, engBuf = null;
  const engRaw = fetch('audio/engine.wav').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  let ctx = null, gain = null, mgain = null, music = null, wanted = '', loading = '', adMute = false, hidden = false;
  const songs = {};
  const buf = {}, raw = {};
  for (const n of names) raw[n] = fetch(`audio/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  // barish / hawa ki lagatar awaaz
  let amb = null, ambName = '';
  const loops = {};
  function ambApply() {
    const want = ambName && ctx && loops[ambName] && SH.save.data.sfx && !adMute && !hidden ? ambName : '';
    if ((amb ? amb.name : '') === want) return;
    if (amb) { amb.src.stop(); amb.g.disconnect(); amb = null; }
    if (want) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = loops[want]; s.loop = true; g.gain.value = .3; s.connect(g); g.connect(gain); s.start(); amb = { src:s, g, name:want }; }
  }
  function loadLoop(n) { fetch(`audio/${n}.mp3`).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a, b => { loops[n] = b; ambApply(); }, () => {})).catch(() => {}); }
  // tyre ki awaaz: sarak ke hisab se
  let tyre = null, tyreName = '';
  const TYRE = { road:.16, gravel:.3, wood:.5, water:.45, mud:.4 };
  function tyreApply(rate) {
    const want = tyreName && ctx && loops['tyre_' + tyreName] && SH.save.data.sfx && !adMute && !hidden ? tyreName : '';
    if ((tyre ? tyre.name : '') !== want) {
      if (tyre) { tyre.src.stop(); tyre.g.disconnect(); tyre = null; }
      if (want) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = loops['tyre_' + want]; s.loop = true; g.gain.value = TYRE[want]; s.connect(g); g.connect(gain); s.start(); tyre = { src:s, g, name:want }; }
    }
    if (tyre && rate) tyre.src.playbackRate.value = rate;
  }
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); gain = ctx.createGain(); gain.connect(ctx.destination); mgain = ctx.createGain(); mgain.gain.value = .4; mgain.connect(ctx.destination);
      for (const n of names) raw[n].then(a => a && ctx.decodeAudioData(a, b => { buf[n] = b; }, () => {}));
      loadPack(); loadLoop('rain'); loadLoop('wind'); for (const n of Object.keys(TYRE)) if (n !== 'mud') loadLoop('tyre_' + n);
      engRaw.then(a => a && ctx.decodeAudioData(a, b => { engBuf = b; }, () => {}));
    }
    if (ctx.state !== 'running' && !adMute && !hidden) ctx.resume().catch(() => {});
    apply();
  }
  // music bhi WebAudio se: <audio> tag phone par notification wala player dikhata hai
  function apply() {
    const want = ctx && SH.save.data.music && wanted ? wanted : '';
    if (music && music.name !== want) { music.src.stop(); music.src.disconnect(); music = null; }
    if (!want || music) return;
    if (songs[want]) {
      const s = ctx.createBufferSource(); s.buffer = songs[want]; s.loop = true; s.connect(mgain); s.start(); music = { src:s, name:want };
    } else if (loading !== want) {
      loading = want;
      const fail = () => { if (loading === want) loading = ''; };
      fetch(`audio/${want}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(a => ctx.decodeAudioData(a, b => {
        for (const k of Object.keys(songs)) if (k !== 'm_menu') delete songs[k];   // memory: menu + mojooda gaana
        songs[want] = b; fail(); apply();
      }, fail)).catch(fail);
    }
  }
  // asli recordings (CC0) aik hi file mein: js/sounds.json
  const real = {}, lastPlay = {};
  const pack = fetch('js/sounds.json?v=2').then(r => r.ok ? r.json() : null).catch(() => null);
  const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer;
  function loadPack() {
    pack.then(p => { if (p) for (const [n, list] of Object.entries(p)) for (const b64 of list)
      ctx.decodeAudioData(bytes(b64), b => { if (n.startsWith('tyre_')) { loops[n] = b; ambApply(); } else (real[n] || (real[n] = [])).push(b); }, () => {}); });
  }
  Object.assign(vol, { coin:.6, alarm:.55, rockfall:.9, rockbreak:.75, thud:1, pickup:.7, click:.45, mud:.8, skid:.9, whoosh:.8, jump:.8, shield:.7, land:.8, magnet:.7, life:.8, check:.6, overheat:.6, horn:.8, brake:.7, combo:.55, weak:.6, gong:.55 });
  // brake ki asli recording load na ho to bajri wali awaaz ka tukra
  function brake() {
    const b = loops.tyre_gravel; if (!b || ctx.state !== 'running') return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = 1.5;
    g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.01, t + .55); s.connect(g); g.connect(gain); s.start(t); s.stop(t + .6);
  }
  // aik hi awaaz bar bar na chipke
  const GAP = { coin:.07, thud:.15, bird:25, brake:.5, horn:.4 };
  return {
    unlock,
    sfx(n) {
      if (!ctx || !SH.save.data.sfx || adMute || hidden) return;
      const gap = GAP[n]; if (gap) { if (lastPlay[n] !== undefined && ctx.currentTime - lastPlay[n] < gap) return; lastPlay[n] = ctx.currentTime; }
      if (n === 'brake' && !real.brake) return brake();
      const b = real[n] ? real[n][Math.random() * real[n].length | 0] : buf[n];
      if (!b) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; g.gain.value = vol[n] || .6;
      s.playbackRate.value = .94 + Math.random() * .12; s.connect(g); g.connect(gain); s.start();
    },
    // gaari ki awaaz: rate 0 = band
    engine(rate) {
      const on = rate > 0 && ctx && engBuf && SH.save.data.sfx && !adMute && !hidden;
      if (!on) { if (eng) { eng.src.stop(); eng.g.disconnect(); eng = null; } return; }
      if (!eng) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = engBuf; s.loop = true; g.gain.value = .2; s.connect(g); g.connect(gain); s.start(); eng = { src:s, g }; }
      eng.src.playbackRate.value = rate;
    },
    music(name) { wanted = name; apply(); },
    ambient(n) { ambName = n; ambApply(); },
    tyre(n, rate) { tyreName = n; tyreApply(rate); },
    refresh() { apply(); ambApply(); },
    mute(v) { adMute = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); ambApply(); },
    hide(v) { hidden = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); ambApply(); },
    get state() { return { wanted, playing: !!music && ctx.state === 'running', loaded: Object.keys(buf).length, real: Object.keys(real).length, engine: !!eng }; }
  };
})();
