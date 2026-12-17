// comment: receives a reader/listener comment from angkorwriter.com, saves it as "pending"
// (shown only after the author approves it in the Admin) and notifies the Telegram group.
// Secrets: TELEGRAM_BOT_TOKEN (optional — without it the comment is still saved), TELEGRAM_CHAT_ID (optional).

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") || "";
const CHAT = Deno.env.get("TELEGRAM_CHAT_ID") || "-5550066506";

const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now(), a = (hits.get(ip) || []).filter((t) => now - t < 10 * 60_000);
  a.push(now); hits.set(ip, a); return a.length > 8;
}
const s = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n);
const h = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "x";
  if (limited(ip)) return json({ error: "too_many" }, 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (s(b.website, 50)) return json({ ok: true }); // honeypot

  const target_type = b.target_type === "episode" ? "episode" : b.target_type === "book" ? "book" : "";
  const target_id = s(b.target_id, 80), title = s(b.title, 160);
  const name = s(b.name, 60), phone = s(b.phone, 40), body = s(b.body, 1000);
  const rating = target_type === "book" ? Math.max(1, Math.min(5, Math.round(Number(b.rating) || 5))) : null;
  const at = target_type === "episode" && Number(b.at_sec) >= 0 ? Math.floor(Number(b.at_sec)) : null;
  if (!target_type || !target_id || !name || body.length < 2) return json({ error: "fields" }, 400);
  if (/(https?:\/\/|www\.|t\.me\/)/i.test(body)) return json({ error: "links" }, 400);

  const r = await fetch(`${SB_URL}/rest/v1/comments`, {
    method: "POST",
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ target_type, target_id, name, phone: phone || null, rating, body, at_sec: at }),
  });
  if (!r.ok) { console.error(await r.text()); return json({ error: "save" }, 500); }

  if (TOKEN) {
    const L = [
      `💬 <b>មតិថ្មី · ${target_type === "book" ? "សៀវភៅ" : "សៀវភៅសំឡេង"}</b>`,
      `«${h(title || target_id)}»${rating ? " " + "★".repeat(rating) + "☆".repeat(5 - rating) : ""}${at !== null ? " @" + mmss(at) : ""}`,
      "", h(body), "",
      `👤 ${h(name)}${phone ? " · 📞 " + h(phone) : ""}`,
      "➡️ ពិនិត្យ និងអនុញ្ញាតនៅ Admin → មតិ",
    ];
    await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: CHAT, text: L.join("\n"), parse_mode: "HTML", disable_web_page_preview: true }),
    }).catch(() => {});
  }
  return json({ ok: true });
});
