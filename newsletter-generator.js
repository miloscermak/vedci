// Newsletter generator funkce
class NewsletterGenerator {
    constructor() {
        this.template = null;
        this.websiteUrl = window.location.origin;
    }

    // Načtení email template
    async loadTemplate() {
        try {
            const response = await fetch('newsletter-template.html');
            if (!response.ok) {
                throw new Error('Nepodařilo se načíst email template');
            }
            this.template = await response.text();
            return true;
        } catch (error) {
            console.error('Chyba při načítání template:', error);
            return false;
        }
    }

    // Generování HTML emailu pro článek
    generateEmailHTML(article, unsubscribeToken) {
        if (!this.template) {
            console.error('Template není načten');
            return null;
        }

        // Formátování data
        const articleDate = new Date(article.date);
        const formattedDate = articleDate.toLocaleDateString('cs-CZ', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });

        const articleUrl = this.articleUrl(article);
        const unsubscribeUrl = this.unsubscribeUrl(unsubscribeToken);

        // Příprava source informace
        let sourceInfo = '';
        if (article.source_url && article.source_title) {
            sourceInfo = `Zdroj: <a href="${article.source_url}" target="_blank" rel="noopener">${article.source_title}</a>`;
        } else if (article.source_url) {
            sourceInfo = `Zdroj: <a href="${article.source_url}" target="_blank" rel="noopener">${article.source_url}</a>`;
        }

        // Nejdřív podmíněné bloky {{#if …}}…{{/if}}, každý zvlášť. Dřív se mazaly
        // všechny {{/if}} najednou a v emailu pak zůstávaly zbytky značek.
        let emailHTML = this.renderBlock(this.template, 'article_image', Boolean(article.image_url));
        emailHTML = this.renderBlock(emailHTML, 'source_info', Boolean(sourceInfo));

        // Pak hodnoty. Funkce místo řetězce, aby znaky jako „$&" v textu neměly zvláštní význam.
        const values = {
            website_url: this.websiteUrl,
            article_title: this.escapeHtml(article.title),
            article_date: formattedDate,
            article_excerpt: article.excerpt || '',
            article_url: articleUrl,
            unsubscribe_url: unsubscribeUrl,
            article_image: article.image_url || '',
            source_info: sourceInfo
        };
        for (const [key, value] of Object.entries(values)) {
            emailHTML = emailHTML.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), () => value);
        }

        return emailHTML;
    }

    // Ponechá obsah bloku {{#if name}}…{{/if}}, nebo ho celý odstraní
    renderBlock(html, name, show) {
        const block = new RegExp(`\\{\\{#if ${name}\\}\\}([\\s\\S]*?)\\{\\{\\/if\\}\\}`, 'g');
        return html.replace(block, (match, inner) => (show ? inner : ''));
    }

    // Generování textové verze emailu
    generateEmailText(article, unsubscribeToken) {
        const articleDate = new Date(article.date);
        const formattedDate = articleDate.toLocaleDateString('cs-CZ', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });

        const articleUrl = this.articleUrl(article);
        const unsubscribeUrl = this.unsubscribeUrl(unsubscribeToken);

        let textEmail = `VĚDCI ZJISTILI - ${article.title}\n\n`;
        textEmail += `${formattedDate}\n\n`;
        textEmail += `${this.stripHtml(article.excerpt)}\n\n`;
        textEmail += `Číst celý článek: ${articleUrl}\n\n`;

        if (article.source_url && article.source_title) {
            textEmail += `Zdroj: ${article.source_title} (${article.source_url})\n\n`;
        } else if (article.source_url) {
            textEmail += `Zdroj: ${article.source_url}\n\n`;
        }

        textEmail += `---\n`;
        textEmail += `© Vědci zjistili\n`;
        textEmail += `Tento email jste obdrželi, protože jste se přihlásili k odběru newsletteru na webu Vědci zjistili.\n`;
        textEmail += `Odhlásit se z odběru: ${unsubscribeUrl}`;

        return textEmail;
    }

    articleUrl(article) {
        return `${this.websiteUrl}/index.html?clanek=${encodeURIComponent(article.slug)}`;
    }

    unsubscribeUrl(unsubscribeToken) {
        return `${this.websiteUrl}/unsubscribe.html?token=${encodeURIComponent(unsubscribeToken)}`;
    }

    // Pomocná funkce pro escape HTML
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    // Pomocná funkce pro odstranění HTML tagů
    stripHtml(html) {
        const div = document.createElement('div');
        div.innerHTML = html;
        return div.textContent || div.innerText || '';
    }

    // Generování subject řádku
    generateSubject(article) {
        return `Vědci zjistili: ${article.title}`;
    }
}

// Export pro použití v jiných souborech
window.NewsletterGenerator = NewsletterGenerator;