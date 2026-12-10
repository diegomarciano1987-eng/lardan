/**
 * 0513 — Captação numa tela só (sem as abas Agenda e Abertura): candidatas com Nova candidata e filtros,
 * candidatas esperando abertura, agenda de visitas, o link Seja Lardan e o contrato/promissória das novas
 * consultoras. As maletas para entregar em mãos ficam só em Maletas, para não aparecerem em duas telas.
 */
import * as React from "react";
import { CaptacaoInteligente, CandidatasParaAbertura, DocumentosNovasConsultoras } from "@/components/representante/CaptacaoInteligente";
import { AgendaVisitas } from "@/components/representante/CampoRepresentante";
import { Cabecalho } from "./comum";

export function CaptacaoRep({ rep }: { rep: string }) {
  const abertura = React.useRef<HTMLDivElement>(null);
  return (
    <div className="space-y-8">
      <Cabecalho titulo="Captação" sub={<p className="text-sm text-muted-foreground">Candidatas, agenda de visitas e abertura, tudo num lugar só.</p>} />
      <CaptacaoInteligente rep={rep} onAbertura={() => abertura.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
      <div ref={abertura} className="scroll-mt-24 rounded-2xl border border-border bg-card p-4 md:p-5">
        <CandidatasParaAbertura rep={rep} />
      </div>
      <AgendaVisitas rep={rep} />
      <DocumentosNovasConsultoras rep={rep} />
    </div>
  );
}
