// World Top 20: sirf naam, score aur ek random ID server par jati hai.
window.SH = window.SH || {};
SH.online = (() => {
  const C = SH.CONFIG;
  const call = async (fn, body) => {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000);
    try {
      const r = await fetch(`${C.SUPABASE_URL}/rest/v1/rpc/${fn}`, { method:'POST', signal:stop.signal,
        headers:{ apikey:C.SUPABASE_KEY, 'Content-Type':'application/json' }, body:JSON.stringify(body || {}) });
      if (!r.ok) throw Object.assign(new Error('leaderboard ' + r.status), { status:r.status });
      const text = await r.text();
      return text ? JSON.parse(text) : null;
    } finally { clearTimeout(timer); }
  };
  return {
    async top() {
      let list;
      // v2 har qatar ka ref deta hai (report ke liye); database abhi purana ho to v1
      try { list = await call('top_scores_v2'); } catch (e) { if (e.status !== 404) throw e; list = await call('top_scores'); }
      return Array.isArray(list) ? list.filter(x => x && typeof x.name === 'string' && Number.isFinite(x.score)).slice(0, 20) : [];
    },
    report:ref => call('report_score', { p_reporter:SH.save.playerId(), p_ref:ref }),
    // server har khiladi ka sirf sab se bara score rakhta hai, is liye dobara bhejna mehfooz hai
    async submit() {
      const d = SH.save.data, score = Math.min(2000000, Math.floor(d.best));
      if (!d.name || !(score >= 1)) return false;
      await call('submit_score', { p_player:SH.save.playerId(), p_name:d.name, p_score:score });
      return true;
    },
  };
})();
