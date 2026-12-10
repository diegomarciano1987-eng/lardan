# Acertos

- Finalized acerto reopening: Master via acerto_reabrir; the cycle's representative only via server fn acertoReabrirComSenha, which re-checks the session's own login and password server-side before the service-only acerto_reabrir_representante (0514). Never grant that RPC to authenticated. Why: the password must be enforced on the server, not by the screen.
- Remarcação (0502/0518): acerto with active kit_remarcacoes cannot be undone (pre_baixa_desfazer refuses); a maleta holding a remarcada piece cannot change consultora; remarcada/extra pieces never open a new kit_transfer while one is pending. Why: the piece is physically with the original consultora and must not be charged twice or block her receipt.
