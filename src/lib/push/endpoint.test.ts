import { describe, expect, it } from "vitest";
import { endpointPushValido } from "./endpoint";

describe("endereço de aviso push", () => {
  it.each([
    "https://web.push.apple.com/QExemplo",
    "https://fcm.googleapis.com/fcm/send/exemplo",
    "https://android.googleapis.com/gcm/send/exemplo",
    "https://updates.push.services.mozilla.com/wpush/v2/exemplo",
    "https://wns2-br02.notify.windows.com/w/?token=exemplo",
  ])("aceita o serviço oficial %s", (endpoint) => {
    expect(endpointPushValido(endpoint)).toBe(true);
  });

  it.each([
    "http://web.push.apple.com/QExemplo",
    "https://example.com/capturar",
    "https://web.push.apple.com.eviternal.example/QExemplo",
    "https://web.push.apple.com:8443/QExemplo",
    "https://usuario@web.push.apple.com/QExemplo",
    "não é um endereço",
  ])("recusa destino não reconhecido %s", (endpoint) => {
    expect(endpointPushValido(endpoint)).toBe(false);
  });
});
