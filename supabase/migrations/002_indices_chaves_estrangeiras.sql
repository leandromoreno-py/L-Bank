create index provas_owner_idx on public.provas (owner);
create index simulados_owner_idx on public.simulados (owner);
create index respostas_simulado_idx on public.respostas (simulado_id);
create index simulado_questoes_questao_idx on public.simulado_questoes (questao_id);
