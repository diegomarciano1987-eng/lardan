// 0439 — transcrição do áudio: baixa da Meta, manda para a transcrição em português e devolve só o texto.
import { beforeEach, expect, test, vi } from "vitest";

const estado = vi.hoisted(() => ({
  chamadas: [] as { payload: Record<string, unknown>; opcoes: unknown }[],
  resposta: { text: "" } as unknown,
  midia: { dados: new ArrayBuffer(4), mime: "audio/ogg; codecs=opus" },
  baixadas: [] as { id: string; limite: number }[],
}));
vi.mock("@lovable.dev/ai-gateway", () => ({
  transcribeAudio: async (payload: Record<string, unknown>, opcoes?: unknown) => {
    estado.chamadas.push({ payload, opcoes });
    return estado.resposta;
  },
}));
vi.mock("./meta.server", () => ({
  baixarMidia: async (id: string, limite: number) => { estado.baixadas.push({ id, limite }); return estado.midia; },
}));

import { MODELO_TRANSCRICAO, transcreverMidia } from "./audio.server";

beforeEach(() => {
  estado.chamadas.length = 0;
  estado.baixadas.length = 0;
  estado.resposta = { text: "" };
  estado.midia = { dados: new ArrayBuffer(4), mime: "audio/ogg; codecs=opus" };
});

test("áudio de voz do WhatsApp vai como .ogg, em português, sem prazo de corte", async () => {
  estado.resposta = { text: "  Sim,   tenho interesse\n sim " };
  await expect(transcreverMidia("MID1")).resolves.toBe("Sim, tenho interesse sim");
  expect(estado.baixadas).toEqual([{ id: "MID1", limite: 8 * 1024 * 1024 }]);
  const { payload, opcoes } = estado.chamadas[0]!;
  expect(payload["model"]).toBe(MODELO_TRANSCRICAO);
  expect(payload["language"]).toBe("pt");
  const arquivo = payload["file"] as File;
  expect(arquivo.name).toBe("audio.ogg");
  expect(arquivo.type).toBe("audio/ogg");
  expect(arquivo.size).toBe(4);
  expect(opcoes).toBeUndefined();
});

test("áudio gravado como mp4 mantém a extensão certa; resposta em texto puro também vale", async () => {
  estado.midia = { dados: new ArrayBuffer(2), mime: "audio/mp4" };
  estado.resposta = "Quero participar";
  await expect(transcreverMidia("MID2")).resolves.toBe("Quero participar");
  expect((estado.chamadas[0]!.payload["file"] as File).name).toBe("audio.m4a");
});

test("áudio sem fala devolve vazio (a Lara pede para escrever)", async () => {
  estado.resposta = { text: "   " };
  await expect(transcreverMidia("MID3")).resolves.toBe("");
});
