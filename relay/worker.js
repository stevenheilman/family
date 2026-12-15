/* Family Command Center: private calendar relay (Cloudflare Worker)
 *
 * Lets every family member's copy of the hub see the linked iCal feeds
 * (Scouts, teams, schools...) without each person subscribing in Google.
 * It only answers people signed in to the hub with one of the family's
 * Google accounts, and the feed links themselves never appear on the site.
 *
 * Settings (Cloudflare dashboard > Worker > Settings > Variables and secrets):
 *   FEEDS            (secret) JSON: { "<Google calendar id>": { "name": "Scout Troop", "url": "webcal://..." }, ... }
 *                    The Google calendar id is the same one used in CONFIG.calendars on the site,
 *                    so labels, categories, hidden events and per-kid settings keep working.
 *   ALLOWED_EMAILS   (text)   comma-separated Google accounts allowed to read the feeds
 *   GOOGLE_CLIENT_ID (text)   the site's Google sign-in client id (CONFIG.googleClientId)
 *   ALLOWED_ORIGIN   (text)   https://stevenheilman.github.io
 */
const FEED_CACHE_SECONDS = 300;   // re-read each feed at most every 5 minutes

export default {
  async fetch(req, env, ctx) {
    const origin = env.ALLOWED_ORIGIN || "*";
    const cors = {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Authorization",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    };
    const reply = (body, status = 200, type = "application/json") =>
      new Response(typeof body === "string" ? body : JSON.stringify(body),
        { status, headers: { ...cors, "Content-Type": type + "; charset=utf-8", "Cache-Control": "private, no-store" } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (req.method !== "GET") return reply({ error: "method" }, 405);

    const who = await checkUser(req, env);
    if (!who.ok) return reply({ error: who.error }, who.status);

    let feeds;
    try { feeds = JSON.parse(env.FEEDS || "{}"); } catch { return reply({ error: "FEEDS setting is not valid JSON" }, 500); }
    const url = new URL(req.url);

    if (url.pathname === "/feeds") {
      return reply({ feeds: Object.entries(feeds).map(([id, f]) => ({ id, name: f.name || "" })) });
    }
    if (url.pathname === "/feed") {
      const f = feeds[url.searchParams.get("id") || ""];
      if (!f || !f.url) return reply({ error: "unknown feed" }, 404);
      const src = f.url.replace(/^webcal:/i, "https:");
      const r = await fetch(src, { cf: { cacheTtl: FEED_CACHE_SECONDS, cacheEverything: true } });
      if (!r.ok) return reply({ error: "feed returned " + r.status }, 502);
      return reply(await r.text(), 200, "text/calendar");
    }
    return reply({ error: "not found" }, 404);
  },
};

// Accept only a live Google sign-in from the hub, for one of the family's accounts.
const seen = new Map();   // token -> { email, until }
async function checkUser(req, env) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") || "");
  if (!m) return { ok: false, status: 401, error: "sign in required" };
  const token = m[1], now = Date.now();
  let hit = seen.get(token);
  if (!hit || hit.until < now) {
    const r = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(token));
    if (!r.ok) return { ok: false, status: 401, error: "sign in expired" };
    const t = await r.json();
    if (env.GOOGLE_CLIENT_ID && t.aud !== env.GOOGLE_CLIENT_ID && t.azp !== env.GOOGLE_CLIENT_ID)
      return { ok: false, status: 403, error: "wrong app" };
    if (String(t.email_verified) !== "true") return { ok: false, status: 403, error: "email not verified" };
    hit = { email: String(t.email || "").toLowerCase(), until: now + Math.min(Number(t.expires_in) || 0, 600) * 1000 };
    if (seen.size > 200) seen.clear();
    seen.set(token, hit);
  }
  const allowed = String(env.ALLOWED_EMAILS || "").toLowerCase().split(/[\s,]+/).filter(Boolean);
  if (!allowed.includes(hit.email)) return { ok: false, status: 403, error: "not a family account" };
  return { ok: true, email: hit.email };
}
