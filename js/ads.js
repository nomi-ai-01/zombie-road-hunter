'use strict';
// GameDistribution. Game ID khali ho to SDK load hi nahi hota.
SH.ads = (() => {
  let last = 0, watched = false, hooks = { pause(){}, resume(){} };
  const id = SH.CONFIG.GD_GAME_ID;
  if (id) {
    window.GD_OPTIONS = { gameId:id, onEvent(e) {
      if (e.name === 'SDK_GAME_PAUSE') hooks.pause();
      if (e.name === 'SDK_GAME_START') hooks.resume();
      if (e.name === 'SDK_REWARDED_WATCH_COMPLETE') watched = true;
    } };
    const s = document.createElement('script'); s.src = 'https://html5.api.gamedistribution.com/main.min.js'; s.id = 'gamedistribution-jssdk'; s.async = true; document.head.append(s);
  }
  return {
    set(h) { hooks = h; },
    get canReward() { return !!(id && window.gdsdk && window.gdsdk.showAd); },
    // video dekhne par hi true
    async rewarded() {
      if (!this.canReward) return false;
      watched = false;
      try { await window.gdsdk.preloadAd('rewarded'); await window.gdsdk.showAd('rewarded'); } catch (e) {} finally { hooks.resume(); }
      return watched;
    },
    async show() {
      if (!id || !window.gdsdk || !window.gdsdk.showAd || Date.now() - last < 120000) return;
      last = Date.now();
      try { await window.gdsdk.showAd(); } catch (e) {} finally { hooks.resume(); }
    }
  };
})();
