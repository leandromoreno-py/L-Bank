-- Onde a questão está no original: {"pagina": 3, "recorte": {"x":0.05,"y":0.4,"w":0.9,"h":0.35}}
-- pagina conta todas as páginas dos arquivos da prova em sequência; recorte em frações (0–1) da página.
alter table public.questoes add column origem jsonb not null default '{}';
