function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        }
    });
}

async function verificarSignatura(request, body, secret) {
    if (!secret || !secret.startsWith("whsec_")) {
        return false;
    }

    const id = request.headers.get("svix-id");
    const timestamp = request.headers.get("svix-timestamp");
    const signature = request.headers.get("svix-signature");

    if (!id || !timestamp || !signature) {
        return false;
    }

    if (!/^\d+$/.test(timestamp)) {
        return false;
    }

    const now = Math.floor(Date.now() / 1000);
    const time = Number(timestamp);

    if (Math.abs(now - time) > 300) {
        return false;
    }

    const secretBytes = Uint8Array.from(
        atob(secret.slice(6)),
        c => c.charCodeAt(0)
    );

    const key = await crypto.subtle.importKey(
        "raw",
        secretBytes,
        {
            name: "HMAC",
            hash: "SHA-256"
        },
        false,
        ["verify"]
    );

    const content = new TextEncoder().encode(
        `${id}.${timestamp}.${body}`
    );

    for (const entry of signature.split(/\s+/)) {
        const [version, value] = entry.split(",");

        if (version !== "v1" || !value) {
            continue;
        }

        try {
            const signatureBytes = Uint8Array.from(
                atob(value),
                c => c.charCodeAt(0)
            );

            const valid = await crypto.subtle.verify(
                "HMAC",
                key,
                signatureBytes,
                content
            );

            if (valid) return true;

        } catch {
            continue;
        }
    }

    return false;
}

export async function onRequestPost({ request, env }) {
    try {
        const body = await request.text();

        const valid = await verificarSignatura(
            request,
            body,
            env.RESEND_WEBHOOK_SECRET
        );

        if (!valid) {
            return json({
                error: "Signatura incorrecta"
            }, 401);
        }

        const event = JSON.parse(body);

        if (event.type !== "contact.updated") {
            return json({ success: true });
        }

        const contact = event.data;

        if (!contact || contact.unsubscribed !== true) {
            return json({ success: true });
        }

        const email = String(contact.email || "")
            .trim()
            .toLowerCase();

        const eventTime = Date.parse(
            contact.updated_at || event.created_at
        );

        if (!email || !Number.isFinite(eventTime)) {
            return json({
                error: "Dades incorrectes"
            }, 400);
        }

        await env.DB.prepare(`
            UPDATE subscriptions
            SET status = 'unsubscribed',
                unsubscribed_at = ?,
                resend_synced_at = ?,
                token_hash = NULL,
                expires_at = NULL,
                unsubscribe_token_hash = NULL
            WHERE email = ?
              AND status = 'confirmed'
              AND confirmed_at <= ?
        `).bind(
            eventTime,
            Date.now(),
            email,
            eventTime
        ).run();

        return json({ success: true });

    } catch {
        return json({
            error: "Error intern del webhook"
        }, 500);
    }
}
