# Acertos

- Finalized acerto reopening: Master via acerto_reabrir; the cycle's representative only via server fn acertoReabrirComSenha, which re-checks the session's own login and password server-side before the service-only acerto_reabrir_representante (0514). Never grant that RPC to authenticated. Why: the password must be enforced on the server, not by the screen.
