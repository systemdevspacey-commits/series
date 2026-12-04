import {
  defaults,
  originals,
  originalEpisodes,
  type Settings,
} from "./catalog";

export type Runtime = {
  DB: D1Database;
  BUCKET: R2Bucket;
  DRAMA_ADMIN_EMAIL?: string;
  DRAMA_VAULT_KEY?: string;
};
export type Identity = { id: string; name: string; admin: boolean };
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function check(
  value: unknown,
  message: string,
  status = 400,
): asserts value {
  if (!value) throw new Problem(status, message);
}
export const now = () => Math.floor(Date.now() / 1000);
export const sql = (env: Runtime, q: string, ...args: any[]) =>
  env.DB.prepare(q).bind(...args);
export async function configuration(env: Runtime): Promise<Settings> {
  const x = await sql(
    env,
    "SELECT value FROM settings WHERE key='public'",
  ).first<{ value: string }>();
  return { ...defaults, ...(x ? JSON.parse(x.value) : {}) };
}
export function identity(req: Request, env: Runtime): Identity | null {
  const id = req.headers.get("oai-authenticated-user-id"),
    email = req.headers.get("oai-authenticated-user-email");
  if (!id || !email) return null;
  let name = email.split("@")[0];
  const full = req.headers.get("oai-authenticated-user-full-name");
  if (full)
    try {
      name = decodeURIComponent(full);
    } catch {}
  return {
    id,
    name,
    admin:
      !!env.DRAMA_ADMIN_EMAIL &&
      env.DRAMA_ADMIN_EMAIL.toLowerCase() === email.toLowerCase(),
  };
}
export async function seriesById(env: Runtime, id: string) {
  const built = originals.find((x) => x.id === id);
  if (built)
    return {
      ...built,
      status: "published",
      owner: "studio",
      episodes: originalEpisodes(id),
    };
  const row = await sql(
    env,
    "SELECT * FROM series WHERE id=?",
    id,
  ).first<any>();
  check(row, "Série indisponível.", 404);
  return { ...row, episodes: JSON.parse(row.episodes) };
}
export async function entitlement(env: Runtime, user: string) {
  const rows = (
    await sql(
      env,
      "SELECT o.id,o.kind,o.item,o.state,max(r.until) AS until FROM receipts r JOIN orders o ON o.id=r.orderId WHERE o.user=? AND r.voided=0 AND r.until>? GROUP BY o.id ORDER BY r.until DESC",
      user,
      now(),
    ).all<any>()
  ).results;
  const plan =
    rows.find((x) => x.item === "premium") ||
    rows.find((x) => x.kind === "plan");
  return {
    plan: plan?.item || "free",
    planOrder: plan || null,
    rentals: rows.filter((x) => x.kind === "rent").map((x) => x.item),
  };
}
export const enc = (s: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(s as ArrayBuffer)));
export const dec = (s: string) =>
  Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function vaultKey(env: Runtime) {
  check(
    env.DRAMA_VAULT_KEY,
    "Configure DRAMA_VAULT_KEY no ambiente do servidor.",
    503,
  );
  return crypto.subtle.importKey(
    "raw",
    dec(env.DRAMA_VAULT_KEY),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
export async function encrypt(env: Runtime, value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return (
    enc(iv) +
    "." +
    enc(
      await crypto.subtle.encrypt(
        { name: "AES-GCM", iv },
        await vaultKey(env),
        new TextEncoder().encode(value),
      ),
    )
  );
}
export async function secret(env: Runtime, key: string) {
  const row = await sql(
    env,
    "SELECT value FROM settings WHERE key=?",
    key,
  ).first<{ value: string }>();
  check(
    row,
    "As credenciais deste provedor ainda não foram configuradas.",
    409,
  );
  const [iv, data] = row.value.split(".");
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: dec(iv) },
      await vaultKey(env),
      dec(data),
    ),
  );
}
export function safeUrl(v: unknown) {
  if (typeof v !== "string" || !v) return "";
  try {
    const u = new URL(v);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}
