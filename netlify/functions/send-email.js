// Netlify Function: send-email
// Pošle ověřovací email (double opt-in) novému odběrateli newsletteru.
//
// Vstup (POST JSON): { email, token }
//   email – adresa, kterou návštěvník právě zapsal do formuláře
//   token – verification_token, který mu při zápisu vygeneroval prohlížeč
//
// Funkce je veřejná (volá ji formulář na webu), proto nepřijímá předmět ani
// obsah zvenčí: email sestaví sama a pošle ho jen na adresu, která v databázi
// opravdu čeká na ověření s tímto tokenem. Dřív šlo přes funkci poslat
// libovolný email komukoli z adresy newsletter@vedcizjistili.cz.
//
// Env: RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE,
//      URL (nastavuje Netlify – adresa webu pro odkaz v emailu)

const { checkRateLimit } = require('./auth-middleware');

const FROM = 'Vědci zjistili <newsletter@vedcizjistili.cz>';
const SUBJECT = 'Ověřte svou emailovou adresu - Vědci zjistili';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function reply(statusCode, body) {
  return { statusCode, headers, body: JSON.stringify(body) };
}

// Existuje neověřený odběratel s touto adresou a tokenem?
async function isPendingSubscriber(email, token) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE;
  if (!supabaseUrl || !serviceKey) throw new Error('Chybí SUPABASE_URL nebo SUPABASE_SERVICE_ROLE');

  const query = new URLSearchParams({
    select: 'id',
    email: `eq.${email}`,
    verification_token: `eq.${token}`,
    verified: 'eq.false'
  });
  const response = await fetch(`${supabaseUrl}/rest/v1/newsletter_subscribers?${query}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  const rows = await response.json();
  return Array.isArray(rows) && rows.length > 0;
}

// HTML šablona žije na webu (verification-email-template.html), ať je jen na jednom místě.
// Kdyby se ji nepodařilo stáhnout, pošle se jednoduchá náhradní verze.
async function buildHtml(siteUrl, verificationUrl) {
  try {
    const response = await fetch(`${siteUrl}/verification-email-template.html`);
    if (response.ok) {
      const template = await response.text();
      return template
        .replace(/\{\{website_url\}\}/g, siteUrl)
        .replace(/\{\{verification_url\}\}/g, verificationUrl);
    }
    console.warn('Šablonu se nepodařilo stáhnout:', response.status);
  } catch (error) {
    console.warn('Šablonu se nepodařilo stáhnout:', error.message);
  }
  return `<p>Děkujeme za přihlášení k odběru newsletteru <strong>Vědci zjistili</strong>!</p>
<p>Registraci dokončíte kliknutím na tento odkaz:<br><a href="${verificationUrl}">${verificationUrl}</a></p>
<p>Pokud jste se nepřihlašovali, tento email ignorujte.</p>`;
}

function buildText(verificationUrl) {
  return [
    'VĚDCI ZJISTILI - Ověření emailové adresy',
    '',
    'Děkujeme za přihlášení k odběru newsletteru Vědci zjistili!',
    '',
    'Registraci dokončíte otevřením tohoto odkazu:',
    verificationUrl,
    '',
    'Pokud jste se k odběru nepřihlašovali, tento email ignorujte.'
  ].join('\n');
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 200, headers, body: '' };
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

  // Hrubá brzda proti zahlcení – max 5 požadavků za minutu z jedné IP
  const clientIp = event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'] || 'unknown';
  const rateCheck = checkRateLimit(clientIp, 5, 60000);
  if (!rateCheck.allowed) {
    return reply(429, {
      error: 'Too many requests. Please try again later.',
      retryAfter: Math.ceil((rateCheck.resetTime - Date.now()) / 1000)
    });
  }

  try {
    const { email, token } = JSON.parse(event.body || '{}');
    if (typeof email !== 'string' || typeof token !== 'string' || !email || !token) {
      return reply(400, { error: 'Missing email or token' });
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) return reply(500, { error: 'Server configuration error - missing API key' });

    if (!(await isPendingSubscriber(email, token))) {
      return reply(404, { error: 'Unknown or already verified subscriber' });
    }

    const siteUrl = (process.env.URL || 'https://vedcizjistili.cz').replace(/\/$/, '');
    const verificationUrl = `${siteUrl}/verify-email.html?token=${encodeURIComponent(token)}`;

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: FROM,
        to: [email],
        subject: SUBJECT,
        html: await buildHtml(siteUrl, verificationUrl),
        text: buildText(verificationUrl)
      })
    });

    const result = await response.json();
    if (!response.ok) {
      console.error('Resend API error:', result);
      return reply(response.status, { error: result.message || 'Email sending failed' });
    }

    return reply(200, { success: true, id: result.id });
  } catch (error) {
    console.error('send-email error:', error);
    return reply(500, { error: 'Internal server error' });
  }
};
