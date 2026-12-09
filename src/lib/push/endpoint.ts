/** Aceita somente os serviços oficiais de Web Push usados pelos navegadores. */
export function endpointPushValido(valor: string): boolean {
  try {
    const url = new URL(valor);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com"
      || host === "android.googleapis.com"
      || host === "web.push.apple.com"
      || host === "updates.push.services.mozilla.com"
      || /^([a-z0-9-]+\.)+notify\.windows\.com$/.test(host);
  } catch {
    return false;
  }
}
