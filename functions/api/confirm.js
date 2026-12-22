
const DOMAIN = "https://onacabaelsoroll.cat";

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
            margin: 0;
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
        a {
            color: #393630;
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

async function hash(value) {
    const bytes = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(value)
    );

    return Array.from(new Uint8Array(bytes))
        .map(b => b.toString(16).padStart(2, "0"))
        .join("");
}

function validToken(token) {
    return typeof token === "string" &&
        /^[a-f0-9]{64}$/.test(token);
}

function invalid() {
    return pagina(
        "Aquest enllaç ja no és vàlid",
        `<p>Pot haver caducat o haver estat utilitzat.</p>
         <p>Si encara no has confirmat la subscripció,
         pots tornar a sol·licitar-la des del web.</p>`,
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
            WHERE token_hash = ?
              AND status = 'pending'
              AND expires_at > ?
        `).bind(tokenHash, Date.now()).first();

        if (!subscription) return invalid();

        return pagina(
            "Quedar-nos a prop",
            `<p>Només ens queda un últim pas.</p>
             <p>Confirma que vols rebre les noves
             publicacions d'On acaba el soroll.</p>

             <form method="POST" action="/api/confirm">
                 <input type="hidden" name="token"
                        value="${token}">
                 <button type="submit">
                     Confirma la subscripció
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

async function sincronitzarResend(env, email) {
    const resposta = await fetch(
        "https://api.resend.com/contacts",
        {
            method: "POST",
            headers: {
                "Authorization":
                    "Bearer " + env.RESEND_CONTACTS_API_KEY,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                unsubscribed: false,
                segments: [
                    { id: env.RESEND_SEGMENT_ID }
                ]
            })
        }
    );

    if (!resposta.ok) {
        console.error(
            "Error de sincronització amb Resend:",
            resposta.status
        );
        return false;
    }

    return true;
}

export async function onRequestPost({ request, env }) {
    try {
        const data = await request.formData();
        const token = data.get("token");

        if (!validToken(token)) return invalid();

        const tokenHash = await hash(token);
        const now = Date.now();

        const subscription = await env.DB.prepare(`
            UPDATE subscriptions
            SET status = 'confirmed',
                confirmed_at = ?,
                token_hash = NULL,
                expires_at = NULL,
                unsubscribed_at = NULL,
                resend_synced_at = NULL
            WHERE token_hash = ?
              AND status = 'pending'
              AND expires_at > ?
            RETURNING id, email
        `).bind(now, tokenHash, now).first();

        if (!subscription) return invalid();

        try {
            const sincronitzat = await sincronitzarResend(
                env,
                subscription.email
            );

            if (sincronitzat) {
                await env.DB.prepare(`
                    UPDATE subscriptions
                    SET resend_synced_at = ?
                    WHERE id = ?
                      AND status = 'confirmed'
                `).bind(
                    Date.now(),
                    subscription.id
                ).run();
            }

        } catch {
            console.error(
                "Sincronització amb Resend pendent"
            );
        }

        return pagina(
            "Gràcies per quedar-te a prop",
            `<p>La teua subscripció ha estat confirmada.</p>
             <p>A partir d'ara, les noves publicacions
             podran trobar-te també al teu correu.</p>
             <p>Ens llegim.</p>`
        );

    } catch {
        return pagina(
            "Alguna cosa no ha anat bé",
            "<p>Torna-ho a intentar més tard.</p>",
            500
        );
    }
}
