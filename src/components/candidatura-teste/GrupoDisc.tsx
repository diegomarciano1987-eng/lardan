import * as React from "react";
import { Check, Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { DISC, FATORES, type Fator, type RespostaDisc } from "@/lib/candidatura-teste/perguntas";
import { respostaDiscCompleta, selecionarDisc, type EscolhaDisc } from "@/lib/candidatura-teste/disc-selecao";

export function GrupoDisc({ grupo, ordem, atual, busy, onVoltar, onSalvar, onConfirmar }: {
  grupo: number; ordem: number[]; atual: EscolhaDisc | null; busy: boolean;
  onVoltar: () => void; onSalvar: (escolha: EscolhaDisc) => Promise<void>; onConfirmar: (r: RespostaDisc) => Promise<void>;
}) {
  const [escolha, setEscolha] = React.useState<EscolhaDisc>(atual ?? { mais: null, menos: null });
  const [salvando, setSalvando] = React.useState(false);
  const [avancando, setAvancando] = React.useState(false);
  const [erro, setErro] = React.useState<string | null>(null);
  const [pendencia, setPendencia] = React.useState(false);
  const [salvo, setSalvo] = React.useState(false);
  const [troca, setTroca] = React.useState<string | null>(null);
  const fila = React.useRef<Promise<void>>(Promise.resolve());
  const ultima = React.useRef(0);
  const g = DISC[grupo];
  if (!g) return <p role="alert">Não foi possível abrir este grupo. Reabra o mesmo link.</p>;
  const completa = respostaDiscCompleta(escolha);
  const falta = !escolha.mais && !escolha.menos ? "Escolha uma frase no Mais e outra no Menos."
    : !escolha.menos ? "Falta escolher a frase que MENOS se parece com você."
    : !escolha.mais ? "Falta escolher a frase que MAIS se parece com você." : "Pronto para avançar.";

  function escolher(lado: keyof EscolhaDisc, fator: Fator) {
    const anterior = escolha[lado];
    setTroca(anterior && anterior !== fator
      ? lado === "mais" ? "Só vale 1 frase no MAIS: trocamos pela que você tocou agora. Para seguir, toque em \"Menos parecido\" em outra frase." : "Só vale 1 frase no MENOS: trocamos pela que você tocou agora."
      : null);
    const nova = selecionarDisc(escolha, lado, fator);
    setEscolha(nova); setPendencia(false); setSalvo(false); setSalvando(true);
    const versao = ++ultima.current;
    // One request at a time: late responses cannot replace the latest choice.
    fila.current = fila.current.catch(() => {}).then(async () => {
      try { await onSalvar(nova); if (versao === ultima.current) { setErro(null); setSalvo(true); } }
      catch { if (versao === ultima.current) setErro("Não foi possível salvar. Confira sua internet e toque em Próximo para tentar novamente."); }
      finally { if (versao === ultima.current) setSalvando(false); }
    });
  }

  async function avancar() {
    if (!completa) { setPendencia(true); return; }
    setSalvando(true); setAvancando(true);
    try {
      await fila.current;
      await onSalvar(escolha);
      setErro(null); setSalvo(true);
      await onConfirmar(completa);
    } catch { setErro("Não foi possível salvar. Confira sua internet e tente novamente. Suas escolhas continuam aqui."); }
    finally { setSalvando(false); setAvancando(false); }
  }

  return <div className="space-y-4">
    <div className="flex items-baseline justify-between gap-3">
      <h1 className="text-2xl text-foreground">Parte 3 · Perfil</h1>
      <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{grupo + 1} de {DISC.length}</span>
    </div>
    <div className="space-y-2 rounded-lg bg-muted p-4 text-foreground">
      <p className="text-sm leading-relaxed">Escolha <strong>1 frase que MAIS</strong> se parece com você e <strong>1 frase que MENOS</strong> se parece. As outras duas ficam sem marcar.</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-live="polite">
        <span className={escolha.mais ? "font-semibold text-primary" : "text-muted-foreground"}>{escolha.mais ? "✓ Mais escolhido" : "○ Falta o Mais"}</span>
        <span className={escolha.menos ? "font-semibold text-foreground" : "text-muted-foreground"}>{escolha.menos ? "✓ Menos escolhido" : "○ Falta o Menos"}</span>
      </div>
    </div>
    <Progress value={((grupo + 1) / DISC.length) * 100} aria-label="Progresso do perfil" className="h-1.5" />
    <p className="text-base font-semibold text-foreground">{g.enunciado}</p>
    <ul className="space-y-2">
      {ordem.map((idx) => {
        const fator = FATORES[idx];
        if (!fator) return null;
        const mais = escolha.mais === fator; const menos = escolha.menos === fator;
        return <li key={idx} className={`rounded-lg border bg-card p-3 ${mais ? "border-primary" : menos ? "border-foreground" : "border-border"}`}>
          <p className="mb-2 text-base text-foreground">{g.frases[idx]}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={mais ? "default" : "outline"} aria-pressed={mais} disabled={busy || avancando} onClick={() => escolher("mais", fator)} className="h-auto min-h-11 whitespace-normal px-2 text-sm">{mais ? <Check /> : <Plus />}Mais parecido</Button>
            <Button type="button" variant="outline" aria-pressed={menos} disabled={busy || avancando} onClick={() => escolher("menos", fator)} className={`h-auto min-h-11 whitespace-normal px-2 text-sm ${menos ? "border-foreground bg-foreground text-background hover:bg-foreground hover:text-background" : ""}`}>{menos ? <Check /> : <Minus />}Menos parecido</Button>
          </div>
        </li>;
      })}
    </ul>
    <p role={pendencia ? "alert" : "status"} className={`text-sm ${pendencia ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{falta}</p>
    {troca && <p role="status" className="rounded-lg border border-primary bg-card p-3 text-sm font-semibold text-foreground">{troca}</p>}
    {erro && <p role="alert" className="text-sm text-destructive">{erro}</p>}
    <div className="grid grid-cols-[auto_1fr] gap-2">
      <Button type="button" variant="outline" disabled={busy || salvando} onClick={onVoltar} className="h-auto min-h-12 px-4">Voltar</Button>
      <Button type="button" disabled={busy || salvando} onClick={avancar} className="h-auto min-h-12 text-base">{(busy || salvando) && <Loader2 className="animate-spin" />}{grupo + 1 === DISC.length ? "Concluir" : "Próximo"}</Button>
    </div>
    <p className="min-h-5 text-center text-xs text-muted-foreground" role="status">{salvando ? "Salvando suas escolhas…" : salvo ? "Escolhas salvas. Você pode continuar depois pelo mesmo link." : "Você pode continuar depois pelo mesmo link."}</p>
  </div>;
}