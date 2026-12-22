
const DOMAIN = "https://onacabaelsoroll.cat";

async function hash(value) {
    const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(value)
    );

    return Array.from(new Uint8Array(bytes))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

function pagina(titol, contingut, status = 200) {
    return new Response(`<!DOCTYPE html>
<html lang="ca">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title>${titol} · On acaba el soroll</title>
    <style>
        body {
            background: #f3f0e8;
            color: #393630;
            font-family: Georgia, serif;
            padding: 30px;
            line-height: 1.8;
        }
        main {
            max-width: 580px;
            margin: 12vh auto;
            text-align: center;
        }
        h1 {
            font-weight: normal;
            font-size: 2rem;
        }
        .etiqueta {
            font-size: .75rem;
            letter-spacing: .22em;
            opacity: .65;
        }
        button {
            background: #393630;
            color: #f5f2eb;
            padding: 14px 24px;
            border: none;
            border-radius: 2px;
            font: inherit;
            cursor: pointer;
        }
        a {
            color: #393630;
        }
        .nota {
            font-style: italic;
            opacity: .7;
            margin-top: 40px;
        }
    </style>
</head>
<body>
    <main>
        <p class="etiqueta">ON ACABA EL SOROLL</p>
        <h1>${titol}</h1>
        ${contingut}
        <p class="nota">
            Sense publicitat. Sense soroll. Només paraules.
        </p>
        <p><a href="${DOMAIN}">Tornar al web</a></p>
    </main>
</body>
</html>`, {
        status,
        headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy":
                "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
        }
    });
}

function validToken(token) {
    return typeof token === "string" &&
        /^[a-f0-9]{64}$/.test(token);
}

function invalid() {
    return pagina(
        "Enllaç no vàlid",
        "<p>Aquest enllaç no és vàlid o ja no està actiu.</p>",
        400
    );
}

export async function onRequestGet({ request, env }) {
    try {
        const token = new URL(request.url)
            .searchParams.get("token");

        if (!validToken(token)) return invalid();

        const tokenHash = await hash(token);

        const subscription = await env.DB.prepare(`
            SELECT id FROM subscriptions
            WHERE unsubscribe_token_hash = ?
              AND status = 'confirmed'
        `).bind(tokenHash).first();

        if (!subscription) return invalid();

        return pagina(
            "Deixar de rebre les publicacions",
            `<p>Si vols deixar de rebre les noves
            publicacions per correu electrònic,
            pots fer-ho ací.</p>

            <form method="POST" action="/api/unsubscribe">
                <input type="hidden" name="token"
                       value="${token}">
                <button type="submit">
                    Dona'm de baixa
                </button>
            </form>`
        );

    } catch {
        return pagina(
            "Alguna cosa no ha anat bé",
            "<p>Torna-ho a intentar més tard.</p>",
            500
        );
    }
}

export async function onRequestPost({ request, env }) {
    try {
        const data = await request.formData();
        const token = data.get("token");

        if (!validToken(token)) return invalid();

        const tokenHash = await hash(token);

        const result = await env.DB.prepare(`
            UPDATE subscriptions
            SET status = 'unsubscribed',
                unsubscribed_at = ?,
                unsubscribe_token_hash = NULL,
                token_hash = NULL,
                expires_at = NULL
            WHERE unsubscribe_token_hash = ?
              AND status = 'confirmed'
        `).bind(Date.now(), tokenHash).run();

        if (!result.meta.changes) return invalid();

        return pagina(
            "Gràcies pel temps compartit",
            `<p>La teua subscripció ha estat cancel·lada.</p>
             <p>No rebràs més publicacions per correu
             electrònic.</p>
             <p>Les portes continuen obertes,
             sempre que vulgues tornar.</p>`
        );

    } catch {
        return pagina(
            "Alguna cosa no ha anat bé",
            "<p>Torna-ho a intentar més tard.</p>",
            500
        );
    }
}
