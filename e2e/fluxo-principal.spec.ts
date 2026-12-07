import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * Fluxo linear e cíclico do protótipo (seção 6):
 * Tela 1 → Tela 2 → Tela 3 (aprovada) → Nova Entrega → Tela 3 (bloqueada) → Início.
 * Roda no Modo Demonstração (sem Supabase), com os dados fictícios da especificação.
 */

const errosConsole: string[] = [];

async function entrarComo(page: Page, perfil: 'Ana Paula Silva (Coordenadora)' | 'Carlos Eduardo (Voluntário)') {
  await page.goto('/login');
  await page.getByRole('button', { name: `Entrar como ${perfil}` }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText(`Olá, ${perfil}`)).toBeVisible();
}

async function verificarAcessibilidade(page: Page, tela: string) {
  const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const violacoes = resultado.violations.map((v) => `${tela}: ${v.id} — ${v.help} (${v.nodes.length})`);
  expect(violacoes, violacoes.join('\n')).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  errosConsole.length = 0;
  page.on('console', (msg) => {
    if (msg.type() === 'error') errosConsole.push(msg.text());
  });
  page.on('pageerror', (erro) => errosConsole.push(erro.message));
});

test.afterEach(() => {
  // Nenhuma violação de CSP ou erro de JavaScript em nenhuma tela.
  expect(errosConsole, errosConsole.join('\n')).toEqual([]);
});

test('sem login, qualquer tela redireciona para o login', async ({ page }) => {
  await page.goto('/estoque');
  await expect(page).toHaveURL(/\/login\?retorno=%2Festoque/);
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await verificarAcessibilidade(page, 'Login');
});

test('apresentação pública (/sobre): sem login, acessível e leva à demonstração', async ({ page }) => {
  await page.goto('/sobre');
  await expect(page).toHaveURL(/\/sobre$/);
  await expect(page.getByRole('heading', { level: 1, name: /A cesta certa, para a família certa/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Ver o código/ })).toHaveAttribute('href', 'https://github.com/rafaelvieiraa1/maos-unidas-gestao');
  await verificarAcessibilidade(page, 'Sobre');

  // Passo 3: alterna entre a entrega aprovada e a bloqueada (só a tela visível é anunciada).
  await expect(page.getByRole('img', { name: /Resultado aprovado/ })).toBeAttached();
  await page.getByRole('button', { name: 'Bloqueada' }).click();
  await expect(page.getByRole('button', { name: 'Bloqueada' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('img', { name: /Resultado bloqueado/ })).toBeAttached();
  await expect(page.getByRole('img', { name: /Resultado aprovado/ })).toHaveCount(0);

  // Demonstração de "nada depende só da cor".
  await page.getByRole('button', { name: 'Ver em tons de cinza' }).click();
  await expect(page.getByRole('button', { name: 'Ver com cores' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/Mesmo sem cor: octógono = crítico/)).toBeVisible();
  await verificarAcessibilidade(page, 'Sobre (interações)');

  // Chamada principal → login (modo demonstração) → volta pelo link "Conheça o projeto".
  await page.getByRole('link', { name: 'Testar a demonstração' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('link', { name: 'Conheça o projeto' }).click();
  await expect(page).toHaveURL(/\/sobre$/);
});

test('credenciais erradas mostram mensagem amigável', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('E-mail').fill('ana.paula@maosunidas.example');
  await page.getByLabel('Senha', { exact: true }).fill('senhaErrada1');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'E-mail ou senha incorretos.' })).toBeVisible();
});

test('fluxo completo: Tela 1 → 2 → 3 (aprovada e bloqueada)', async ({ page }) => {
  await entrarComo(page, 'Ana Paula Silva (Coordenadora)');

  // ---------------- TELA 1
  await expect(page.getByText('Olá, Ana Paula Silva (Coordenadora)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(page.getByText('Modo Offline Ativo — 2 registros aguardando sincronização')).toBeVisible();
  await expect(page.getByText(/Sábado, 08h às 12h — Entrega de Cestas \(6 voluntários confirmados\)/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Registrar Entrega de Cesta/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Estoque e Validades \(FEFO\)/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Escala de Voluntários/ })).toBeVisible();
  await verificarAcessibilidade(page, 'Tela 1');

  // Confirmar presença em um toque (RF04) → 7 confirmados.
  await page.getByRole('button', { name: 'Confirmar Minha Presença' }).click();
  await expect(page.getByText('Sua presença está confirmada')).toBeVisible();
  await expect(page.getByText(/\(7 voluntários confirmados\)/)).toBeVisible();
  await expect(page.getByText('Modo Offline Ativo — 3 registros aguardando sincronização')).toBeVisible();

  // ---------------- TELA 2
  await page.getByRole('link', { name: /Registrar Entrega de Cesta/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Registrar Entrega de Cesta' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voltar ao Início' })).toBeVisible();
  const busca = page.getByLabel('Buscar família por nome ou CPF parcial');
  await expect(busca).toBeVisible();

  const maria = page.getByRole('button', { name: /Maria José da Conceição/ });
  await expect(maria).toContainText('CPF ***.482.914-**');
  await expect(maria).toContainText('Mangabeira IV (4 moradores)');
  await expect(maria).toContainText('Status: Ativa');
  const severina = page.getByRole('button', { name: /Severina Oliveira Santos/ });
  await expect(severina).toContainText('CPF ***.719.302-**');
  await expect(severina).toContainText('Bancários (3 moradores)');
  // Validação com usuária: o cartão diz explicitamente que a família já recebeu no mês.
  await expect(severina).toContainText(/Já recebeu a cesta de \p{L}+\/\d{4} \(\d{2}\/\d{2}\/\d{4}\)/u);
  await expect(page.getByRole('link', { name: 'Cadastrar Nova Família' })).toBeVisible();
  await verificarAcessibilidade(page, 'Tela 2');

  // Busca por CPF parcial.
  await busca.fill('482.914');
  await expect(page.getByText('1 família encontrada')).toBeVisible();
  await busca.fill('');

  // ---------------- TELA 3 — aprovada
  await maria.click();
  await expect(page.getByRole('heading', { name: 'Família selecionada' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
  await expect(page).toHaveURL(/\/entregas\/resultado/);
  await expect(page.getByRole('heading', { name: 'Cesta Registrada com Sucesso' })).toBeVisible();
  await expect(page.getByText(/Maria José da Conceição — \d{2}\/\d{2}\/\d{4} \(Salvo offline\)/)).toBeVisible();
  await expect(page.getByText('é enviado sozinho para a nuvem quando a internet voltar')).toBeVisible();

  const itens = page.getByRole('list', { name: /Lotes em ordem de validade/ }).getByRole('listitem');
  await expect(itens).toHaveCount(3);
  await expect(itens.nth(0)).toContainText('Leite em Pó (12 un)');
  await expect(itens.nth(0)).toContainText('Vence em 4 dias');
  await expect(itens.nth(1)).toContainText('Feijão Carioca (30 kg)');
  await expect(itens.nth(1)).toContainText('Vence em 15 dias');
  await expect(itens.nth(2)).toContainText('Arroz Branco (50 kg)');
  await expect(itens.nth(2)).toContainText('Vence em 45 dias');
  await verificarAcessibilidade(page, 'Tela 3 (aprovada)');

  // ---------------- Ciclo: Nova Entrega → Severina → bloqueada
  await page.getByRole('link', { name: 'Nova Entrega' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Registrar Entrega de Cesta' })).toBeVisible();
  await page.getByRole('button', { name: /Severina Oliveira Santos/ }).click();
  // Aviso ANTES de confirmar (antes a voluntária só descobria o bloqueio depois de apertar).
  await expect(page.getByText(/Não entregue a cesta: esta família já recebeu a de \p{L}+\/\d{4}/u)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar Entrega de Cesta' })).toHaveAccessibleDescription(/Não entregue a cesta/);
  await verificarAcessibilidade(page, 'Tela 2 (família já atendida)');
  await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
  await expect(page.getByRole('heading', { name: 'Entrega Bloqueada: família já retirou cesta neste mês' })).toBeVisible();
  await expect(page.getByText(/Severina Oliveira Santos já recebeu cesta em \p{L}+\/\d{4}/u)).toBeVisible();
  await verificarAcessibilidade(page, 'Tela 3 (bloqueada)');

  // Maria agora também está travada no mês.
  await page.getByRole('link', { name: 'Nova Entrega' }).click();
  await page.getByRole('button', { name: /Maria José da Conceição/ }).click();
  await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
  await expect(page.getByRole('heading', { name: /Entrega Bloqueada/ })).toBeVisible();

  await page.getByRole('link', { name: 'Voltar ao Início' }).click();
  await expect(page.getByText('Modo Offline Ativo — 4 registros aguardando sincronização')).toBeVisible();
});

test('cadastro de família sem duplicidade de CPF (RF01)', async ({ page }) => {
  await entrarComo(page, 'Carlos Eduardo (Voluntário)');
  await page.goto('/familias/nova?retorno=entrega');
  await expect(page.getByRole('heading', { level: 1, name: 'Cadastrar Nova Família' })).toBeVisible();

  // Envio vazio → erros nos campos obrigatórios.
  await page.getByRole('button', { name: 'Salvar Família' }).click();
  await expect(page.getByText('Preencha o nome do responsável.')).toBeVisible();
  await expect(page.getByText('Preencha o CPF.')).toBeVisible();

  // CPF já cadastrado (Maria José: 105.482.914-46) → bloqueado.
  await page.getByLabel('Nome do responsável *').fill('Outra Pessoa Teste');
  await page.getByLabel('CPF do responsável *').fill('10548291446');
  await expect(page.getByLabel('CPF do responsável *')).toHaveValue('105.482.914-46');
  await page.getByLabel('Bairro de referência *').fill('Mangabeira I');
  await page.getByRole('button', { name: 'Salvar Família' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Este CPF já está cadastrado para Maria José da Conceição' })).toBeVisible();

  // HTML rejeitado.
  await page.getByLabel('Nome do responsável *').fill('<script>alert(1)</script>');
  await expect(page.getByText('Não use os sinais < ou >.')).toBeVisible();

  // CPF novo válido → cadastra e volta para a Tela 2 com a família selecionada.
  await page.getByLabel('Nome do responsável *').fill('Josefa Ramos Lima');
  await page.getByLabel('CPF do responsável *').fill('52998224725');
  await page.getByRole('button', { name: 'Aumentar moradores' }).click();
  await page.getByRole('button', { name: 'Salvar Família' }).click();
  await expect(page).toHaveURL(/\/entregas\/nova\?familia=/);
  await expect(page.getByRole('heading', { name: 'Família selecionada' })).toBeVisible();
  await expect(page.getByText('***.982.247-**').first()).toBeVisible();
  await verificarAcessibilidade(page, 'Tela 2 com família nova');
});

test('estoque FEFO: cadastro de lote e baixa (RF03)', async ({ page }) => {
  await entrarComo(page, 'Carlos Eduardo (Voluntário)');
  await page.getByRole('link', { name: /Estoque e Validades \(FEFO\)/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Estoque e Validades (FEFO)' })).toBeVisible();
  await verificarAcessibilidade(page, 'Estoque');

  await page.getByRole('link', { name: 'Cadastrar Novo Lote' }).click();
  await page.getByLabel('Nome do item *').fill('Leite em Pó');
  await page.getByLabel('Categoria *').selectOption('outros');
  await page.getByLabel('Quantidade *').fill('20');
  await page.getByLabel('Unidade *').selectOption('un');
  const validade = new Date();
  validade.setDate(validade.getDate() + 30);
  const iso = `${validade.getFullYear()}-${String(validade.getMonth() + 1).padStart(2, '0')}-${String(validade.getDate()).padStart(2, '0')}`;
  await page.getByLabel('Data de validade *').fill(iso);
  await expect(page.getByText('Vence em 30 dias — faixa Verde (normal)')).toBeVisible();
  await verificarAcessibilidade(page, 'Novo lote');
  await page.getByRole('button', { name: 'Salvar Lote' }).click();
  await expect(page).toHaveURL(/\/estoque$/);

  // O lote novo (vence depois) vai para o fim; dar baixa nele avisa sobre a regra FEFO.
  const itens = page.getByRole('list', { name: /Lotes em ordem de validade/ }).getByRole('listitem');
  await expect(itens).toHaveCount(4);
  // Ordem FEFO: Leite (4 dias), Feijão (15), Leite novo (30), Arroz (45).
  await expect(itens.nth(2)).toContainText('Leite em Pó (20 un)');
  await page.getByRole('button', { name: 'Dar baixa em Leite em Pó' }).last().click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByText(/Regra FEFO: há um lote de Leite em Pó que vence antes/)).toBeVisible();
  await verificarAcessibilidade(page, 'Diálogo de baixa');
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();

  // Baixa no lote certo (topo da lista).
  await page.getByRole('button', { name: 'Dar baixa em Leite em Pó' }).first().click();
  await page.getByLabel(/Quantidade a retirar/).fill('5');
  await page.getByRole('button', { name: 'Confirmar baixa' }).click();
  await expect(itens.first()).toContainText('Leite em Pó (7 un)');

  // Não permite retirar mais do que o saldo.
  await page.getByRole('button', { name: 'Dar baixa em Leite em Pó' }).first().click();
  await page.getByLabel(/Quantidade a retirar/).fill('999');
  await page.getByRole('button', { name: 'Confirmar baixa' }).click();
  await expect(page.getByRole('dialog').getByText('Só há 7 un neste lote.')).toBeVisible();
});

test('escala: coordenadora cria turno, voluntário não acessa (RF04)', async ({ page }) => {
  await entrarComo(page, 'Ana Paula Silva (Coordenadora)');
  await page.getByRole('link', { name: /Escala de Voluntários/ }).click();
  await expect(page.getByText('Falta de equipe')).toBeVisible();
  await expect(page.getByText('Equipe adequada')).toBeVisible();
  await verificarAcessibilidade(page, 'Escala');

  await page.getByRole('link', { name: 'Novo Turno' }).click();
  // Espera a tela nova: sem isso o rótulo "Tarde" podia ser procurado ainda na tela da escala (teste intermitente).
  await expect(page.getByRole('heading', { level: 1, name: 'Novo Turno' })).toBeVisible();
  await page.getByLabel(/Tarde/).check();
  await page.getByLabel(/Triagem de Estoque/).check();
  await page.getByLabel(/Carlos Eduardo/).check();
  await page.getByLabel(/Fernanda Costa/).check();
  await verificarAcessibilidade(page, 'Novo turno');
  await page.getByRole('button', { name: 'Salvar Turno' }).click();
  await expect(page).toHaveURL(/\/escala$/);
  await expect(page.getByText('2 voluntário(s) escalado(s).')).toBeVisible();

  // Sair (com pendências) e entrar como voluntário.
  await page.goto('/');
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('dialog', { name: 'Sair do aplicativo?' })).toBeVisible();
  await page.getByRole('button', { name: 'Sair e apagar dados do aparelho' }).click();
  await expect(page).toHaveURL(/\/login/);

  await entrarComo(page, 'Carlos Eduardo (Voluntário)');
  await page.goto('/escala/novo-turno');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText('Apenas a coordenação pode acessar esta tela.')).toBeVisible();
});

test('funciona offline depois do primeiro acesso (PWA)', async ({ page, context }) => {
  await entrarComo(page, 'Carlos Eduardo (Voluntário)');
  // Aguarda o service worker controlar a página e baixar o app.
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    return reg.active?.state;
  });
  await page.waitForFunction(async () => {
    const chaves = await caches.keys();
    return chaves.some((c) => c.includes('ngsw') && c.includes('assets'));
  });
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Mãos Unidas Gestão' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Mãos Unidas Gestão' })).toBeVisible();
  await page.getByRole('link', { name: /Registrar Entrega de Cesta/ }).click();
  await page.getByRole('button', { name: /Maria José da Conceição/ }).click();
  await page.getByRole('button', { name: 'Confirmar Entrega de Cesta' }).click();
  await expect(page.getByText(/\(Salvo offline\)/)).toBeVisible();
  await context.setOffline(false);
});

test('zoom de 200% (390px → 195px CSS) sem rolagem horizontal (RNF04)', async ({ page }) => {
  await entrarComo(page, 'Ana Paula Silva (Coordenadora)');
  await page.setViewportSize({ width: 195, height: 422 });
  const rotas = ['/sobre', '/', '/entregas/nova', '/entregas/resultado', '/estoque', '/estoque/novo-lote', '/escala', '/escala/novo-turno', '/familias', '/familias/nova', '/voluntarios'];
  for (const rota of rotas) {
    await page.goto(rota);
    await expect(page.locator('#conteudo h1')).toBeAttached();
    const { largura, visivel } = await page.evaluate(() => ({
      largura: document.documentElement.scrollWidth,
      visivel: document.documentElement.clientWidth,
    }));
    expect(largura, `rolagem horizontal em ${rota}`).toBeLessThanOrEqual(visivel + 1);
  }
});

test('áreas de toque dos botões têm pelo menos 44x44px (RNF04)', async ({ page }) => {
  await entrarComo(page, 'Ana Paula Silva (Coordenadora)');
  for (const rota of ['/sobre', '/', '/entregas/nova', '/estoque', '/escala']) {
    await page.goto(rota);
    await expect(page.locator('#conteudo h1')).toBeAttached();
    const pequenos = await page.evaluate(() =>
      Array.from(document.querySelectorAll<HTMLElement>('#conteudo button, #conteudo a'))
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ texto: (el.textContent ?? '').trim().slice(0, 40), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width < 44 || r.height < 44)
        .map(({ texto, r }) => `${texto} (${Math.round(r.width)}x${Math.round(r.height)})`),
    );
    expect(pequenos, `alvos pequenos em ${rota}`).toEqual([]);
  }
});
