# Vědci zjistili

Web [vedcizjistili.cz](https://vedcizjistili.cz) převádí čerstvé vědecké studie do čtivých článků. Text a ilustraci navrhne AI, editor je upraví a publikuje. K webu patří krátké redakční glosy.

## Jak to funguje

- **Veřejný web** je statické HTML + vanilla JavaScript. Články, glosy a stránku O projektu čte přímo ze Supabase.
- **Admin** (`/admin.html`) chrání přihlášení přes Supabase Auth. V adminu se generují koncepty z AI, upravují a publikují články, spravují glosy a stránka O projektu.
- **Edge Function** (`netlify/edge-functions/article-meta.js`) doplní robotům sociálních sítí titulek, perex a obrázek článku, aby sdílený odkaz měl správný náhled.
- **Netlify Functions** (`netlify/functions/`) dělají všechno, co potřebuje tajný klíč: psaní článku (Anthropic API) a ilustrace (OpenAI Images). Funkce volané z adminu pustí jen přihlášeného uživatele.

Podrobnosti: `CLAUDE.md` (kontext a pravidla), `DRAFT-PIPELINE.md` (AI pipeline), `database/README.md` (databáze).

## Soubory

```
index.html            homepage a stránka článku (?clanek=slug)
archiv.html           seznam všech článků
about.html            O projektu (text se edituje v adminu)
unsubscribe.html      cíl odkazů „Odhlásit" ze starých newsletterů (newsletter skončil)
admin.html            administrace
styles.css            styly webu (admin z nich bere hlavičku a patičku)

config.js             adresa Supabase a veřejný anon klíč
database.js           všechny dotazy do databáze (třída ArticleDatabase)
homepage.js           logika homepage a stránky článku
auth.js               přihlášení do adminu
admin-images.js       zmenšování obrázků na WebP, úklid úložiště
admin-backup.js       ruční záloha dat a obrázků

netlify/functions/
  generate-draft-background.js          AI koncept článku (+ obrázek)
  generate-article-image-background.js  nový obrázek k existujícímu článku
  generate-image.js                     samostatné generování obrázku (zatím nevyužité)
  auth-middleware.js                    ověření přihlášení

netlify/edge-functions/
  article-meta.js                       titulek a obrázek článku pro náhledy na sociálních sítích

database/, migrations/   SQL skripty pro Supabase (spouští se ručně v SQL Editoru)
```

## Lokální spuštění

Web nepotřebuje build. Stačí ho servírovat jako statické soubory:

```bash
python3 -m http.server 8000
```

Pak otevři `http://localhost:8000`. Data se čtou z produkční Supabase. Netlify funkce (generování z AI) lokálně běží jen přes `netlify dev`.

## Nastavení na Netlify

Proměnné prostředí: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE`. Volitelné modely a jejich výchozí hodnoty popisuje `CLAUDE.md`.

## Databáze

Tabulky `articles`, `glosas`, `pages`. Veřejnost čte jen publikované články (viz `migrations/2026-11-10-hide-drafts.sql`), zápis má jen přihlášený admin. Registrace nových účtů je v Supabase vypnutá; admin účet se zakládá v Supabase → Authentication → Users → Add user.

SQL skripty a pořadí jejich spuštění popisuje `database/README.md`.
