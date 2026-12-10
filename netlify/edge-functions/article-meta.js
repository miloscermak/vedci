// Netlify Edge Function: náhled článku při sdílení odkazu
//
// Proč: stránka článku (index.html?clanek=slug) se skládá až v prohlížeči.
// Facebook, LinkedIn, WhatsApp ani Slack JavaScript nespouštějí, takže u každého
// článku ukazovaly obecný popis webu. Tahle funkce doplní titulek, perex
// a obrázek článku do hlavičky HTML ještě na serveru.
//
// Běží jen pro roboty, kteří stahují náhledy a indexují web. Dotaz do databáze
// trvá 0,3–1,4 s a čtenáře by zbytečně zdržel – jim článek doplní homepage.js.
//
// Když cokoli selže (databáze neodpoví, článek neexistuje), pošle původní
// stránku beze změny – web kvůli ní nikdy nespadne.
//
// Stejná pravidla pro popis jako updatePageMeta v homepage.js.

export const config = { path: ['/', '/index.html'] };

// Veřejné údaje, stejné jako v config.js (anon klíč čte jen publikované články)
const SUPABASE_URL = 'https://qcwuieppccnozzcsjlxy.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFjd3VpZXBwY2Nub3p6Y3NqbHh5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDkzODYyMjAsImV4cCI6MjA2NDk2MjIyMH0.rU2_ECyGH5Hfcd0FZQwRIa2l8iXJ9eMiO3DiiiZBUMQ';
const SITE_URL = 'https://vedcizjistili.cz';
const SITE_NAME = 'Vědci zjistili';
// Déle robota nenecháme čekat – radši pošleme původní hlavičku
const DB_TIMEOUT_MS = 3000;

// Roboti náhledů a vyhledávačů: Facebook, Messenger, iMessage (facebookexternalhit),
// X (Twitterbot), LinkedIn, Slack, Discord, Telegram, WhatsApp, Bluesky, Mastodon,
// Google, Bing, Apple a další, kteří mají v názvu „bot".
const PREVIEW_BOTS = /bot|crawler|spider|facebookexternalhit|facebot|whatsapp|telegram|discord|slack|linkedin|skypeuripreview|bluesky|cardyb|mastodon|pinterest|embedly|iframely|vkshare|preview/i;

export default async (request, context) => {
  const slug = new URL(request.url).searchParams.get('clanek');
  // Homepage bez článku a běžní čtenáři jdou dál beze změny
  if (!slug || !PREVIEW_BOTS.test(request.headers.get('user-agent') || '')) return;

  // Článek a stránku stahujeme souběžně
  const [article, response] = await Promise.all([
    fetchArticle(slug).catch(error => {
      console.warn('[article-meta] článek se nepodařilo načíst:', error.message);
      return null;
    }),
    context.next()
  ]);

  const isHtml = (response.headers.get('content-type') || '').includes('text/html');
  if (!article || response.status !== 200 || !isHtml) return response;

  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.delete('content-length'); // délka se změní

  try {
    return new Response(withArticleMeta(html, article), { status: 200, headers });
  } catch (error) {
    console.warn('[article-meta] úprava hlavičky selhala:', error.message);
    return new Response(html, { status: 200, headers });
  }
};

async function fetchArticle(slug) {
  const query = new URLSearchParams({
    select: 'title,slug,excerpt,image_url',
    slug: `eq.${slug}`,
    status: 'eq.published',
    limit: '1'
  });
  const res = await fetch(`${SUPABASE_URL}/rest/v1/articles?${query}`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    signal: AbortSignal.timeout(DB_TIMEOUT_MS)
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}`);
  const rows = await res.json();
  return rows[0] || null;
}

export function withArticleMeta(html, article) {
  const description = article.excerpt ? truncate(stripHtml(article.excerpt), 200) : null;
  const url = `${SITE_URL}/index.html?clanek=${encodeURIComponent(article.slug)}`;

  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(`${article.title} – ${SITE_NAME}`)}</title>`);
  html = setMeta(html, 'property', 'og:type', 'article');
  html = setMeta(html, 'property', 'og:title', article.title);
  html = setMeta(html, 'property', 'og:url', url);
  if (description) {
    html = setMeta(html, 'name', 'description', description);
    html = setMeta(html, 'property', 'og:description', description);
  }
  if (article.image_url) {
    html = setMeta(html, 'property', 'og:image', article.image_url);
    // Velký obrázek v náhledu na X, Slacku a dalších
    html = setMeta(html, 'name', 'twitter:card', 'summary_large_image');
  }
  return html;
}

// Přepíše obsah existující značky <meta>, chybějící vloží před </head>
function setMeta(html, attribute, key, value) {
  const tag = `<meta ${attribute}="${key}" content="${escapeHtml(value)}">`;
  const existing = new RegExp(`<meta\\s+${attribute}="${key.replace(/[.:]/g, '\\$&')}"[^>]*>`);
  if (existing.test(html)) return html.replace(existing, () => tag);
  return html.replace('</head>', () => `    ${tag}\n</head>`);
}

// Text bez značek a s rozluštěnými entitami (&amp; → &) – escapeHtml je pak
// zakóduje znovu a jen jednou
function stripHtml(text) {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, maxLength) {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  return `${cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : maxLength)}…`;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
