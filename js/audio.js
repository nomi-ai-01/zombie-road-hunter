'use strict';
SH.audio = (() => {
  const names = ['shot','hit','hurt','boom','crash','pickup','click','kill','bird','troll_roar','troll_hit','troll_die','bump','alarm','nitro','splash','thunder',
    'rockfall','rockbreak','lava','howl','roar','grunt','rocket','horn','fanfare'];
  const vol = { shot:.28, hit:.4, hurt:.9, boom:.8, crash:.8, pickup:.8, click:.6, kill:.55, bird:.35, troll_roar:1, troll_hit:.9, troll_die:1, bump:.45, alarm:.5, nitro:.8, splash:.8, thunder:.9, rockfall:.85, rockbreak:.7, lava:.8, howl:.6, roar:.7, grunt:.6, rocket:.85, horn:.55, fanfare:.8 };
  let eng = null, engBuf = null;
  const engRaw = fetch('audio/engine.wav').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  let ctx = null, gain = null, music = null, current = '', wanted = '', adMute = false, hidden = false;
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
  const TYRE = { road:.16, gravel:.3, wood:.5, water:.45 };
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
      ctx = new AC(); gain = ctx.createGain(); gain.connect(ctx.destination);
      for (const n of names) raw[n].then(a => a && ctx.decodeAudioData(a, b => { buf[n] = b; }, () => {}));
      loadLoop('rain'); loadLoop('wind'); for (const n of Object.keys(TYRE)) loadLoop('tyre_' + n);
      engRaw.then(a => a && ctx.decodeAudioData(a, b => { engBuf = b; }, () => {}));
    }
    if (ctx.state !== 'running' && !adMute && !hidden) ctx.resume().catch(() => {});
    apply();
  }
  function apply() {
    if (!music) return;
    if (SH.save.data.music && !adMute && !hidden && wanted) { if (music.paused) music.play().catch(() => {}); }
    else music.pause();
  }
  return {
    unlock,
    sfx(n) {
      if (!ctx || !buf[n] || !SH.save.data.sfx || adMute || hidden) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; g.gain.value = vol[n] || .6;
      s.playbackRate.value = .94 + Math.random() * .12; s.connect(g); g.connect(gain); s.start();
    },
    // gaari ki awaaz: rate 0 = band
    engine(rate) {
      const on = rate > 0 && ctx && engBuf && SH.save.data.sfx && !adMute && !hidden;
      if (!on) { if (eng) { eng.src.stop(); eng.g.disconnect(); eng = null; } return; }
      if (!eng) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = engBuf; s.loop = true; g.gain.value = .2; s.connect(g); g.connect(gain); s.start(); eng = { src:s, g }; }
      eng.src.playbackRate.value = rate;
    },
    music(name) {
      wanted = name;
      if (name && name !== current) {
        if (!music) { music = new Audio(); music.loop = true; music.volume = .4; }
        current = name; music.src = `audio/${name}.mp3`;
      }
      apply();
    },
    ambient(n) { ambName = n; ambApply(); },
    tyre(n, rate) { tyreName = n; tyreApply(rate); },
    refresh() { apply(); ambApply(); },
    mute(v) { adMute = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); ambApply(); },
    hide(v) { hidden = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); ambApply(); },
    get state() { return { wanted, playing: !!music && !music.paused, loaded: Object.keys(buf).length, engine: !!eng }; }
  };
})();
