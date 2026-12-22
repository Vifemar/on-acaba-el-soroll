function json(data, status = 200) {
    return new Response(JSON.stringify(data), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        }
    });
}

async function sincronitzar(env, email) {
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
                segments: [
                    { id: env.RESEND_SEGMENT_ID }
                ]
            })
        }
    );

    return resposta.ok;
}

export async function onRequestPost({ request, env }) {
    try {
        const authorization =
            request.headers.get("Authorization");

        if (
            !env.ADMIN_SYNC_KEY ||
            authorization !== "Bearer " + env.ADMIN_SYNC_KEY
        ) {
            return json({
                error: "Accés no autoritzat"
            }, 401);
        }

        const pendents = await env.DB.prepare(`
            SELECT id, email
            FROM subscriptions
            WHERE status = 'confirmed'
              AND resend_synced_at IS NULL
            ORDER BY id
            LIMIT 10
        `).all();

        let sincronitzats = 0;
        let errors = 0;

        for (const contacte of pendents.results) {
            try {
                const correcte = await sincronitzar(
                    env,
                    contacte.email
                );

                if (correcte) {
                    await env.DB.prepare(`
                        UPDATE subscriptions
                        SET resend_synced_at = ?
                        WHERE id = ?
                          AND status = 'confirmed'
                    `).bind(
                        Date.now(),
                        contacte.id
                    ).run();

                    sincronitzats++;

                } else {
                    errors++;
                }

            } catch {
                errors++;
            }

            await new Promise(
                resolve => setTimeout(resolve, 600)
            );
        }

        return json({
            success: errors === 0,
            revisats: pendents.results.length,
            sincronitzats: sincronitzats,
            errors: errors
        });

    } catch {
        return json({
            error: "Error intern de sincronització"
        }, 500);
    }
}
