'use strict';
SH.audio = (() => {
  const names = ['shot','hit','hurt','boom','crash','pickup','click','kill'];
  const vol = { shot:.28, hit:.4, hurt:.9, boom:.8, crash:.8, pickup:.8, click:.6, kill:.55 };
  let ctx = null, gain = null, music = null, current = '', wanted = '', adMute = false, hidden = false;
  const buf = {}, raw = {};
  for (const n of names) raw[n] = fetch(`audio/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); gain = ctx.createGain(); gain.connect(ctx.destination);
      for (const n of names) raw[n].then(a => a && ctx.decodeAudioData(a, b => { buf[n] = b; }, () => {}));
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
    music(name) {
      wanted = name;
      if (name && name !== current) {
        if (!music) { music = new Audio(); music.loop = true; music.volume = .4; }
        current = name; music.src = `audio/${name}.mp3`;
      }
      apply();
    },
    refresh: apply,
    mute(v) { adMute = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); },
    hide(v) { hidden = v; if (ctx) (v ? ctx.suspend() : ctx.resume()).catch(() => {}); apply(); },
    get state() { return { wanted, playing: !!music && !music.paused, loaded: Object.keys(buf).length }; }
  };
})();
