// Edge Function (Deno) — cria a conta de um voluntário.
// A chave service_role fica SOMENTE aqui, no servidor (variável de ambiente do Supabase).
// Deploy: supabase functions deploy convidar-voluntario
import { createClient } from 'npm:@supabase/supabase-js@2';

const ORIGEM = Deno.env.get('ORIGEM_PERMITIDA') ?? '*';
const CORS = {
  'Access-Control-Allow-Origin': ORIGEM,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
};

const REGEX_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const REGEX_SENHA = /^(?=.*[A-Za-zÀ-ÿ])(?=.*\d).{8,72}$/;

function responder(corpo: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return responder({ erro: 'Método não permitido.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const servico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !servico) return responder({ erro: 'Serviço indisponível no momento.' }, 500);

  // 1) Quem chama precisa ser uma coordenadora ativa (validado com o JWT do próprio usuário).
  const chamador = createClient(url, anon, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: autenticacao } = await chamador.auth.getUser();
  if (!autenticacao.user) return responder({ erro: 'Sessão expirada. Entre novamente.' }, 401);

  const { data: perfil } = await chamador
    .from('voluntarios')
    .select('perfil_acesso, ativo')
    .eq('id', autenticacao.user.id)
    .maybeSingle();
  if (!perfil?.ativo || perfil.perfil_acesso !== 'coordenadora') {
    return responder({ erro: 'Apenas a coordenação pode cadastrar voluntários.' }, 403);
  }

  // 2) Validação dos dados recebidos (nunca confiar no cliente).
  const corpo = await req.json().catch(() => null);
  const nome = String(corpo?.nome_completo ?? '').replace(/\s+/g, ' ').trim();
  const email = String(corpo?.email ?? '').trim().toLowerCase();
  const senha = String(corpo?.senha_provisoria ?? '');
  const perfilNovo = corpo?.perfil_acesso === 'coordenadora' ? 'coordenadora' : 'voluntario';

  if (nome.length < 3 || nome.length > 120 || /[<>]/.test(nome)) {
    return responder({ erro: 'Informe o nome completo (sem os sinais < ou >).' }, 400);
  }
  if (!REGEX_EMAIL.test(email)) return responder({ erro: 'E-mail inválido.' }, 400);
  if (!REGEX_SENHA.test(senha)) {
    return responder({ erro: 'A senha precisa ter 8 ou mais caracteres, com letras e números.' }, 400);
  }

  // 3) Criação da conta (senha com bcrypt no Supabase Auth). O gatilho cria o perfil em public.voluntarios.
  const admin = createClient(url, servico, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { nome_completo: nome },
    app_metadata: { perfil_acesso: perfilNovo },
  });

  if (error || !data.user) {
    const jaExiste = /already|registered|exists/i.test(error?.message ?? '');
    return responder(
      { erro: jaExiste ? 'Já existe uma conta com este e-mail.' : 'Não foi possível criar a conta agora.' },
      jaExiste ? 409 : 400,
    );
  }
  return responder({ id: data.user.id }, 201);
});
