import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Aviso, Cartao, Selo, cn } from "@/components/ui";
import { obterFamiliaAtiva } from "@/lib/sessao";
import { carregarOrcamento, horizonteDaFamilia } from "@/lib/orcamento-consultas";
import { resumirOrcamento, type ItemOrcamento } from "@/lib/orcamento";
import { formatBRL, formatMesCurto, formatMesLongo, mesAtual, somarMeses } from "@/lib/format";
import { CORES_CLASSE, GraficoOrcamento } from "./grafico";

export const metadata = { title: "Resumo do orçamento · Resolutto Family" };

const inicialMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const pct = (v: number | null) => (v === null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const STATUS = {
  ok: { rotulo: "dentro da meta", tom: "positivo" },
  atencao: { rotulo: "no limite", tom: "atencao" },
  acima: { rotulo: "acima da meta", tom: "negativo" },
  "sem-meta": null,
} as const;

function mesesEntre(de: string, ate: string) {
  const r: string[] = [];
  for (let m = de; m <= ate && r.length < 60; m = somarMeses(m, 1)) r.push(m);
  return r;
}

function frequencia(i: ItemOrcamento, total: number) {
  if (total === 1) return null;
  if (i.frequencia === "todos") return "todo mês";
  if (i.meses === 1) return `só em ${formatMesCurto(i.quando[0])}`;
  return i.meses <= 3 ? `em ${i.quando.map(formatMesCurto).join(", ")}` : `em ${i.meses} meses`;
}

function Indicador({ rotulo, valor, detalhe, tom }: { rotulo: string; valor: React.ReactNode; detalhe?: React.ReactNode; tom?: "negativo" | "positivo" }) {
  return (
    <Cartao className="p-4">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{rotulo}</p>
      <div className={cn("num mt-1 font-[family-name:var(--font-display)] text-lg font-bold sm:text-2xl", tom === "negativo" && "text-negative", tom === "positivo" && "text-positive")}>{valor}</div>
      {detalhe && <div className="mt-1 text-xs text-muted">{detalhe}</div>}
    </Cartao>
  );
}

export default async function PaginaOrcamento({ searchParams }: PageProps<"/lancamentos/orcamento">) {
  const { familia } = await obterFamiliaAtiva();
  const sp = await searchParams;
  const h = await horizonteDaFamilia(familia.id);
  const atual = mesAtual();
  const inicioH = h?.inicio ?? atual;
  const fimH = somarMeses(inicioH, (h?.meses ?? 12) - 1);
  const de12 = atual > inicioH ? atual : inicioH;

  const p = typeof sp.periodo === "string" ? sp.periodo : "12m";
  let de: string, ate: string, modo: "12m" | "horizonte" | "ano" | "mes";
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(p)) [de, ate, modo] = [p, p, "mes"];
  else if (/^\d{4}$/.test(p)) [de, ate, modo] = [`${p}-01`, `${p}-12`, "ano"];
  else if (p === "horizonte") [de, ate, modo] = [inicioH, fimH, "horizonte"];
  else [de, ate, modo] = [de12, somarMeses(de12, 11), "12m"];
  const meses = mesesEntre(de, ate);

  const d = await carregarOrcamento(familia.id, de, ate);
  const r = resumirOrcamento({ meses, lancamentos: d.lancamentos, categorias: d.categorias, metas: d.metas });
  const umMes = meses.length === 1;
  const url = (periodo: string) => `/lancamentos/orcamento?periodo=${periodo}`;
  const anos = [...new Set([inicioH.slice(0, 4), fimH.slice(0, 4)])];
  const periodos = [
    { id: "12m", rotulo: "Próximos 12 meses", ativo: modo === "12m" },
    { id: "horizonte", rotulo: `Horizonte do plano (${formatMesCurto(inicioH)} a ${formatMesCurto(fimH)})`, ativo: modo === "horizonte" },
    ...anos.map((a) => ({ id: a, rotulo: `Ano ${a}`, ativo: modo === "ano" && p === a })),
    { id: modo === "mes" ? de : de12, rotulo: "Um mês", ativo: modo === "mes" },
  ];
  const maxCategoria = Math.max(...r.porCategoria.map((c) => c.valor), 1);
  const excessoClasses = r.porClasse.reduce((s, c) => s + c.excessoMensal, 0);
  const vazio = r.receitas === 0 && r.despesas === 0;
  const media = (v: number) => (umMes ? "" : ` · ${formatBRL(v)}/mês`);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Resumo do orçamento</h2>
          <p className="text-sm text-muted">
            O que está previsto entrar e sair {umMes ? `em ${formatMesLongo(de)}` : `de ${formatMesCurto(de)} a ${formatMesCurto(ate)}`}. Pagamento de fatura fica de fora; aplicações aparecem à parte.
          </p>
        </div>
        {modo === "mes" && (
          <nav aria-label="Mês" className="flex items-center gap-1">
            {familia.consultor && (
              <Link href={`/lancamentos/previsto?mes=${de}`} className="mr-2 text-sm font-medium text-brand hover:underline">
                Editar o previsto deste mês
              </Link>
            )}
            <Link href={url(somarMeses(de, -1))} className="rounded-lg p-2 hover:bg-surface-2" aria-label="Mês anterior">
              <ChevronLeft className="size-4" aria-hidden />
            </Link>
            <span className="min-w-36 text-center text-sm font-semibold">{inicialMaiuscula(formatMesLongo(de))}</span>
            <Link href={url(somarMeses(de, 1))} className="rounded-lg p-2 hover:bg-surface-2" aria-label="Próximo mês">
              <ChevronRight className="size-4" aria-hidden />
            </Link>
          </nav>
        )}
      </div>

      <nav aria-label="Período" className="flex flex-wrap gap-1.5">
        {periodos.map((f) => (
          <Link
            key={f.rotulo}
            href={url(f.id)}
            aria-current={f.ativo ? "page" : undefined}
            className={cn("rounded-full px-3 py-1 text-sm", f.ativo ? "bg-brand font-semibold text-brand-contrast" : "border border-border hover:bg-surface-2")}
          >
            {f.rotulo}
          </Link>
        ))}
      </nav>

      {vazio ? (
        <Cartao className="p-6 text-center text-sm text-muted">Nenhum lançamento previsto neste período.</Cartao>
      ) : (
        <>
          <section aria-label="Resumo do período" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador rotulo="Receitas previstas" valor={formatBRL(r.receitas)} detalhe={umMes ? undefined : `${formatBRL(r.media.receitas)} por mês, em média`} />
            <Indicador
              rotulo="Despesas previstas"
              valor={formatBRL(r.despesas)}
              detalhe={`${umMes ? "" : `${formatBRL(r.media.despesas)} por mês · `}${pct(r.receitas > 0 ? r.despesas / r.receitas : null)} da receita`}
            />
            <Indicador
              rotulo={r.saldo < 0 ? "Déficit do período" : "Sobra do período"}
              valor={formatBRL(r.saldo)}
              tom={r.saldo < 0 ? "negativo" : "positivo"}
              detalhe={umMes ? undefined : `${r.mesesNegativos} de ${r.meses} meses no vermelho`}
            />
            {r.saldo < 0 ? (
              <Indicador rotulo="Para equilibrar" valor={`${formatBRL(r.corteMensal)}${umMes ? "" : "/mês"}`} detalhe={`Corte médio necessário · ${pct(r.corteMensal / Math.max(r.media.despesas, 1))} das despesas`} />
            ) : (
              <Indicador
                rotulo="Aplicações previstas"
                valor={formatBRL(-r.investimentos)}
                detalhe={`Saldo depois das aplicações: ${formatBRL(r.saldoAposInvestimentos)}`}
              />
            )}
          </section>

          {r.saldo < 0 && (
            <Aviso tom="negativo">
              O orçamento fecha {umMes ? "o mês" : "o período"} com déficit de <strong>{formatBRL(-r.saldo)}</strong>
              {umMes ? "" : ` (${formatBRL(-r.media.saldo)} por mês, em média)`}.
              {excessoClasses > 0 &&
                ` Só as classes acima da meta passam dela em ${formatBRL(excessoClasses)}${umMes ? "" : " por mês"}: ${r.porClasse
                  .filter((c) => c.excesso > 0)
                  .map((c) => `${c.classe} (${formatBRL(c.excessoMensal)})`)
                  .join(", ")}.`}
              {r.investimentos < 0 && ` Além disso, há ${formatBRL(-r.investimentos)} de aplicações previstas.`}
            </Aviso>
          )}

          {!umMes && (
            <Cartao className="p-4">
              <h3 className="mb-3 text-sm font-semibold">Mês a mês</h3>
              <GraficoOrcamento pontos={r.porMes.map((m) => ({ mes: m.mes, receitas: m.receitas, saldo: m.saldo, ...m.classes }))} />
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-brand">Ver a tabela mês a mês</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="num w-full min-w-[640px] text-sm">
                    <thead className="text-xs text-muted">
                      <tr className="border-b border-border">
                        <th scope="col" className="py-2 pr-3 text-left font-medium">Mês</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Receitas</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Despesas</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Saldo</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">Aplicações</th>
                        <th scope="col" className="py-2 pl-3 text-right font-medium">Acumulado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {r.porMes.map((m) => (
                        <tr key={m.mes}>
                          <th scope="row" className="py-1.5 pr-3 text-left font-medium">
                            <Link href={url(m.mes)} className="hover:underline">
                              {formatMesCurto(m.mes)}
                            </Link>
                          </th>
                          <td className="px-3 py-1.5 text-right">{formatBRL(m.receitas)}</td>
                          <td className="px-3 py-1.5 text-right">{formatBRL(m.despesas)}</td>
                          <td className={cn("px-3 py-1.5 text-right font-semibold", m.saldo < 0 && "text-negative")}>{formatBRL(m.saldo)}</td>
                          <td className="px-3 py-1.5 text-right">{m.investimentos ? formatBRL(-m.investimentos) : "—"}</td>
                          <td className={cn("py-1.5 pl-3 text-right", m.acumulado < 0 && "text-negative")}>{formatBRL(m.acumulado)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </Cartao>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Cartao className="p-4">
              <h3 className="mb-1 text-sm font-semibold">Por classe contra a meta</h3>
              <p className="mb-3 text-xs text-muted">Meta: percentual da receita prevista do período ({formatBRL(r.receitas)}).</p>
              <ul className="flex flex-col gap-3">
                {r.porClasse
                  .filter((c) => c.valor !== 0 || c.meta !== null)
                  .map((c) => {
                    const s = STATUS[c.status];
                    const uso = c.metaValor ? c.valor / c.metaValor : null;
                    return (
                      <li key={c.classe}>
                        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                          <span className="flex items-center gap-2 font-medium">
                            <span className="size-2.5 rounded-sm" style={{ background: CORES_CLASSE[c.classe] }} aria-hidden />
                            {c.classe}
                            {s && <Selo tom={s.tom}>{s.rotulo}</Selo>}
                          </span>
                          <span className="num text-muted">
                            <strong className="text-text">{formatBRL(c.valor)}</strong>
                            {c.percentual !== null && ` · ${c.percentual.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% da receita`}
                            {c.meta !== null && ` (meta ${c.meta}%)`}
                          </span>
                        </div>
                        {uso !== null && (
                          <div className="h-2 rounded-full bg-surface-2" aria-hidden>
                            <div className={cn("h-2 rounded-full", uso > 1 ? "bg-negative" : "bg-serie-1")} style={{ width: `${Math.min(uso, 1) * 100}%` }} />
                          </div>
                        )}
                        {c.excesso > 0 && (
                          <p className="mt-1 text-xs text-negative">
                            {formatBRL(c.excesso)} acima da meta{umMes ? "" : ` (${formatBRL(c.excessoMensal)} por mês)`}
                          </p>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </Cartao>

            <Cartao className="p-4">
              <h3 className="mb-1 text-sm font-semibold">De onde vem a receita</h3>
              <p className="mb-3 text-xs text-muted">
                {formatBRL(r.receitas)}
                {media(r.media.receitas)}
              </p>
              {r.receitasPorItem.length === 0 ? (
                <p className="text-sm text-muted">Nenhuma receita prevista.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border text-sm">
                  {r.receitasPorItem.map((i) => (
                    <li key={i.descricao + i.categoria} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        <span className="font-medium">{i.descricao}</span>
                        {frequencia(i, r.meses) && <span className="block text-xs text-muted">{frequencia(i, r.meses)}</span>}
                      </span>
                      <span className="num shrink-0 text-right">
                        <strong>{formatBRL(i.total)}</strong>
                        <span className="block text-xs text-muted">{pct(i.participacao)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </div>

          <Cartao className="p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold">Despesas por categoria</h3>
              <p className="text-xs text-muted">Clique numa categoria para ver os itens.</p>
            </div>
            <ul className="flex flex-col gap-2">
              {r.porCategoria.map((c) => (
                <li key={c.id}>
                  <details className="group rounded-lg px-2 py-1.5 open:bg-surface-2/60">
                    <summary className="cursor-pointer list-none">
                      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                        <span className="flex items-center gap-2 font-medium">
                          <ChevronRight className="size-3.5 text-muted transition-transform group-open:rotate-90" aria-hidden />
                          {c.nome}
                          <span className="text-xs font-normal text-muted">{c.classe}</span>
                        </span>
                        <span className="num text-muted">
                          <strong className="text-text">{formatBRL(c.valor)}</strong>
                          {media(c.mediaMensal)} · {pct(c.pctDespesas)} das despesas
                          {c.pctReceita !== null && ` · ${pct(c.pctReceita)} da receita`}
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-surface-2" aria-hidden>
                        <div className="h-2.5 rounded-full" style={{ width: `${(Math.max(c.valor, 0) / maxCategoria) * 100}%`, background: CORES_CLASSE[c.classe as keyof typeof CORES_CLASSE] }} />
                      </div>
                    </summary>
                    <table className="num mt-2 w-full text-sm">
                      <thead className="text-xs text-muted">
                        <tr>
                          <th scope="col" className="py-1 text-left font-medium">Item</th>
                          {!umMes && <th scope="col" className="px-2 py-1 text-right font-medium">Por mês</th>}
                          <th scope="col" className="py-1 pl-2 text-right font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {c.itens.map((i) => (
                          <tr key={i.descricao}>
                            <th scope="row" className="py-1 text-left font-normal">
                              {i.descricao}
                              {frequencia(i, r.meses) && <span className="ml-2 text-xs text-muted">{frequencia(i, r.meses)}</span>}
                            </th>
                            {!umMes && <td className="px-2 py-1 text-right">{formatBRL(i.porMes)}</td>}
                            <td className="py-1 pl-2 text-right font-semibold">{formatBRL(i.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </details>
                </li>
              ))}
            </ul>
          </Cartao>

          <div className="grid gap-3 lg:grid-cols-2">
            <ListaItens titulo="Maiores itens do orçamento" subtitulo="Onde está o peso: o que mais custa no período." itens={r.maioresItens} meses={r.meses} />
            {!umMes && (
              <ListaItens
                titulo="Gastos que não se repetem todo mês"
                subtitulo="Sazonais e pontuais (IPVA, IPTU, matrícula, viagens). São os que mais desequilibram um mês."
                itens={r.sazonais}
                meses={r.meses}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ListaItens({ titulo, subtitulo, itens, meses }: { titulo: string; subtitulo: string; itens: ItemOrcamento[]; meses: number }) {
  return (
    <Cartao className="p-4">
      <h3 className="mb-1 text-sm font-semibold">{titulo}</h3>
      <p className="mb-3 text-xs text-muted">{subtitulo}</p>
      {itens.length === 0 ? (
        <p className="text-sm text-muted">Nada neste período.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border text-sm">
          {itens.map((i) => (
            <li key={i.descricao + i.categoria} className="flex items-baseline justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <span className="font-medium">{i.descricao}</span>
                <span className="block text-xs text-muted">
                  {i.categoria}
                  {frequencia(i, meses) && ` · ${frequencia(i, meses)}`}
                </span>
              </span>
              <span className="num shrink-0 text-right">
                <strong>{formatBRL(i.total)}</strong>
                <span className="block text-xs text-muted">{pct(i.participacao)} das despesas</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Cartao>
  );
}
