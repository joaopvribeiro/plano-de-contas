"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { Aviso, Botao, Cartao, Selo, cn } from "@/components/ui";
import {
  CLASSES,
  CLASSES_DESPESA,
  type Classe,
  type Natureza,
} from "@/lib/dominio";
import { formatBRL, formatMesCurto, formatMesLongo } from "@/lib/format";
import { lerValorBRL } from "@/lib/lancamentos/regras-de-negocio";
import { totaisPrevisto } from "@/lib/lancamentos/previsto-edicao";
import {
  salvarPrevistoDoMes,
  type ResultadoPrevisto,
} from "@/app/actions/previsto";

export type LinhaEditor = {
  id: string;
  natureza: Natureza;
  descricao: string;
  valor: number;
  conta_id: string | null;
  categoria_id: string | null;
  classe: Classe | null;
  obs: string | null;
  parcela: string | null;
  realizado: boolean;
  /** Quantas cópias desta linha existem nos meses seguintes. */
  copias: number;
};

type Secao =
  | "Receita"
  | (typeof CLASSES_DESPESA)[number]
  | "aplicacoes"
  | "transferencias";
const SECOES: { id: Secao; titulo: string }[] = [
  { id: "Receita", titulo: "Receitas" },
  ...CLASSES_DESPESA.map((c) => ({ id: c as Secao, titulo: c })),
  { id: "aplicacoes", titulo: "Aplicações e resgates" },
  { id: "transferencias", titulo: "Transferências e pagamentos de fatura" },
];

type Linha = {
  chave: string;
  secao: Secao;
  original: LinhaEditor | null;
  natureza: Natureza;
  descricao: string;
  valorTexto: string;
  conta_id: string | null;
  categoria_id: string | null;
  classe: Classe | null;
  obs: string | null;
  excluida: boolean;
  propagar: boolean;
};

const brl = (v: number) =>
  v.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const secaoDe = (l: { natureza: Natureza; classe: Classe | null }): Secao =>
  l.natureza === "fluxo"
    ? (l.classe ?? "Despesa básica")
    : l.natureza === "transferencia"
      ? "transferencias"
      : "aplicacoes";

function inicial(linhas: LinhaEditor[]): Linha[] {
  return linhas.map((l) => ({
    chave: l.id,
    secao: secaoDe(l),
    original: l,
    natureza: l.natureza,
    descricao: l.descricao,
    valorTexto: brl(l.valor),
    conta_id: l.conta_id,
    categoria_id: l.categoria_id,
    classe: l.classe,
    obs: l.obs,
    excluida: false,
    propagar: l.copias > 0,
  }));
}

function alterada(l: Linha) {
  const o = l.original;
  if (!o) return false;
  return (
    l.descricao.trim() !== o.descricao ||
    lerValorBRL(l.valorTexto) !== o.valor ||
    l.conta_id !== o.conta_id ||
    l.categoria_id !== o.categoria_id ||
    l.classe !== o.classe ||
    l.natureza !== o.natureza
  );
}

const estiloCampo =
  "h-8 w-full rounded-md border border-border bg-surface px-2 text-sm focus:border-brand";

export function EditorPrevisto({
  mes,
  meses,
  restantes,
  linhas,
  contas,
  categorias,
}: {
  mes: string;
  meses: string[];
  restantes: number;
  linhas: LinhaEditor[];
  contas: { id: string; nome: string }[];
  categorias: { id: string; nome: string; classe: Classe }[];
}) {
  const router = useRouter();
  const [estado, setEstado] = useState<Linha[]>(() => inicial(linhas));
  const [res, setRes] = useState<ResultadoPrevisto | null>(null);
  const [pendente, iniciar] = useTransition();
  const [seq, setSeq] = useState(0);

  // Depois de salvar, a página recarrega com as linhas novas: o editor recomeça delas.
  const [anteriores, setAnteriores] = useState(linhas);
  if (anteriores !== linhas) {
    setAnteriores(linhas);
    setEstado(inicial(linhas));
  }

  const mudancas = estado.filter(
    (l) => l.excluida || !l.original || alterada(l),
  );
  const invalidas = estado.filter(
    (l) =>
      !l.excluida &&
      (!l.descricao.trim() ||
        !(lerValorBRL(l.valorTexto)! > 0) ||
        (l.natureza === "fluxo" && !l.categoria_id)),
  );
  const sujo = mudancas.length > 0;

  const totais = useMemo(
    () =>
      totaisPrevisto(
        estado
          .filter((l) => !l.excluida)
          .map((l) => ({
            natureza: l.natureza,
            classe: l.classe,
            valor: lerValorBRL(l.valorTexto) ?? 0,
          })),
      ),
    [estado],
  );
  const antes = useMemo(() => totaisPrevisto(linhas), [linhas]);

  function mudar(chave: string, m: Partial<Linha>) {
    setEstado((e) => e.map((l) => (l.chave === chave ? { ...l, ...m } : l)));
  }

  function adicionar(secao: Secao) {
    const natureza: Natureza =
      secao === "aplicacoes"
        ? "aporte"
        : secao === "transferencias"
          ? "transferencia"
          : "fluxo";
    const classe = natureza === "fluxo" ? (secao as Classe) : null;
    setSeq((n) => n + 1);
    setEstado((e) => [
      ...e,
      {
        chave: `nova-${seq}`,
        secao,
        original: null,
        natureza,
        descricao: "",
        valorTexto: "",
        conta_id: null,
        categoria_id: null,
        classe,
        obs: null,
        excluida: false,
        propagar: restantes > 0,
      },
    ]);
  }

  function salvar() {
    const valor = (l: Linha) => lerValorBRL(l.valorTexto) ?? 0;
    const campos = (l: Linha) => ({
      descricao: l.descricao.trim(),
      valor: valor(l),
      natureza: l.natureza,
      classe: l.natureza === "fluxo" ? l.classe : null,
      categoria_id: l.natureza === "fluxo" ? l.categoria_id : null,
      conta_id: l.conta_id,
      obs: l.obs,
    });
    iniciar(async () => {
      setRes(null);
      const r = await salvarPrevistoDoMes({
        mes,
        alteracoes: estado
          .filter((l) => l.original && !l.excluida && alterada(l))
          .map((l) => ({
            id: l.original!.id,
            ...campos(l),
            propagar: l.propagar && l.original!.copias > 0,
          })),
        novas: estado
          .filter((l) => !l.original && !l.excluida)
          .map((l) => ({ ...campos(l), propagar: l.propagar })),
        excluir: estado
          .filter((l) => l.original && l.excluida)
          .map((l) => ({
            id: l.original!.id,
            propagar: l.propagar && l.original!.copias > 0,
          })),
      });
      setRes(r);
      router.refresh();
    });
  }

  const categoriasPorClasse = CLASSES.map((c) => ({
    classe: c,
    itens: categorias.filter((k) => k.classe === c),
  })).filter((g) => g.itens.length);
  const nomeMes = formatMesLongo(mes);

  return (
    <div className="flex flex-col gap-4 pb-20">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="mes-previsto" className="text-sm font-medium">
          Mês
        </label>
        <select
          id="mes-previsto"
          value={mes}
          disabled={sujo}
          onChange={(e) =>
            router.push(`/lancamentos/previsto?mes=${e.target.value}`)
          }
          className="h-9 rounded-lg border border-border bg-surface px-2.5 text-sm font-semibold disabled:opacity-60"
        >
          {meses.map((m) => (
            <option key={m} value={m}>
              {formatMesCurto(m)}
            </option>
          ))}
        </select>
        {sujo && (
          <span className="text-xs text-muted">
            Salve ou descarte as alterações para trocar de mês.
          </span>
        )}
        <Link
          href={`/lancamentos/orcamento?periodo=${mes}`}
          className="ml-auto text-sm font-medium text-brand hover:underline"
        >
          Ver o resumo deste mês
        </Link>
      </div>

      <section
        aria-label="Totais previstos do mês"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        {(
          [
            ["Receitas", "receitas"],
            ["Despesas", "despesas"],
            ["Saldo", "saldo"],
            ["Aplicações (líquido)", "investimentos"],
          ] as const
        ).map(([rotulo, k]) => (
          <Cartao key={k} className="p-4">
            <p className="text-xs font-medium tracking-wide text-muted uppercase">
              {rotulo}
            </p>
            <p
              className={cn(
                "num mt-1 text-xl font-bold",
                k === "saldo" &&
                  (totais.saldo < 0 ? "text-negative" : "text-positive"),
              )}
            >
              {formatBRL(totais[k])}
            </p>
            {totais[k] !== antes[k] && (
              <p className="num mt-0.5 text-xs text-muted">
                Antes: {formatBRL(antes[k])}
              </p>
            )}
          </Cartao>
        ))}
      </section>

      {res?.erro && <Aviso tom="negativo">{res.erro}</Aviso>}
      {res && !res.erro && (
        <Aviso tom="positivo">
          Salvo em {nomeMes}: {res.alteradas} alterada(s), {res.criadas}{" "}
          nova(s), {res.excluidas} excluída(s)
          {res.seguintes
            ? `; ${res.seguintes} lançamento(s) dos meses seguintes atualizados`
            : ""}
          .
        </Aviso>
      )}

      {SECOES.map((s) => {
        const doGrupo = estado.filter((l) => l.secao === s.id);
        if (
          !doGrupo.length &&
          (s.id === "transferencias" ||
            s.id === "aplicacoes" ||
            s.id === "Doações" ||
            s.id === "Sonhos")
        ) {
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => adicionar(s.id)}
              className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-muted hover:text-brand"
            >
              <Plus className="size-4" aria-hidden /> Adicionar em {s.titulo}
            </button>
          );
        }
        const total = doGrupo
          .filter((l) => !l.excluida)
          .reduce((t, l) => t + (lerValorBRL(l.valorTexto) ?? 0), 0);
        return (
          <Cartao
            key={s.id}
            className="overflow-x-auto p-0"
            role="region"
            aria-label={s.titulo}
          >
            <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-2.5">
              <h3 className="text-sm font-semibold">{s.titulo}</h3>
              <span className="num text-sm font-semibold">
                {formatBRL(total)}
              </span>
            </div>
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th scope="col" className="px-3 py-1.5 text-left font-medium">
                    Descrição
                  </th>
                  {s.id === "aplicacoes" && (
                    <th
                      scope="col"
                      className="px-2 py-1.5 text-left font-medium"
                    >
                      Tipo
                    </th>
                  )}
                  {s.id !== "aplicacoes" && s.id !== "transferencias" && (
                    <>
                      <th
                        scope="col"
                        className="w-48 px-2 py-1.5 text-left font-medium"
                      >
                        Categoria
                      </th>
                      <th
                        scope="col"
                        className="w-40 px-2 py-1.5 text-left font-medium"
                      >
                        Classe
                      </th>
                    </>
                  )}
                  <th
                    scope="col"
                    className="w-44 px-2 py-1.5 text-left font-medium"
                  >
                    Conta
                  </th>
                  <th
                    scope="col"
                    className="w-32 px-2 py-1.5 text-right font-medium"
                  >
                    Valor
                  </th>
                  <th scope="col" className="w-10 px-2 py-1.5">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {doGrupo.map((l) => {
                  const nova = !l.original;
                  const mudou = nova || l.excluida || alterada(l);
                  const valorOk = lerValorBRL(l.valorTexto)! > 0;
                  const copias = l.original?.copias ?? 0;
                  const rotuloLinha = l.descricao || "linha nova";
                  return (
                    <FragmentoLinha key={l.chave}>
                      <tr
                        className={cn(
                          "border-t border-border",
                          mudou && !l.excluida && "bg-brand/5",
                          l.excluida && "bg-negative/5 text-muted line-through",
                        )}
                      >
                        <td className="px-3 py-1.5">
                          <div className="flex items-center gap-2">
                            <input
                              aria-label="Descrição"
                              value={l.descricao}
                              disabled={l.excluida}
                              onChange={(e) =>
                                mudar(l.chave, { descricao: e.target.value })
                              }
                              className={cn(
                                estiloCampo,
                                !l.descricao.trim() &&
                                  !l.excluida &&
                                  "border-negative",
                              )}
                              placeholder="Descrição"
                            />
                            {l.original?.parcela && (
                              <Selo tom="info">{l.original.parcela}</Selo>
                            )}
                            {nova && <Selo tom="positivo">nova</Selo>}
                          </div>
                        </td>
                        {s.id === "aplicacoes" && (
                          <td className="px-2 py-1.5">
                            <select
                              aria-label="Tipo"
                              value={l.natureza}
                              disabled={l.excluida}
                              onChange={(e) =>
                                mudar(l.chave, {
                                  natureza: e.target.value as Natureza,
                                })
                              }
                              className={estiloCampo}
                            >
                              <option value="aporte">Aplicação</option>
                              <option value="resgate">Resgate</option>
                            </select>
                          </td>
                        )}
                        {s.id !== "aplicacoes" && s.id !== "transferencias" && (
                          <>
                            <td className="px-2 py-1.5">
                              <select
                                aria-label="Categoria"
                                value={l.categoria_id ?? ""}
                                disabled={l.excluida}
                                onChange={(e) => {
                                  const cat = categorias.find(
                                    (c) => c.id === e.target.value,
                                  );
                                  mudar(l.chave, {
                                    categoria_id: e.target.value || null,
                                    ...(cat ? { classe: cat.classe } : {}),
                                  });
                                }}
                                className={cn(
                                  estiloCampo,
                                  !l.categoria_id &&
                                    !l.excluida &&
                                    "border-negative",
                                )}
                              >
                                <option value="">Escolha…</option>
                                {categoriasPorClasse.map((g) => (
                                  <optgroup key={g.classe} label={g.classe}>
                                    {g.itens.map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {c.nome}
                                      </option>
                                    ))}
                                  </optgroup>
                                ))}
                              </select>
                            </td>
                            <td className="px-2 py-1.5">
                              <select
                                aria-label="Classe"
                                value={l.classe ?? ""}
                                disabled={l.excluida}
                                onChange={(e) =>
                                  mudar(l.chave, {
                                    classe: e.target.value as Classe,
                                  })
                                }
                                className={estiloCampo}
                              >
                                {CLASSES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </td>
                          </>
                        )}
                        <td className="px-2 py-1.5">
                          <select
                            aria-label="Conta"
                            value={l.conta_id ?? ""}
                            disabled={l.excluida}
                            onChange={(e) =>
                              mudar(l.chave, {
                                conta_id: e.target.value || null,
                              })
                            }
                            className={estiloCampo}
                          >
                            <option value="">Sem conta</option>
                            {contas.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            aria-label="Valor"
                            inputMode="decimal"
                            value={l.valorTexto}
                            disabled={l.excluida}
                            onChange={(e) =>
                              mudar(l.chave, { valorTexto: e.target.value })
                            }
                            onBlur={() =>
                              valorOk &&
                              mudar(l.chave, {
                                valorTexto: brl(lerValorBRL(l.valorTexto)!),
                              })
                            }
                            className={cn(
                              estiloCampo,
                              "num text-right",
                              !valorOk && !l.excluida && "border-negative",
                            )}
                            placeholder="0,00"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          {l.excluida ? (
                            <button
                              type="button"
                              onClick={() =>
                                mudar(l.chave, {
                                  excluida: false,
                                  propagar: copias > 0,
                                })
                              }
                              className="rounded p-1 text-muted no-underline hover:text-text"
                              aria-label={`Desfazer exclusão de ${rotuloLinha}`}
                            >
                              <RotateCcw className="size-4" aria-hidden />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                nova
                                  ? setEstado((e) =>
                                      e.filter((x) => x.chave !== l.chave),
                                    )
                                  : mudar(l.chave, {
                                      excluida: true,
                                      propagar: copias > 0,
                                    })
                              }
                              className="rounded p-1 text-muted hover:text-negative"
                              aria-label={`Excluir ${rotuloLinha}`}
                            >
                              <Trash2 className="size-4" aria-hidden />
                            </button>
                          )}
                        </td>
                      </tr>
                      {mudou && restantes > 0 && (nova || copias > 0) && (
                        <tr
                          className={cn(
                            l.excluida ? "bg-negative/5" : "bg-brand/5",
                          )}
                        >
                          <td colSpan={6} className="px-3 pb-2">
                            <label className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={l.propagar}
                                onChange={(e) =>
                                  mudar(l.chave, { propagar: e.target.checked })
                                }
                              />
                              {l.excluida
                                ? `Excluir também dos meses seguintes (${copias} ${copias === 1 ? "lançamento" : "lançamentos"})`
                                : nova
                                  ? `Repetir nos ${restantes} meses seguintes do plano`
                                  : `Levar a mudança para os meses seguintes (${copias} ${copias === 1 ? "lançamento" : "lançamentos"})`}
                            </label>
                          </td>
                        </tr>
                      )}
                      {mudou &&
                        !l.excluida &&
                        !nova &&
                        copias === 0 &&
                        restantes > 0 && (
                          <tr className="bg-brand/5">
                            <td
                              colSpan={6}
                              className="px-3 pb-2 text-xs text-muted"
                            >
                              Esta linha não se repete nos meses seguintes: a
                              mudança vale só para {nomeMes}.
                            </td>
                          </tr>
                        )}
                    </FragmentoLinha>
                  );
                })}
              </tbody>
            </table>
            <div className="border-t border-border px-3 py-2">
              <button
                type="button"
                onClick={() => adicionar(s.id)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
              >
                <Plus className="size-4" aria-hidden /> Adicionar em {s.titulo}
              </button>
            </div>
          </Cartao>
        );
      })}

      {sujo && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 px-4 py-3 shadow-lg backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
            <p className="text-sm">
              <strong>{mudancas.length}</strong>{" "}
              {mudancas.length === 1 ? "alteração" : "alterações"} em {nomeMes}
              {invalidas.length > 0 && (
                <span className="text-negative">
                  {" "}
                  · complete as linhas destacadas
                </span>
              )}
            </p>
            <div className="flex gap-2">
              <Botao
                variante="fantasma"
                disabled={pendente}
                onClick={() => {
                  setEstado(inicial(linhas));
                  setRes(null);
                }}
              >
                Descartar
              </Botao>
              <Botao
                disabled={pendente || invalidas.length > 0}
                onClick={salvar}
              >
                {pendente ? "Salvando…" : "Salvar alterações"}
              </Botao>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentoLinha({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
