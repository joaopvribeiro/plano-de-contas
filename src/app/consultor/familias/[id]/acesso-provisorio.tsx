"use client";

import { useState, useTransition } from "react";
import { Check, Copy, KeyRound } from "lucide-react";
import { Aviso } from "@/components/ui";
import { criarAcessoProvisorio, type AcessoProvisorio } from "@/app/actions/consultor";

export function BotaoAcessoProvisorio({ conviteId, familiaId, nomeFamilia }: { conviteId: string; familiaId: string; nomeFamilia: string }) {
  const [res, setRes] = useState<AcessoProvisorio | null>(null);
  const [pendente, iniciar] = useTransition();
  const [copiado, setCopiado] = useState(false);

  if (res?.senha) {
    const mensagem =
      `Olá! Seu acesso à Resolutto Family (${nomeFamilia}) está pronto.\n\n` +
      `1. Abra: ${res.link}\n` +
      `2. Entre com o e-mail ${res.email} e a senha provisória ${res.senha}\n` +
      `3. Clique em "Aceitar convite e entrar" e crie a sua senha pessoal.\n\n` +
      `Nas próximas vezes, é só entrar em ${new URL(res.link!).origin} com o seu e-mail e a sua senha.`;
    return (
      <div className="mt-2 w-full basis-full rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">
        <p className="font-semibold">Acesso criado para {res.email}</p>
        <p className="mt-1">
          Senha provisória: <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-base font-semibold">{res.senha}</code>
        </p>
        <p className="mt-1 text-xs text-muted">Ela aparece só agora. No primeiro acesso, a plataforma pede para a pessoa criar a senha dela.</p>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(mensagem);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          }}
          className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-brand-contrast hover:bg-brand-mid"
        >
          {copiado ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copiado ? "Mensagem copiada" : "Copiar mensagem para enviar"}
        </button>
        <pre className="mt-2 text-xs whitespace-pre-wrap text-muted">{mensagem}</pre>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        disabled={pendente}
        onClick={() => iniciar(async () => setRes(await criarAcessoProvisorio(conviteId, familiaId)))}
        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted hover:bg-surface-2 hover:text-text"
      >
        <KeyRound className="size-3.5" aria-hidden /> {pendente ? "Criando…" : "Criar senha provisória"}
      </button>
      {res?.erro && (
        <Aviso tom="negativo" className="mt-2 w-full basis-full">
          {res.erro}
        </Aviso>
      )}
    </>
  );
}
