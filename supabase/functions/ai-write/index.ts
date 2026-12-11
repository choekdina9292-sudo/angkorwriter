// ai-write: drafts Khmer sales copy for the admin dashboard.
// Only signed-in admins (public.admins) may call it.
// Provider: set ONE secret in Supabase → Edge Functions → Secrets:
//   AI_GATEWAY_API_KEY  (Vercel AI Gateway, model in AI_MODEL, default anthropic/claude-sonnet-5)
//   GEMINI_API_KEY      (Google AI Studio, model in GEMINI_MODEL, default gemini-flash-latest)

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function adminEmail(auth: string): Promise<string | null> {
  const u = await fetch(`${SB_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: ANON } });
  if (!u.ok) return null;
  const email = String((await u.json())?.email || "").toLowerCase();
  if (!email) return null;
  const r = await fetch(`${SB_URL}/rest/v1/admins?select=email&email=ilike.${encodeURIComponent(email)}`, {
    headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
  });
  if (!r.ok) return null;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length ? email : null;
}

const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n).trim();

const TONES: Record<string, string> = {
  sell: "ទាក់ទាញ រស់រវើក ជំរុញឱ្យចង់ទិញ/ចង់ស្តាប់ ប៉ុន្តែស្មោះត្រង់ មិនបំផ្លើស",
  warm: "កក់ក្តៅ ទន់ភ្លន់ លើកទឹកចិត្ត ដូចមិត្តនិយាយជាមួយមិត្ត",
  calm: "ស្ងប់ស្ងាត់ សុភាព បែបធម៌ ប្រើពាក្យសមរម្យ",
  formal: "ផ្លូវការ ច្បាស់លាស់ វិជ្ជាជីវៈ",
};

const BOOK_FIELDS: Record<string, string> = {
  title: "ចំណងជើងសៀវភៅ ១ ខ្លី ចាំងាយ (មិនលើស ៨ ពាក្យ) — សរសេរតែចំណងជើងប៉ុណ្ណោះ",
  subtitle: "ចំណងជើងរង ១ ប្រយោគខ្លី ពន្យល់ថាសៀវភៅជួយអ្វី",
  hook: "ប្រយោគទាក់ទាញ ១–២ ប្រយោគខ្លី (មិនលើស ៣៥ ពាក្យ) សម្រាប់បង្ហាញលើកាតលក់",
  description: "សេចក្តីពិពណ៌នាលក់ ៣–៤ កថាខណ្ឌ ចែកកថាខណ្ឌដោយបន្ទាត់ទទេ៖ ចាប់ផ្តើមដោយបញ្ហា/អារម្មណ៍របស់អ្នកអាន → សៀវភៅនេះផ្តល់អ្វី → ហេតុអ្វីគួរអានឥឡូវ",
  learn: "បញ្ជី ៥–៧ ចំណុច \"អ្វីដែលអ្នកនឹងទទួលបាន\" មួយចំណុចមួយបន្ទាត់ គ្មានលេខ គ្មានសញ្ញា • ឬ - នៅមុខ ចំណុចនីមួយៗខ្លី ច្បាស់ និងជាផលប្រយោជន៍ពិត",
  who: "ពិពណ៌នាថាសៀវភៅនេះសម្រាប់នរណា ៣–៥ ប្រភេទអ្នកអាន មួយបន្ទាត់មួយ គ្មានសញ្ញានៅមុខ",
  intro: "សេចក្តីផ្តើមសៀវភៅ ៣–៥ កថាខណ្ឌ ចែកដោយបន្ទាត់ទទេ សរសេរក្នុងសំឡេងអ្នកនិពន្ធ (ខ្ញុំ) ផ្អែកតែលើព័ត៌មានដែលបានផ្តល់ មិនបង្កើតរឿងពិត ឈ្មោះ ឬតួលេខថ្មី",
};
const EP_FIELDS: Record<string, string> = {
  title: "ចំណងជើងវគ្គសំឡេង ១ ខ្លី ទាក់ទាញ (មិនលើស ១០ ពាក្យ) — សរសេរតែចំណងជើងប៉ុណ្ណោះ",
  description: "ការពិពណ៌នាខ្លីអំពីវគ្គសំឡេង ២–៣ ប្រយោគ (មិនលើស ៦០ ពាក្យ) ប្រាប់ថាអ្នកស្តាប់នឹងទទួលបានអ្វី",
};
const ALL_BOOK = ["hook", "description", "learn", "who"];

function buildPrompt(kind: string, field: string, data: Record<string, unknown>, notes: string, tone: string) {
  const fields = kind === "episode" ? EP_FIELDS : BOOK_FIELDS;
  const ctx = Object.entries(data)
    .map(([k, v]) => [k, cut(v, 4000)])
    .filter(([, v]) => v)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n");
  const sys =
    `អ្នកគឺជាអ្នកសរសេរអត្ថបទលក់ (copywriter) ជំនាញភាសាខ្មែរ សម្រាប់ "ស្មេរអង្គរ · Angkor Writer" របស់អ្នកនិពន្ធ ចឹក ឌីណា ដែលលក់សៀវភៅលើកទឹកចិត្ត និងសៀវភៅសំឡេង។\n` +
    `ច្បាប់៖ សរសេរជាភាសាខ្មែរស្តង់ដារ អក្ខរាវិរុទ្ធត្រឹមត្រូវ ប្រយោគខ្លីអានងាយ។ សំឡេង៖ ${TONES[tone] || TONES.sell}។ ` +
    `កុំបង្កើតការពិតដែលមិនមានក្នុងព័ត៌មាន (ការសន្យាលទ្ធផលជាក់លាក់ តួលេខ ពានរង្វាន់ សម្រង់)។ កុំប្រើ markdown (**, #) និង emoji។ កុំសរសេរពាក្យណែនាំ ឬការពន្យល់អំពីអ្វីដែលអ្នកសរសេរ។`;
  const about = `${kind === "episode" ? "វគ្គសៀវភៅសំឡេង" : "សៀវភៅ"}៖\n${ctx || "(មិនទាន់មានព័ត៌មាន)"}` +
    (notes ? `\n\nកំណត់ចំណាំពីអ្នកនិពន្ធ (សំខាន់ជាងគេ)៖\n${notes}` : "");
  if (field === "all") {
    const keys = kind === "episode" ? ["title", "description"] : ALL_BOOK;
    const spec = keys.map((k) => `"${k}": ${fields[k]}`).join("\n");
    return {
      sys,
      user: `${about}\n\nសូមសរសេរផ្នែកខាងក្រោម ហើយឆ្លើយតែជា JSON object មួយ (គ្មានអត្ថបទផ្សេង) ដែលមាន key ទាំងនេះ (តម្លៃជា string, ប្រើ \\n សម្រាប់បន្ទាត់ថ្មី)៖\n${spec}`,
      json: true,
    };
  }
  const cur = cut(data[field], 8000);
  const task = fields[field];
  return {
    sys,
    user: `${about}\n\nភារកិច្ច៖ ${task}។` +
      (cur ? `\nនេះជាអត្ថបទបច្ចុប្បន្ន សូមកែលម្អឱ្យល្អជាងមុន (រក្សាអត្ថន័យ និងព័ត៌មានពិត)៖\n"""${cur}"""` : "") +
      `\nឆ្លើយតែអត្ថបទលទ្ធផលប៉ុណ្ណោះ។`,
    json: false,
  };
}

async function callModel(sys: string, user: string, wantJson: boolean, maxTokens: number): Promise<string> {
  const gw = Deno.env.get("AI_GATEWAY_API_KEY");
  if (gw) {
    const r = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${gw}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: Deno.env.get("AI_MODEL") || "anthropic/claude-sonnet-5",
        max_tokens: maxTokens,
        temperature: 0.8,
        messages: [{ role: "system", content: sys }, { role: "user", content: user }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`gateway ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    return String(j?.choices?.[0]?.message?.content || "");
  }
  const gk = Deno.env.get("GEMINI_API_KEY");
  if (gk) {
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-flash-latest";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": gk, "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sys }] },
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: maxTokens, ...(wantJson ? { responseMimeType: "application/json" } : {}) },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`gemini ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
    return (j?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  }
  throw new Error("NO_KEY");
}

const clean = (s: string) =>
  s.replace(/^\s*```[a-z]*\s*|\s*```\s*$/g, "").replace(/\*\*/g, "").replace(/^#+\s*/gm, "").replace(/^\s*"""|"""\s*$/g, "").trim();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!(await adminEmail(auth))) return json({ error: "forbidden" }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const kind = b.kind === "episode" ? "episode" : "book";
  const field = String(b.field || "");
  const allowed = kind === "episode" ? EP_FIELDS : BOOK_FIELDS;
  if (field !== "all" && !allowed[field]) return json({ error: "bad_field" }, 400);
  const data = (b.data && typeof b.data === "object" ? b.data : {}) as Record<string, unknown>;
  const notes = cut(b.notes, 6000);
  const tone = String(b.tone || "sell");

  const p = buildPrompt(kind, field, data, notes, tone);
  const maxTokens = field === "all" || field === "intro" || field === "description" ? 6000 : 1500;
  try {
    const out = await callModel(p.sys, p.user, p.json, maxTokens);
    if (!p.json) return json({ text: clean(out) });
    const m = out.match(/\{[\s\S]*\}/);
    const obj = m ? JSON.parse(m[0]) : {};
    const res: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) if (allowed[k] && typeof v === "string") res[k] = clean(v);
    if (!Object.keys(res).length) throw new Error("empty");
    return json({ fields: res });
  } catch (e) {
    const m = String((e as Error)?.message || e);
    if (m === "NO_KEY") return json({ error: "no_key" }, 503);
    console.error(m);
    return json({ error: "ai_failed", detail: m.slice(0, 200) }, 502);
  }
});
