/** ESPN per gli script di build: richiesta con due riprove, gruppi in parallelo, id delle 32 squadre. */
export const NFL_ID = { ARI: 22, ATL: 1, BAL: 33, BUF: 2, CAR: 29, CHI: 3, CIN: 4, CLE: 5, DAL: 6, DEN: 7, DET: 8, GB: 9, HOU: 34, IND: 11, JAX: 30, KC: 12, LV: 13, LAC: 24, LAR: 14, MIA: 15, MIN: 16, NE: 17, NO: 18, NYG: 19, NYJ: 20, PHI: 21, PIT: 23, SF: 25, SEA: 26, TB: 27, TEN: 10, WAS: 28 };

/** Il JSON, o null se ESPN non risponde o non ce l'ha. */
export async function espn(url) {
    for (let i = 0; i < 3; i++) {
        try {
            const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
            if (r.ok) return await r.json();
            if (r.status === 404 || r.status === 400) return null;
        } catch { /* si riprova */ }
        await new Promise(ok => setTimeout(ok, 700 * (i + 1)));
    }
    return null;
}

/** `f` su ogni voce, al massimo `n` insieme; i risultati nell'ordine delle voci. */
export async function aGruppi(voci, n, f) {
    const esito = new Array(voci.length); let k = 0;
    await Promise.all(Array.from({ length: n }, async () => { while (k < voci.length) { const i = k++; esito[i] = await f(voci[i], i); } }));
    return esito;
}
