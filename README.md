# L-Bank — banco de questões de ENEM e vestibulares

App pessoal para transformar provas e simulados (PDF ou fotos) em um banco de questões revisado, com filtros e simulados cronometrados.

**Stack:** React + Vite · Supabase (Postgres, Auth, Storage) · GitHub Pages

## Fluxo

1. **Importar:** envie o PDF ou as fotos da prova, que ficam guardados no Storage.
2. **Extração:** cada questão vira um *rascunho* (enunciado, alternativas, gabarito, imagens).
3. **Crivo do autor:** revise cada rascunho ao lado do original, corrija, classifique (área, disciplina, assunto, dificuldade) e **aprove** ou **rejeite**.
4. **Questões:** resolva as aprovadas com filtros (área, disciplina, assunto, banca, ano, nunca resolvidas, já errei).
5. **Simulados:** sorteie N questões pelos filtros, com tempo limite e nota no final.

## Configuração

1. **Supabase:** crie um projeto e rode `supabase/migrations/001_esquema_inicial.sql` no SQL Editor.
2. **Usuário:** em *Authentication → Users → Add user*, crie seu login (e-mail + senha). Em *Authentication → Sign In / Providers*, desative "Allow new users to sign up".
3. **Chaves:** copie a *Project URL* e a *anon/publishable key* (Settings → API).
4. **Rodar local:**
   ```bash
   cp .env.example .env   # preencha as duas variáveis
   npm install
   npm run dev
   ```
5. **Publicar:** no GitHub, em *Settings → Secrets and variables → Actions*, crie `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. Em *Settings → Pages*, escolha *Source: GitHub Actions*. Cada push na `main` publica o site.

## Estrutura

```
supabase/migrations/   esquema do banco (tabelas, segurança RLS, buckets)
src/pages/             Questões, Simulados, Importar, Crivo, Login
src/components/        QuestaoCard, Filtros
.github/workflows/     publicação automática no GitHub Pages
```
