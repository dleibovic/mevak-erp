// Pulls INDEC monthly CPI (IPC Nivel General Nacional) from datos.gob.ar and
// upserts month-over-month % into indec_ipc_monthly. Cron-only (shared secret).
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SERIES_ID = "148.3_INIVELNAL_DICI_M_26";
const API_URL = `https://apis.datos.gob.ar/series/api/series/?ids=${SERIES_ID}&limit=24&sort=desc&format=json`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const expected = Deno.env.get("CRON_SHARED_SECRET");
  const provided = req.headers.get("x-cron-secret") ?? req.headers.get("x-shared-secret") ?? "";
  if (!expected || provided !== expected) return json({ error: "unauthorized" }, 401);

  let points: Array<[string, number]>;
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error(`datos.gob.ar HTTP ${res.status}`);
    const body = await res.json();
    const data: unknown[] = Array.isArray(body?.data) ? body.data : [];
    points = data
      .filter((p): p is [string, number] =>
        Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "number" && Number.isFinite(p[1]))
      .sort((a, b) => a[0].localeCompare(b[0]));
    if (points.length < 2) throw new Error("serie vacía o insuficiente");
  } catch (e) {
    console.error("pull-ipc-indec fetch error:", String(e));
    return json({ ok: false, error: String(e instanceof Error ? e.message : e) }, 502);
  }

  try {
    const now = new Date().toISOString();
    const rows = points.slice(1).map(([month, idx], i) => {
      const mom = (idx / points[i][1] - 1) * 100;
      return {
        month: month.slice(0, 10),
        mom_pct: Math.round(mom * 10) / 10,
        source: "INDEC (datos.gob.ar)",
        note: `Serie ${SERIES_ID} (IPC Nivel General Nacional)`,
        updated_at: now,
      };
    });

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { error } = await supabase.from("indec_ipc_monthly").upsert(rows, { onConflict: "month" });
    if (error) throw new Error(error.message);

    const latest = rows[rows.length - 1];
    const summary = {
      ok: true,
      upserted: rows.length,
      latest_month: latest.month.slice(0, 7),
      latest_pct: latest.mom_pct,
    };
    console.log("pull-ipc-indec:", JSON.stringify(summary));
    return json(summary);
  } catch (e) {
    console.error("pull-ipc-indec upsert error:", String(e));
    return json({ ok: false, error: String(e instanceof Error ? e.message : e) }, 500);
  }
});
