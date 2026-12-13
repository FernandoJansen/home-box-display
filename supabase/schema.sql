-- =====================================================================
-- Home Box Display: estrutura do banco no Supabase
-- Rode este arquivo inteiro em: Supabase > SQL Editor > New query > Run
-- =====================================================================

-- Duas linhas no máximo: 'rascunho' (semana em preparação) e 'publicada'
-- (o que o tablet e a TV usam). Não há histórico: publicar sobrescreve.
create table if not exists public.programacao (
  tipo          text primary key check (tipo in ('rascunho', 'publicada')),
  dados         jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- Quem pode editar. Depois de criar seu usuário em Authentication > Users,
-- rode:  insert into public.admins (user_id) values ('<UUID do seu usuário>');
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- security definer: a função lê "admins" mesmo com RLS ligado nessa tabela.
-- search_path fixo evita sequestro de função por schema malicioso.
create or replace function public.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table public.programacao enable row level security;
alter table public.admins enable row level security;
-- Nenhuma policy em "admins": ninguém lê nem altera pela API, só pelo painel.

-- Permissões explícitas: projetos novos do Supabase podem não liberar tabelas
-- para a API automaticamente. As policies abaixo continuam filtrando as linhas.
grant select on public.programacao to anon, authenticated;
grant insert, update on public.programacao to authenticated;
grant execute on function public.eh_admin() to authenticated;

-- Leitura pública apenas da semana publicada (tablet não precisa de login).
drop policy if exists "publicada visivel para todos" on public.programacao;
create policy "publicada visivel para todos"
  on public.programacao for select
  to anon, authenticated
  using (tipo = 'publicada');

-- Admin lê e grava tudo (inclusive o rascunho).
drop policy if exists "admin le tudo" on public.programacao;
create policy "admin le tudo"
  on public.programacao for select
  to authenticated
  using (public.eh_admin());

drop policy if exists "admin insere" on public.programacao;
create policy "admin insere"
  on public.programacao for insert
  to authenticated
  with check (public.eh_admin());

drop policy if exists "admin altera" on public.programacao;
create policy "admin altera"
  on public.programacao for update
  to authenticated
  using (public.eh_admin())
  with check (public.eh_admin());

-- Publicar: grava rascunho e publicada na mesma transação.
-- security invoker: roda com as permissões de quem chama, então as policies
-- acima continuam valendo (um não-admin recebe erro).
create or replace function public.publicar_semana(p_dados jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  agora timestamptz := now();
begin
  if not public.eh_admin() then
    raise exception 'sem permissão para publicar';
  end if;
  insert into public.programacao (tipo, dados, atualizado_em)
  values ('publicada', p_dados, agora), ('rascunho', p_dados, agora)
  on conflict (tipo) do update
    set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
  return agora;
end;
$$;

revoke execute on function public.publicar_semana(jsonb) from anon, public;
grant execute on function public.publicar_semana(jsonb) to authenticated;
