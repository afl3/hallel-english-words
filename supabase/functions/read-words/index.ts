// read-words: מקבל צילום של עמוד מחברת ומחזיר רשימת מילים באנגלית + תרגום
// מפתח OpenAI נשמר כסוד ב-Supabase (OPENAI_API_KEY) ולא נחשף לאתר.
const CORS = {
  "Access-Control-Allow-Origin": "https://afl3.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PROMPT = [
  "This is a photo of a page from the English notebook of an Israeli elementary-school child.",
  "The page contains English vocabulary words (sometimes short phrases), usually with a Hebrew translation written next to each.",
  "The writing is a child's handwriting. Read it carefully.",
  "Return every English vocabulary item you can see, in the order it appears, with its Hebrew translation if one is written.",
  "Rules:",
  "- Fix handwriting ambiguity only when you are sure of the intended English word.",
  "- Do not invent translations that are not on the page; use an empty string for he if none is written.",
  "- Ignore dates, titles, page numbers, teacher marks and instructions.",
  "- English in lowercase unless it is a proper noun or the word I.",
].join("\n");

const SCHEMA = {
  name: "word_list",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      words: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          properties: { en: { type: "string" }, he: { type: "string" } },
          required: ["en", "he"],
        },
      },
    },
    required: ["words"],
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    // רק משתמש מחובר של האפליקציה
    const auth = req.headers.get("authorization") || "";
    const apikey = req.headers.get("apikey") || "";
    const u = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", { headers: { authorization: auth, apikey } });
    if (!u.ok) return json({ error: "auth" }, 401);

    const key = Deno.env.get("OPENAI_API_KEY");
    if (!key) return json({ error: "missing_key" }, 500);
    const { image, mime } = await req.json();
    if (typeof image !== "string" || !image || image.length > 8_000_000) return json({ error: "bad_image" }, 400);

    const model = Deno.env.get("OPENAI_MODEL") || "gpt-5.4-mini";
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({
        model,
        messages: [{
          role: "user",
          content: [
            { type: "text", text: PROMPT },
            { type: "image_url", image_url: { url: "data:" + (mime || "image/jpeg") + ";base64," + image, detail: "high" } },
          ],
        }],
        response_format: { type: "json_schema", json_schema: SCHEMA },
      }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: "openai", detail: j?.error?.message || String(r.status) }, 502);
    let parsed: { words?: { en?: string; he?: string }[] } = {};
    try { parsed = JSON.parse(j?.choices?.[0]?.message?.content || "{}"); } catch { parsed = { words: [] }; }
    const words = (parsed.words || [])
      .map((w) => ({ en: String(w.en || "").trim(), he: String(w.he || "").trim() }))
      .filter((w) => /[a-z]/i.test(w.en))
      .slice(0, 80);
    return json({ words, model });
  } catch (e) {
    return json({ error: "server", detail: String(e) }, 500);
  }
});
