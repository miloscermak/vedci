/**
 * Auth middleware pro Netlify Functions
 * Ověřuje JWT token z Supabase Auth (přihlášení v adminu).
 *
 * Node 18+ má fetch vestavěný, žádná závislost není potřeba.
 */

/**
 * Ověření JWT tokenu ze Supabase
 * @param {string} token - JWT token z Authorization header
 * @returns {Promise<{valid: boolean, user?: object, error?: string}>}
 */
async function verifySupabaseToken(token) {
  try {
    if (!token) {
      return { valid: false, error: 'Missing token' };
    }

    // Odstranění 'Bearer ' prefixu pokud existuje
    const cleanToken = token.replace(/^Bearer\s+/i, '');

    const supabaseUrl = process.env.SUPABASE_URL;
    // Hlavička apikey jen identifikuje projekt, o přihlášení rozhoduje token.
    // SUPABASE_ANON_KEY v Netlify env nemusí být, service role klíč tam je vždy.
    const apiKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE;

    if (!supabaseUrl || !apiKey) {
      console.error('Missing Supabase configuration');
      return { valid: false, error: 'Server configuration error' };
    }

    const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${cleanToken}`,
        'apikey': apiKey
      }
    });

    if (!response.ok) {
      return { valid: false, error: 'Invalid or expired token' };
    }

    const user = await response.json();
    return { valid: true, user };

  } catch (error) {
    console.error('Error verifying token:', error);
    return { valid: false, error: 'Token verification failed' };
  }
}

/**
 * Middleware pro kontrolu autentizace
 * Použití: const auth = await requireAuth(event);
 */
async function requireAuth(event) {
  const authHeader = event.headers['authorization'] || event.headers['Authorization'];

  if (!authHeader) {
    return {
      authenticated: false,
      error: {
        statusCode: 401,
        body: JSON.stringify({ error: 'Missing authorization header' })
      }
    };
  }

  const verification = await verifySupabaseToken(authHeader);

  if (!verification.valid) {
    return {
      authenticated: false,
      error: {
        statusCode: 401,
        body: JSON.stringify({ error: verification.error || 'Unauthorized' })
      }
    };
  }

  return {
    authenticated: true,
    user: verification.user
  };
}

/**
 * Jednoduchý rate limiter v paměti.
 * Platí jen v rámci jedné běžící instance funkce – hrubá brzda, ne neprůstřelná ochrana.
 */
const rateLimitStore = new Map();

/**
 * @param {string} identifier - Identifikátor (IP, email, atd.)
 * @param {number} maxRequests - Maximum požadavků
 * @param {number} windowMs - Časové okno v milisekundách
 */
function checkRateLimit(identifier, maxRequests = 10, windowMs = 60000) {
  const now = Date.now();

  // Úklid prošlých záznamů rovnou tady – časovač by v serverless prostředí stejně nespolehlivě běžel
  for (const [key, record] of rateLimitStore.entries()) {
    if (now > record.resetTime) rateLimitStore.delete(key);
  }

  const key = `ratelimit:${identifier}`;
  const record = rateLimitStore.get(key);

  if (!record) {
    rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
    return { allowed: true, remaining: maxRequests - 1 };
  }

  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetTime: record.resetTime };
  }

  record.count++;
  return { allowed: true, remaining: maxRequests - record.count };
}

module.exports = {
  verifySupabaseToken,
  requireAuth,
  checkRateLimit
};
