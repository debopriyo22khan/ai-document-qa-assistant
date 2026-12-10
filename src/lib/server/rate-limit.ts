/**
 * Small fixed-window rate limiter kept in memory. On serverless each instance has
 * its own window, so this is a cost guard against accidental loops, not a security
 * boundary. For real abuse protection use a shared store such as Upstash Redis.
 */
const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()) {
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    }
    return { ok: true, retryAfterS: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) {
    return { ok: false, retryAfterS: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { ok: true, retryAfterS: 0 };
}

export function resetRateLimit(): void {
  hits.clear();
}
