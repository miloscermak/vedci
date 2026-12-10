# CLAUDE.md – instrukce pro Claude Code / Cowork

Stručný kontext projektu a otevřené úkoly. Čtu si tento soubor automaticky, takže když na něčem začínáme, podívej se sem nejdřív.

---

## Co projekt dělá

**Vědci zjistili** (vedcizjistili.cz) – web popularizující čerstvé vědecké studie. Tým: Miloš Čermák. Vstupem je vědecká studie (PDF / URL / text), výstupem je strukturovaný popularizační článek + AI obrázek. Editor (Miloš) drafty schvaluje a publikuje.

Přehled souborů a stacku najdi v `README.md`, setup draft pipeline v `DRAFT-PIPELINE.md`, SQL skripty v `database/README.md`.

---

## Klíčové architektonické rozhodnutí (1. května 2026)

Postavena automatizovaná draft pipeline od studie po publikaci. Editor je „human in the loop" v admin UI.

```
Studie (URL/text)
   │
   ├── Cowork (chat)  ──┐
   │                    ▼
   │            Anthropic API (Tool Use, science-journalism prompt)
   │                    │
   │                    ├── OpenAI GPT Image 2.5 (1536×1024)
   │                    │            │
   │                    │            ▼
   │                    │     Supabase Storage
   │                    │     /article-images
   │                    ▼
   │            Supabase /articles  status='draft'
   │                    │
   ├── Admin form ──────┘
                        │
                        ▼
              Editor → admin.html
                        │
                        ▼
                Tlačítko Publikovat
                        │
                        ▼
              status='published', published_at=now
```

**Co si pamatuj:**

- Background functions na Netlify (`*-background.js` suffix). Sync funkce mají 10s timeout, AI volání to nestihne. Background mají 15 min.
- **Žádný HTTP chain mezi background a sync funkcí.** Image gen dělej inline ve stejné background funkci, jinak narazíš na 10s sync timeout. (Generate-image.js je sync, takže hodí 504. Ponechej ji jen pro budoucí ad-hoc volání.)
- Anthropic API – **vždy Tool Use s input_schema**. Plain-text JSON parsing padá na neeskapovaných uvozovkách v HTML. Tool Use to vyřeší na úrovni API.
- **Model pro text článků: Claude Fable 5** (`claude-fable-5`, od července 2026; dražší než Opus – $10/$50 za MTok). V `generate-draft-background.js` je server-side fallback na `claude-opus-5` – kdyby Fable požadavek odmítl (přísnější bezpečnostní klasifikátory, u vědeckých studií vzácné, ale možné např. u biomedicínských témat), API automaticky dogeneruje Opusem v rámci téhož volání. Který model reálně psal, je vidět v Netlify logu (`text napsal model: …`). Prompty na obrázky (`generate-article-image-background.js`) jedou na Opus 5.
- Supabase write z funkce – **service_role klíč**, ne anon. Anon je svázaný RLS.
- **Funkce volané z adminu chtějí přihlášení.** `generate-draft-background`, `generate-article-image-background` a `generate-image` ověřují hlavičku `Authorization: Bearer <Supabase access token>` přes `requireAuth` v `auth-middleware.js`. Admin token bere z `window.authManager.getAccessToken()`. Background funkce vrací klientovi 202 vždy, takže odmítnutí (401) je vidět jen v Netlify logu (`odmítnuto – chybí platné přihlášení`).
- **Newsletter je zrušený (10. prosince 2026).** Z webu, adminu i funkcí je pryč. `unsubscribe.html` zůstala jen jako statická hláška pro odkazy ze starých emailů. Tabulky `newsletter_subscribers` a `newsletter_emails` v Supabase zůstávají, dokud se nespustí `migrations/2026-12-10-drop-newsletter.sql` (smaže je natrvalo).
- **Náhledy článků pro sociální sítě dělá Edge Function** `netlify/edge-functions/article-meta.js`. Stránka článku se skládá až v prohlížeči a roboti náhledů JavaScript nespouštějí. Funkce proto robotům (podle User-Agent) doplní do HTML titulek, perex a obrázek článku. Čtenáře nezdržuje, ty pustí rovnou. Když databáze do 3 s neodpoví, pošle původní stránku. Popis se zkracuje stejně jako v `updatePageMeta` v `homepage.js` – měníš-li jedno, změň obojí.
- **Tmavý režim se řídí nastavením systému** (`prefers-color-scheme` ve `styles.css`). Barvy veřejného webu proto piš jen přes proměnné v `:root`, natvrdo zadaná barva v tmavém režimu vypadne. Admin má na `<html>` `data-theme="light"` a zůstává světlý. Natvrdo černé písmo vložené do článků a glos z Wordu nebo X se v tmavém režimu přebarví automaticky.
- **Background Functions = AWS Lambda async invoke = 256 KB request payload limit.** Sync Lambda má 6 MB, ale tu nepoužíváme kvůli timeoutu. Když je studie dlouhá, plné HTML/text studie se přes 256 KB dostane snadno (jeden vědecký paper s plným textem má 200–300 KB) → Lambda invoke vrátí 500 **ještě před** zavoláním kódu, takže **function log zůstane prázdný**. Pokud uvidíš `Function returned 500` + prázdný log, první podezřelá je velikost payloadu.
- **Řešení dlouhého textu studie: gzip+base64 v adminu.** `admin.html` → `handleAiDraftSubmit`: text > 100 KB se zabalí přes browser `CompressionStream('gzip')`, pošle jako pole `study_text_gzip_b64`. Funkce `generate-draft-background.js` ho dekomprimuje přes `zlib.gunzipSync`. Reálný ratio na vědeckém textu 5–8×, takže do limitu se dostane studie až cca 1.2 MB raw. Když by i po kompresi bylo > 240 KB, admin to odmítne s konkrétní hláškou.

---

## Kritické soubory

| Soubor | Co dělá |
|---|---|
| `database.js` | Wrapper třída `ArticleDatabase`. Public read metody filtrují `status='published'`. Draft API: `createDraft`, `publishDraft`, `unpublishArticle`, `getAllDrafts`. Seznamové metody (`getAllArticles`, `getAllArticlesIncludingDrafts`, `getAllDrafts`) tahají jen pár sloupců – plný text a `study_source` (až 1 MB) bere jen `getArticleById` / `getArticleBySlug`. `updateArticle` mění slug jen u konceptu; publikovaný článek si URL nechává. |
| `homepage.js` | Homepage (jeden dotaz na 11 publikovaných článků + glosa) a stránka článku `?clanek=slug`. |
| `netlify/edge-functions/article-meta.js` | Titulek, perex a obrázek článku v HTML pro roboty náhledů (Facebook, LinkedIn, WhatsApp, X, Slack, Google…). |
| `admin.html` | Sekce **Rozpracované drafty** + formulář **Vygenerovat nový draft z AI**. Polling DB každých 5s, 3 min timeout. |
| `admin-images.js` | Zmenšování obrázků v prohlížeči admina (`ImageOptimizer`): převod na WebP (max. šířka 1400 px) při ručním nahrání i po AI generování, tlačítka „Zmenšit obrázky" a „Smazat nepoužívané soubory" v záložce Články. Netlify funkce ukládají PNG z OpenAI a na WebP ho převede až admin; soubory mají roční cache, proto se nikdy nepřepisují pod stejným názvem. |
| `admin-backup.js` | Tlačítko „Zálohovat" v záložce Články: stáhne obsah tabulek (`data.json`) a všechny obrázky do složky v počítači. Bezplatný tarif Supabase nemá automatické zálohy, proto zálohovat ručně (jen Chrome/Edge). |
| `netlify/functions/generate-draft-background.js` | Hlavní funkce. Anthropic Tool Use → strukturovaný JSON → inline OpenAI Images → Supabase Storage upload → insert draftu. |
| `netlify/functions/generate-image.js` | Sync funkce, dnes nepoužívaná draft pipeline. Stojí za ponechání pro budoucí ad-hoc volání ze stránky editace draftu. |
| `migrations/2026-05-01-draft-pipeline.sql` | Migrace přidávající `status`, `image_prompt`, `study_source`, `published_at`, `generated_by` + indexy + check constraint. |

---

## Netlify env variables (musí být nastavené)

- `ANTHROPIC_API_KEY` – klíč k Anthropic API
- `OPENAI_API_KEY` – klíč k OpenAI Images
- `SUPABASE_URL` – `https://qcwuieppccnozzcsjlxy.supabase.co`
- `SUPABASE_SERVICE_ROLE` – service role klíč (NIKDY do client-side)
- `SUPABASE_ANON_KEY` – volitelné; `auth-middleware.js` ho použije jako `apikey` při ověřování přihlášení, jinak vezme service role klíč
- `RESEND_API_KEY` – už se nepoužívá (newsletter zrušen), z Netlify jde smazat
- `ANTHROPIC_MODEL` – volitelné, default `claude-fable-5` (text článků; pozor – tato env proměnná přebíjí default v kódu, takže pokud je nastavená, platí ona)
- `ANTHROPIC_IMAGE_MODEL` – volitelné, default `claude-opus-5` (model, který píše anglické prompty pro OpenAI Images v `generate-article-image-background.js`; záměrně oddělené od `ANTHROPIC_MODEL`, ať přepnutí textového modelu nezmění zároveň i obrázkový)
- `OPENAI_IMAGE_MODEL` – volitelné, default `gpt-image-2.5-flare` (model na samotné generování obrázku v OpenAI Images; `gpt-image-2.5-sunburst` je detailnější, ale pomalejší)

---

## Co bylo dříve vyřešeno (1. května 2026)

1. **Schema migrace** – přidány sloupce `status`, `image_prompt`, `study_source`, `published_at`, `generated_by` do `articles`. Backfill existujících 138 článků na `published`.
2. **database.js refactor** – read metody filtrují published, draft API přidáno.
3. **Admin Drafty sekce** – list draftů s badgi `AI` / `Cowork`, tlačítka Upravit / Publikovat / Smazat, formulář pro AI generování.
4. **Background function pipeline** – Anthropic Tool Use → OpenAI Images inline → Supabase Storage → insert.
5. **Bug fix slug** – `generateSlug` neuměl `ě` (článek o AI awareness skončil pod slugem `…-v-di` místo `…-vedi`). Opraveno přes Unicode normalizaci.
6. **Production deploy branch fix** – Netlify měla production branch nastavenou na starý Claude Code branch `claude/admin-website-setup-…`, ne na `main`. Přepnuto na main.
7. **První ostrý článek z pipeline publikovaný** – AI vs. lékaři v diagnostickém úsudku (https://vedcizjistili.cz/?clanek=umela-inteligence-prekonala-stovky-lekaru-v-diagnostickem-uv).

## Co bylo vyřešeno 4. května 2026

1. **Generování draftu padalo na dlouhých studiích** s prázdným function logem a generickým „Function returned 500". Příčina: Background Functions = AWS Lambda async invoke = **256 KB request payload limit**. Plný text vědeckého paperu (200–300 KB) přes ten limit přeteče → Lambda spojení odpojí ještě před zavoláním kódu (proto prázdný log).
2. **Fix: gzip+base64 v adminu.** `admin.html` → `handleAiDraftSubmit` text > 100 KB v prohlížeči zabalí přes `CompressionStream('gzip')` + base64 a posílá jako pole `study_text_gzip_b64`. Funkce dekomprimuje přes vestavěný `zlib.gunzipSync` (žádná nová npm závislost). Reálný ratio 5–8×, takže do limitu se vejde studie až cca 1.2 MB raw. Když i po kompresi přesáhne 240 KB, admin to odmítne s konkrétní hláškou.
3. **Lepší error handler v adminu.** Předtím `Function returned 500` byl jediná hláška, kterou jsi viděl, i když Netlify vracel HTML error stránku s konkrétní příčinou. Teď admin při ne-JSON 4xx/5xx ukáže prvních 400 znaků těla a zaloguje plnou odpověď do `console.error`. Příště nemusíš lézt do Netlify Functions logu jako první krok.
4. **Commit `df68c1d`** – `Fix: dlouhý text studie přes gzip+b64 (Lambda async 256 KB limit)`.

---

## Co bylo vyřešeno 26. srpna 2026

1. **Lokální checkout byl 35 commitů pozadu** (zaseknutý v červnu 2025, bez `netlify/`, `homepage.js`, `auth.js`). Srovnáno s originem; do `.gitignore` přidány `.claude/`, `studie/` a starý březnový Gemini workflow (`WORKFLOW.md`, `publish.py`, `publish.sh`, `generate-image.sh`, `image-prompt.md`) – soubory zůstaly na disku, jen je git přestal hlásit.
2. **Modely na Opus 5.** Fallback pro text i model pro obrázkové prompty. Obrázková funkce dostala vlastní `ANTHROPIC_IMAGE_MODEL` – dřív obě funkce četly tutéž `ANTHROPIC_MODEL`, takže přepnutí textového modelu by změnilo i obrázkový.
3. **Slug se ořezává na hranici slova** (`trimSlug`). Pozor: slug se generuje na **dvou** místech – `generateSlug` v `database.js` a `makeSlug` v `generate-draft-background.js`. Obě mají vlastní kopii `trimSlug`; když budeš měnit jedno, změň i druhé.
4. **Admin přestavěn na taby** – Generovat z AI (výchozí) / Články / Newsletter / Glosy / O projektu. Drafty a publikované sloučeny do jednoho seznamu s filtrem, hledáním, stránkováním po 20 a náhledy obrázků.
5. **Chybějící admin CSS vráceno.** `.admin-form`, `.form-group` a `.btn` byly jen ve `styles_backup.css` / `styles-old.css` – z živého `styles.css` vypadly při redesignu homepage a admin od té doby renderoval formuláře i tlačítka bez stylů. Teď jsou v `<style>` bloku `admin.html`, takže admin nezávisí na public CSS. **Pořadí v tom bloku je důležité:** základní `.btn` musí být před `.btn-sm` / `.btn-success` / `.btn-danger`, jinak je přebije.
6. **Editační formulář žije v tabu Články.** `editArticle` proto volá `switchTab('articles')` – bez toho by se po generování z AI naplnil ve skrytém tabu.

## Co bylo vyřešeno 24. října 2026

1. **Obrázky se přestaly generovat.** OpenAI vypnula `gpt-image-1` **23. října 2026** (dall-e-2 a dall-e-3 už v květnu 2026). Volání `images/generations` od té doby padá, takže draft vznikl bez ilustrace.
2. **Fix: přechod na `gpt-image-2.5-flare`** ve všech třech funkcích, které na OpenAI Images sahají (`generate-draft-background.js`, `generate-article-image-background.js`, `generate-image.js`). Velikost `1536x1024` i odpověď v `b64_json` zůstávají stejné, takže šlo jen o název modelu.
3. **Nová env proměnná `OPENAI_IMAGE_MODEL`** – příští vypnutí už nebude potřebovat deploy, stačí přepnout v Netlify. Druhá možnost je `gpt-image-2.5-sunburst` (detailnější, pomalejší).
4. **Pozor na další termín: 1. prosince 2026** končí `gpt-image-1.5` a `gpt-image-1-mini`. Modely řady 2.5 tím zasažené nejsou.

## Co bylo vyřešeno 10. prosince 2026 (audit celého projektu)

1. **Bezpečnost Netlify funkcí.** Generování konceptu a obrázků šlo spustit bez přihlášení (kdokoli mohl pálit kredit Anthropicu a OpenAI a zapisovat koncepty). `send-email` byl otevřený relay. Obojí opraveno, viz „Co si pamatuj" výše.
2. **Přihlášení k newsletteru na webu nefungovalo** od redesignu homepage: `index.html` nenačítal `newsletter-generator.js`, takže ověřovací email nikdy neodešel a návštěvník viděl „nepodařilo se odeslat ověřovací email". Teď email skládá funkce `send-email`.
3. **Newsletter posílal zbytky šablony.** Článek s obrázkem a bez zdroje dostal do emailu doslova `{{#if source_info}}`, článek bez obrázku se zdrojem `{{/if}}`. Opraveno (`renderBlock` v `newsletter-generator.js`). Hlavička `List-Unsubscribe` mířila na neexistující doménu `vedci-zjistili.cz`, teď na `unsubscribe.html?token=…`.
4. **Admin se inicializoval opakovaně.** Supabase posílá `SIGNED_IN` i při návratu do záložky; admin pak znovu vytvořil editory glos (dvojitá lišta), zdvojil posluchače (glosa se uložila dvakrát) a přepsal rozepsanou stránku O projektu. Teď `initializeAdminContent` běží jen jednou.
5. **Úprava publikovaného článku měnila jeho URL** (slug se přepočítával z titulku při každém uložení). Odkazy v rozeslaných newsletterech by přestaly fungovat.
6. **Odběratel přidaný z adminu nedostával newsletter** (chybělo `verified: true`). Statistika „Aktivní odběratelé" teď počítá jen ty, kterým newsletter opravdu odejde.
7. **Úklid.** Smazány zálohy starého designu (`index-old.html`, `index_backup.html`, `styles-old.css`, `styles_backup.css`, `restore_original.sh`), nepoužitý redesign (`homepage-modern.js`, `styles-modern.css`), lokální Express server a PHP proxy, `test.js`, `package.json` (funkce používají vestavěný `fetch`). Node na Netlify 18 → 22. Z adminu pryč nefunkční přepínač „Newsletter sekce" a Google Analytics. `AGENTS.md` je jen odkaz sem.
8. **Design veřejného webu doladěn** bez změny identity: průsvitná hlavička, jednotná hlavička a patička na všech stránkách, obrázky v poměru stran místo ořezu, čistší stránka článku (h1, doba čtení, typografie mezititulků), meta description a Open Graph, favicon. Opravena lepící se hlavička článku – pravidlo pro `header` platilo i pro `<header>` uvnitř článku, teď je to `body > header`.
9. **Newsletter zrušen** (už nevycházel). Pryč formulář na webu, záložka v adminu, funkce `send-email` a `send-newsletter`, šablony a `verify-email.html`. Volitelná migrace na smazání tabulek: `migrations/2026-12-10-drop-newsletter.sql`.
10. **Náhledy článků při sdílení** – Edge Function `article-meta.js`, viz „Co si pamatuj".
11. **„Smazat nepoužívané soubory" četlo z tabulek nejvýš 1000 řádků.** Nad tisíc článků by obrázky starších článků považovalo za nepoužívané a smazalo je. Teď čte po stránkách (stejně i záloha).
12. **Ověřeno v ostré Supabase:** registrace nových účtů je vypnutá (`disable_signup`), tabulka `pages` má zapnuté RLS (anonymní zápis odmítne), anon klíč z tabulek newsletteru nic nepřečte.
13. **SQL skripty sjednoceny** do `database/` (pořadí v `database/README.md`); schéma tabulky `glosas` bylo dřív jen v návodu. Smazány zastaralé návody (`PROJECT-OVERVIEW.md`, `SECURITY-SETUP.md`, `redesign-guide.md`, `zmeny-glosa.md`, `ADMIN-AI-VYLEPSENI.md`, `CHANGELOG-2025-07-25.md`). Knihovna Supabase zafixovaná na verzi 2.120.0.

---

## Otevřené úkoly (priority dle Miloše)

### UX adminu

1. **Editační formulář draftu zatím nemá vlastní „Vygenerovat nový obrázek".** V seznamu článků tlačítko je (volá `generateArticleImage`), ale uvnitř otevřeného editačního formuláře chybí – editor musí zavřít formulář a jít do seznamu. Doplnit ho i tam, ideálně s možností přepsat prompt.

### Pipeline rozšíření

2. **Auto-fetch URL studie.** Místo aby editor kopíroval abstrakt, funkce dostane URL a sama stáhne text. Pro Open Access studie (PMC, arXiv, MDPI) snadné. Pro paywalled (Nature, Science, Tandfonline) potřeba dohodnutý postup – buď ignorovat (editor musí poskytnout text), nebo specializovaný extractor.
3. **PDF parser** – Netlify funkce, která dostane PDF, vrátí čistý text. Napojit na bod 2 a admin formulář. Lze vyřešit přes `pdfjs-dist` (čistý JS) nebo `pdf-parse` (Node native).
4. **AB test claude-opus-4-6 vs. claude-sonnet-4-6.** Sonnet stojí ~10× méně, je rychlejší, drží strukturu lépe. Opus má lepší cit pro analogie a out-of-the-box section. Spustit oba na stejné studii, porovnat ručně, rozhodnout.

### Automatizace

5. **Scheduled Netlify Function** – ráno projde RSS feedy (Nature Briefing, Science Daily, Eurek Alert) a předpřipraví drafty bez zásahu editora. Editor pak ráno otevře admin a vidí např. 3 drafty ke schválení. Frequency: 1× denně 6:00.
6. **Slack/email notifikace o novém draftu** – až bude bod 5, ať mi přijde email „máš X nových draftů" nebo zpráva na Slack.

---

## Drobnosti k pamatování

- **Tlačítko Publikovat = direct Supabase update, ne Netlify funkce.** `admin.html` → `publishDraftFromAdmin` → `database.js` → `publishDraft(id)` jen UPDATEne `status='published', published_at=now`. Žádný Netlify call v tom není. Pokud někdy uvidíš „Function returned 500" při publikování, je to skoro jistě generování draftu (jediná funkce, kterou admin volá je `generate-draft-background`), ne publish.
- **Empty function log + 500 = payload limit.** Background Functions hází `500` z runtime úrovně (před zavoláním kódu) nejčastěji kvůli překročení 256 KB request body. Pokud kdy uvidíš tuto kombinaci, první podezřelá je velikost vstupu, ne kód funkce.
- Slug bug s `ě`/`ů` byl v `generateSlug`. Před deploy fixu měl jeden článek slug `…-v-di` místo `…-vedi`. Zachováno v DB pod nesprávným slugem (URL se nezměnila kvůli SEO/sdíleným odkazům). Pokud někdy budeš generovat slug pro nový článek, zkontroluj, že obsahuje všechny české znaky.
- Drafts list v adminu polluje DB každých 5s po dobu 3 min. Polling timeout může být v některých případech krátký – ostrá studie s plným abstraktem trvala 1m41s, ostatní studie můžou jet déle. Pokud bude víc stížností, prodluž na 6 min.
- ~~Cowork (Claude desktop) má své stejné approach pro vytváření draftů: zapsat přímo do Supabase přes anon key.~~ **Toto už neplatí (4. května 2026).** Cowork sandbox má egress allowlist a Supabase host v něm není — pokus o přímý zápis vrátí `cowork-egress-blocked`. Detail v sekci „Pravidla pro Cowork workflow" výše. Workflow je teď: Cowork vyrobí lokální Node skript v `scripts/`, Miloš ho spustí z laptopu.
- Při práci v Cowork sandboxu se občas zaseknou git lock files (`.git/index.lock`, `.git/HEAD.lock`) na FUSE mountu – nejde je odstranit přes `rm` ze sandboxu, ale jde je smazat z laptopu (`rm -f .git/HEAD.lock .git/index.lock`). Pokud Cowork pokusí o `git commit` a spadne, lock zůstane viset a propíše se přes mount na laptop. Pak commit ze sandboxu nefunguje, ale commit z laptopu ano (po smazání locku).

---

## Pravidla pro Cowork workflow

Když mi pošle Miloš studii v chatu a chce z ní článek:

1. Otevři skill `science-journalism` (nebo přečti `/var/folders/h0/.../skills/science-journalism/SKILL.md`).
2. Stáhni / přečti studii. Pokud je za paywall a Miloš nepošle text, požádej o text.
3. Napiš článek dle skillu, 600–900 slov, struktura úvod → metoda → 5 zjištění → pochyby → out-of-the-box → shrnutí.
4. Vyrob slug, excerpt, prompt na obrázek.
5. **Cowork sandbox NEDOSÁHNE na Supabase přímo** (egress allowlist neobsahuje host `qcwuieppccnozzcsjlxy.supabase.co`; allowlist obsahuje hlavně registry, github, anthropic.com). Pokus o `fetch` vrátí `cowork-egress-blocked`. Místo přímého insertu vyrob v repu jednorázový skript `scripts/insert-draft-<topic>.js`, který používá native `fetch` (Node 18+, žádné npm závislosti — `@supabase/supabase-js` v projektu není), a Miloš ho spustí lokálně z laptopu přes `node scripts/insert-draft-<topic>.js`. Anon key z `config.js` má RLS povolený insert do `articles`. Vzor payloadu:
   ```js
   const draft = {
     title, slug, content, excerpt, date,
     source_title, source_url,
     image_url: null, image_prompt,
     study_source: '<originální text nebo URL>',
     generated_by: 'cowork',
     status: 'draft'
   };
   // POST /rest/v1/articles s anon key, headers apikey + Authorization Bearer.
   ```
6. Místo ručního skriptu lze také navrhnout, ať Miloš přidá Supabase host do Settings → Capabilities (egress allowlist), pak by šlo psát přímo. Lokální spuštění je ale obvykle rychlejší a bez konfigurace.
7. Řekni Milošovi: „Draft je připravený, spusť `node scripts/insert-draft-<topic>.js` z laptopu, pak ho najdeš v adminu pod Rozpracované drafty."

Pokud Miloš chce obrázek vyrobený, zatím to musí udělat externě (ChatGPT/Gemini) a v adminu nahrát ručně. Případně zavolat `generate-image` Netlify funkci přes curl. Cowork sandbox sám obrázek nevyrobí (nemá přístup k OpenAI Images API stejně jako k Supabase).

---

*Aktualizováno: 10. prosince 2026 (audit projektu, zrušení newsletteru, náhledy článků pro sociální sítě)*
