# Evidências do protótipo — Mãos Unidas Gestão

Capturas geradas por `scripts/capturar-telas.mjs` no Modo Demonstração (celular 390×844), somente com dados fictícios.

| Envio | Arquivo |
| ----- | ------- |
| Tela 1 | `tela-1-inicio.png` |
| Tela 2 | `tela-2b-familia-selecionada.png` (alternativa: `tela-2a-busca-familias.png`) |
| Tela 3 | `tela-3a-entrega-aprovada-fefo.png` (complemento: `tela-3b-entrega-bloqueada.png`) |

---

## Descrição funcional da Tela 1 — Início

A tela inicial é a primeira coisa que coordenadora e voluntários do Instituto Mãos Unidas do Bairro veem após o login no celular, em pé no galpão e muitas vezes sem internet. Ela responde a três perguntas: estou sincronizado?, qual é o meu turno? e o que faço agora?

No topo ficam o nome da solução ("Mãos Unidas Gestão"), a saudação com o perfil ("Olá, Ana Paula Silva (Coordenadora)") e o botão "Sair", que encerra a sessão e apaga os dados sensíveis do aparelho. Logo abaixo, o selo de conexão informa o estado ("Modo Offline Ativo — 2 registros aguardando sincronização"). O card "Próximo Turno" mostra "Sábado, 08h às 12h — Entrega de Cestas (6 voluntários confirmados)" e o botão "Confirmar Minha Presença" registra a presença em um toque (RF04).

Em seguida vêm os três atalhos principais:
- **Registrar Entrega de Cesta** leva à Tela 2 (RF01/RF02).
- **Estoque e Validades (FEFO)** traz o alerta "1 lote vence em até 7 dias" (RF03).
- **Escala de Voluntários** abre os turnos (RF04).

Em "Mais opções" estão "Famílias Cadastradas" e "Voluntários" (este só para a coordenação), e o rodapé resume o mês: "Atendidas em Dezembro/2026: 1 de 2 famílias ativas".

A função prioritária, entregar a cesta, é o primeiro atalho, em azul cheio e com o maior destaque visual; os demais atalhos têm fundo branco. Recursos de acessibilidade (RNF04):
- hierarquia com um único título h1;
- texto de no mínimo 16 px;
- contraste AA (texto branco sobre #1d4ed8 ≈ 6,7:1);
- áreas de toque de 48 a 56 px, com 12 px entre elas;
- ícones com rótulo de texto e estados que não dependem só da cor;
- foco visível de 3 px e link "Pular para o conteúdo".

O teste automático axe não encontrou violações e o Lighthouse deu nota 100 de acessibilidade.

---

## Descrição funcional da Tela 2 — Registrar Entrega de Cesta

Esta tela executa a funcionalidade central: entregar a cesta à família certa, uma vez por mês. Ela ataca diretamente a dor do parceiro: famílias que retiravam duas vezes no mesmo mês enquanto outras ficavam sem, por causa de listas impressas desatualizadas.

A sequência de uso é esta:
1. O voluntário digita no campo "Buscar família por nome ou CPF parcial". A instrução abaixo dele diz: Ex.: "Maria José" ou "482.914". A lista filtra na hora, sem diferenciar acentos ou maiúsculas, e funciona offline.
2. Cada família aparece como um cartão tocável com nome, CPF mascarado (***.482.914-**), bairro, número de moradores e um selo de situação. "Status: Ativa" vem com ícone de check; "Última entrega: 04/12/2026" vem com ícone de relógio.
3. Ao tocar no cartão, o bloco "Família selecionada" confirma responsável, CPF e bairro, e oferece "Observação (opcional)" (até 280 caracteres).
4. "Confirmar Entrega de Cesta" (56 px) grava a entrega e leva à Tela 3: "Cesta Registrada com Sucesso" ou "Entrega Bloqueada".
5. Para desistir basta tocar em "Voltar ao Início"; nada é gravado. Se a família não existe, "Cadastrar Nova Família" abre o formulário, que tem nome, CPF e bairro obrigatórios, e telefone opcional.

Requisitos atendidos:
- **RF01:** cadastro único. O CPF completo vira hash, só a máscara é exibida, e um CPF repetido é bloqueado.
- **RF02:** trava de 1 cesta por família por mês (AAAA-MM), no aparelho e no banco, que recalcula o mês e rejeita a duplicidade.

Segurança e proteção de entradas (RNF01/RNF02):
- login obrigatório (Route Guard) e RLS com auth.uid();
- a entrega é registrada sempre em nome de quem está logado;
- validação dupla: formulário Angular e constraints SQL;
- textos com < ou > são recusados contra XSS;
- o CPF completo nunca é salvo nem enviado.

Barreiras de uso reduzidas:
- rótulos persistentes acima dos campos, em vez de placeholder;
- busca com fonte de 18 px;
- ordem de foco igual à ordem visual;
- erros em português, abaixo do campo, ligados por aria-describedby;
- botões de 48 a 56 px, fáceis de tocar em pé e com pressa.

---

## Descrição funcional da Tela 3 — Resultado e alertas FEFO

A Tela 3 mostra o resultado da entrega e os alertas de validade do estoque. Quem a consulta é o voluntário que registrou a entrega, e ela apoia duas decisões: entregar ou não a cesta, e quais itens tirar primeiro da prateleira.

O resultado aparece em um destes dois estados:
- **Aprovada:** "Cesta Registrada com Sucesso — Maria José da Conceição — 06/12/2026 (Salvo offline)", com a próxima retirada liberada a partir de Janeiro/2027.
- **Bloqueada:** "Entrega Bloqueada: família já retirou cesta neste mês — Severina Oliveira Santos já recebeu cesta em Dezembro/2026", com a data da última entrega. O voluntário não entrega a cesta.

Abaixo, "Alertas de Validade do Estoque (FEFO)" lista os lotes do vencimento mais próximo para o mais distante, com a instrução "retire primeiro os itens do topo":
- Leite em Pó: vence em 4 dias (vermelho);
- Feijão Carioca: vence em 15 dias (amarelo);
- Arroz Branco: vence em 45 dias (verde).

As ações seguintes são "Nova Entrega" (volta à Tela 2, mantendo o fluxo em ciclo durante o mutirão), "Voltar ao Início" e "Ver estoque completo", que leva à tela de estoque com cadastro de lotes e baixa.

Acessibilidade (RNF04): a cor nunca é o único sinal. Cada estado combina quatro pistas:
- **Texto explícito:** "Vence em 4 dias", "Entrega Bloqueada", "Registrada com Sucesso".
- **Ícone com forma própria:** octógono com "!" (crítico), triângulo com "!" (atenção), círculo com check (normal), círculo com "X" (bloqueio). Daltônicos e telas com reflexo do sol distinguem pela forma.
- **Borda lateral grossa** colorida em cada cartão.
- **Ordem da lista**, que já indica a prioridade.

O título do resultado recebe o foco e é anunciado pelo leitor de tela, e o contraste de todos os selos atende a WCAG AA.

Essa decisão reduz a barreira de um público com baixa familiaridade digital, que trabalha com pressa e com iluminação variável. Ela se liga ao ODS 2 dentro do contexto do projeto:
- **Meta 2.1:** a trava mensal distribui as cestas de forma equitativa entre as cerca de 120 famílias atendidas.
- **Meta 12.3:** o alerta FEFO faz sair primeiro o que vence antes, reduzindo o desperdício de alimentos doados no estoque do Instituto.
