-- Banco de Questões (ENEM e vestibulares) — esquema inicial
-- Uso individual: tudo pertence ao usuário logado (owner = auth.uid()).

-- ---------------------------------------------------------------
-- Provas de origem (cada PDF/conjunto de fotos importado)
-- ---------------------------------------------------------------
create table public.provas (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome        text not null,                 -- ex.: "ENEM 2023 - 2º dia - Caderno Azul"
  banca       text,                          -- ENEM, FUVEST, UNICAMP, UERJ...
  ano         int,
  fase        text,                          -- 1ª fase, 2º dia etc.
  arquivos    text[] not null default '{}',  -- caminhos no Storage (bucket "provas")
  status      text not null default 'importando'
              check (status in ('importando','em_crivo','concluida')),
  criado_em   timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- Questões
--   status: rascunho  -> extraída da prova, aguardando o crivo do autor
--           aprovada  -> entra no banco (filtros e simulados)
--           rejeitada -> descartada no crivo (fica guardada, não aparece)
-- ---------------------------------------------------------------
create table public.questoes (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  prova_id      uuid references public.provas(id) on delete set null,
  numero        int,                          -- número da questão na prova
  area          text check (area in ('Linguagens','Humanas','Natureza','Matemática')),
  disciplina    text,                         -- Biologia, História, Física...
  assunto       text,                         -- Genética, Era Vargas...
  dificuldade   smallint check (dificuldade between 1 and 3),
  texto_base    text,                         -- texto de apoio / enunciado longo
  enunciado     text not null,
  alternativas  jsonb not null default '[]',  -- [{"letra":"A","texto":"..."}, ...]
  gabarito      text check (gabarito in ('A','B','C','D','E')),
  comentario    text,                         -- resolução comentada
  imagens       text[] not null default '{}', -- caminhos no Storage (bucket "imagens")
  status        text not null default 'rascunho'
                check (status in ('rascunho','aprovada','rejeitada')),
  nota_crivo    text,                         -- observação do autor no crivo
  revisada_em   timestamptz,
  criado_em     timestamptz not null default now()
);
create index questoes_filtros_idx on public.questoes (owner, status, area, disciplina);
create index questoes_prova_idx   on public.questoes (prova_id, numero);

-- ---------------------------------------------------------------
-- Simulados montados no app
-- ---------------------------------------------------------------
create table public.simulados (
  id            uuid primary key default gen_random_uuid(),
  owner         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  titulo        text not null,
  filtros       jsonb not null default '{}',   -- filtros usados para sortear
  tempo_min     int,                           -- tempo limite (null = livre)
  iniciado_em   timestamptz,
  finalizado_em timestamptz,
  acertos       int,
  total         int,
  criado_em     timestamptz not null default now()
);

create table public.simulado_questoes (
  simulado_id  uuid not null references public.simulados(id) on delete cascade,
  questao_id   uuid not null references public.questoes(id) on delete cascade,
  ordem        int not null,
  primary key (simulado_id, questao_id)
);

-- ---------------------------------------------------------------
-- Respostas (modo treino e simulados)
-- ---------------------------------------------------------------
create table public.respostas (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  questao_id   uuid not null references public.questoes(id) on delete cascade,
  simulado_id  uuid references public.simulados(id) on delete cascade,
  marcada      text check (marcada in ('A','B','C','D','E')),
  correta      boolean,
  respondida_em timestamptz not null default now()
);
create index respostas_questao_idx on public.respostas (owner, questao_id);

-- ---------------------------------------------------------------
-- Segurança: cada usuário só vê e altera o que é seu
-- ---------------------------------------------------------------
alter table public.provas            enable row level security;
alter table public.questoes          enable row level security;
alter table public.simulados         enable row level security;
alter table public.simulado_questoes enable row level security;
alter table public.respostas         enable row level security;

create policy "dono" on public.provas    for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "dono" on public.questoes  for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "dono" on public.simulados for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "dono" on public.respostas for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "dono" on public.simulado_questoes for all to authenticated
  using (exists (select 1 from public.simulados s
                 where s.id = simulado_id and s.owner = (select auth.uid())))
  with check (exists (select 1 from public.simulados s
                 where s.id = simulado_id and s.owner = (select auth.uid())));

-- ---------------------------------------------------------------
-- Storage: PDFs/fotos das provas e imagens das questões (privados)
-- Os arquivos ficam em <bucket>/<id do usuário>/...
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('provas', 'provas', false), ('imagens', 'imagens', false)
on conflict (id) do nothing;

create policy "arquivos do dono" on storage.objects for all to authenticated
  using (bucket_id in ('provas','imagens')
         and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id in ('provas','imagens')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
