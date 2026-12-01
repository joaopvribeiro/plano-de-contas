"use client";

import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatBRL, formatMesCurto } from "@/lib/format";

export type PontoOrcamento = {
  mes: string;
  receitas: number;
  saldo: number;
  "Despesa básica": number;
  "Padrão de vida": number;
  Doações: number;
  Sonhos: number;
};

export const CORES_CLASSE = {
  "Despesa básica": "var(--serie-1)",
  "Padrão de vida": "var(--serie-2)",
  Doações: "var(--serie-3)",
  Sonhos: "var(--serie-4)",
} as const;
const CLASSES = Object.keys(CORES_CLASSE) as (keyof typeof CORES_CLASSE)[];

function compacto(v: number) {
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (a >= 1_000) return `${(v / 1_000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return v.toLocaleString("pt-BR");
}

function Dica({ active, payload }: { active?: boolean; payload?: { payload: PontoOrcamento }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const despesas = CLASSES.reduce((s, c) => s + p[c], 0);
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold">{formatMesCurto(p.mes)}</p>
      <p className="flex justify-between gap-4">
        <span className="flex items-center gap-1.5 text-muted">
          <span className="inline-block h-0.5 w-3 bg-text" aria-hidden /> Receitas
        </span>
        <span className="num font-semibold">{formatBRL(p.receitas)}</span>
      </p>
      {CLASSES.filter((c) => p[c] !== 0).map((c) => (
        <p key={c} className="flex justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="inline-block size-2.5 rounded-sm" style={{ background: CORES_CLASSE[c] }} aria-hidden /> {c}
          </span>
          <span className="num font-semibold">{formatBRL(p[c])}</span>
        </p>
      ))}
      <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1">
        <span className="text-muted">Despesas</span>
        <span className="num font-semibold">{formatBRL(despesas)}</span>
      </p>
      <p className="flex justify-between gap-4">
        <span className="text-muted">Saldo</span>
        <span className={`num font-semibold ${p.saldo < 0 ? "text-negative" : ""}`}>{formatBRL(p.saldo)}</span>
      </p>
    </div>
  );
}

export function GraficoOrcamento({ pontos }: { pontos: PontoOrcamento[] }) {
  const usadas = CLASSES.filter((c) => pontos.some((p) => p[c] !== 0));
  return (
    <figure>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-0.5 w-4 bg-text" aria-hidden /> Receitas previstas
        </li>
        {usadas.map((c) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: CORES_CLASSE[c] }} aria-hidden /> {c}
          </li>
        ))}
      </ul>
      <div className="h-72 w-full" role="img" aria-label="Despesas previstas por mês, empilhadas por classe, com a linha das receitas previstas. Os valores estão na tabela mês a mês.">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={pontos} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke="var(--grade)" />
            <XAxis dataKey="mes" tickFormatter={formatMesCurto} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={{ stroke: "var(--border)" }} tickLine={false} />
            <YAxis tickFormatter={compacto} tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={52} />
            <Tooltip content={<Dica />} cursor={{ fill: "var(--surface-2)", opacity: 0.6 }} />
            {usadas.map((c, i) => (
              <Bar
                key={c}
                dataKey={c}
                stackId="d"
                fill={CORES_CLASSE[c]}
                stroke="var(--surface)"
                strokeWidth={1}
                radius={i === usadas.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={30}
                isAnimationActive={false}
              />
            ))}
            <Line dataKey="receitas" stroke="var(--text)" strokeWidth={2} dot={{ r: 3, fill: "var(--text)", stroke: "var(--surface)", strokeWidth: 2 }} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
