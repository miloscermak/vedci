// homepage.js – homepage a stránka článku (index.html?clanek=slug)

// 1 hlavní článek + 2 s náhledem + 8 v seznamu
const HOMEPAGE_ARTICLE_COUNT = 11;
const DEFAULT_DESCRIPTION = 'Čerstvé vědecké studie srozumitelně a čtivě.';

document.addEventListener('DOMContentLoaded', async () => {
    window.supabaseClient = supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
    window.articleDB.init(window.supabaseClient);

    initNewsletterForm();

    const articleSlug = new URLSearchParams(window.location.search).get('clanek');
    if (articleSlug) {
        await showArticlePage(articleSlug);
    } else {
        await showHomepage();
    }
});

// ===== Homepage =====

async function showHomepage() {
    // Články i glosa jedním kolem: jeden dotaz na články místo tří po sobě
    const [articles] = await Promise.all([loadHomepageArticles(), loadGlosa()]);
    if (!articles) return;

    renderFeaturedArticle(articles[0]);
    renderArticlesWithImages(articles.slice(1, 3));
    renderSimpleArticlesList(articles.slice(3));
}

async function loadHomepageArticles() {
    try {
        const { data, error } = await window.supabaseClient
            .from('articles')
            .select('id, title, slug, date, excerpt, image_url, content')
            .eq('status', 'published')
            .order('date', { ascending: false })
            .limit(HOMEPAGE_ARTICLE_COUNT);

        if (error) throw error;
        return data || [];
    } catch (error) {
        console.error('Chyba při načítání článků:', error);
        setLoadedContent('featured-article-container', '<p class="loading">Nepodařilo se načíst články. Zkuste stránku obnovit.</p>');
        setLoadedContent('simple-articles-list', '');
        return null;
    }
}

function renderFeaturedArticle(article) {
    if (!article) {
        setLoadedContent('featured-article-container', '<p class="loading">Zatím tu nejsou žádné články.</p>');
        return;
    }

    const url = articleUrl(article);
    setLoadedContent('featured-article-container', `
        <article class="featured-article">
            ${article.image_url ? `
                <a href="${url}" class="featured-image" tabindex="-1" aria-hidden="true">
                    <img src="${article.image_url}" alt="" fetchpriority="high">
                </a>` : ''}
            <div class="article-label">Nejnovější</div>
            <h2><a href="${url}">${escapeHtml(article.title)}</a></h2>
            <p class="article-excerpt">${article.excerpt || truncate(stripHtml(article.content), 400)}</p>
            <div class="article-meta">
                <span>${formatDate(article.date)}</span>
                <span aria-hidden="true">·</span>
                <span>${estimateReadingTime(article.content)} min čtení</span>
            </div>
            <a href="${url}" class="read-more">Číst celý článek →</a>
        </article>
    `);
}

function renderArticlesWithImages(articles) {
    const container = document.getElementById('articles-with-images');
    if (articles.length === 0) return;

    container.innerHTML = articles.map(article => {
        const url = articleUrl(article);
        return `
            <article class="article-with-image">
                <a href="${url}" class="article-thumbnail" tabindex="-1" aria-hidden="true">
                    ${article.image_url ? `<img src="${article.image_url}" alt="" loading="lazy">` : ''}
                </a>
                <div class="article-with-image-content">
                    <h3><a href="${url}">${escapeHtml(article.title)}</a></h3>
                    <p class="excerpt">${article.excerpt || truncate(stripHtml(article.content), 150)}</p>
                    <div class="meta">${formatDate(article.date)}</div>
                </div>
            </article>
        `;
    }).join('');
    container.hidden = false;
}

function renderSimpleArticlesList(articles) {
    if (articles.length === 0) {
        setLoadedContent('simple-articles-list', '<p class="meta">Žádné další články.</p>');
        return;
    }

    setLoadedContent('simple-articles-list', articles.map(article => `
        <article class="article-item">
            <h3><a href="${articleUrl(article)}">${escapeHtml(article.title)}</a></h3>
            <div class="meta">${formatDate(article.date)}</div>
        </article>
    `).join(''));
}

async function loadGlosa() {
    const container = document.getElementById('glosa-container');
    try {
        const glosa = await window.articleDB.getActiveGlosa();
        if (!glosa) return;

        container.innerHTML = `
            <aside class="glosa-section">
                <div class="glosa-label">Glosa</div>
                <h2 class="glosa-title">${escapeHtml(glosa.title)}</h2>
                <div class="glosa-content">${glosa.content}</div>
                <div class="glosa-author">— ${escapeHtml(glosa.author || 'Redakce')}</div>
            </aside>
        `;
    } catch (error) {
        console.error('Chyba při načítání glosy:', error);
    }
}

// ===== Stránka článku =====

async function showArticlePage(slug) {
    const container = document.querySelector('.container');
    // Newsletter je v HTML jen jednou – na stránce článku ho přesuneme pod článek
    const newsletter = document.getElementById('newsletter-signup');

    let article = null;
    try {
        article = await window.articleDB.getArticleBySlug(slug);
    } catch (error) {
        console.error('Chyba při načítání článku:', error);
    }

    // Stránka článku není „Články" z menu
    document.querySelector('nav a[aria-current]')?.removeAttribute('aria-current');

    if (!article) {
        showErrorPage('Článek nebyl nalezen.');
        return;
    }

    updatePageMeta(article);

    container.innerHTML = `
        <article class="main-article">
            <header class="article-header">
                <div class="article-meta">
                    <time datetime="${article.date}">${formatDate(article.date)}</time>
                    <span aria-hidden="true">·</span>
                    <span>${estimateReadingTime(article.content)} min čtení</span>
                </div>
                <h1>${escapeHtml(article.title)}</h1>
            </header>
            ${article.image_url ? `<img src="${article.image_url}" alt="" class="article-image" fetchpriority="high">` : ''}
            <div class="article-content">${article.content}</div>
            ${article.source_url ? `
                <div class="article-source">
                    Zdroj: <a href="${article.source_url}" target="_blank" rel="noopener">${escapeHtml(article.source_title || article.source_url)}</a>
                </div>` : ''}
        </article>

        <section id="related-articles" class="related-articles" hidden>
            <h3>Poslední články</h3>
            <ul id="related-articles-list"></ul>
            <div class="archive-link">
                <a href="archiv.html">Více článků v archivu →</a>
            </div>
        </section>
    `;
    container.insertBefore(newsletter, document.getElementById('related-articles'));

    await loadRelatedArticles(article.id);
}

function showErrorPage(message) {
    document.querySelector('.container').innerHTML = `
        <div class="error-page">
            <h2>${message}</h2>
            <div class="actions">
                <a href="index.html" class="button">Na hlavní stránku</a>
                <a href="archiv.html" class="button button-secondary">Do archivu</a>
            </div>
        </div>
    `;
}

async function loadRelatedArticles(currentArticleId) {
    try {
        const relatedArticles = await window.articleDB.getRecentArticles(10, currentArticleId);
        if (!relatedArticles || relatedArticles.length === 0) return;

        document.getElementById('related-articles-list').innerHTML = relatedArticles.map(article => `
            <li>
                <a href="${articleUrl(article)}">
                    <span>${escapeHtml(article.title)}</span>
                    <span class="related-date">${formatDate(article.date)}</span>
                </a>
            </li>
        `).join('');
        document.getElementById('related-articles').hidden = false;
    } catch (error) {
        console.error('Chyba při načítání souvisejících článků:', error);
    }
}

// Titulek a popis pro záložku, vyhledávače a sdílení (sociální sítě JavaScript nespouštějí,
// Google ano – pro ně to má smysl).
function updatePageMeta(article) {
    const description = article.excerpt ? truncate(stripHtml(article.excerpt), 200) : DEFAULT_DESCRIPTION;
    document.title = `${article.title} – Vědci zjistili`;
    setMeta('name', 'description', description);
    setMeta('property', 'og:type', 'article');
    setMeta('property', 'og:title', article.title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:url', `https://vedcizjistili.cz/index.html?clanek=${encodeURIComponent(article.slug)}`);
    if (article.image_url) setMeta('property', 'og:image', article.image_url);
}

function setMeta(attribute, key, value) {
    let tag = document.head.querySelector(`meta[${attribute}="${key}"]`);
    if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attribute, key);
        document.head.appendChild(tag);
    }
    tag.setAttribute('content', value);
}

// ===== Newsletter =====

function initNewsletterForm() {
    const form = document.getElementById('newsletter-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const email = document.getElementById('newsletter-email').value.trim();
        const button = form.querySelector('button');
        const originalText = button.textContent;

        try {
            button.disabled = true;
            button.textContent = 'Přihlašování…';

            const result = await window.articleDB.addSubscriber(email);

            if (result.success) {
                button.textContent = 'Odesílám ověřovací email…';
                const sendResult = await sendVerificationEmail(email, result.verificationToken);

                if (sendResult.success) {
                    showNewsletterMessage('Děkujeme! Na váš email jsme poslali ověřovací odkaz. Kliknutím na něj dokončíte registraci.', 'success');
                    form.reset();
                } else {
                    showNewsletterMessage('Registrace proběhla, ale nepodařilo se odeslat ověřovací email. Kontaktujte nás prosím.', 'error');
                }
            } else if (result.error.includes('duplicate key')) {
                showNewsletterMessage('Tento email je již přihlášen k odběru nebo čeká na ověření.', 'error');
            } else {
                console.error('Chyba při přihlašování:', result.error);
                showNewsletterMessage('Nepodařilo se přihlásit k odběru. Zkuste to později.', 'error');
            }
        } catch (error) {
            console.error('Chyba při přihlašování k newsletteru:', error);
            showNewsletterMessage('Nepodařilo se přihlásit k odběru. Zkuste to později.', 'error');
        } finally {
            button.disabled = false;
            button.textContent = originalText;
        }
    });
}

// Odeslání ověřovacího emailu přes Netlify Functions.
// Text emailu sestavuje funkce sama – posíláme jen adresu a token.
async function sendVerificationEmail(email, verificationToken) {
    try {
        const response = await fetch('/.netlify/functions/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, token: verificationToken })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error('Netlify Function error:', errorData);
            throw new Error(`Function error: ${response.status}`);
        }

        return { success: true };
    } catch (error) {
        console.error('Chyba při odesílání ověřovacího emailu:', error);
        return { success: false };
    }
}

function showNewsletterMessage(message, type) {
    const messageDiv = document.getElementById('newsletter-message');
    if (!messageDiv) return;

    messageDiv.textContent = message;
    messageDiv.className = `newsletter-message ${type}`;
    messageDiv.hidden = false;

    // Delší zpráva o ověření potřebuje čas na přečtení
    clearTimeout(showNewsletterMessage.timer);
    showNewsletterMessage.timer = setTimeout(() => { messageDiv.hidden = true; }, 8000);
}

// ===== Pomocné funkce =====

function articleUrl(article) {
    return `index.html?clanek=${encodeURIComponent(article.slug)}`;
}

function setLoadedContent(id, html) {
    const element = document.getElementById(id);
    element.classList.remove('loading');
    element.innerHTML = html;
}

// Titulky jsou prostý text – uvozovky nebo „<" v nich nesmí rozbít HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text ?? '';
    return div.innerHTML.replace(/"/g, '&quot;');
}

function stripHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = html || '';
    return (div.textContent || '').replace(/\s+/g, ' ').trim();
}

// Zkrácení na hranici slova
function truncate(text, maxLength) {
    if (text.length <= maxLength) return text;
    const cut = text.slice(0, maxLength);
    return cut.slice(0, cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : maxLength) + '…';
}

// Datum článku je bez času (YYYY-MM-DD). Bereme ho jako místní datum, aby se
// v jiném časovém pásmu neposunulo o den.
function parseDate(dateString) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString || '');
    return match ? new Date(+match[1], +match[2] - 1, +match[3]) : new Date(dateString);
}

function formatDate(dateString) {
    const date = parseDate(dateString);
    const months = ['ledna', 'února', 'března', 'dubna', 'května', 'června',
                    'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];
    return `${date.getDate()}. ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function estimateReadingTime(html) {
    const wordCount = stripHtml(html).split(' ').filter(Boolean).length;
    return Math.max(1, Math.ceil(wordCount / 200));
}
