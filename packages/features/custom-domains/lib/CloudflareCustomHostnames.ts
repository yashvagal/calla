import { ErrorWithCode } from "@calcom/lib/errors";

export interface CustomHostnameState {
  id: string;
  hostname: string;
  status: string;
  sslStatus: string | null;
  errors: string[];
}

export interface CustomHostnameClient {
  create(hostname: string): Promise<CustomHostnameState>;
  get(id: string): Promise<CustomHostnameState | null>;
  remove(id: string): Promise<void>;
}

interface CloudflareHostnameResult {
  id: string;
  hostname: string;
  status: string;
  ssl?: { status?: string; validation_errors?: { message?: string }[] };
  verification_errors?: string[];
}

function toState(result: CloudflareHostnameResult): CustomHostnameState {
  const errors = [
    ...(result.verification_errors ?? []),
    ...(result.ssl?.validation_errors ?? []).map((error) => error.message ?? "").filter(Boolean),
  ];
  return { id: result.id, hostname: result.hostname, status: result.status, sslStatus: result.ssl?.status ?? null, errors };
}

// Cloudflare for SaaS custom hostnames on the studiko.app zone. The token only needs
// Zone > SSL and Certificates > Edit for that zone.
export class CloudflareCustomHostnames implements CustomHostnameClient {
  constructor(
    private readonly token: string,
    private readonly zoneId: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private async call(method: string, path: string, body?: unknown) {
    const res = await this.fetchImpl(`https://api.cloudflare.com/client/v4/zones/${this.zoneId}/custom_hostnames${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as
      | { success?: boolean; result?: CloudflareHostnameResult; errors?: { code?: number; message?: string }[] }
      | null;
    return { status: res.status, json };
  }

  async create(hostname: string): Promise<CustomHostnameState> {
    const { status, json } = await this.call("POST", "", {
      hostname,
      ssl: { method: "http", type: "dv", settings: { min_tls_version: "1.2" } },
    });
    if (!json?.success || !json.result) {
      const message = json?.errors?.map((error) => error.message).join("; ") || `HTTP ${status}`;
      throw ErrorWithCode.Factory.BadRequest(`Cloudflare refused ${hostname}: ${message}`);
    }
    return toState(json.result);
  }

  async get(id: string): Promise<CustomHostnameState | null> {
    const { status, json } = await this.call("GET", `/${encodeURIComponent(id)}`);
    if (status === 404) return null;
    if (!json?.success || !json.result) {
      throw ErrorWithCode.Factory.InternalServerError(`Cloudflare lookup for custom hostname ${id} failed (HTTP ${status})`);
    }
    return toState(json.result);
  }

  async remove(id: string): Promise<void> {
    const { status, json } = await this.call("DELETE", `/${encodeURIComponent(id)}`);
    if (status === 404 || json?.success) return;
    throw ErrorWithCode.Factory.InternalServerError(`Cloudflare could not remove custom hostname ${id} (HTTP ${status})`);
  }
}
