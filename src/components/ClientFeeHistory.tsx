import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

export const CHANGE_TYPE_LABEL: Record<string, string> = {
  increase: "Aumento",
  decrease: "Baja",
  discount_applied: "Descuento aplicado",
  discount_expired: "Descuento vencido",
  manual_adjustment: "Ajuste manual",
};

type Row = {
  id: string;
  effective_date: string;
  change_type: string;
  previous_amount: number | null;
  new_amount: number | null;
  currency: string | null;
  percentage_change: number | null;
  reason: string | null;
};

const fmtD = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split("-"); return `${d}/${m}/${y}`; };

export function ClientFeeHistory({ clientId }: { clientId: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["client_price_history", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_price_history")
        .select("id, effective_date, change_type, previous_amount, new_amount, currency, percentage_change, reason")
        .eq("client_id", clientId)
        .order("effective_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Row[];
    },
  });

  if (isLoading) return <div className="text-sm text-muted-foreground">Cargando…</div>;
  if (data.length === 0) return <div className="text-sm text-muted-foreground">Sin cambios de fee registrados</div>;

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Fecha</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Anterior → Nuevo</TableHead>
            <TableHead className="text-right">Variación</TableHead>
            <TableHead>Motivo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((r) => {
            const cur = r.currency ?? "ARS";
            const pct = r.percentage_change == null ? null : Number(r.percentage_change);
            return (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap">{fmtD(r.effective_date)}</TableCell>
                <TableCell><Badge variant="outline" className="whitespace-nowrap">{CHANGE_TYPE_LABEL[r.change_type] ?? r.change_type}</Badge></TableCell>
                <TableCell className="whitespace-nowrap">{r.previous_amount == null ? "—" : formatMoney(r.previous_amount, cur)} → <span className="font-medium">{r.new_amount == null ? "—" : formatMoney(r.new_amount, cur)}</span></TableCell>
                <TableCell className={cn("text-right whitespace-nowrap font-medium", pct != null && pct > 0 && "text-primary", pct != null && pct < 0 && "text-destructive")}>
                  {pct == null ? "—" : `${pct > 0 ? "+" : ""}${pct.toLocaleString("es-AR", { maximumFractionDigits: 2 })}%`}
                </TableCell>
                <TableCell className="min-w-[160px] text-sm text-muted-foreground">{r.reason || "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
