import { afterEach, beforeEach, expect, it, vi } from "vitest";

const permission = vi.hoisted(() => vi.fn(async () => true));
vi.mock("../../src/lib/ad-consent", () => ({ permitsOrdinaryAds: permission }));
let gtag: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.resetModules();
  permission.mockResolvedValue(true);
  gtag = vi.fn((...args: unknown[]) => {
    const p = args[2] as { event_callback?: () => void } | undefined;
    p?.event_callback?.();
  });
  vi.stubGlobal("window", { dataLayer: [], gtag, location: { reload: vi.fn(), assign: vi.fn() } });
  vi.stubGlobal("document", { querySelector: () => null, createElement: () => ({ dataset: {} }), head: { appendChild: vi.fn() }, addEventListener: vi.fn() });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("sends the candidatura conversion once the tag is installed with consent", async () => {
  await (await import("../../src/lib/google-tag-manager")).initGoogleTagManager("/seja-lardan");
  const { registrarConversaoAds } = await import("../../src/lib/google-ads");
  await registrarConversaoAds("candidatura");
  expect(gtag).toHaveBeenCalledWith("config", "AW-18599929262");
  expect(gtag).toHaveBeenCalledWith("event", "conversion", expect.objectContaining({ send_to: "AW-18599929262/eJTTCPCO7sAdEK7LkaVF" }));
});
it("sends nothing without advertising consent", async () => {
  permission.mockResolvedValue(false);
  await (await import("../../src/lib/google-tag-manager")).initGoogleTagManager("/seja-lardan");
  const { registrarConversaoAds } = await import("../../src/lib/google-ads");
  await registrarConversaoAds("candidatura");
  expect(gtag).not.toHaveBeenCalled();
});
it("sends nothing in the ERP", async () => {
  await (await import("../../src/lib/google-tag-manager")).initGoogleTagManager("/admin");
  const { registrarConversaoAds } = await import("../../src/lib/google-ads");
  await registrarConversaoAds("contato");
  expect(gtag).not.toHaveBeenCalled();
});
it("recognises the Quero ser Lardan CTAs", async () => {
  const { ehCliqueQueroSer } = await import("../../src/lib/google-ads");
  const el = (text: string, href = "") => ({ closest: () => ({ textContent: text, getAttribute: () => href }) }) as unknown as Element;
  expect(ehCliqueQueroSer(el(" Quero ser Lardan "))).toBe(true);
  expect(ehCliqueQueroSer(el("Quero ser consultora"))).toBe(true);
  expect(ehCliqueQueroSer(el("Enviar", "#candidatura"))).toBe(true);
  expect(ehCliqueQueroSer(el("Ver mais", "/seja-lardan#inicio"))).toBe(true);
  expect(ehCliqueQueroSer(el("Conhecer minhas ferramentas", "#ferramentas"))).toBe(false);
});
