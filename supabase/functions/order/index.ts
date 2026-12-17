// order: receives a book order (or a reading-code payment) from angkorwriter.com,
// keeps a copy in public.orders and posts it to the owner's Telegram group via the bot.
// Secrets (Supabase → Edge Functions → Secrets): TELEGRAM_BOT_TOKEN (required), TELEGRAM_CHAT_ID (optional).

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
  a.push(now); hits.set(ip, a); return a.length > 6;
}
const s = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, n);
const h = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const usd = (n: number) => "$" + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, "");
const riel = (n: number) => Math.round(n * 4100).toLocaleString("en-US") + "៛";

async function tg(method: string, body: BodyInit, isForm = false) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", body, headers: isForm ? undefined : { "Content-Type": "application/json" },
  });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new Error(`${method}: ${j.description || r.status}`);
  return j;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "x";
  if (limited(ip)) return json({ error: "too_many" }, 429);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  if (s(b.website, 50)) return json({ ok: true, id: "AW-0" }); // honeypot: bots fill hidden fields

  const type = b.type === "read" ? "read" : "order";
  const name = s(b.name, 80), phone = s(b.phone, 40), address = s(b.address, 500), note = s(b.note, 400);
  const pay = s(b.pay, 20), lang = s(b.lang, 5) || "km";
  const lat = Number(b.lat), lng = Number(b.lng), hasLoc = isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
  if (!phone || phone.replace(/\D/g, "").length < 6 && !/^@?\w{4,}$/.test(phone)) return json({ error: "phone" }, 400);
  if (type === "order" && (!name || !address)) return json({ error: "fields" }, 400);
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20).map((x: Record<string, unknown>) => ({
    t: s(x?.t, 160), q: Math.max(1, Math.min(99, Math.floor(Number(x?.q) || 1))), p: Math.max(0, Number(x?.p) || 0),
  })).filter((x) => x.t);
  if (type === "order" && !items.length) return json({ error: "items" }, 400);
  const total = Math.max(0, Number(b.total) || 0), sub = Math.max(0, Number(b.sub) || 0), disc = Math.max(0, Number(b.disc) || 0), ship = Math.max(0, Number(b.ship) || 0);
  const receipt = typeof b.receipt === "string" && b.receipt.length < 3_000_000 ? b.receipt : "";
  const id = "AW-" + Date.now().toString(36).toUpperCase().slice(-6);

  // keep a copy
  let saved = false;
  try {
    const r = await fetch(`${SB_URL}/rest/v1/orders`, {
      method: "POST",
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ id, type, name, phone, address: address || null, lat: hasLoc ? lat : null, lng: hasLoc ? lng : null, items, total, pay, note: note || null, lang }),
    });
    saved = r.ok;
  } catch { /* still try Telegram */ }

  if (!TOKEN) return json({ error: "no_bot", id, saved }, 503);

  const L: string[] = [];
  if (type === "order") {
    L.push(`🛒 <b>ការកម្ម៉ង់ថ្មី · ${id}</b>`, "");
    for (const x of items) L.push(`• ${h(x.t)} × ${x.q} — ${usd(x.p * x.q)}`);
    L.push("");
    if (disc) L.push(`🎁 បញ្ចុះតម្លៃឈុត ២ ក្បាល៖ −${usd(disc)}`);
    L.push(`🚚 ដឹកជញ្ជូន៖ ${ship ? usd(ship) : "ឥតគិតថ្លៃ"}`);
    L.push(`💵 <b>សរុប៖ ${usd(total)}</b> (≈ ${riel(total)})${sub && sub !== total ? ` · តម្លៃដើម ${usd(sub)}` : ""}`);
    L.push(`💳 បង់ប្រាក់៖ ${h(pay === "COD" ? "បង់ពេលទទួលសៀវភៅ" : pay)}${receipt ? " · មានបង្កាន់ដៃ ✓" : pay !== "COD" ? " · មិនទាន់មានបង្កាន់ដៃ" : ""}`);
    L.push("", `👤 ឈ្មោះ៖ ${h(name)}`, `📞 ទូរស័ព្ទ៖ ${h(phone)}`, `🏠 អាសយដ្ឋាន៖ ${h(address)}`);
  } else {
    L.push(`📖 <b>ស្នើសុំកូដអាន · ${id}</b>`, "");
    for (const x of items) L.push(`• ${h(x.t)} — ${usd(x.p)}`);
    L.push(`💳 បានបង់៖ ${usd(total)}${receipt ? " · មានបង្កាន់ដៃ ✓" : ""}`, "", `👤 ឈ្មោះ៖ ${h(name || "-")}`, `📞 ទំនាក់ទំនង៖ ${h(phone)}`,
      "", "➡️ បង្កើតកូដនៅ Admin → កូដអាន ហើយផ្ញើទៅអ្នកអាន");
  }
  if (hasLoc) L.push(`📍 ទីតាំង៖ https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`);
  if (note) L.push(`📝 ចំណាំ៖ ${h(note)}`);
  if (lang !== "km") L.push(`🌐 ភាសា៖ ${h(lang.toUpperCase())}`);

  try {
    await tg("sendMessage", JSON.stringify({ chat_id: CHAT, text: L.join("\n"), parse_mode: "HTML", disable_web_page_preview: true }));
    if (hasLoc) await tg("sendLocation", JSON.stringify({ chat_id: CHAT, latitude: lat, longitude: lng })).catch(() => {});
    if (receipt) {
      const bytes = Uint8Array.from(atob(receipt), (c) => c.charCodeAt(0));
      const f = new FormData();
      f.append("chat_id", CHAT);
      f.append("caption", `🧾 បង្កាន់ដៃ · ${id} · ${phone}`);
      f.append("photo", new Blob([bytes], { type: "image/jpeg" }), `${id}.jpg`);
      await tg("sendPhoto", f, true).catch(() => {});
    }
  } catch (e) {
    console.error(String(e));
    return json({ error: "telegram", id, saved }, 502);
  }
  return json({ ok: true, id });
});
