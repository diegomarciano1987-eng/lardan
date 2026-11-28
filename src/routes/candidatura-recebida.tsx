import { useEffect, useState } from "react";
import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Check, ClipboardCheck, Copy, FileText, MessageCircle, ShieldCheck } from "lucide-react";
import wordmark from "@/assets/lardan-wordmark.png.asset.json";
import { LARA_WHATSAPP, lerCandidaturaRecebida, type CandidaturaRecebida } from "@/lib/candidatura-teste/recebida";

/**
 * 0428 — Página única depois de enviar o Seja Lardan: só o protocolo, o teste e os próximos passos.
 * Sem menu, sem o conteúdo da página de captação. Os dados vêm do sessionStorage da aba (nunca da URL).
 */
export const Route = createFileRoute("/candidatura-recebida")({
  component: Pagina,
  head: () => ({
    meta: [
      { title: "Candidatura recebida — Lardan Semijoias" },
      { name: "description", content: "Sua candidatura para ser Consultora Lardan foi recebida. Veja o protocolo e os próximos passos." },
      { property: "og:title", content: "Candidatura recebida — Lardan Semijoias" },
      { property: "og:description", content: "Sua candidatura para ser Consultora Lardan foi recebida. Veja o protocolo e os próximos passos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
});

function Pagina() {
  return (
    <main className="min-h-dvh bg-background">
      <header className="flex justify-center border-b border-border px-6 py-6">
        <a href="/" aria-label="Lardan Semijoias — início">
          <img src={wordmark.url} alt="Lardan" className="h-7 w-auto" />
        </a>
      </header>
      <ClientOnly fallback={<p className="p-10 text-center text-muted-foreground">Carregando…</p>}>
        <Conteudo />
      </ClientOnly>
      <footer className="border-t border-border px-6 py-6 text-center text-xs text-muted-foreground">
        Lardan Semijoias · Londrina/PR ·{" "}
        <a href="/privacidade" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-foreground">
          Aviso de privacidade
        </a>
      </footer>
    </main>
  );
}

function Conteudo() {
  const [d, setD] = useState<CandidaturaRecebida | null | undefined>(undefined);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => setD(lerCandidaturaRecebida()), []);

  if (d === undefined) return null;
  if (d === null) {
    return (
      <section className="mx-auto max-w-xl px-6 py-16 text-center">
        <p className="brand-eyebrow mb-3">Candidatura</p>
        <h1 className="text-3xl leading-tight text-foreground">Não encontramos a sua candidatura nesta tela</h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          Se você já enviou, guarde o protocolo que apareceu e aguarde a Lara, a assistente da Lardan, no WhatsApp{" "}
          <strong className="text-foreground">{LARA_WHATSAPP.exibicao}</strong>.
        </p>
        <a href="/seja-lardan#candidatura" className="mt-8 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          Ir para o formulário
        </a>
      </section>
    );
  }

  const nome = d.primeiroNome.trim();
  async function copiar() {
    try {
      await navigator.clipboard.writeText(d!.protocolo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-5 py-10 sm:py-14">
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 ring-8 ring-primary/5">
          <Check className="h-9 w-9 text-primary" aria-hidden />
        </div>
        <p className="brand-eyebrow mt-6">{d.reenvio ? "Candidatura atualizada" : "Candidatura recebida"}</p>
        <h1 className="mt-2 text-3xl leading-tight text-foreground sm:text-4xl">
          {nome ? `Recebemos, ${nome}!` : "Recebemos a sua candidatura!"}
        </h1>
        {d.madrinha && (
          <p className="mt-3 text-sm text-muted-foreground">
            Você veio pelo convite de <strong className="text-foreground">{d.madrinha}</strong>, Consultora Lardan.
          </p>
        )}
      </div>

      <div className="mt-8 rounded-2xl border border-primary/30 bg-primary/5 p-5 text-center">
        <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Seu protocolo</p>
        <p className="mt-2 break-all font-mono text-2xl font-semibold tracking-wide text-foreground">{d.protocolo}</p>
        <button
          type="button"
          onClick={() => void copiar()}
          className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-border bg-card px-5 text-sm text-foreground hover:border-primary/50"
        >
          {copiado ? <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copiado ? "Protocolo copiado" : "Copiar protocolo"}
        </button>
        <p className="mt-3 text-xs text-muted-foreground">Guarde este número. Ele identifica a sua candidatura.</p>
      </div>

      <h2 className="mt-10 text-xl text-foreground">Próximos passos</h2>
      <ol className="mt-4 space-y-4">
        <Passo n={1} icone={<FileText className="h-5 w-5 text-primary" aria-hidden />} titulo="Teste de perfil (uns 10 minutos)">
          {d.testeToken ? (
            <>
              <p>São 3 partes curtas sobre o seu dia a dia, a sua organização e o seu perfil. Fica salvo a cada tela.</p>
              <a
                href={`/candidatura/${d.testeToken}`}
                className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-full bg-primary px-6 text-base font-medium text-primary-foreground sm:w-auto"
              >
                Fazer meu teste agora
              </a>
            </>
          ) : (
            <p>A Lara vai te mandar o link do teste pelo WhatsApp. Se você já fez o teste, não precisa fazer de novo.</p>
          )}
        </Passo>
        <Passo n={2} icone={<MessageCircle className="h-5 w-5 text-primary" aria-hidden />} titulo="A Lara vai falar com você no WhatsApp">
          <p>
            A Lara é a assistente da Lardan. Ela fala pelo número oficial{" "}
            <a href={LARA_WHATSAPP.link} target="_blank" rel="noopener" className="font-semibold text-foreground underline underline-offset-2">
              {LARA_WHATSAPP.exibicao}
            </a>
            . Salve o contato para receber as mensagens.
          </p>
        </Passo>
        <Passo n={3} icone={<ShieldCheck className="h-5 w-5 text-primary" aria-hidden />} titulo="Análise de perfil e de crédito">
          <p>
            Depois do teste, a Lardan consulta o seu CPF e analisa o seu perfil. Não há promessa de aprovação nem de renda, e
            uma restrição no nome não impede sozinha a sua aprovação.
          </p>
        </Passo>
        <Passo n={4} icone={<Check className="h-5 w-5 text-primary" aria-hidden />} titulo="Documentos e maleta consignada">
          <p>Se a sua candidatura seguir, pedimos 4 fotos (documento, comprovante, selfie e fachada) e combinamos a entrega da maleta.</p>
        </Passo>
      </ol>
    </section>
  );
}

function Passo({ n, icone, titulo, children }: { n: number; icone: React.ReactNode; titulo: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-border bg-card p-5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10" aria-hidden>
        {icone}
      </div>
      <div className="min-w-0 text-sm leading-relaxed text-muted-foreground">
        <p className="text-base font-semibold text-foreground">
          <span className="sr-only">Passo {n}: </span>
          {titulo}
        </p>
        <div className="mt-1">{children}</div>
      </div>
    </li>
  );
}
