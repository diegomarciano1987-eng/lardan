# Roadmap — correções imediatas 17/11

## 11/12 — alertas selecionados de segurança
- [x] Restringir etiqueta e cancelamento dos Correios à carteira da pessoa.
- [x] Abrir comprovantes e documentos sem conceder links temporários ao cofre.
- [x] Impedir repetição de venda do PDV cruzando lojas.
- [ ] Seis alertas mantidos abertos: Diego determinou preservar as regras aprovadas de crédito, reativação, convites e reenvio de candidatura (11/12, 19h27 UTC). Não alterar nem ignorar esses alertas.
- [ ] Publicar as correções de arquivos e Correios; proteção entre lojas já aplicada no banco.

## 11/12 tarde — maleta direta sem praça, histórico de acertos, numeração da home e acesso ao app para colaboradora (0531)

- [x] Maleta direta: sem escolha de praça (quem não tem praça sai por "LARDAN (DIRETO)", cadastro intacto).
- [x] Ficha da consultora: saiu o botão "ACERTOS desta consultora"; entrou o histórico de acertos por maleta.
- [x] Página principal: numeração 01, 02 retirada das fotos e textos.
- [x] Tela da maleta: botão "Liberar acesso ao aplicativo".
- [x] Saylla: aplicativo de consultora liberado no mesmo login de colaboradora (feito em produção, por Diego).
- [ ] Publicar para valer no site (a porta Consultora só aceita o código da Saylla depois de publicar).
- [ ] Não conferido: a Saylla entrando de verdade com a senha dela; abrir uma maleta direta real para consultora sem praça.

## 10/12 noite — promissória antes da entrega, e-mail das 6h30 e central de avisos (0520)

- [x] Representante: promissória (celular ou papel com foto) aparece antes de "Entreguei em mãos"; entrega continua liberada.
- [x] E-mail diário das contas a pagar do dia para lardansemijoias@gmail.com às 6h30, com link para cada título.
- [x] Sino do topo vira central de avisos (financeiro, anomalias, comercial, captação).
- [x] Contar visitas na vitrine de cada consultora e avisar quando uma tiver muito acesso.
- [x] Aplicar no banco a 0519 do repositório (auditoria: remarcar, cartão e acertos do representante), igual ao arquivo, e conferir rep_semana do Daniel e cob_parcelas_abertas.
- [ ] Publicar para valer no site (Diego pediu às 17h34: publicar ao terminar a conferência).
- [ ] Não conferido: "No celular" mandando o link de verdade, a foto da promissória num celular, o primeiro e-mail real das 6h30 e a contagem de visitas no site publicado.
- [ ] Não entrou: aviso de falha nas rotinas automáticas (o banco não deixa ler esse histórico).

## 10/12 — acerto: salvar bipagem, resetar e Pix a prazo (0504–0505)

- [x] Fechar a tela do acerto com bipagem pergunta: salvar e continuar depois, perder tudo ou continuar bipando; cada bip fica guardado sozinho.
- [x] Botão "Resetar acerto" na tela de bipagem.
- [x] Quinto botão "Pix a prazo" no pagamento: boleto com Pix para a data escolhida, até 90 dias.
- [ ] Publicar para valer no site.
- [x] Card "Vendidas" do fechamento abre a lista das peças vendidas.
- [x] Receber em várias formas: dinheiro e cheques um a um e o restante em uma forma pelo Asaas (0506).
- [x] Cartão e Pix no mesmo acerto: Diego escolheu uma cobrança do Asaas de cada vez (sem dividir a dívida).
- [ ] Não conferido: gerar um Pix a prazo real no Asaas e lançar dinheiro/cheque num acerto real.

## 10/12 fim da tarde — trava judicial, Pix com CPF, tela da maleta, remarcar peça e título do site (0501–0503)

- [x] Trava "cliente judicial" só com acordo vigente ou dívida judicial em aberto; processo pode ser encerrado/quitado e reaberto na ficha de cobrança.
- [x] Extrato: Pix/TED com CPF mostra o nome da pessoa na lista e, ao abrir, as dívidas e as cobranças do Asaas dela para abater.
- [x] Tela da maleta: lista peça por peça recolhida; "Movimentações do ciclo" saiu (fica só o que aguarda conferência).
- [x] Remarcar peça no fim do acerto (equipe e representante), no app da consultora e na maleta nova; sem maleta nova, entra sozinha na próxima.
- [x] Título da página inicial: "Todo brilho começa em um lar."
- [x] 10 testes novos na bancada isolada + 166 antigos de acerto, judicial, extras e Asaas verdes.
- [ ] Publicar para valer no site.
- [ ] Não conferido: remarcar numa maleta real (nenhum acerto fechado aguardando conferência hoje), nota fiscal da peça remarcada e uma baixa real da Lidia/Juliana com a troca da cobrança no Asaas.

## 10/12 tarde — Asaas em tempo real, aba única e várias entradas (0498)

- [x] Cobrança lançada direto no Asaas entra na ficha pelo aviso, com a pessoa da cliente; rotina da manhã em passos (não terminava desde 13/11).
- [x] Últimos 50 dias trazidos: 2.654 cobranças relidas, 137 clientes do Asaas ligadas (19 pessoas novas cadastradas), nenhuma cobrança sem pessoa.
- [x] Cockpit: "Cobranças Asaas" dentro de "Débitos e fiados", com "Criar dívida no Lardan".
- [x] Extrato: várias entradas contra as dívidas de uma pessoa.
- [x] 8 testes novos na bancada isolada; telas conferidas como Master, sem gravar nada.
- [ ] Publicar: a chegada da cliente nova em tempo real e a rotina em passos só valem no site publicado.
- [x] Acordos vencidos: Diego mandou cancelar pela regra (10/12); a rotina da manhã volta a cancelar, começando pelos 6 acumulados (22 cobranças), depois de publicar.
- [ ] Não conferido: uma conciliação real de várias entradas e a troca da cobrança pelo saldo no Asaas depois de criar a dívida.

## 10/12 — Peças extras em maleta fechada, tela da maleta e convite do Guilherme (0497)

- [x] Peça extra entra em maleta conferida, em trânsito ou em operação, com a quarta forma "Extra (maleta fechada)"; colaboradora lança dentro da própria carteira.
- [x] Peça extra entra no fechamento da consultora mesmo com o acerto já aberto ou fechado por ela (não vendida até a conferência); acerto conferido não recebe mais peça. Um fechamento antigo sem a extra foi corrigido.
- [x] Preço da extra gravado no lançamento; excluir maleta conferida devolve as extras ao depósito.
- [x] Tela da maleta: listas recolhidas, busca de peças no cabeçalho, "N peças + M extras", busca da peça volta em branco.
- [x] Estoque comercial aberto para consulta da equipe da montagem.
- [x] Convite: cadastro sem e-mail guarda o e-mail do convite (caso da Laís, do Guilherme).
- [x] 6 testes novos + 169 de regressão na bancada isolada; provas no navegador como Master. Não conferido com o login de uma colaboradora nem com um lançamento real de extra em produção.
- [ ] Guilherme reenviar o convite da Laís (depende dele).

## 09/12 noite — Pedido do Diego: fiado, estoque comercial e peças extras pelos Correios

- [x] Auditoria do "Receber depois": só pedido pago ou concluído contava como vendido (total dela, faixa, acerto); a peça continuava nas disponíveis do início do app; a tela da maleta na Lardan não lia as vendas do app.
- [x] 0491: venda no fiado conta como venda feita (total, faixa de comissão, acerto), "A prazo" já deixa o pedido aguardando pagamento, peça em pedido sai das disponíveis, tela da maleta mostra "Vendidas pelo app".
- [x] 0491: 7 testes novos do fiado + baterias de pré-baixa, acertos, app da consultora, vitrine e maletas sem falha no banco isolado. Falta a prova visual no app dela.
- [x] 140 pedidos antigos "A prazo" alinhados para aguardando pagamento, com registro no histórico (213 vendas no fiado, 67 consultoras, R$ 33.799,90 passaram a contar).
- [x] Estoque comercial (0492–0494): tela nova dentro do Estoque com cadastro, entrada (custo médio), contagem e histórico; bloco "Itens comerciais" na maleta (direta ou remessa, depois da montagem) com estorno; aba "Consumo comercial" no cockpit da consultora; só controle, sem cobrança (decisão do Diego); só a equipe vê. 7 testes isolados.
- [x] Peças extras (0495–0496): forma de entrega obrigatória na tela (representante, retirou na Lardan, Correios), quem lançou, bloco "Peças extras" separado da primeira leva na Lardan e no app dela.
- [x] Peças extras pelos Correios: pré-postagem PAC, etiqueta, rastreio (botão e rotina automática das 8h/15h/6h) e cancelamento, um envio por lote, auditado. 5 testes isolados (sem chamar os Correios).
- [ ] Prova no navegador e primeiro envio real de peças extras pelos Correios: dependem de um login da equipe e de um lote real; não foram feitos.
- [x] Decisão do Diego (09/12): consultora com débito vencido pode receber peças extras pelos Correios; a tela só avisa.

## 09/12 — Apontamentos de segurança selecionados

- [x] 0490: situação da Clicksign só para a Matriz; madrinha só pelo link ou correção auditada da Matriz; duplicidade com contato diferente não grava submissão/histórico. Todos os caminhos de escrita auditados; 55 testes sem falha. Consulta automática de crédito preservada pela decisão do Diego.

- [x] Nova revisão 20:55: compra pública não altera cliente existente, inclusive pelos gatilhos; pagamento confirmado preserva os vínculos. Criação e reenvio de convites exigem e-mail do cadastro. Rotinas instaladas conferidas; testes na bancada isolada.
- [x] Convites: envio usa o endereço gravado no convite e criação tem limites contra abuso (40 por pessoa autorizada/dia; 3 por destinatário/dia).
- [x] Situação e alteração dos autenticadores exigem segundo fator também no banco.
- [x] Login da equipe deixa de revelar código e nome de acesso antes da senha.
- [x] Promissórias neutralizam HTML/script vindo dos cadastros; demais geradores de documentos conferidos já escapam os campos.
- [x] Avisos push aceitam somente serviços conhecidos, não seguem redirecionamento e não devolvem respostas externas.
- [x] 33 testes isolados + 21 testes de documentos/endereços, typecheck e provas no navegador; varredura básica limpa. Decisão de não exigir WhatsApp antes da consulta preservada.
- [x] Varredura profunda concluída; ela retirou PDV antigo e planilha e apresentou 8 casos adicionais.
- [x] Reabertura de candidatura encerrada exige o mesmo WhatsApp/e-mail; vitrine com CPF existente exige o telefone cadastrado.
- [x] PDV só vincula CPF externo com o WhatsApp da cliente ou vínculo anterior da loja.
- [x] Extrato: permissão e caminho da conta antes do download e também no registro do banco.
- [x] Links privados de candidatas, etiquetas e fotos de divergência/troca reduzidos de 10 minutos para 60 segundos.
- [x] 50 testes isolados dos casos novos e anteriores, 21 testes de documentos/endereços, typecheck, build e provas no navegador.
- [x] Varredura profunda final concluída; 17 apontamentos marcados como corrigidos após os testes. Só resta aberto o apontamento da consulta de crédito, pela decisão do Diego de manter a trava de WhatsApp desligada.

## 07/12 — Aba Cobrança com número no financeiro da consultora (0476)

- [x] Número fixo COB-NNNNN por pessoa e aba "Cobrança" no financeiro (só para quem tem), com atalho para a tela de cobrança; 4 testes isolados e prova na ficha da Eliane (cód. 8142).

## 07/12 — Maletas individuais com os botões da remessa e alvará em vários TEDs (0475)
- [x] Maletas individuais: Pedido, Promissória, Etiqueta, nota fiscal/DANFE, Correios, Confirmar entrega e Transferir em cada linha.
- [x] Alvará pago em 2+ entradas do extrato: opção "Acordo judicial / alvará" na seleção múltipla (rotina 0475), 5 testes isolados.
- [ ] Vanessa (cód. 7850): Daniel executa o recebimento das 2 TEDs (R$ 387,53) na Conciliação.
- [ ] Publicar (aguarda autorização do Diego).

## 03/12 noite — Pacote 0466: acerto pelo total vendido e comissão a pagar (migração 0468)
- [x] Regras do banco aplicadas (0468), com adaptação: só a conta nova "Compensação de comissões" fica fora do caixa (coluna sem_caixa); CHEQUES e CARTÃO SANTANDER PLATINUM continuam como estavam.
- [x] Telas: Financeiro › Comissões com "Comissão no DRE", filtro Cloud/SmallData e "Acertos do SmallData".
- [x] Testes do pacote (12, 0 falhas) no banco isolado; migração aplicada duas vezes sem erro. Provas em /mnt/documents/provas-acerto-comissao-0466.
- [ ] Sem acerto fechado no Cloud ainda: o motor estreia no primeiro acerto real; conferir esse primeiro lançamento com o Daniel (3.1.1, 4.3.2 e compensação).
- [ ] Comissões manuais (43 títulos, R$ 2.051.941,78 em 4.3.2) continuam no DRE; só saem depois do 1º acerto do Cloud e por comando (comissoes_manuais_guardar), nunca sozinhas.
- [ ] Central de Relatórios: 2 testes isolados (painel e ranking com SmallData) falham por motivo fora deste pacote; investigar.
- [ ] Publicar (aguarda autorização do Diego).

## 03/12 noite — Pedido do Daniel (análise financeira) — etapas
- [x] Alerta de comissão por % da receita (abaixo de 25%) no Painel e em "DRE e comissão".
- [x] Cobertura de caixa do Painel contando todas as saídas pagas, pelos dias corridos.
- [x] Título de teste HOMOLOG-CLASS-1792193113138 (2026-025589) cancelado e baixa de teste estornada.
- [x] Conferências do item 5 respondidas com dados (/mnt/documents/analise-pedido-daniel-0468).
- [ ] SmallData completo + comissão (bruto − líquido): aguarda Daniel mandar cobrancas.csv, fiados.csv, pagamentos.csv (jan/2026 até hoje) e nova carga dos demais desde 23/10. Histórico no Cloud para em 22/10; os três arquivos estão com zero linhas.
- [ ] Painel com a mesma receita da DRE (hoje soma 7.1.7, 7.1.5 e 7.1.6: R$ 48 mil a mais).
- [ ] Fechamento de mês: incluir comissão e títulos sem cobrança na lista de pendências.
- [ ] Competência das compras parceladas de jul/ago (Tracker R$ 144.633,57; Sistema novo R$ 66.255,00; Advogado R$ 26.000,00): aguarda confirmação do Daniel.
- [ ] Isabela Fernandes: R$ 14,36 sem cobrança — Daniel decide.
- [ ] DFC 13 semanas.
- [ ] PDD e baixa de carteira antiga: aguarda política por faixa de atraso do Daniel.
- [ ] CMV real, estoque, giro e sell-through por coleção (depende do custo médio pelos pedidos de compra).
- [ ] Cobrança: meta por faixa, % recuperado, promessas, acordos em bloco, meta por cobradora.
- [ ] Relatórios: ciclo de 6 semanas, por maleta, rentabilidade por revendedora/representante/praça, Excel e PDF em todos.

## 03/12 noite — SEFAZ só de 30/11 em diante, busca automática e guia do Daniel (0466–0467)
- [x] Data de corte 01/11/2026 (Diego mudou de 30/11 para novembro inteiro): a busca pula nota anterior (não grava, não manda ciência, não baixa XML).
- [x] As 9 notas anteriores a novembro ficaram "Ignorada" com motivo; as 3 de novembro voltaram para a lista.
- [x] Busca sozinha às 8h e às 14h (agendamento compras-sincronizar-notas); o botão continua.
- [x] Guia em PDF para o Daniel (/mnt/documents/provas-compras-notas-0462/Guia-do-Daniel-Compras-da-nota-ao-estoque.pdf).
- [ ] Publicar: a busca automática só começa a rodar depois de publicado (aguarda autorização do Diego).

## 03/12 noite — Pacote 0462: notas da SEFAZ e pedido de compra no Estoque (0463–0465)
- [x] Regras do banco (0463) e telas Notas fiscais, Pedidos de compra, Pedido e Produtos, com a faixa de navegação no Estoque.
- [x] SEFAZ real testada pela Focus: 12 notas puxadas (7 com XML, 5 só resumo).
- [x] Correção 0464: ciência recusada por prazo (mais de 10 dias) deixa de aparecer como enviada; tela orienta a pedir o XML ao fornecedor.
- [x] Correção 0465: campo Fornecedor do pedido vinha vazio; calendário do sistema na previsão; avisos legíveis no tema escuro.
- [x] Testes: 12 do pacote + 7 da recompra, 0 falhas. Provas em /mnt/documents/provas-compras-notas-0462.
- [ ] Primeira chegada real pelo Daniel (entrada no estoque, custo médio e etiquetas): na tela só foi aberta a contagem, sem confirmar, para não lançar estoque de teste.
- [x] Notas 23638, 23639 (Tucano), 1997 (Destak) e 27 (A A do Prado): anteriores a 30/11, ficaram ignoradas pelo corte (Diego, 03/12).
- [ ] Publicar (aguarda autorização do Diego).

## 03/12 fim da tarde — Pacote 0455: Comissões, Acertos, Vendas e Contabilidade (0461–0462)
- [x] Regras do banco aplicadas (0461) e telas Comissões e Contabilidade no Financeiro.
- [x] 0462: notas do SmallData lidas pelo tipo R/D/V/P e situação no feminino (antes caíam em "com erro" e a venda antiga ficava sem nota).
- [x] Testes: 6 do pacote + cheques + acertos + cockpit + Central de Relatórios, 0 falhas; telas e pacote do contador conferidos na prévia.
- [x] Venda do SmallData conferida: igual à cobrança do acerto nas 27.230 maletas fechadas. Provas em /mnt/documents/provas-comissoes-contabilidade-0455.
- [ ] Confirmar com o Diego: aba Vendas deixa de fora 27 maletas de contas internas da Lardan (R$ 3.558,53).
- [ ] Publicar (aguarda autorização do Diego).

## 03/12 tarde — Pacote 0457/0458: remessas unidas e respostas do Daniel
- [x] Remessas 934 e 935 unidas na 935 (lote e533eb8a-abeb-4ac2-9738-ad6b16684581, desfazível).
- [x] DRE: linha "Recuperação de crédito" fora do EBITDA com a conta 7.1.7.
- [x] Cruzamento das 62 pessoas com cobrança Asaas sem título x títulos do Cloud (planilha em /mnt/documents/provas-financeiro-0457).
- [x] (b) Trava de título manual com o mesmo valor de cobrança Asaas aberta sem título.
- [x] (f) Busca por valor em títulos e contas a pagar/receber (sem acento já existia).
- [x] Testes isolados do 0457/0458 (7 testes, 53 verificações, 0 falhas).
- [x] Lara (cód. 814): Pix de R$ 300,00 de 26/10 conciliado no título 2026-027142 (ficam R$ 179,79) e teste HOMOLOG de R$ 500 cancelado.
- [x] (a) Fatura nova tira a anterior (0460): ao gerar nova fatura para uma parcela que já tem fatura aberta, a antiga é cancelada no Asaas, sem baixa (Diego, 03/12).
- [x] (c) Cobrança Asaas visível na ficha da consultora, com botão de cancelar sem baixa (0459) — falta conferir a tela no navegador.
- [x] (d) Permitir baixa de título em conta inativa só com data passada (0460), para lançar recebimentos antigos dela (Diego, 03/12).
- [x] (e) Regras de cheque: Diego confirmou em 03/12 que o modelo atual já está certo; nada a mudar.
- [ ] Comissão automática: aguardando o relatório do sistema antigo (venda bruta e líquida por acerto desde 01/11).

## 03/12 — Pacote 0452: respostas do Daniel (financeiro) e recompra de produtos
- [x] DRE: 7.1.1 Empréstimos e os dois acertos de saldo fora do resultado; empréstimos como financiamento no fluxo de caixa; 6.1.3 em Despesas comerciais.
- [x] Cobrança: maletas perdidas fora do controle geral (seguem na aba própria e na ficha).
- [x] Relatório 13a: só quem tem excesso + coluna do que ainda não tem título no Cloud.
- [x] Silvana (R$ 181,56) e Edina (R$ 110,96): títulos cancelados.
- [x] Provas em tela e testes isolados do 0452–0454 (33 testes, 0 falhas). Provas em /mnt/documents/provas-financeiro-0452.
- [x] Teste HOMOLOG R$ 500: Pix de R$ 300 passado para a Lara (cód. 814) e título de teste cancelado em 03/12.
- [x] Fatura apagada no Asaas e nunca paga cancela sozinha o título nascido dela (0453): 13 títulos, R$ 4.529,06.
- [ ] Comissão automática das consultoras a partir de 01/11/2026 (Diego confirmou em 03/12) — TRAVADA: histórico SmallData no Cloud vai até 22/10 e não traz venda bruta; nenhuma maleta do Cloud fechada. Falta o relatório do sistema antigo com venda bruta e líquida por acerto. Conta financeira "COMISSÃO CONSULTORAS" fica guardada, nunca apagada. Escopo: venda total em 3.1.1 + comissão em 4.3.2, tela de acompanhamento, "quanto já ganhei" no app; conta manual sem novos lançamentos, histórico mantido.
- [x] Produtos: referência do fornecedor, entrada de compra, custo médio, alerta de margem e vínculo entre cadastros (0455–0456).
- [ ] Perguntas em aberto do Daniel: CMV pelo custo vendido e painel de indicadores do consignado.

## 01/12 — Pacote 0443: depois da aprovação, régua da Lara e período da maleta
- [x] Convite do portal só depois do contrato assinado; Comercial Interno automático; alerta de conferência e de parada > 48 h.
- [x] Ficha: "Sem responsável · Equipe Comercial Interno".
- [x] Lara: régua 24 h / 3 dias / 7 dias → Sem retorno; ok, emoji e resposta automática não chamam pessoa; "Recebemos o seu teste" uma vez só.
- [x] App da consultora: Vendidos abre em "Esta maleta".
- [x] 133 testes isolados + 54 de regra; telas conferidas. Provas em /mnt/documents/provas-captacao-fluxo-0443.
- [ ] Meta: lara_retomar_conversa e lara_nascimento_confirmar em análise; nome de exibição recusado (reenviar no painel da Meta — depende do Diego).
- [ ] Publicar (aguarda autorização do Diego): sem publicar, nada disso roda no WhatsApp nem no app.

## 30/11 — Pacote 0439: Lara ouve áudio e pede o CPF de novo
- [x] Áudio do WhatsApp transcrito (só o texto fica) e seguindo o roteiro; 3 tentativas antes de pedir para escrever.
- [x] CPF não localizado: a Lara pede uma vez, corrige o cadastro e reabre a consulta; falhou de novo, vai para uma pessoa.
- [x] Modelo lara_cpf_confirmar enviado à Meta (em análise); 14 testes isolados novos + 40 antigos + 27 de regra; transcrição real conferida.
- [ ] Publicar (aguarda autorização do Diego): sem publicar, nada disso roda no WhatsApp real.

## 30/11 — Pacote 0438: documento não localizado na Assertiva
- [x] Distinguir 404 Documento não localizado de falha técnica, preservando regras e permissões.
- [x] Jennifer em Análise, fila concluída às 20:33 UTC; nova interpretação da resposta original registrada e quatro tentativas antigas intactas.
- [x] 24 testes isolados + 7 da fila passaram; ficha e lista reais conferidas, incluindo recarga, sem erro de página. Provas em /mnt/documents/provas-assertiva-0438; sem publicação.

## 30/11 — Pacote 0436: destino na frente do nome, Concluídos e Lara
- [x] Botões Comercial Interno / Correios / representante na linha de cada aprovada do site, inclusive em "A caminho".
- [x] 8 consultoras com maleta (9 cards) em Concluídos por vínculo confirmado; teste isolado 3/3 e telas conferidas.
- [x] Primeira mensagem da Lara para 19 candidatas do site sem atendimento (19 enviadas, 0 erro).
- [x] Contrato de consignação sem o aviso de não revisado.
- [x] Cinthia: 4 documentos liberados por Diego; contrato enviado pela ZapSign (produção) às 16:56; aviso da Lara aguarda a Meta aprovar o modelo lara_contrato_assinatura.

## 30/11 — Pacote 0431: mensagem de erro da Assertiva
- [x] Exibir o motivo devolvido pela Assertiva nas novas consultas, ocultando CPF e limitando a 200 caracteres; funções conferidas no Cloud.
- [x] Validar duas aplicações na bancada isolada e o registro oficial de consulta: 19 testes, 79 verificações, zero falhas.
- [x] Informar o JSON de erro de 30/11 sem dados pessoais: Assertiva informa saldo insuficiente; nenhuma publicação solicitada.

## 28/11 — DISC sem travas e continuidade
- [x] Corrigir seleção Mais/Menos, instruções e orientação de pendências em todos os grupos.
- [x] Preservar o link de Cinthia e das candidatas em andamento, incluindo respostas parciais.
- [x] Validar teste completo, retomada, falha de conexão e regressões (54 testes); entregar imagens e texto comercial.
- [x] Publicar a tela corrigida — autorizado por Diego em 28/11; publicação solicitada em www.lardan.com.br.

## 28/11 — Pacote 0428: reenvio, Lara e busca da Captação
- [x] Aplicar as funções de reabertura de candidatura, repescagem da Lara, busca e ordenação.
- [x] Aplicar a página de protocolo/teste, formulário e seletores de ordem sem alterar a Lara ligada.
- [x] Rodar bancada isolada (6/6), compilação sem erros e conferir as quatro funções na base real.
- [x] Publicar o pacote validado e conferir a página pública no ar; jornada visual validada sem mensagens de teste.

## 28/11 — Google Tag Manager público
- [x] Instalar GTM-WK8WWR2R com escolhas regionais separadas e manter áreas privadas isoladas.
- [x] Validar aceite, recusa, retirada e navegação; atualizar aviso de privacidade, sem publicar.

## 27/11 tarde
- [x] URGENTE: busca de consultoras da montagem lenta (10–12 s, tela desistia) para Ketllin/Thalia — reescrita rápida no Cloud.
- [x] Representante: ao transferir maleta, promissória ZapSign some; precisa nova promissória com o nome da nova consultora.
- [x] Qualidade › Finalizadas: botão Retornar ação.
- [x] App consultora: "Reenviar cobrança pelo Whats" em vendas aguardando pagamento.
- [x] Remessas: consultoras com maleta + maletas no topo.
- [x] Qualidade › Trocas: envio pelos Correios (ida) igual à maleta.

## Pacote 0412 — captação obrigatória (27/11; sem publicação)
- [x] Prioridade: Isabella 9234 no campo principal e Nova maleta; correção compatível com tela publicada, perfis equivalentes de Ketllin/Thalia testados.
- [x] Aplicar teste, crédito e documentos obrigatórios, preservando isenções e carteiras.
- [x] Integrar checklist, documentos após DISC e aprovação do representante; Documentação não conta como aprovação.
- [x] Validar duas aplicações da migração e testes na bancada isolada.
- [x] Conferir 13 agendamentos e segredos; Lara desligada; provas e texto comercial entregues.
- [ ] Consulta real bem-sucedida na Assertiva — fornecedor ainda retorna recusa de acesso; cinco pendências com erro de crédito.
- [ ] Publicar novas telas do 0412 — aguarda aprovação do Diego; correção de compatibilidade da montagem já aplicada no Cloud.

- [x] 1. Asaas: celular sem 55 (envio + conferência diária + varredura + reenvio de avisos)
- [x] 2. Abertura: várias aberturas guardadas, lista "Aguardando assinatura" do servidor, faixa some quando assina
- [x] 3. Representante: 2ª maleta para a mesma consultora
- [x] 4. Promissória na entrega em mãos: ZapSign ou papel A4 (não bloqueia)
- [x] 5. Montagem: sugestão = média de peças enviadas nas últimas 3; escolha gravada na maleta
- [x] 6. Ficha completa da candidata para o representante
- [x] 7. PDF "Como instalar o app no celular"

# Anéis aro 4–30 (19/11)
- [x] Leitor aceita aro com 2 e 1 dígito, base/referência pergunta o aro, código duplo pergunta o anel
- [x] Grade de aros na ficha do anel (LAN0353 gerada 04–30)
- [x] Testes isolados e prints de prova

# Melhorias críticas 19/11 (4 etapas)
- [x] E1. Busca de maleta por nome/código da consultora (Qualidade, Remessas, dentro da remessa)
- [x] E1. Busca de peça por referência (LAN...) em todos os buscadores de peças
- [x] E1. Código da consultora ao lado do nome nas telas da equipe
- [x] E1. Referência sempre junto do nome da peça (app da consultora, maleta e demais telas)
- [x] E2. "Acrescentar peças" no topo da maleta + seção "Peças extras do ciclo"
- [x] E2. Investigar peças extras sumidas MAL-00467 (Isabela)
- [x] E2. Baixa no app só a partir de 10 dias antes do acerto; desfazer MAL-00607 e MAL-00545
- [x] E2. Data de acerto obrigatória ao criar/editar remessa (tela e banco)
- [x] E2. Gravar acerto 11/01/2027 nas remessas 930 e 932 (estavam sem data)
- [x] E1b. Referência junto da peça: notas fiscais, Central de Vendas, indicações, escolha do aro
- [x] URGENTE. Peças extras: sem confirmação; vão direto para a maleta e o aceite da consultora é automático
- [x] Montagem "Ver por categoria": colunas de banho na tabela de mais vendidas
- [x] App da consultora: botão pequeno "Compartilhar vitrine" na tela inicial (celular)
- [x] E3. Pedidos da consultora no app não entram no Contas a Receber até a cliente pagar
- [x] E3. "Nova maleta" direta (sem praça/representante): data de acerto + responsável
- [x] E3. Cancelar todos os pré-acertos fechados pela consultora no app (Pix gerado sem querer), sem mexer nos pagos
- [x] E3. Duas maletas da mesma remessa e mesmo acerto: unidas no app/vitrine da consultora (Graziella 8335), separadas para a Lardan
- [x] E3. Tela de remessas: mesma consultora com 2 maletas vira 1 linha que abre as duas
- [x] E3. App da consultora: editar venda (peças e forma de pagamento) enquanto não paga
- [x] Cobranças: ao entrar no menu, aba Kanban sempre selecionada (todos os usuários)
- [x] App da consultora: "Nova venda" e "Divulgar" (antigo Compartilhar vitrine) lado a lado, dois botões quadrados no início
- [x] App da consultora: tirar o cartão "Vendidos" do início; botão "Pedidos" da barra de baixo vira "Minhas vendas" (mesma função)
- [x] E4. Relatório de acertos por período (praça/representante), A4 com logo e linhas de anotação

## Rodada 19/11 tarde — relatório e Nova maleta
- [x] Relatório de acertos: modo "Geral" (maletas diretas, sem representante/praça)
- [x] Relatório de acertos: escolher um representante ou praça específico (ex.: Daniel) e listar só os dele; poder trocar de representante
- [x] Botão "Nova maleta" para todas as colaboradoras (inclusive as de carteira), com prova de abrir e montar

# Baixa manual de cobrança Asaas (20/11)
- [x] Botão "Pago por outra forma" na gaveta da cobrança Asaas em A Receber (total ou parcial)
- [x] Cobrança sem título no Lardan (SmallData) ganha título oficial antes da baixa, só sem dívida antiga em aberto
- [x] Parcial: cancela no Asaas, saldo fica no título, Larissa lança a nova cobrança (sem aviso falso de "excluída")
- [x] Corrigir conferência de permissão das ações Asaas (bloqueava todos desde 0310)
- [x] Provas em bancada + texto e imagens para a Larissa (Natalia total; Cristina parcial R$ 260,00, saldo R$ 242,10 p/ 25/11)
- [ ] Lançar as baixas reais de Natalia (total) e Cristina (R$ 260,00) — aguarda a Larissa escolher conta e data na tela

# Financeiro, remessas e captação (22/11, 4 etapas)
- [x] E1. Recebimento de consultora já classificado (3.1.1 + centro de custo Comercial), sem aviso nem confirmação
- [x] E1. Liquidar/cancelar dívida de consultora (Financeiro e cockpit), motivo obrigatório, registro de quem fez, cancela no Asaas na hora
- [x] E1. Reconferir no Asaas: cobrança paga/excluída lá baixa no Lardan (caso Luciana Batista Saraiva)
- [x] E2. Remessas: aba "Maletas individuais" (sem remessa/representante) com buscador; saem da lista normal
- [x] E3. App do representante: reprovar candidata (motivo) + aba "Reprovadas"; vai para Reprovados no CRM
- [x] E4. Conciliação por CPF (OFX Santander): mesa já monta a baixa (parcial na última) quando o CPF é de um único cadastro; pessoa confirma

# Transferências entre contas e espelho Asaas (23/11)
- [x] Mesa: opção "Transferência entre contas" (cria a transferência e confere as duas linhas, sem conta a pagar/DRE)
- [x] Pareamento automático Asaas × bancos a cada 10 min (CNPJ/razão social nos dois extratos, par único) + botão "Procurar agora"
- [x] Quadro "Transferências entre contas da empresa" no extrato: feitas, aguardando a outra conta, desfazer com motivo
- [x] Rastreio do espelho: transferências antigas conferidas (73 linhas, todas com lançamento); pendências restantes listadas ao Diego
- [ ] 33 cobranças excluídas direto no Asaas com dívida aberta no Lardan — aguarda a Larissa decidir uma a uma (painel de diferenças)
- [ ] 30 Pix recebidos no Asaas sem cadastro identificado (R$ 7,9 mil) — aguarda a Larissa indicar a pessoa

## Cancelamento planilha FATURAS_A_CANCELAR (Daniel, 23/11)
- [x] 62 cobranças antigas só no Asaas canceladas
- [x] Cancelar abertas no Asaas e títulos no Lardan (pagas preservadas)
- [ ] 2 com pagamento parcial (Melissa 8051, Benilde 5243) aguardam decisão

# Colaboradoras 24/11
- [x] Login por código ou nome de acesso (par aparece ao digitar)
- [x] Abas da ficha em 2 linhas
- [x] Thalia e Ketllin com toda a rede + aba "Praças e representantes"
- [x] Ficha de cliente final só com abas de cliente
- [x] Busca de clientes rápida (sem acento/maiúsculas)
- [x] Aba Compras da cliente: erro + consultora

# Correções críticas aprovadas — 25/11 (execução por etapas)
- [x] E1. Soltar linha Santander SANT20261028011 presa a baixa estornada; preservar caixa e histórico
- [ ] E1. Ligar a linha Santander ao título 2026-027440 — aguarda o clique final do Financeiro em "Ligar"
- [x] E1. Detectar Pix/TED na Mesa sem sobrescrever escolha manual ou classificação de título existente
- [x] E1. Conciliar recebimento judicial com alvará do acordo, sem duplicar título/recebimento
- [ ] E1. Jheniffer: R$ 302,63 + R$ 10,38 de juros prontos na Mesa — aguarda a confirmação final do Financeiro
- [x] E1. Testes isolados, conferência autenticada e imagem com texto comercial
- [x] E2. Danilo mover cards somente; origem das ações vencidas; coluna de acordos atrasados
- [x] E3. Banho na ficha, valores herdados de variantes e foto específica da variante
- [x] E4. Cadastros existentes aprovados e consultoras ativas somente com maleta em mãos, sem bloquear montagem

# Lara no WhatsApp — pacote 0402_2 (26/11)
- [x] Aplicar banco, servidor e aba Conversas com a Lara desligada por padrão
- [x] Validar roteiro, fluxo, permissões, IA e recusa de chamadas sem autenticação
- [x] Agendar /api/public/lara/processar a cada minuto
- [ ] Confirmar {"ok":true} após publicação — aguarda aprovação do Diego
- [ ] Credenciais da Meta: dois IDs salvos; token, chave do app e PIN aguardam o Diego; frase do webhook será gerada na etapa de publicação
- [ ] Cadastrar webhook na Meta, ativar número e enviar modelos — aguarda publicação e credenciais
- [x] Manter somente na prévia, sem publicação

# Pacote 0407 — decisão imediata e DISC (27/11)
- [x] Aplicar as quatro alterações, sem migração e sem publicação
- [x] Testar decisão imediata, reserva de 3 minutos e retorno à rotina (61 testes; sem consulta real)
- [x] Conferir e documentar todos os agendamentos existentes (13 ativos)
- [x] Registrar provas e limitações da validação (tela real isolada; consulta externa completa não verificada)

## 27/11 — Plano do Daniel (prévia, não publicado)
- [x] Visão geral sem atalhos/catálogo/auditoria + histórico unificado SmallData + Lardan
- [x] Canceladas somem das listas (ficam na auditoria)
- [x] Remessa: informação do acerto dentro da maleta; painel só para quem ficou sem maleta
- [x] Cobrança: Débitos e fiados juntos
- [x] Correios: maleta vira individual e acerto = entrega + 30 dias
- [x] Financeiro: Acertos dos representantes (histórico 2026 carregado)

## 02/12 — Pacote 0444: módulo Acertos
- [x] Integrar módulo e migração preservando carteira, comissão, caixa e regras atuais.
- [x] Validar acertos agrupados, pagamentos e permissões: 57 testes isolados e 5 testes de cartão, sem falhas.
- [x] Conferir botões em Remessas e no app do representante; imagens reais e texto em /mnt/documents/provas-acertos-0444.
- [x] Preparar publicação autorizada pelo Diego após testes e conferência de segurança; acompanhar resultado da publicação.

## 02/12 — Pagamento combinado do acerto
- [x] Pix + dinheiro ou cheque na tela compartilhada da equipe e representante, preservando saldo e custódia.
- [x] Testes isolados, validação visual com dados isolados e leitura após recarga; sem cobranças reais de teste. Melhorias de tela ainda não publicadas.

## 03/12 — Pacote 0450: Central de Relatórios
- [x] Integrar Central completa preservando motores, permissões, dados e alterações recentes.
- [x] Conferir cheque Dagla sem lançamento de caixa ou alteração de baixa.
- [x] Logo e identificação na impressão de todos os relatórios; página no rodapé.
- [x] Testes isolados e conferência autenticada das sete abas com provas.
- [ ] Publicar — aguarda autorização específica do Diego para 0450.

## 03/12 — Recompra do mesmo fornecedor (cadastro de produtos)
- [x] Referência do fornecedor ao lado do código legado, pesquisável, com aviso "já existe, quer dar entrada nela?"
- [x] Entrada de compra com histórico (só compra e custo; estoque continua pelo leitor de entrada — Diego, 03/12)
- [x] Custo médio ponderado automático e último custo pago
- [x] Alerta de margem mínima
- [x] Vínculo entre cadastros da mesma referência do fornecedor e arquivar o antigo sem estoque
- [x] Testes isolados e provas com telas
- [ ] Publicar as telas — aguarda autorização do Diego
- [ ] Daniel: definir a margem mínima e cadastrar o Lucas em Fornecedores

- [x] Fiado antigo repetido (caso Patricia 7890): aviso na ficha financeira para o Daniel decidir (0469). Falta só o Daniel escolher na ficha dela; nada foi alterado no saldo.
- [ ] Escolha de aro na impressão: ainda não entra nos botões de etiquetas do Pedido de compra (lá a etiqueta sai da peça já vinculada).

## 10/12 — Pacote 0499/0500: bip do acerto, consultoras da praça e transferência completa
- [x] Acerto: lê a peça por código de barras (zeros na frente, "U" de unidade só fora de anel), referência, código antigo e base do anel; avisa que peça é e em que maleta da remessa está quando não é da lista.
- [x] Remessa: lista só com consultoras da praça + botão "Procurar em outra praça".
- [x] Transferir maleta pronta escolhendo remessa/praça e consultora (etiqueta, pedido e representante seguem o destino; carteira da anterior não vai junto).
- [x] 12 testes isolados novos + regressão; provas em /mnt/documents/provas-bip-acerto-transferencia-0499.
- [ ] Publicar — aguarda o Diego.
- [ ] Maleta 928 (Edlaine, remessa 941): sistema tem 50 peças bipadas na montagem; as peças a mais da bolsa física precisam ser conferidas pelo Daniel (extra na ficha ou peça de outra maleta).

## 10/12 — Acerto: cartão na maquininha, finalizar, Fatura e instruções
- [x] Cartão de crédito na maquininha no lugar do link de cartão do Asaas (0507).
- [x] Botão de finalizar no fim da tela de acerto depois de escolher a forma de pagamento.
- [x] Trocar o nome "Pix a prazo" por "Fatura".
- [x] Tirar as instruções de uso da tela de acerto.
- [ ] Publicar — aguarda o Diego.
- [ ] Lista para o Daniel de cartões da maquininha a conciliar (hoje aparecem no acerto e no histórico do título) — aguarda o Diego dizer se quer.

## 10/12 — Acerto finalizado e acesso ao PDV (0509)
- [x] Acerto finalizado: só conferência das formas de pagamento + Remarcar peças; nada de lançar/retirar pagamento.
- [x] Só o Master reabre acerto finalizado, com motivo e registro no histórico (resposta do Diego 10/12).
- [x] PDV: colaboradoras entram com código de acesso + senha na loja liberada; quem já está no sistema abre sem senha.
- [x] Testes, prints e provas.

## 10/12 — Captação destravada (0511)
- [x] Entrada do teste leve, DISC de 8 para 4 telas.
- [x] 3 fotos (sem frente da casa); comprovante em nome de outra pessoa só avisa; conferência só segura por nome/CPF.
- [x] Score mínimo 18–31 anos: 690 → 500 (resposta do Diego 10/12).
- [x] Reavaliar as candidatas do site paradas só pelo score (resposta do Diego 10/12).
- [ ] Publicar — aguarda o Diego.
- [ ] Modelo da Lara no WhatsApp ainda fala em 4 fotos e frente da casa — aguarda o Diego dizer se mando o texto novo para aprovação da Meta.
- [ ] 14 aprovadas paradas na conferência de documentos pela regra antiga — aguarda o Diego dizer se reconfiro pela regra nova (sai contrato para quem passar).

- [x] E-mail das contas a pagar (Diego, 10/12 17:45): no topo "vencem hoje"; depois vencidas e as que vencem amanhã; enviar um agora para lardansemijoias@gmail.com e diegomarciano1987@gmail.com.

## 11/12 — Extras, data de acerto e telefone
- [x] Alterar entrega de extras sem refazer lançamento.
- [x] Master altera data individual com motivo e histórico.
- [x] Telefone ao lado do nome em Captação aprovadas de Remessas.
- [x] Testes isolados e prints; não publicar.

## 11/12 tarde — Estoque comercial na ficha do produto e troca de maleta entregue por engano (0529)
- [x] Chave "Estoque comercial" no topo da ficha do produto; saldo e próximas compras vão para o Estoque comercial; selo na lista de Produtos.
- [x] "Trocar maleta entregue por engano" na tela da maleta (só Master), com prévia, motivo e aceite acompanhando a maleta certa.
- [x] 19 testes novos na bancada isolada + 54 das mesmas áreas; prints.
- [ ] Publicar para valer no site.
- [ ] Não conferido: ligar a chave num produto real e trocar uma maleta real (falta o número das duas maletas).

## 11/12 — Fechamento do acerto: remarcação obrigatória e boletos em aberto (0530)
- [x] Etapa 2: "Teve / Não teve remarcação" obrigatório; "Teve" escolhe as peças e remarca junto com o fechamento.
- [x] Boletos em aberto com juros e multa, caixa de seleção, total em aberto; pagar junto (tudo agora, ou parte agora + uma fatura/Pix com o restante); boleto marcado cancelado no Asaas.
- [x] Botão de tema no app do representante (voltar ao vidro escuro).
- [x] 6 testes novos na bancada isolada + 47 das áreas vizinhas; prints.
- [ ] Publicar para valer no site.
- [ ] Diego confirmar: multa de 20% na configuração da Cobrança; e onde o vidro escuro aparece desligado (não reproduzido aqui).
- [ ] Não conferido: pagamento junto com uma consultora real (cancelamento de boleto de verdade no Asaas).

## 11/12 15h — Maletas individuais juntas e botão de acesso para colaboradoras
- [x] Maletas individuais: juntar as maletas da mesma consultora (caso Mikellen, MAL-00930 e MAL-00931) e liberar passar duas maletas.
- [x] Botão "Liberar acesso ao aplicativo" na tela da maleta tem de aparecer para as colaboradoras (Diego, 15h19).
- [x] Diego respondeu (15h21): "passar duas maletas" = botão de abrir a 2ª maleta na própria lista de Maletas individuais.
- [ ] Publicar para a lista agrupada aparecer no site (o acesso das colaboradoras já vale).
- [ ] Não conferido: uma colaboradora de verdade clicando no botão; abrir a 2ª maleta real pela lista.
