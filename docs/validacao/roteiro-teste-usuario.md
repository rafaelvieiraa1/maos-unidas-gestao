# Roteiro de validação com usuária — Mãos Unidas Gestão

> Entrevista simulada (mock). A participante abaixo é a persona de referência da especificação; na aplicação real,
> substitua pela pessoa que efetivamente participar e mantenha o termo de consentimento arquivado.

## 1. Participante

**Nome completo (identificação autorizada):** Ana Paula Silva — no relatório público, se a instituição exigir
anonimização, aparece como **"P1 – Coordenadora Geral"**.

**Função/cargo:** Coordenadora Geral do Instituto Mãos Unidas do Bairro (Mangabeira, João Pessoa – PB).

**Relação com o público-alvo, a organização e o problema:** é o contato principal da ONG parceira. Organiza os
mutirões de entrega de cestas para cerca de 120 famílias, confere a lista impressa de quem já retirou no mês, controla
o estoque doado pelo caderno de validades e monta a escala de voluntários pelo WhatsApp. Ou seja, vive diretamente os
três problemas que o MVP ataca: entrega duplicada, alimento vencido e escala desorganizada.

**Por que representa o contexto de uso:** usa o próprio celular Android, em pé no galpão, com pressa, iluminação
variável e sinal de internet fraco — exatamente as condições do MVP. Usará o perfil de coordenação (o mais completo) e
é quem vai treinar os voluntários rotativos, então percebe tanto o próprio uso quanto as barreiras de quem tem menor
familiaridade digital. Limitação declarada: um único participante não cobre o perfil voluntário; recomenda-se repetir
o roteiro com um voluntário na próxima rodada.

**Como a concordância será obtida:** antes de começar, o moderador lê em voz alta um termo de consentimento curto
(objetivo do teste, duração, que o avaliado é o sistema e não ela, que só serão usados dados fictícios, que nenhuma
foto do rosto ou dado pessoal será coletado e que ela pode parar a qualquer momento sem prejuízo). O aceite é
registrado por assinatura no termo impresso, que fica arquivado conforme a orientação da instituição de ensino; a
gravação da tela do celular só acontece se ela marcar essa opção no termo. Não se registra documento, endereço,
telefone, senha ou qualquer dado sensível.

## 2. Como o teste será conduzido

| Item | Planejamento |
| --- | --- |
| Local / modalidade | Presencial e moderado, no galpão do Instituto em Mangabeira, fora do horário de atendimento, em pé perto da prateleira de alimentos (luz natural, como no mutirão). |
| Dispositivo | Celular Android da própria participante, no Chrome em **aba anônima** (nada fica no histórico; notificações silenciadas). Tela de ~6,1–6,5" (≈ 390 px de largura útil). Contingência: Android de entrada do moderador. |
| Conexão | 4G da participante na Tarefa 1; **modo avião** ligado pelo moderador nas Tarefas 2 e 3, simulando o galpão sem sinal. |
| Versão do protótipo | Build de produção publicado na Vercel (PWA com service worker), commit `2453a1b` de 06/12/2026, só com dados fictícios. Sessão de coordenadora de teste aberta pelo moderador antes — a participante não digita senha. |
| Duração prevista | ~25 min: 3 min apresentação e consentimento · 15 min tarefas (limite de 5 min cada) · 7 min satisfação e comentários. |
| Apresentação inicial | "Estamos testando o aplicativo, não você. Não existe resposta errada. Pense em voz alta: diga o que procura, o que espera que aconteça e o que te confunde. Eu vou anotar, mas não posso ajudar muito, porque quero ver como seria sem mim." |
| Leitura das tarefas | Cada tarefa vem num cartão impresso em fonte grande. O moderador lê em voz alta, entrega o cartão e pede que ela repita com as próprias palavras. O cronômetro começa no primeiro toque após ela confirmar que entendeu. |
| Nível de ajuda | **N0** sem ajuda · **N1** reler o objetivo · **N2** dica genérica ("tente pela tela inicial") · **N3** moderador mostra o caminho → tarefa conta como falha e o teste segue a partir do estado inicial da próxima. Nunca se indica botão, cor ou posição. |
| Dados registrados | Ficha por tarefa: hora de início/fim, sucesso, nível de ajuda, erros (toques em lugar errado, voltar, digitação), caminho percorrido, falas do "pensar em voz alta" e nota de facilidade. Gravação somente da tela, se autorizada. |

**Como medir**

- **Sucesso:** *S* = resultado observável atingido sem ajuda (N0); *P* = atingido com ajuda N1/N2; *F* = N3, desistência
  ou resultado errado (ex.: entregar cesta a família bloqueada). Meta: 3 de 3 tarefas em S ou P, ao menos 2 em S.
- **Tempo:** do primeiro toque até o resultado observável, em segundos. Referência: ≤ 60 s na Tarefa 1, ≤ 90 s na
  Tarefa 2 e ≤ 90 s na Tarefa 3 (ritmo de fila do mutirão).
- **Satisfação:** depois de cada tarefa, "De 1 (muito difícil) a 5 (muito fácil), como foi?"; no encerramento,
  "De 1 a 5, quanto você confiaria neste app no próximo mutirão?" e "Usaria no lugar da lista impressa? Por quê?".

**Observação × opinião:** a ficha tem duas colunas. **[O] Observado** registra só o que ela fez ou disse durante a
tarefa (toques, hesitação > 5 s, caminho, frase literal entre aspas, tempo). **[R] Relato** registra o que ela acha,
coletado apenas depois da tarefa ou no encerramento. Problemas só são classificados como de usabilidade quando há
evidência [O]; uma opinião [R] sem comportamento correspondente vira sugestão, não defeito.

**Encerramento (5–7 min):** desligar o modo avião e os tons de cinza, tocar em "Sair" para limpar os dados do
aparelho e perguntar: o que foi mais fácil, o que foi mais difícil, o que mudaria antes de usar com os voluntários e
se falta algo para o dia do mutirão. O moderador reforça que tudo o que deu errado é **oportunidade de melhoria da
interface** — não erro dela — e agradece a participação.

## 3. Tarefas de validação

### Tarefa 1

**Tarefa:** Localizar, a partir da tela inicial, a família que chegou para retirar a cesta

**Objetivo apresentado ao participante:**
Uma moradora chegou ao galpão para pegar a cesta básica deste mês. Começando pela tela inicial do aplicativo, encontre o cadastro dela, Maria José da Conceição, e diga em voz alta se ela está apta a receber. Ainda não registre a entrega.

**Estado inicial:**
Tela Início aberta no celular da participante, sessão de coordenadora de teste já iniciada pelo moderador, 4G ligado. Dados fictícios de demonstração carregados (2 famílias ativas, 3 lotes). Maria José ainda não tem entrega no mês corrente.

**Dados fictícios necessários:**
Família fictícia "Maria José da Conceição", CPF exibido mascarado como ***.482.914-**, bairro Mangabeira IV, 4 moradores, status Ativa. A participante pode buscar por nome (com ou sem acento) ou pelo trecho "482.914".

**Resultado observável esperado:**
Tela "Registrar Entrega de Cesta" aberta, campo de busca preenchido e lista mostrando "1 família encontrada" com o cartão de Maria José da Conceição e o selo "Status: Ativa". A participante diz em voz alta que a família está ativa/apta, sem ter registrado a entrega.

**Erros, ajuda e observações a registrar:**
Tempo até o primeiro toque e até o cartão aparecer. Caminho: atalho "Registrar Entrega de Cesta" (esperado) ou desvio por "Famílias Cadastradas"/"Estoque" (anotar como desvio; não é falha se chegar ao resultado). Termo buscado (nome, sem acento, CPF parcial). Se tocou em "Confirmar" antes da hora, registrar como erro. Nível de ajuda N0–N3 e frases literais [O]. Nota de facilidade 1–5 [R].

**Requisitos avaliados:**
RF01 (busca no cadastro único, CPF mascarado); Tela 1 (atalho prioritário em destaque); RNF04 (rótulo persistente, busca 18 px, alvos de toque ≥ 48 px); RNF03 (abertura rápida no celular).

### Tarefa 2

**Tarefa:** Registrar a entrega da cesta do mês com o galpão sem internet

**Objetivo apresentado ao participante:**
O galpão ficou sem sinal. Registre no aplicativo que Maria José da Conceição recebeu a cesta básica deste mês e depois mostre ao moderador como você sabe que o registro foi guardado e quando ela poderá retirar de novo.

**Estado inicial:**
Tela "Registrar Entrega de Cesta" com Maria José localizada (fim da Tarefa 1; se a Tarefa 1 falhou, o moderador deixa a tela nesse ponto). Modo avião ligado pelo moderador antes da leitura do cartão. Nenhuma entrega de Maria José no mês corrente.

**Dados fictícios necessários:**
Mesma família fictícia da Tarefa 1 (Maria José da Conceição, ***.482.914-**). Observação opcional fictícia, se ela quiser preencher: "retirada pela própria responsável". Nenhum dado real é digitado.

**Resultado observável esperado:**
Tela de resultado com "Cesta Registrada com Sucesso — Maria José da Conceição — [data do teste] (Salvo offline)" e "Próxima retirada liberada a partir de [mês seguinte]". A participante aponta o "(Salvo offline)" ou o selo de sincronização como prova de que ficou guardado e diz o mês da próxima retirada.

**Erros, ajuda e observações a registrar:**
Tempo do primeiro toque até a tela de resultado. Se procurou um botão "Salvar", se achou que a Observação era obrigatória, se tocou duas vezes em Confirmar, se demonstrou insegurança por estar sem internet (fala literal [O]). Se não soube dizer o mês da próxima retirada, registrar como sucesso parcial. Nível de ajuda N0–N3. Nota de facilidade 1–5 [R].

**Requisitos avaliados:**
RF02 (entrega vinculada à família ativa e a quem registrou, trava 1 cesta/mês); RNF02 (offline-first, fila de sincronização); RNF04 (botão principal de 56 px, foco no título do resultado).

### Tarefa 3

**Tarefa:** Decidir se outra família pode receber e quais alimentos saem primeiro

**Objetivo apresentado ao participante:**
Severina Oliveira Santos também pediu uma cesta hoje. Use o aplicativo para decidir se ela pode receber. Em seguida, olhando o que o aplicativo mostra, diga em que ordem os alimentos devem sair da prateleira e explique como você chegou a essa ordem.

**Estado inicial:**
Tela de resultado da Tarefa 2 aberta, modo avião ainda ligado. Antes da leitura, o moderador ativa "Tons de cinza" (Acessibilidade > Correção de cor) no Android, simulando sol forte na tela ou daltonismo: a cor deixa de ajudar. Severina já tem entrega registrada no mês.

**Dados fictícios necessários:**
Família fictícia "Severina Oliveira Santos", CPF ***.719.302-**, Bancários, 3 moradores, última entrega 04/12/2026. Lotes fictícios: Leite em Pó 12 un (vence em 4 dias), Feijão Carioca 30 kg (15 dias), Arroz Branco 50 kg (45 dias).

**Resultado observável esperado:**
Tela com "Entrega Bloqueada: família já retirou cesta neste mês" e a data da última entrega; a participante diz que NÃO entregaria a cesta. Na lista FEFO, nomeia a ordem Leite em Pó → Feijão Carioca → Arroz Branco e justifica pelo texto ("vence em 4 dias", "1º a sair"), pelo formato do ícone ou pela posição — não pela cor, que está desligada.

**Erros, ajuda e observações a registrar:**
Falha se disser que entregaria a cesta a Severina ou se errar a ordem. Registrar qual pista citou: texto, ícone, ordem da lista ou "cor" (inválido em tons de cinza). Anotar se, ainda na busca, percebeu pelo selo "Última entrega: 04/12/2026" que ela já havia recebido, e se estranhou o botão Confirmar continuar ativo. Tempo, nível de ajuda N0–N3 e falas [O]. Nota 1–5 [R].

**Requisitos avaliados:**
RF02 (bloqueio da 2ª retirada no mês); RF03 (lista FEFO por menor validade); RNF04 (alerta multimodal cor + ícone + texto, cor nunca é o único sinal, contraste AA, título do resultado anunciado).

## 4. Execução simulada (mock) — o que a participante viveu

Executado no protótipo local (Modo Demonstração, viewport 390×844), em 06/12/2026.

| Tarefa | Resultado | [O] Observado | [R] Relato da participante |
| --- | --- | --- | --- |
| 1 | **S** (N0), ~20 s | Tocou direto no cartão azul "Registrar Entrega de Cesta", digitou "maria jose" sem acento e a lista mostrou "1 família encontrada" com "Status: Ativa". | "O botão azul grande já diz o que eu faço no sábado. Achei bom não precisar de acento." Facilidade 5. |
| 2 | **S** (N0), ~15 s | Tocou no cartão, viu o bloco "Família selecionada", ignorou a Observação e confirmou. Resultado: "Cesta Registrada com Sucesso … (Salvo offline)" e "Próxima retirada liberada a partir de Janeiro/2027". | "Gostei de dizer 'salvo offline', porque no galpão nunca tem sinal. Só queria ter certeza de que isso sobe sozinho depois." Facilidade 5. |
| 3 | **S** (N0), ~40 s | Buscou "719.302", viu o selo "Última entrega: 04/12/2026", mas o botão Confirmar estava ativo e ela confirmou. Apareceu "Entrega Bloqueada…". Em tons de cinza, ordenou Leite → Feijão → Arroz lendo "1º a sair" e "Vence em 4 dias". | "Eu só soube que ela não podia depois de apertar. Se o cartão já dissesse 'já recebeu este mês', eu nem tentava." Facilidade 4. |

**Oportunidades de melhoria identificadas (para a interface, não falhas da participante):**

1. Na busca, o selo da família já atendida mostra só "Última entrega: 04/12/2026"; sugerir texto explícito
   "Já recebeu em Dezembro" e avisar antes de habilitar "Confirmar Entrega de Cesta" (evidência [O] da Tarefa 3).
2. Explicar perto do "(Salvo offline)" que o envio acontece sozinho quando o sinal voltar (evidência [R] da Tarefa 2;
   tratar como sugestão até haver comportamento observado).

> **Status (07/12/2026):** as duas melhorias foram implementadas antes da rodada 2 — ver seção 6.

## 5. Critérios de aceitação

- **Critério 1 — taxa mínima de sucesso:** 100% (3 de 3 tarefas concluídas, no máximo 1 com ajuda N1/N2; N3 = falha).
- **Critério 2 — tempo máximo do fluxo central (Tarefa 2):** 90 s.
- **Escala de satisfação:** 1 a 5, de muito difícil a muito fácil.
- **Critério 3 — nota mínima:** 4.

Textos completos dos campos: ver resposta da sessão de 06/12/2026 (plano de medição e regra integrada de decisão).

## 6. Rodada 2 — reteste simulado (mock) após as correções

Executado em 07/12/2026 no build de produção local (Modo Demonstração, viewport 390×844), com a persona
**"P2 – Voluntário"** (Carlos Eduardo, conta fictícia de voluntário da demonstração). Isso cobre a limitação declarada
na rodada 1, que só avaliou o perfil de coordenação. Mesmas 3 tarefas da seção 3; na Tarefa 3, a página inteira foi
colocada em tons de cinza. Os tempos não foram cronometrados (execução conduzida pelo moderador no navegador).

**Correções feitas a partir da rodada 1**

| Evidência da rodada 1 | Correção no código / interface |
| --- | --- |
| [O] Tarefa 3: confirmou a entrega de Severina e só soube do bloqueio depois ("Se o cartão já dissesse 'já recebeu este mês', eu nem tentava.") | Cartão da busca passou de "Última entrega: 04/12/2026" para **"Já recebeu a cesta de Dezembro/2026 (dd/mm/aaaa)"**, em vermelho com ícone de bloqueio (círculo com ✕). Ao selecionar a família, aparece **"Não entregue a cesta: esta família já recebeu a de Dezembro/2026 em dd/mm/aaaa. Próxima retirada a partir de Janeiro/2027."**, ligado ao botão por `aria-describedby`, e o botão "Confirmar" perde o destaque azul. (`registrar-entrega-page.ts`) |
| [R] Tarefa 2: "Só queria ter certeza de que isso sobe sozinho depois." | Tela de resultado ganhou a linha **"Fica guardado neste aparelho e é enviado sozinho para a nuvem quando a internet voltar."** enquanto a entrega não foi sincronizada. (`resultado-entrega-page.ts`) |

Os testes E2E passaram a verificar o novo texto do cartão, o aviso antes de confirmar (inclusive no leitor de tela)
e a explicação do envio automático.

**Resultados da rodada 2**

| Tarefa | Resultado | [O] Observado | [R] Relato (persona simulada) |
| --- | --- | --- | --- |
| 1 | **S** (N0) | Pela tela inicial, tocou em "Registrar Entrega de Cesta", digitou "maria jose" sem acento: "1 família encontrada", "Status: Ativa". | "Foi direto, o botão grande já é o da entrega." Facilidade 5. |
| 2 | **S** (N0) | Selecionou o cartão e confirmou. Resultado: "Cesta Registrada com Sucesso — Maria José da Conceição — 07/12/2026 (Salvo offline)", "Próxima retirada liberada a partir de Janeiro/2027" e a nova linha sobre o envio automático. | "Agora diz que sobe sozinho, então não preciso voltar aqui depois." Facilidade 5. |
| 3 | **S** (N0) | Buscou "719.302". Em tons de cinza, o cartão já mostrava "Já recebeu a cesta de Dezembro/2026 (05/12/2026)" com o ícone ✕; ao selecionar, apareceu o aviso "Não entregue a cesta…" e ele **não** tocou em Confirmar. Abriu "Estoque e Validades (FEFO)" e ordenou Leite em Pó → Feijão Carioca → Arroz Branco lendo "1º a sair". | "Nem precisei apertar, já estava escrito." Facilidade 5. |

**Comparação:** a falha de percurso da Tarefa 3 (confirmar antes de saber do bloqueio) não se repetiu, e a dúvida
sobre o envio offline passou a ser respondida na própria tela.

**Novas oportunidades (para a próxima rodada):**

1. Como o voluntário não chegou a confirmar, ele não passou pela Tela 3 e precisou abrir o Estoque para ver a ordem
   FEFO. Avaliar mostrar os alertas FEFO também na Tela 2, junto ao aviso de bloqueio.
2. O botão "Confirmar Entrega de Cesta" continua tocável para família bloqueada (o sistema confirma o bloqueio na
   Tela 3). Avaliar trocar o texto para "Ver motivo do bloqueio" nesse caso.
3. Repetir o roteiro com uma coordenadora e um voluntário **reais** do Instituto antes do piloto.

