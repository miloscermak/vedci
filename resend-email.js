// Rozesílka newsletteru z adminu.
// Emaily se sestaví tady v prohlížeči a odešle je Netlify funkce send-newsletter,
// která jediná zná API klíč k Resendu a pustí jen přihlášeného admina.
class ResendEmailService {
    constructor() {
        this.fromEmail = window.RESEND_CONFIG?.fromEmail || 'newsletter@vedcizjistili.cz';
        this.fromName = window.RESEND_CONFIG?.fromName || 'Vědci zjistili';
    }

    // Odeslání newsletteru všem odběratelům
    async sendNewsletter(article, subscribers, newsletterGenerator) {
        if (!subscribers || subscribers.length === 0) {
            throw new Error('Žádní odběratelé pro odeslání');
        }

        const subject = newsletterGenerator.generateSubject(article);

        const emails = subscribers.map(subscriber => ({
            from: `${this.fromName} <${this.fromEmail}>`,
            to: [subscriber.email],
            subject: subject,
            html: newsletterGenerator.generateEmailHTML(article, subscriber.unsubscribe_token),
            text: newsletterGenerator.generateEmailText(article, subscriber.unsubscribe_token),
            headers: {
                // Poštovní klienti (Gmail, Apple Mail) podle téhle hlavičky ukážou tlačítko „Odhlásit"
                'List-Unsubscribe': `<${newsletterGenerator.unsubscribeUrl(subscriber.unsubscribe_token)}>`
            }
        }));

        const accessToken = await window.authManager.getAccessToken();
        if (!accessToken) {
            throw new Error('Nejste přihlášen. Přihlaste se prosím znovu.');
        }

        const response = await fetch('/.netlify/functions/send-newsletter', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${accessToken}`
            },
            body: JSON.stringify({ emails })
        });

        if (!response.ok) {
            throw new Error(`Netlify Function error! status: ${response.status}`);
        }

        const result = await response.json();
        if (!result.success) {
            throw new Error(result.error || 'Unknown error from Netlify Function');
        }

        return {
            sent: result.sent,
            failed: result.failed,
            errors: result.errors || []
        };
    }
}

window.ResendEmailService = ResendEmailService;
