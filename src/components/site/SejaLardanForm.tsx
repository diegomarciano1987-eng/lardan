import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Search } from "lucide-react";
import { PRIVACY_VERSION } from "@/lib/privacy";
import { isValidCpf, maskDocInput, onlyDigits } from "@/lib/docs-br";
import { capturarTracking, registrarIndicacao } from "@/lib/crm/tracking";
import { supabase } from "@/integrations/supabase/client";
import { enviarCandidatura } from "@/lib/crm/candidaturas.functions";
import { registrarConversaoAds } from "@/lib/google-ads";
import { trackGaEvent } from "@/lib/analytics";
import { SmartSelect } from "@/components/premium/SmartSelect";
import { guardarCandidaturaRecebida } from "@/lib/candidatura-teste/recebida";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ACEITE_DETALHE, ACEITE_RESUMO, SITE } from "@/lib/candidatura-teste/perguntas";
import {
  DECLARACAO_MAIORIDADE,
  MSG_DATA_INVALIDA,
  MSG_DECLARACAO_OBRIGATORIA,
  MSG_DECLARACAO_SEM_DATA,
  MSG_MENOR,
  avaliarNascimento,
  mascaraData,
} from "@/lib/crm/maioridade";
import { consultarCepPublico, listarMunicipiosPublico } from "@/lib/br/lookup.functions";
import {
  formatarCep,
  formatarTelefone,
  normalizarCep,
  normalizarWhatsapp,
} from "@/lib/br/canonico";

type Args = Record<string, unknown>;
function semVazios<T extends Args>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

const field =
  "w-full rounded-md border border-input bg-card px-4 py-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Label({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="brand-eyebrow mb-2 block">
      {children}
    </label>
  );
}

export function SejaLardanForm({ indicacao, modo = "site" }: { indicacao?: string | undefined; modo?: "site" | "indicacao" } = {}) {
  const [busy, setBusy] = useState(false);
  const [nascBr, setNascBr] = useState("");
  // 0447: a data só vale com 18 anos completos e a candidata declara a maioridade.
  const [declaroMaior, setDeclaroMaior] = useState(false);
  const [avisoMaior, setAvisoMaior] = useState<string | null>(null);
  const blocoMaiorRef = useRef<HTMLDivElement>(null);
  const inicioMedido = useRef(false);
  function aoComecar() {
    if (inicioMedido.current) return;
    inicioMedido.current = true;
    void registrarConversaoAds("inicio_candidatura");
  }
  const nascimentoAval = avaliarNascimento(nascBr);
  const erroNascimento =
    nascimentoAval.estado === "menor" ? MSG_MENOR : nascimentoAval.estado === "invalida" ? MSG_DATA_INVALIDA : null;
  function irParaMaioridade(msg: string) {
    setAvisoMaior(msg);
    blocoMaiorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const [erro, setErro] = useState<string | null>(null);
  const navigate = useNavigate();
  const [semNumero, setSemNumero] = useState(false);
  const [uf, setUf] = useState("");
  const [cep, setCep] = useState("");
  const [rua, setRua] = useState("");
  const [cidade, setCidade] = useState("");
  const [codigoIbge, setCodigoIbge] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [cpf, setCpf] = useState("");
  const [marketingConsent, setMarketingConsent] = useState(false);
  // 0284: as duas perguntas do teste que ficam no site (códigos) e a autorização de contato
  const [disponibilidade, setDisponibilidade] = useState("");
  const [experiencia, setExperiencia] = useState("");
  const [aceiteContato, setAceiteContato] = useState(false);
  const [sonhoValor, setSonhoValor] = useState("");
  const [consultandoCep, setConsultandoCep] = useState(false);
  const [estadoCep, setEstadoCep] = useState<string | null>(null);
  const consultarCepFn = useServerFn(consultarCepPublico);
  const enviarFn = useServerFn(enviarCandidatura);

  const [madrinha, setMadrinha] = useState<string | null>(null);
  useEffect(() => {
    const codigo = registrarIndicacao(indicacao);
    if (!codigo) return;
    void supabase
      .rpc("indicacao_publica" as never, { _code: codigo } as never)
      .then(({ data }) => {
        const nome = (data as { nome?: string } | null)?.nome;
        if (nome) setMadrinha(nome);
      });
  }, [indicacao]);

  // O primeiro contato é registrado uma única vez, no SiteLayout.
  const listarMunicipiosFn = useServerFn(listarMunicipiosPublico);

  const municipios = useQuery({
    queryKey: ["ibge-municipios-publico", uf],
    enabled: Boolean(uf),
    queryFn: async () => {
      const r = await listarMunicipiosFn({ data: { uf } });
      if (r.status !== "ok") throw new Error(r.mensagem ?? "Municípios indisponíveis.");
      return r.dados ?? [];
    },
    staleTime: 1000 * 60 * 60 * 24,
  });

  async function buscarCep() {
    const c = normalizarCep(cep);
    if (c.estado !== "valido") {
      setEstadoCep(c.erro);
      return;
    }
    setConsultandoCep(true);
    setEstadoCep(null);
    try {
      const r = await consultarCepFn({ data: { cep: c.canonico ?? "" } });
      if (r.status !== "ok" || !r.dados) throw new Error(r.mensagem ?? "CEP não localizado.");
      const d = r.dados;
      setCep(formatarCep(d.cep));
      if (d.logradouro) setRua(d.logradouro);
      if (d.cidade) setCidade(d.cidade);
      if (d.uf) setUf(d.uf);
      if (d.ibge) setCodigoIbge(d.ibge);
      setEstadoCep(`Endereço localizado · fonte ${r.provider}${r.cache ? " (cache)" : ""}.`);
    } catch (e) {
      setEstadoCep(e instanceof Error ? e.message : "Consulta indisponível. Preencha manualmente.");
    } finally {
      setConsultandoCep(false);
    }
  }

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const texto = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
    };
    // Cidade e estado são validados aqui: o campo oculto do seletor não pode
    // receber foco, então a validação do navegador travaria o envio em silêncio.
    if (!uf) {
      setBusy(false);
      setErro("Escolha o estado (UF).");
      return;
    }
    if (!cidade.trim()) {
      setBusy(false);
      setErro("Escolha ou digite a sua cidade.");
      return;
    }
    if (!experiencia || !disponibilidade) {
      setBusy(false);
      setErro("Responda se você já vende e quanto tempo tem por semana.");
      return;
    }
    if (!aceiteContato) {
      setBusy(false);
      setErro("Marque a autorização para a Lardan falar com você pelo WhatsApp.");
      return;
    }
    // 0395: todas as perguntas são obrigatórias (o consentimento de novidades continua opcional)
    // 0428: "Quem te indicou?" saiu — a indicação vem só pelo link do app da consultora.
    const faltaCampo = !texto("email") ? "Informe o seu e-mail."
      : !texto("street") ? "Informe a rua."
      : !semNumero && !texto("street_number") ? "Informe o número (ou marque Sem número)."
      : normalizarCep(cep).estado !== "valido" ? "Informe um CEP válido."
      : !texto("dream") ? "Conte qual é o seu sonho."
      : !(Number(centavosDoValor(sonhoValor) ?? 0) > 0) ? "Informe quanto custa o seu sonho."
      : null;
    if (faltaCampo) {
      setBusy(false);
      setErro(faltaCampo);
      return;
    }
    if (nascimentoAval.estado !== "ok" || !nascimentoAval.iso) {
      setBusy(false);
      const msg = erroNascimento ?? "Informe a data de nascimento completa (dia, mês e ano).";
      setErro(msg);
      irParaMaioridade(msg);
      return;
    }
    if (!declaroMaior) {
      setBusy(false);
      setErro(MSG_DECLARACAO_OBRIGATORIA);
      irParaMaioridade(MSG_DECLARACAO_OBRIGATORIA);
      return;
    }
    if (!isValidCpf(cpf)) {
      setBusy(false);
      setErro("Confira o CPF informado.");
      return;
    }
    const whatsappCanonico = normalizarWhatsapp(whatsapp);
    if (whatsappCanonico.estado !== "valido" || !whatsappCanonico.canonico) {
      setBusy(false);
      setErro(whatsappCanonico.erro ?? "WhatsApp inválido.");
      return;
    }

    try {
      const resposta = await enviarFn({
        data: {
          payload: semVazios({
            first_name: texto("first_name") ?? "",
            last_name: texto("last_name") ?? "",
            cpf: onlyDigits(cpf),
            whatsapp: whatsappCanonico.canonico,
            email: texto("email"),
            city: texto("city") ?? "",
            uf: texto("uf") ?? "",
            street: texto("street"),
            street_number: semNumero ? undefined : texto("street_number"),
            no_number: semNumero,
            postal_code: normalizarCep(cep).canonico ?? undefined,
            availability: SITE.horas_semana.opcoes.find((o) => o.codigo === disponibilidade)?.texto,
            experience: SITE.experiencia_venda.opcoes.find((o) => o.codigo === experiencia)?.texto,
            experiencia_venda: experiencia,
            horas_semana: disponibilidade,
            aceite_contato: aceiteContato,
            dream: texto("dream"),
            data_nascimento: nascimentoAval.iso,
            declaro_maior_18: true,
            dream_value_cents: centavosDoValor(sonhoValor),
            source: modo === "indicacao" ? "indicacao/link" : "site/seja-lardan",
            privacy_version: PRIVACY_VERSION,
            marketing_consent: marketingConsent,
          }) as never,
          tracking: capturarTracking(),
        },
      });

      if (resposta.status !== "ok") {
        setErro(
          resposta.codigo === "limite_envios"
            ? "Recebemos vários envios seguidos deste acesso. Aguarde alguns minutos e tente novamente."
            : resposta.codigo === "menor_idade"
              ? MSG_MENOR
              : resposta.codigo === "declaracao_maioridade_obrigatoria"
                ? MSG_DECLARACAO_OBRIGATORIA
              : resposta.codigo === "nascimento_invalido"
                ? "Confira a data de nascimento."
            : resposta.codigo === "email_invalido"
              ? "Confira o e-mail informado."
              : "Não foi possível registrar a candidatura. Confira os dados obrigatórios e tente novamente.",
        );
        return;
      }
      // 0428: o protocolo vai para uma página só dele (sem o conteúdo do Seja Lardan), com o teste e os próximos passos.
      guardarCandidaturaRecebida({
        protocolo: resposta.protocolo,
        reenvio: resposta.reenvio,
        testeToken: resposta.testeToken ?? null,
        primeiroNome: resposta.primeiroNome ?? texto("first_name") ?? "",
        madrinha: madrinha ?? null,
      });
      // Conversões antes de sair: a página de protocolo é privada e não carrega tags.
      if (!resposta.reenvio) {
        await Promise.all([
          registrarConversaoAds("candidatura"),
          trackGaEvent("generate_lead", { lead_source: modo === "indicacao" ? "indicacao" : "seja_lardan" }),
        ]).catch(() => undefined);
      }
      void navigate({ to: "/candidatura-recebida" });
    } catch {
      setErro("Não foi possível confirmar o registro. Seus dados continuam preenchidos; tente enviar novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={enviar} onFocusCapture={aoComecar} className="mx-auto max-w-2xl space-y-8" noValidate={false}>
      {madrinha && (
        <p role="status" className="rounded-xl border border-primary/30 bg-primary/5 px-5 py-4 text-sm text-foreground">
          Você chegou pelo convite de <strong>{madrinha}</strong>, Consultora Lardan.
        </p>
      )}
      <fieldset className="space-y-4">
        <legend className="brand-eyebrow mb-4">Dados de contato</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="first_name">Nome</Label>
            <input
              id="first_name"
              name="first_name"
              required
              minLength={2}
              autoComplete="given-name"
              className={field}
            />
          </div>
          <div>
            <Label htmlFor="last_name">Sobrenome</Label>
            <input
              id="last_name"
              name="last_name"
              required
              minLength={2}
              autoComplete="family-name"
              className={field}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="cpf">CPF</Label>
          <input
            id="cpf"
            name="cpf"
            required
            inputMode="numeric"
            placeholder="000.000.000-00"
            value={cpf}
            onChange={(e) => setCpf(maskDocInput(e.target.value).slice(0, 14))}
            className={field}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            O CPF identifica você no cadastro e é usado na análise de crédito, necessária para receber a maleta consignada.
          </p>
        </div>
        <div>
          <Label htmlFor="data_nascimento">Data de nascimento</Label>
          <input
            id="data_nascimento"
            name="data_nascimento_br"
            inputMode="numeric"
            required
            autoComplete="bday"
            placeholder="DD/MM/AAAA"
            value={nascBr}
            aria-invalid={erroNascimento ? true : undefined}
            aria-describedby="data_nascimento_ajuda"
            onChange={(e) => {
              const v = mascaraData(e.target.value);
              setNascBr(v);
              setAvisoMaior(null);
              if (avaliarNascimento(v).estado !== "ok") setDeclaroMaior(false);
            }}
            className={`${field} ${erroNascimento ? "border-destructive focus-visible:outline-destructive" : ""}`}
          />
          <input type="hidden" name="data_nascimento" value={nascimentoAval.iso ?? ""} />
          {erroNascimento ? (
            <p id="data_nascimento_ajuda" role="alert" className="mt-2 text-sm font-medium text-destructive">
              {erroNascimento}
            </p>
          ) : (
            <p id="data_nascimento_ajuda" className="mt-2 text-xs text-muted-foreground">
              Só aceitamos candidaturas de quem tem 18 anos ou mais.
            </p>
          )}
          <div ref={blocoMaiorRef} className="mt-3">
            <button
              type="button"
              role="checkbox"
              aria-checked={declaroMaior}
              onClick={() => {
                if (nascimentoAval.estado !== "ok") {
                  setDeclaroMaior(false);
                  setAvisoMaior(erroNascimento ?? MSG_DECLARACAO_SEM_DATA);
                  return;
                }
                setAvisoMaior(null);
                setDeclaroMaior((v) => !v);
              }}
              className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                declaroMaior
                  ? "border-primary bg-primary/10 font-semibold text-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/50"
              }`}
            >
              <span
                aria-hidden
                className={`grid size-6 shrink-0 place-items-center rounded-full border ${
                  declaroMaior ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card"
                }`}
              >
                {declaroMaior ? <Check className="size-4" /> : null}
              </span>
              {DECLARACAO_MAIORIDADE}
            </button>
            {avisoMaior && !declaroMaior ? (
              <p role="alert" className="mt-2 text-sm font-medium text-destructive">
                {avisoMaior}
              </p>
            ) : null}
          </div>
        </div>
        <div>
          <Label htmlFor="whatsapp">WhatsApp com DDD</Label>
          <input
            id="whatsapp"
            name="whatsapp"
            required
            inputMode="tel"
            placeholder="(00) 00000-0000"
            value={whatsapp}
            onChange={(e) => setWhatsapp(formatarTelefone(e.target.value))}
            className={field}
          />
        </div>
        <div>
          <Label htmlFor="email">E-mail</Label>
          <input id="email" name="email" type="email" required autoComplete="email" className={field} />
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="brand-eyebrow mb-4">Endereço</legend>
        <div>
          <Label htmlFor="street">Rua</Label>
          <input
            id="street"
            name="street"
            required
            value={rua}
            onChange={(e) => setRua(e.target.value)}
            className={field}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="street_number">Número</Label>
            <input
              id="street_number"
              name="street_number"
              required={!semNumero}
              disabled={semNumero}
              className={`${field} disabled:opacity-50`}
            />
            <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked={semNumero} onCheckedChange={(v) => setSemNumero(v === true)} />
              Sem número
            </label>
          </div>
          <div>
            <Label htmlFor="postal_code">CEP</Label>
            <div className="flex gap-2">
              <input
                id="postal_code"
                name="postal_code"
                required
                inputMode="numeric"
                placeholder="00000-000"
                value={cep}
                onChange={(e) => {
                  setCep(formatarCep(e.target.value));
                  setEstadoCep(null);
                }}
                onBlur={() => {
                  if (normalizarCep(cep).estado === "valido") void buscarCep();
                }}
                className={field}
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-11 w-11 shrink-0"
                aria-label="Consultar CEP"
                title="Consultar CEP"
                disabled={consultandoCep}
                onClick={() => void buscarCep()}
              >
                {consultandoCep ? (
                  <Loader2 aria-hidden className="animate-spin" />
                ) : (
                  <Search aria-hidden />
                )}
              </Button>
            </div>
            {estadoCep ? (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                {estadoCep}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <div>
            <Label htmlFor="city">Cidade</Label>
            {uf && (municipios.data?.length ?? 0) > 0 ? (
              <SmartSelect
                id="city-select"
                value={codigoIbge}
                onChange={(v) => {
                  const m = municipios.data?.find((item) => item.codigo_ibge === v);
                  setCodigoIbge(v);
                  setCidade(m?.nome ?? cidade);
                }}
                options={(municipios.data ?? []).map((m) => ({
                  value: m.codigo_ibge,
                  label: m.nome,
                }))}
                placeholder={municipios.isLoading ? "Carregando…" : "Selecione a cidade"}
                searchPlaceholder="Buscar município…"
              />
            ) : (
              <input
                id="city"
                value={cidade}
                onChange={(e) => setCidade(e.target.value)}
                required
                className={field}
              />
            )}
            <input type="hidden" name="city" value={cidade} />
          </div>
          <div>
            <Label htmlFor="uf">UF</Label>
            <SmartSelect
              id="uf"
              name="uf"
              value={uf}
              onChange={(v) => {
                setUf(v);
                setCidade("");
                setCodigoIbge("");
              }}
              placeholder="UF"
              searchPlaceholder="Buscar estado..."
              searchThreshold={1}
              options={UFS.map((u) => ({ value: u, label: u }))}
            />
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-6">
        <legend className="brand-eyebrow mb-4">Sobre você</legend>
        <EscolhaSite titulo={SITE.experiencia_venda.pergunta} opcoes={SITE.experiencia_venda.opcoes} valor={experiencia} onChange={setExperiencia} />
        <EscolhaSite titulo={SITE.horas_semana.pergunta} opcoes={SITE.horas_semana.opcoes} valor={disponibilidade} onChange={setDisponibilidade} />
      </fieldset>

      <fieldset className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-6">
        <legend className="brand-eyebrow px-2">Seu sonho</legend>
        <div>
          <Label htmlFor="dream">Qual o sonho que a Lardan pode te ajudar a realizar?</Label>
          <input
            id="dream"
            name="dream"
            required
            maxLength={300}
            placeholder="Uma moto, um carro, uma geladeira nova, uma viagem…"
            className={field}
          />
        </div>
        <div>
          <Label htmlFor="dream_value">Quanto custa esse sonho?</Label>
          <input
            id="dream_value"
            required
            inputMode="numeric"
            value={sonhoValor}
            onChange={(e) => setSonhoValor(mascaraReais(e.target.value))}
            placeholder="R$ 0"
            className={field}
          />
        </div>
      </fieldset>

      <label className="flex items-start gap-3 text-sm leading-relaxed text-foreground">
        <Checkbox checked={aceiteContato} onCheckedChange={(v) => setAceiteContato(v === true)} className="mt-0.5" aria-required="true" />
        <span>
          {ACEITE_RESUMO}
          <span className="mt-1 block text-xs text-muted-foreground">{ACEITE_DETALHE}</span>
        </span>
      </label>

      <label className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
        <Checkbox
          checked={marketingConsent}
          onCheckedChange={(v) => setMarketingConsent(v === true)}
          className="mt-0.5"
        />
        Aceito receber comunicações da Lardan sobre novidades e oportunidades (opcional, pode ser
        cancelado a qualquer momento).
      </label>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {/* Link abre em nova aba para não perder o que já foi digitado. */}
        Ao enviar, os dados acima são registrados para análise da candidatura, sob o{" "}
        <a href="/privacidade" target="_blank" rel="noopener" className="underline underline-offset-2 hover:text-foreground">aviso de privacidade</a> versão {PRIVACY_VERSION}.
      </p>

      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      <Button
        type="submit"
        disabled={busy}
        className="h-11 rounded-full px-8 text-[0.75rem] uppercase"
      >
        {busy ? "Enviando…" : "Enviar candidatura"}
      </Button>
    </form>
  );
}

/** Máscara de reais inteiros: "15000" → "R$ 15.000". */
function mascaraReais(v: string): string {
  const d = v.replace(/\D/g, "").replace(/^0+/, "").slice(0, 10);
  if (!d) return "";
  return "R$ " + Number(d).toLocaleString("pt-BR");
}

function centavosDoValor(v: string): string | undefined {
  const d = v.replace(/\D/g, "");
  return d ? String(Number(d) * 100) : undefined;
}

function EscolhaSite({ titulo, opcoes, valor, onChange }: { titulo: string; opcoes: readonly { codigo: string; texto: string }[]; valor: string; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={titulo}>
      <p className="brand-eyebrow mb-2">{titulo}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {opcoes.map((o) => (
          <button key={o.codigo} type="button" role="radio" aria-checked={valor === o.codigo} onClick={() => onChange(o.codigo)}
            className={`min-h-11 rounded-xl border px-4 py-2.5 text-left text-sm ${valor === o.codigo ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-border bg-card text-foreground hover:border-primary/50"}`}>
            {o.texto}
          </button>
        ))}
      </div>
    </div>
  );
}
