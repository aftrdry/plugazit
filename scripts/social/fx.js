// The day's KRW per USD (the same service the site uses). null when it cannot be had or looks wrong:
// the post then stays in USD rather than using a stale rate.
export async function fetchKrwRate() {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    const rate = Number((await res.json())?.rates?.KRW);
    return rate >= 500 && rate <= 5000 ? rate : null;
  } catch { return null; }
}
