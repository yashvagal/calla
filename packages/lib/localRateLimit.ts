import type { LimitOptions, RatelimitResponse } from "@unkey/ratelimit";

// Self-hosted fallback when no Unkey key is configured. Without it the upstream limiter
// returned "success" for every call, leaving login, password reset and booking unthrottled.
// One process serves this instance, so fixed windows held in memory are enough; a restart
// clears them, which only ever errs on the side of letting someone through.

const UNIT_MS: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export function durationToMs(duration: string): number {
  const match = /^(\d+)\s*(s|m|h|d)$/.exec(duration.trim());
  if (!match) throw new Error(`Unsupported rate limit duration: ${duration}`);
  return Number(match[1]) * UNIT_MS[match[2]];
}

type Window = { count: number; resetAt: number };

const MAX_TRACKED_KEYS = 50_000;

export class LocalRatelimit {
  private readonly windows = new Map<string, Window>();
  private readonly windowMs: number;

  constructor(
    private readonly namespace: string,
    private readonly limitPerWindow: number,
    duration: string
  ) {
    this.windowMs = durationToMs(duration);
  }

  async limit(identifier: string, opts?: LimitOptions): Promise<RatelimitResponse> {
    const now = Date.now();
    const key = `${this.namespace}:${identifier}`;
    const limit = opts?.limit?.limit ?? this.limitPerWindow;
    const cost = opts?.cost ?? 1;

    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + this.windowMs };
      this.windows.set(key, window);
      this.evictExpired(now);
    }

    if (window.count + cost > limit) {
      return { success: false, limit, remaining: 0, reset: window.resetAt } as RatelimitResponse;
    }
    window.count += cost;
    return { success: true, limit, remaining: limit - window.count, reset: window.resetAt } as RatelimitResponse;
  }

  private evictExpired(now: number) {
    if (this.windows.size < MAX_TRACKED_KEYS) return;
    this.windows.forEach((window, key) => {
      if (window.resetAt <= now) this.windows.delete(key);
    });
  }
}
