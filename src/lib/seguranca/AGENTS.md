# Segurança das portas públicas

- Public write doors (candidatura, contato, vitrine purchase, colab login) are throttled server-side via service-only seguranca_limite; limite.server reads the Cloudflare IP from headers and fails open. Why: no mass submissions or spoofed IPs, never take the site down.
- The anon SECURITY DEFINER whitelist, RLS on every table and no definer views are guarded by tests/isolado/seguranca-0326; opening a new anon routine means updating that list on purpose. Why: no silent public doors.
- vitrine_comprar reuses an existing party by CPF only when the first name matches and, for a party with contact points or non-vitrine titles, the phone matches a contact point or an earlier order of that party (0480); shell parties created by the vitrine itself stay open. Why: no purchase opened in another customer's name.
