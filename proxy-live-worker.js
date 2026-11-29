/* Cloudflare Worker: proxy verso football-data.org per ComboGesss.
   Impostazioni del Worker:
     - Secret  FD_TOKEN       = il tuo token di football-data.org
     - (opz.)  ALLOWED_ORIGIN = https://gesss26.github.io
   Il token resta sul Worker e non compare mai nel browser. */
export default {
  async fetch(req, env) {
    const allowed = env.ALLOWED_ORIGIN || "https://gesss26.github.io";
    const cors = { "Access-Control-Allow-Origin": allowed, "Vary": "Origin" };
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: { ...cors, "Access-Control-Allow-Methods": "GET", "Access-Control-Allow-Headers": "*" } });
    }
    const u = new URL(req.url);
    const from = u.searchParams.get("dateFrom") || "", to = u.searchParams.get("dateTo") || "";
    const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
    if (!okDate(from) || !okDate(to)) return new Response("dateFrom/dateTo non validi", { status: 400, headers: cors });

    const r = await fetch(`https://api.football-data.org/v4/matches?dateFrom=${from}&dateTo=${to}`, {
      headers: { "X-Auth-Token": env.FD_TOKEN },
      cf: { cacheTtl: 30, cacheEverything: true }          // max 1 richiesta ogni 30 s verso l'API, qualunque sia il traffico
    });
    return new Response(r.body, {
      status: r.status,
      headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "public, max-age=30" }
    });
  }
};
