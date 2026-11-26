import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TrendingUp } from "lucide-react";
import { toast } from "sonner";

type FeePayload = {
  kind?: string;
  currency: string;
  current_fee: number;
  proposed_fee: number;
  ipc_pct: number;
  ipc_months?: { month: string; mom_pct: number }[];
  billing_frequency?: string;
};
type Alerta = { id: string; client_id: string | null; payload: FeePayload; created_at: string };

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const n = (v: number, d = 0) => Number(v ?? 0).toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const ipcDetail = (ms: FeePayload["ipc_months"] = []) =>
  "IPC " + ms.map((m) => { const [y, mo] = m.month.split("-"); return `${MONTHS[Number(mo) - 1]} ${y} ${n(m.mom_pct, 1)}%`; }).join(" + ");

export function FeeAdjustmentAlerts({ canAct }: { canAct: boolean }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState("");

  const { data: alerts = [] } = useQuery({
    queryKey: ["mevak_alertas", "ajuste_fee"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("mevak_alertas")
        .select("id, client_id, payload, created_at")
        .eq("tipo", "ajuste_fee")
        .in("status", ["abierta", "activa", "reconocida"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Alerta[];
    },
  });
  const ids = [...new Set(alerts.map((a) => a.client_id).filter(Boolean))] as string[];
  const { data: names = {} } = useQuery({
    queryKey: ["clients", "names", ids],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data } = await supabase.from("clients").select("id, company_name").in("id", ids);
      return Object.fromEntries((data ?? []).map((c) => [c.id, c.company_name])) as Record<string, string>;
    },
  });

  const act = useMutation({
    mutationFn: async (v: { id: string; fee: number | null; action: "apply" | "modify" | "leave" }) => {
      const { error } = await (supabase as any).rpc("apply_fee_adjustment", { p_alert_id: v.id, p_new_fee: v.fee, p_action: v.action });
      if (error) throw error;
      return v.action;
    },
    onSuccess: (a) => {
      toast.success(a === "leave" ? "Fee sin cambios" : "Fee actualizado");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["mevak_alertas"] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      qc.invalidateQueries({ queryKey: ["client_price_history"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Error"),
  });

  if (alerts.length === 0) return null;

  return (
    <Card className="p-5 bg-gradient-card border-border/60 lg:col-span-2">
      <div className="flex items-center gap-2 mb-4">
        <TrendingUp className="h-5 w-5 text-primary" />
        <h3 className="font-semibold">Ajustes de fee por inflación ({alerts.length})</h3>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        {alerts.map((a) => {
          const p = a.payload;
          return (
            <div key={a.id} className="p-4 rounded-lg border border-primary/30 bg-primary/5 space-y-2">
              <div className="flex justify-between items-start gap-2">
                <div className="font-semibold">{(a.client_id && names[a.client_id]) || "Cliente"}</div>
                <Badge className="whitespace-nowrap">+{n(p.ipc_pct, 2)}%</Badge>
              </div>
              <div className="text-sm">Fee actual: <span className="font-mono">{n(p.current_fee)} {p.currency}</span></div>
              <div className="text-sm">Fee propuesto: <span className="font-mono font-semibold text-primary">{n(p.proposed_fee)} {p.currency}</span></div>
              <div className="text-xs text-muted-foreground">{ipcDetail(p.ipc_months)}</div>
              {canAct && (editing === a.id ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Input type="number" min={0} step="1" value={value} onChange={(e) => setValue(e.target.value)} className="w-40" />
                  <Button size="sm" disabled={act.isPending || !(Number(value) > 0)}
                    onClick={() => act.mutate({ id: a.id, fee: Math.ceil(Number(value)), action: "modify" })}>Confirmar</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancelar</Button>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: a.id, fee: p.proposed_fee, action: "apply" })}>Aplicar</Button>
                  <Button size="sm" variant="outline" disabled={act.isPending} onClick={() => { setEditing(a.id); setValue(String(p.proposed_fee)); }}>Modificar</Button>
                  <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate({ id: a.id, fee: null, action: "leave" })}>Dejar igual</Button>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
