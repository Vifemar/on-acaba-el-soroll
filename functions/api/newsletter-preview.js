const DOMAIN = "https://onacabaelsoroll.cat";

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
        const resposta = await fetch(
            `${DOMAIN}/api/publicacions.json?t=${Date.now()}`,
            { cache: "no-store" }
        );

        if (!resposta.ok) {
            throw new Error("No s'han pogut consultar les publicacions");
        }

        const publicacions = await resposta.json();

        if (!Array.isArray(publicacions)) {
            throw new Error("Format de publicacions incorrecte");
        }

        const { results } = await env.DB.prepare(`
            SELECT publication_key, status
            FROM newsletter_publications
        `).all();

        const registrades = new Map(
            results.map(p => [p.publication_key, p.status])
        );

        const excloses = results.filter(
            p => p.status === "excluded"
        ).length;

        if (excloses < 19) {
            throw new Error("Inicialització incompleta");
        }

        const noves = publicacions.filter(
            p => !registrades.has(p.key)
        );

        return json({
            mode: "simulacio",
            total_publicacions: publicacions.length,
            publicacions_registrades: results.length,
            publicacions_excloses: excloses,
            publicacions_noves: noves.length,
            correus_enviats: 0,
            noves
        });

    } catch (error) {
        return json({
            error: error.message
        }, 500);
    }
}
