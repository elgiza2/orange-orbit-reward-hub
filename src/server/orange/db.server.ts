import { ORANGE } from "@/lib/orange/config";

export async function db() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export type Db = Awaited<ReturnType<typeof db>>;
export type Role = "owner" | "tasks" | null;

export async function adminRole(sb: Db, username?: string | null): Promise<Role> {
  if (!username) return null;
  const u = username.toLowerCase();
  if ((ORANGE.owners as readonly string[]).includes(u)) return "owner";
  const { data } = await sb.from("orange_admins").select("role").ilike("username", u).maybeSingle();
  return data ? "tasks" : null;
}

/** Telegram chat ids of the owners who have started the bot. */
export async function ownerChatIds(sb: Db): Promise<number[]> {
  const filter = ORANGE.owners.map((o) => `username.ilike.${o}`).join(",");
  const { data } = await sb.from("orange_users").select("tg_id").or(filter);
  return (data ?? []).map((r) => Number(r.tg_id));
}

/** Postgres raise-exception codes we surface to the app. */
export function errCode(error: { message?: string } | null | undefined): string {
  const m = error?.message ?? "unknown_error";
  return /^[a-z_]+$/.test(m) ? m : "server_error";
}
