import { buildNewsletter } from "./newsletter-template.js";

const DOMAIN = "https://onacabaelsoroll.cat";
const FROM = "On acaba el soroll <hola@onacabaelsoroll.cat>";

function json(data, status = 200) {
    return new Response(JSON.stringify(data, null, 2), {
        status,
        headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store"
        }
    });
}

export async function onRequestPost({ request, env }) {

    if (
        !env.ADMIN_SYNC_KEY ||
        request.headers.get("Authorization") !==
        `Bearer ${env.ADMIN_SYNC_KEY}`
    ) {
        return json({ error: "No autoritzat" }, 401);
    }

    if (new URL(request.url).origin !== DOMAIN) {
        return json({ error: "Domini incorrecte" }, 403);
    }

    let registre = null;

    try {
        const response = await fetch(
            DOMAIN + "/api/publicacions.json?t=" + Date.now(),
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Error consultant publicacions");
        }

        const publicacions = await response.json();

        if (!Array.isArray(publicacions)) {
            throw new Error("Format incorrecte");
        }

        const { results } = await env.DB.prepare(`
            SELECT publication_key, status
            FROM newsletter_publications
        `).all();

        const excloses = results.filter(
            p => p.status === "excluded"
        ).length;

        if (excloses < 19) {
            throw new Error("Inicialització incompleta");
        }

        const registrades = new Set(
            results.map(p => p.publication_key)
        );

        const noves = publicacions.filter(
            p => !registrades.has(p.key)
        ).sort(
            (a, b) => new Date(a.date) - new Date(b.date)
        );

        if (env.NEWSLETTER_ENABLED !== "true") {
            return json({
                mode: "simulacio",
                publicacions_noves: noves.length,
                correus_enviats: 0
            });
        }

        if (!noves.length) {
            return json({
                success: true,
                missatge: "No hi ha publicacions noves"
            });
        }

        const p = noves[0];

        registre = await env.DB.prepare(`
            INSERT INTO newsletter_publications
                (publication_key, publication_type,
                 title, url, status, created_at)
            VALUES (?, ?, ?, ?, 'sending', ?)
            ON CONFLICT(publication_key) DO NOTHING
            RETURNING id
        `).bind(
            p.key,
            p.type,
            p.title,
            p.type === "arxiu-sonor"
                ? DOMAIN + "/arxius-sonors/"
                : p.url,
            Date.now()
        ).first();

        if (!registre) {
            return json({
                missatge: "Publicació ja registrada"
            });
        }

        const headers = {
            Authorization:
                `Bearer ${env.RESEND_CONTACTS_API_KEY}`,
            "Content-Type": "application/json"
        };

        const creat = await fetch(
            "https://api.resend.com/broadcasts",
            {
                method: "POST",
                headers,
                body: JSON.stringify({
                    segment_id: env.RESEND_SEGMENT_ID,
                    from: FROM,
                    name: p.title,
                    subject: p.title,
                    html: buildNewsletter(p),
                    send: false
                })
            }
        );

        const broadcast = await creat.json();

        if (!creat.ok || !broadcast.id) {
            throw new Error("Error creant el butlletí");
        }

        await env.DB.prepare(`
            UPDATE newsletter_publications
            SET resend_broadcast_id = ?
            WHERE id = ?
        `).bind(broadcast.id, registre.id).run();

        const enviat = await fetch(
            `https://api.resend.com/broadcasts/${broadcast.id}/send`,
            {
                method: "POST",
                headers,
                body: JSON.stringify({})
            }
        );

        if (!enviat.ok) {
            throw new Error("Error iniciant l'enviament");
        }

        await env.DB.prepare(`
            UPDATE newsletter_publications
            SET status = 'sent', sent_at = ?
            WHERE id = ?
        `).bind(Date.now(), registre.id).run();

        return json({
            success: true,
            publicacio: p.title,
            broadcast_id: broadcast.id,
            publicacions_restants: noves.length - 1
        });

    } catch (error) {

        if (registre) {
            await env.DB.prepare(`
                UPDATE newsletter_publications
                SET status = 'failed',
                    error_message = ?
                WHERE id = ?
            `).bind(error.message, registre.id).run();
        }

        return json({ error: error.message }, 500);
    }
}
