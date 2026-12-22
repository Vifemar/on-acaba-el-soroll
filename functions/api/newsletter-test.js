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

    try {
        const response = await fetch(
            DOMAIN + "/api/publicacions.json"
        );

        if (!response.ok) {
            throw new Error("Error consultant publicacions");
        }

        const publicacions = await response.json();

        const publicacio = publicacions[0];

        if (!publicacio) {
            return json({ error: "No hi ha publicacions" }, 404);
        }

        const resend = await fetch(
            "https://api.resend.com/broadcasts",
            {
                method: "POST",
                headers: {
                    Authorization:
                        `Bearer ${env.RESEND_CONTACTS_API_KEY}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    segment_id: env.RESEND_SEGMENT_ID,
                    from: FROM,
                    name: "PROVA AUTOMÀTICA",
                    subject: publicacio.title,
                    html: buildNewsletter(publicacio),
                    send: false
                })
            }
        );

        const resultat = await resend.json();

        if (!resend.ok) {
            return json({ error: resultat }, 502);
        }

        return json({
            success: true,
            mode: "esborrany",
            publicacio: publicacio.title,
            broadcast: resultat,
            correus_enviats: 0
        });

    } catch (error) {
        return json({ error: error.message }, 500);
    }
}
