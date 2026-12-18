// pair: חיבור מכשיר חדש לחשבון המשפחה בעזרת קוד בן 6 ספרות
//  action "create" – מכשיר מחובר מבקש קוד (תקף 10 דקות, לשימוש אחד)
//  action "redeem" – מכשיר חדש שולח את הקוד ומקבל token_hash לכניסה (verifyOtp)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "https://afl3.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function adminKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const v = k.default || Object.values(k)[0];
    if (v) return String(v);
  } catch { /* fall back */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const admin = createClient(Deno.env.get("SUPABASE_URL")!, adminKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const TTL_MS = 10 * 60 * 1000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const newCode = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const now = new Date();

    if (body.action === "create") {
      const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
      const { data: u, error } = await admin.auth.getUser(jwt);
      if (error || !u?.user) return json({ error: "auth" }, 401);
      await admin.from("pairing_codes").delete().lt("expires_at", now.toISOString());
      await admin.from("pairing_codes").delete().eq("user_id", u.user.id).is("used_at", null);
      for (let i = 0; i < 6; i++) {
        const code = newCode();
        const { error: e } = await admin.from("pairing_codes").insert({
          code, user_id: u.user.id, expires_at: new Date(now.getTime() + TTL_MS).toISOString(),
        });
        if (!e) return json({ code, expires_in: TTL_MS / 1000 });
      }
      return json({ error: "server" }, 500);
    }

    if (body.action === "redeem") {
      const code = String(body.code || "").replace(/\D/g, "");
      if (code.length !== 6) return json({ error: "bad_code" }, 400);
      // הגנה מניחוש: לא יותר מ-30 ניסיונות שגויים ב-10 דקות
      const since = new Date(now.getTime() - TTL_MS).toISOString();
      const { count } = await admin.from("pair_attempts").select("id", { count: "exact", head: true })
        .eq("ok", false).gte("created_at", since);
      if ((count || 0) >= 30) return json({ error: "too_many" }, 429);

      const { data: used } = await admin.from("pairing_codes")
        .update({ used_at: now.toISOString() })
        .eq("code", code).is("used_at", null).gt("expires_at", now.toISOString())
        .select("user_id");
      const row = used && used[0];
      if (!row) {
        await admin.from("pair_attempts").insert({ ok: false });
        await sleep(700);
        return json({ error: "invalid" }, 400);
      }
      const { data: usr, error: ge } = await admin.auth.admin.getUserById(row.user_id);
      if (ge || !usr?.user?.email) return json({ error: "server", detail: ge?.message }, 500);
      const { data: link, error: le } = await admin.auth.admin.generateLink({ type: "magiclink", email: usr.user.email });
      if (le || !link?.properties?.hashed_token) return json({ error: "server", detail: le?.message }, 500);
      await admin.from("pair_attempts").insert({ ok: true });
      return json({ token_hash: link.properties.hashed_token });
    }

    return json({ error: "action" }, 400);
  } catch (e) {
    return json({ error: "server", detail: String(e) }, 500);
  }
});
