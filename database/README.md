# SQL skripty pro Supabase

Spouští se ručně v Supabase → SQL Editor. Produkční databáze je má všechny
za sebou, tohle je záznam toho, jak vznikla, a návod pro novou databázi.

Pořadí pro novou databázi:

1. `database/01-articles.sql` – tabulka článků
2. `database/02-slugs-and-pages.sql` – slugy článků a tabulka `pages`
3. `database/03-glosas.sql` – tabulka glos
4. `database/04-enable-rls.sql` – pravidla přístupu (RLS)
5. `migrations/` podle data v názvu – pozdější změny

Mezera ve skriptech: sloupce `image_url`, `source_url` a `source_title`
v tabulce `articles` se přidaly ručně v dashboardu a žádný skript je
nezakládá. Bucket `article-images` ve Storage taky.
