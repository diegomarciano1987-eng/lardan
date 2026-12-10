-- 0515: a coluna criada na 0509 ficou sem leitura (pdv_unidades usa permissão por coluna, por causa de senha_hash),
-- e a tela PDV Loja deixou de carregar as lojas. Nada de dado muda.
GRANT SELECT (acesso_colaboradoras) ON public.pdv_unidades TO authenticated;