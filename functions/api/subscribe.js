
const DOMAIN = "https://onacabaelsoroll.cat";
const FROM = "On acaba el soroll <hola@onacabaelsoroll.cat>";

function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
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

export async function onRequestPost({ request, env }) {
    try {
        const data = await request.json();

        const email = String(data.email || "")
            .trim()
            .toLowerCase();

        const token = data.token;

        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            data.consentiment !== true
        ) {
            return json({ error: "Dades incorrectes" }, 400);
        }

        if (typeof token !== "string" || !token || token.length > 2048) {
            return json({ error: "Verificació necessària" }, 403);
        }

        const ip = request.headers.get("CF-Connecting-IP") || "unknown";

        const verification = await fetch(
            "https://challenges.cloudflare.com/turnstile/v0/siteverify",
            {
                method: "POST",
                body: new URLSearchParams({
                    secret: env.TURNSTILE_SECRET_KEY,
                    response: token,
                    remoteip: ip
                })
            }
        );

        const result = await verification.json();

        if (
            !result.success ||
            result.hostname !== "onacabaelsoroll.cat"
        ) {
            return json({ error: "Verificació incorrecta" }, 403);
        }

        const now = Date.now();
        const window = 60 * 60 * 1000;

        for (const [value, limit] of [
            ["ip:" + ip, 5],
            ["email:" + email, 2]
        ]) {
            const identifier = await hash(
                env.TURNSTILE_SECRET_KEY + ":" + value
            );

            const rate = await env.DB.prepare(`
                INSERT INTO rate_limits
                    (identifier, attempts, window_start)
                VALUES (?, 1, ?)
                ON CONFLICT(identifier) DO UPDATE SET
                    attempts = CASE
                        WHEN window_start <= ? THEN 1
                        ELSE attempts + 1
                    END,
                    window_start = CASE
                        WHEN window_start <= ? THEN excluded.window_start
                        ELSE window_start
                    END
                RETURNING attempts
            `).bind(
                identifier,
                now,
                now - window,
                now - window
            ).first();

            if (rate.attempts > limit) {
                return json({ error: "Massa intents" }, 429);
            }
        }

        const confirmationToken = Array.from(
            crypto.getRandomValues(new Uint8Array(32))
        ).map(b => b.toString(16).padStart(2, "0")).join("");

        const tokenHash = await hash(confirmationToken);
        const expires = now + 24 * 60 * 60 * 1000;

        const saved = await env.DB.prepare(`
            INSERT INTO subscriptions
                (email, token_hash, status, created_at,
                 expires_at, consent_at)
            VALUES (?, ?, 'pending', ?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET
                token_hash = excluded.token_hash,
                status = 'pending',
                expires_at = excluded.expires_at,
                consent_at = excluded.consent_at
            WHERE subscriptions.status != 'confirmed'
            RETURNING id
        `).bind(
            email,
            tokenHash,
            now,
            expires,
            now
        ).first();

        if (!saved) {
            return json({ success: true });
        }

        const link =
            DOMAIN + "/api/confirm?token=" + confirmationToken;

        const sent = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                "Authorization": "Bearer " + env.RESEND_API_KEY,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                from: FROM,
                to: [email],
                subject: "Quedar-nos a prop",
                html: `
                    <div style="max-width:560px;margin:40px auto;
                        font-family:Georgia,serif;color:#393630;
                        line-height:1.7;padding:20px;">

                        <h2 style="font-weight:normal;">
                            Quan el silenci es fa paraula
                        </h2>

                        <p>Gràcies per voler quedar-te a prop.</p>

                        <p>Només falta un últim pas: confirma
                        que vols rebre les noves publicacions
                        d'On acaba el soroll.</p>

                        <p style="margin:30px 0;">
                            <a href="${link}"
                               style="background:#393630;color:#fff;
                               padding:14px 22px;text-decoration:none;">
                                Confirma la subscripció
                            </a>
                        </p>

                        <p> Aquest enllaç caduca en 24 hores.
                        Si no has sol·licitat la subscripció,
                        pots ignorar aquest missatge.</p>

                        <p><em>Sense publicitat. Sense soroll.
                        Només paraules.</em></p>

                        <p>On acaba el soroll<br>
                        <a href="${DOMAIN}">onacabaelsoroll.cat</a></p>
                    </div>
                `
            })
        });

        if (!sent.ok) {
            return json({ error: "Error enviant el correu" }, 502);
        }

        return json({ success: true });

    } catch {
        return json({ error: "Error intern" }, 500);
    }
}
