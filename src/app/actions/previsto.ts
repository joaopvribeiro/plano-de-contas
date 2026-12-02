"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { criarClienteServidor } from "@/lib/supabase/server";
import { obterFamiliaAtiva } from "@/lib/sessao";
import { CLASSES, NATUREZAS } from "@/lib/dominio";
import {
  normalizarCampos,
  normalizarDescricao,
} from "@/lib/lancamentos/regras-de-negocio";
import {
  chaveItem,
  copiasSeguintes,
  type LinhaPrevista,
} from "@/lib/lancamentos/previsto-edicao";
import { somarMeses } from "@/lib/format";

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const campos = {
  descricao: z
    .string()
    .trim()
    .min(1, "Toda linha precisa de descrição.")
    .max(200),
  valor: z
    .number()
    .finite()
    .positive("O valor precisa ser maior que zero.")
    .max(1e10),
  natureza: z.enum(NATUREZAS),
  classe: z.enum(CLASSES).nullable(),
  categoria_id: z.uuid().nullable(),
  conta_id: z.uuid().nullable(),
  obs: z.string().trim().max(500).nullable(),
  propagar: z.boolean(),
};
const esquema = z.object({
  mes,
  alteracoes: z.array(z.object({ id: z.uuid(), ...campos })).max(500),
  novas: z.array(z.object(campos)).max(200),
  excluir: z.array(z.object({ id: z.uuid(), propagar: z.boolean() })).max(500),
});

export type EntradaPrevisto = z.input<typeof esquema>;
export type ResultadoPrevisto = {
  erro?: string;
  alteradas?: number;
  criadas?: number;
  excluidas?: number;
  seguintes?: number;
};

/**
 * Grava a edição do previsto de um mês. Com "propagar", a mudança vai também para as
 * cópias da linha nos meses seguintes (só os campos que mudaram) e a linha nova é
 * repetida até o fim do horizonte. Só o consultor edita o previsto (RLS também barra).
 */
export async function salvarPrevistoDoMes(
  entrada: EntradaPrevisto,
): Promise<ResultadoPrevisto> {
  const { familia, ctx } = await obterFamiliaAtiva();
  if (!familia.consultor)
    return { erro: "Só o consultor edita o orçamento previsto." };
  const p = esquema.safeParse(entrada);
  if (!p.success)
    return {
      erro:
        p.error.issues[0].message.length < 80
          ? p.error.issues[0].message
          : "Dados inválidos. Recarregue a página.",
    };
  const d = p.data;
  for (const l of [...d.alteracoes, ...d.novas])
    if (l.natureza === "fluxo" && (!l.categoria_id || !l.classe))
      return { erro: `"${l.descricao}": escolha a categoria.` };
  if (!d.alteracoes.length && !d.novas.length && !d.excluir.length)
    return { erro: "Nada para salvar." };

  const supabase = await criarClienteServidor();
  const { data: fam } = await supabase
    .from("familias")
    .select("inicio_planejamento, meses_horizonte")
    .eq("id", familia.id)
    .single();
  if (!fam) return { erro: "Família não encontrada." };
  const fim = somarMeses(fam.inicio_planejamento, fam.meses_horizonte - 1);

  const ids = [...d.alteracoes.map((a) => a.id), ...d.excluir.map((e) => e.id)];
  const [{ data: originais }, { data: futuros }] = await Promise.all([
    ids.length
      ? supabase
          .from("lancamentos")
          .select(
            "id, mes_competencia, descricao, valor, natureza, classe, categoria_id, conta_id, obs, grupo_parcela, realizado_id",
          )
          .eq("familia_id", familia.id)
          .eq("tipo", "Previsto")
          .eq("mes_competencia", d.mes)
          .in("id", ids)
      : Promise.resolve({ data: [] }),
    supabase
      .from("lancamentos")
      .select(
        "id, mes_competencia, descricao, conta_id, grupo_parcela, realizado_id",
      )
      .eq("familia_id", familia.id)
      .eq("tipo", "Previsto")
      .gt("mes_competencia", d.mes)
      .lte("mes_competencia", fim)
      .limit(20000),
  ]);
  const porId = new Map((originais ?? []).map((o) => [o.id, o]));
  if (porId.size !== new Set(ids).size)
    return {
      erro: "Algumas linhas mudaram desde que a página abriu. Recarregue e tente de novo.",
    };
  const seguintes = (futuros ?? []) as LinhaPrevista[];

  let alteradas = 0;
  let criadas = 0;
  let excluidas = 0;
  let nosSeguintes = 0;
  const falha = (o: string) => ({
    erro: `Não foi possível ${o}. O que já foi salvo fica; recarregue e confira.`,
    alteradas,
    criadas,
    excluidas,
    seguintes: nosSeguintes,
  });

  for (const a of d.alteracoes) {
    const o = porId.get(a.id)!;
    const novo = normalizarCampos({ ...a, subtipo_receita: null });
    const { propagar, id, ...resto } = novo;
    void id;
    // Receita continua com o subtipo que tinha (o editor não mexe nele).
    const { subtipo_receita, ...semSubtipo } = resto;
    const valores =
      resto.classe === "Receita"
        ? semSubtipo
        : { ...semSubtipo, subtipo_receita };
    const { error } = await supabase
      .from("lancamentos")
      .update(valores)
      .eq("familia_id", familia.id)
      .eq("id", a.id);
    if (error) return falha(`salvar "${a.descricao}"`);
    alteradas++;
    if (!propagar) continue;

    // Nos meses seguintes, só o que mudou (o resto de cada cópia fica como está).
    const mudou: Record<string, unknown> = {};
    if (
      normalizarDescricao(valores.descricao) !==
        normalizarDescricao(o.descricao) &&
      !o.grupo_parcela
    )
      mudou.descricao = valores.descricao;
    if (Number(o.valor) !== valores.valor) mudou.valor = valores.valor;
    if (o.natureza !== valores.natureza) mudou.natureza = valores.natureza;
    if (o.classe !== valores.classe) mudou.classe = valores.classe;
    if (o.categoria_id !== valores.categoria_id)
      mudou.categoria_id = valores.categoria_id;
    if (o.conta_id !== valores.conta_id) mudou.conta_id = valores.conta_id;
    if (!Object.keys(mudou).length) continue;
    if ("natureza" in mudou && valores.natureza !== "fluxo")
      Object.assign(mudou, {
        classe: null,
        categoria_id: null,
        subtipo_receita: null,
      });
    const alvo = copiasSeguintes(o, d.mes, fim, seguintes);
    for (let i = 0; i < alvo.length; i += 200) {
      const { data, error: e2 } = await supabase
        .from("lancamentos")
        .update(mudou)
        .eq("familia_id", familia.id)
        .in("id", alvo.slice(i, i + 200))
        .select("id");
      if (e2) return falha(`levar "${a.descricao}" para os meses seguintes`);
      nosSeguintes += data?.length ?? 0;
    }
  }

  for (const e of d.excluir) {
    const o = porId.get(e.id)!;
    const alvo = e.propagar ? copiasSeguintes(o, d.mes, fim, seguintes) : [];
    const { error } = await supabase
      .from("lancamentos")
      .delete()
      .eq("familia_id", familia.id)
      .eq("id", e.id);
    if (error) return falha(`excluir "${o.descricao}"`);
    excluidas++;
    for (let i = 0; i < alvo.length; i += 200) {
      const { data, error: e2 } = await supabase
        .from("lancamentos")
        .delete()
        .eq("familia_id", familia.id)
        .in("id", alvo.slice(i, i + 200))
        .select("id");
      if (e2) return falha(`excluir "${o.descricao}" dos meses seguintes`);
      nosSeguintes += data?.length ?? 0;
    }
  }

  if (d.novas.length) {
    const existentes = new Set(
      seguintes.map(
        (f) => `${f.mes_competencia}|${chaveItem(f.descricao, f.conta_id)}`,
      ),
    );
    const registros: Record<string, unknown>[] = [];
    for (const n of d.novas) {
      const { propagar, ...valores } = normalizarCampos({
        ...n,
        subtipo_receita: null,
      });
      const base = {
        ...valores,
        familia_id: familia.id,
        tipo: "Previsto",
        origem: "manual",
        criado_por: ctx.usuario.id,
      };
      registros.push({ ...base, mes_competencia: d.mes });
      if (!propagar) continue;
      for (let m = somarMeses(d.mes, 1); m <= fim; m = somarMeses(m, 1)) {
        if (existentes.has(`${m}|${chaveItem(n.descricao, n.conta_id)}`))
          continue;
        registros.push({ ...base, mes_competencia: m });
        nosSeguintes++;
      }
    }
    for (let i = 0; i < registros.length; i += 500) {
      const { error } = await supabase
        .from("lancamentos")
        .insert(registros.slice(i, i + 500));
      if (error) return falha("criar as linhas novas");
    }
    criadas = d.novas.length;
  }

  revalidatePath("/lancamentos", "layout");
  revalidatePath("/dashboard");
  return { alteradas, criadas, excluidas, seguintes: nosSeguintes };
}
