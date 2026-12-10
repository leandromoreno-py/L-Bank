-- Projetos novos do Supabase não liberam as tabelas para a API automaticamente.
-- Libera para o usuário logado; as regras RLS continuam limitando cada um aos próprios dados.
grant select, insert, update, delete
  on public.provas, public.questoes, public.simulados, public.simulado_questoes, public.respostas
  to authenticated;
