# Vědci zjistili

Web [vedcizjistili.cz](https://vedcizjistili.cz) převádí čerstvé vědecké studie do čtivých článků. Text a ilustraci navrhne AI, editor je upraví a publikuje. K webu patří newsletter s ověřením emailu a krátké redakční glosy.

## Jak to funguje

- **Veřejný web** je statické HTML + vanilla JavaScript. Články, glosy a stránku O projektu čte přímo ze Supabase.
- **Admin** (`/admin.html`) chrání přihlášení přes Supabase Auth. V adminu se generují koncepty z AI, upravují a publikují články, spravují glosy a rozesílá newsletter.
- **Netlify Functions** (`netlify/functions/`) dělají všechno, co potřebuje tajný klíč: psaní článku (Anthropic API), ilustrace (OpenAI Images), emaily (Resend). Funkce volané z adminu pustí jen přihlášeného uživatele.

Podrobnosti: `CLAUDE.md` (kontext a pravidla), `DRAFT-PIPELINE.md` (AI pipeline), `SECURITY-SETUP.md` (RLS a přihlášení).

## Soubory

```
index.html            homepage a stránka článku (?clanek=slug)
archiv.html           seznam všech článků
about.html            O projektu (text se edituje v adminu)
verify-email.html     potvrzení odběru newsletteru
unsubscribe.html      odhlášení z newsletteru
admin.html            administrace
styles.css            styly webu (admin z nich bere hlavičku a patičku)

config.js             adresa Supabase a veřejný anon klíč
database.js           všechny dotazy do databáze (třída ArticleDatabase)
homepage.js           logika homepage a stránky článku
auth.js               přihlášení do adminu
admin-images.js       zmenšování obrázků na WebP, úklid úložiště
admin-backup.js       ruční záloha dat a obrázků
newsletter-generator.js + newsletter-template.html    email s článkem
resend-email.js       odeslání newsletteru přes Netlify funkci
verification-email-template.html                       ověřovací email

netlify/functions/
  generate-draft-background.js          AI koncept článku (+ obrázek)
  generate-article-image-background.js  nový obrázek k existujícímu článku
  generate-image.js                     samostatné generování obrázku (zatím nevyužité)
  send-email.js                         ověřovací email novému odběrateli
  send-newsletter.js                    rozesílka newsletteru
  auth-middleware.js                    ověření přihlášení, rate limit

migrations/, *.sql    SQL skripty pro Supabase (spouští se ručně v SQL Editoru)
```

## Lokální spuštění

Web nepotřebuje build. Stačí ho servírovat jako statické soubory:

```bash
python3 -m http.server 8000
```

Pak otevři `http://localhost:8000`. Data se čtou z produkční Supabase. Netlify funkce (generování z AI, emaily) lokálně běží jen přes `netlify dev`.

## Nastavení na Netlify

Proměnné prostředí: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE`, `RESEND_API_KEY`. Volitelné modely a jejich výchozí hodnoty popisuje `CLAUDE.md`.

## Databáze

Tabulky `articles`, `glosas`, `pages`, `newsletter_subscribers`, `newsletter_emails`. Veřejnost čte jen publikované články (viz `migrations/2026-11-10-hide-drafts.sql`), zápis má jen přihlášený admin.
