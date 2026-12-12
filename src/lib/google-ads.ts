// Google Ads (conta Lardan 818-445-4739): tag AW + conversões do site.
// Só é instalada pelo google-tag-manager.ts, que já confere a página pública
// e o consentimento de publicidade; aqui nada roda sem essa instalação.
export const GOOGLE_ADS_ID = "AW-18599929262";

export const CONVERSOES_ADS = {
  /** Candidatura enviada no Seja Lardan — ação principal da campanha. */
  candidatura: "eJTTCPCO7sAdEK7LkaVF",
  /** Clique em "Quero ser Lardan" / "Quero ser consultora" (secundária). */
  clique_quero_ser: "P3qoCOG28ModEK7LkaVF",
  /** Primeira interação com o formulário de candidatura (secundária). */
  inicio_candidatura: "A2UqCOS28ModEK7LkaVF",
  /** Mensagem enviada pelo formulário de contato. */
  contato: "SY6dCN628ModEK7LkaVF",
} as const;

export type ConversaoAds = keyof typeof CONVERSOES_ADS;

let instalado = false;
let ouvindoCliques = false;

function gtagSeguro(): (...args: unknown[]) => void {
  window.dataLayer = window.dataLayer ?? [];
  if (!window.gtag) {
    // O gtag.js só lê objetos `arguments` da fila, nunca arrays comuns.
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer?.push(arguments);
    } as unknown as (...args: unknown[]) => void;
    window.gtag("js", new Date());
  }
  return window.gtag;
}

/** Textos e destinos que contam como clique de intenção de virar consultora. */
export function ehCliqueQueroSer(el: Element | null): boolean {
  const link = el?.closest?.("a,button");
  if (!link) return false;
  const texto = (link.textContent ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  if (/quero ser (lardan|consultora)|seja (uma )?consultora|quero me cadastrar/.test(texto)) return true;
  const href = link.getAttribute("href") ?? "";
  return /#candidatura$|^(https:\/\/(www\.)?lardan\.com\.br)?\/seja-lardan\/?(#[\w-]*)?$/.test(href);
}

function aoClicar(ev: Event): void {
  if (ehCliqueQueroSer(ev.target as Element | null)) void registrarConversaoAds("clique_quero_ser");
}

export function instalarGoogleAds(): void {
  if (typeof window === "undefined" || instalado) return;
  instalado = true;
  const gtag = gtagSeguro();
  gtag("config", GOOGLE_ADS_ID);
  if (!document.querySelector(`script[data-ads-id="${GOOGLE_ADS_ID}"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.dataset["adsId"] = GOOGLE_ADS_ID;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ADS_ID}`;
    document.head.appendChild(script);
  }
  if (!ouvindoCliques && typeof document.addEventListener === "function") {
    ouvindoCliques = true;
    document.addEventListener("click", aoClicar, true);
  }
}

export function googleAdsInstalado(): boolean {
  return instalado;
}

/**
 * Envia a conversão ao Google Ads. Resolve quando o Google confirma o envio
 * (ou após 1,2 s), para quem precisa navegar logo depois sem perder o evento.
 * Sem consentimento de publicidade a tag não existe e nada é enviado.
 */
export function registrarConversaoAds(tipo: ConversaoAds): Promise<void> {
  if (typeof window === "undefined" || !instalado || !window.gtag) return Promise.resolve();
  const gtag = window.gtag;
  return new Promise((resolve) => {
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      resolve();
    };
    setTimeout(fim, 1200);
    gtag("event", "conversion", {
      send_to: `${GOOGLE_ADS_ID}/${CONVERSOES_ADS[tipo]}`,
      value: 1.0,
      currency: "BRL",
      transport_type: "beacon",
      event_callback: fim,
    });
  });
}
