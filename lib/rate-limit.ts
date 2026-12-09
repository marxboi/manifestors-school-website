// Sliding-window rate limiter held in memory.
//
// IMPORTANT: state lives inside one server instance. That is correct for a single
// Node server / VPS. On serverless hosting (Vercel) each instance has its own
// counters, so for strict limits swap `hit()` for a shared store such as Upstash
// Redis. The call sites will not need to change.

type Bucket = number[];
const store = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(now: number, windowMs: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [key, hits] of store) {
    const fresh = hits.filter((t) => now - t < windowMs);
    if (fresh.length === 0) store.delete(key);
    else store.set(key, fresh);
  }
}

export type RateResult = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export function hit(key: string, limit: number, windowMs: number): RateResult {
  const now = Date.now();
  sweep(now, windowMs);
  const hits = (store.get(key) ?? []).filter((t) => now - t < windowMs);

  if (hits.length >= limit) {
    store.set(key, hits);
    const retry = Math.max(1, Math.ceil((hits[0] + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds: retry };
  }

  hits.push(now);
  store.set(key, hits);
  return { allowed: true, remaining: limit - hits.length, retryAfterSeconds: 0 };
}

export function reset(key: string) {
  store.delete(key);
}
