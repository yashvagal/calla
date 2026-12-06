import { randomBytes, randomInt } from "node:crypto";

// Minuet (the desktop notetaker) connects like a TV app: it asks for a short code, the person approves
// that code while signed in to Calla, and Minuet picks up its key by polling. Requests live in memory:
// Calla runs as one server, and a code that is lost in a restart only means pressing Connect again.
export const CONNECT_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING = 500;
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

type Pending = { code: string; pollToken: string; expiresAt: number; apiKey?: string; userLabel?: string };

export type PollResult =
  | { status: "pending" }
  | { status: "expired" }
  | { status: "approved"; apiKey: string; userLabel: string };

export class ConnectRequestStore {
  private readonly byToken = new Map<string, Pending>();
  private readonly tokenByCode = new Map<string, string>();

  constructor(private readonly now: () => number = Date.now) {}

  // Returns null when too many requests are waiting (public endpoint; keeps memory bounded).
  start(): { code: string; pollToken: string; expiresAt: number } | null {
    this.sweep();
    if (this.byToken.size >= MAX_PENDING) return null;
    let code = this.newCode();
    while (this.tokenByCode.has(code)) code = this.newCode();
    const pollToken = randomBytes(24).toString("hex");
    const expiresAt = this.now() + CONNECT_TTL_MS;
    this.byToken.set(pollToken, { code, pollToken, expiresAt });
    this.tokenByCode.set(code, pollToken);
    return { code, pollToken, expiresAt };
  }

  isWaiting(code: string): boolean {
    const pending = this.findByCode(code);
    return !!pending && !pending.apiKey;
  }

  // Returns false when the code is unknown, expired or already used.
  approve(code: string, apiKey: string, userLabel: string): boolean {
    const pending = this.findByCode(code);
    if (!pending || pending.apiKey) return false;
    pending.apiKey = apiKey;
    pending.userLabel = userLabel;
    return true;
  }

  // The key is handed out once, then the request is gone.
  poll(pollToken: string): PollResult {
    const pending = this.byToken.get(pollToken);
    if (!pending || pending.expiresAt <= this.now()) {
      if (pending) this.remove(pending);
      return { status: "expired" };
    }
    if (!pending.apiKey) return { status: "pending" };
    this.remove(pending);
    return { status: "approved", apiKey: pending.apiKey, userLabel: pending.userLabel ?? "" };
  }

  static normalizeCode(raw: string): string {
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  private findByCode(raw: string): Pending | undefined {
    const token = this.tokenByCode.get(ConnectRequestStore.normalizeCode(raw));
    const pending = token ? this.byToken.get(token) : undefined;
    if (!pending) return undefined;
    if (pending.expiresAt <= this.now()) {
      this.remove(pending);
      return undefined;
    }
    return pending;
  }

  private newCode(): string {
    let code = "";
    for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    return code;
  }

  private remove(pending: Pending) {
    this.byToken.delete(pending.pollToken);
    this.tokenByCode.delete(pending.code);
  }

  private sweep() {
    const now = this.now();
    for (const pending of Array.from(this.byToken.values())) {
      if (pending.expiresAt <= now) this.remove(pending);
    }
  }
}

const globalForStore = globalThis as typeof globalThis & { minuetConnectStore?: ConnectRequestStore };

export function getConnectRequestStore(): ConnectRequestStore {
  if (!globalForStore.minuetConnectStore) globalForStore.minuetConnectStore = new ConnectRequestStore();
  return globalForStore.minuetConnectStore;
}
