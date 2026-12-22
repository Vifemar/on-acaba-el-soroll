const DOMAIN = "https://onacabaelsoroll.cat";

function escapeHTML(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function safeURL(value) {
    try {
        const url = new URL(value, DOMAIN);
        return url.origin === DOMAIN ? url.href : "";
    } catch {
        return "";
    }
}

export function buildNewsletter(p, preview = false) {
    const title = escapeHTML(p.title);
    const description = escapeHTML(p.description);
    const category = escapeHTML(p.category);
    const image = p.image ? safeURL(p.image) : "";
    const audio = p.type === "arxiu-sonor";

    const url = audio
        ? DOMAIN + "/arxius-sonors/"
        : safeURL(p.url);

    let fragment = String(p.excerpt || "")
        .split("\n")
        .filter(line => !/^\s*#{1,6}\s/.test(line))
        .join("\n")
        .trim();

    if (fragment.length > 420) {
        fragment = fragment.slice(0, 420)
            .replace(/\s+\S*$/, "") + "…";
    }

    fragment = escapeHTML(fragment)
        .replace(/\n/g, "<br>");

    const unsubscribe = preview
        ? "#"
        : "{{{RESEND_UNSUBSCRIBE_URL}}}";

    return `<!DOCTYPE html>
<html lang="ca">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>

<body style="margin:0;background:#f3f0e8;color:#393630;">

<div style="max-width:560px;margin:0 auto;padding:35px 24px;
font-family:Georgia,serif;line-height:1.75;">

    <div style="text-align:center;">
        <img src="${DOMAIN}/lluna-logo.png"
             width="52" height="52" alt="">

        <p style="font-size:12px;letter-spacing:3px;">
            ON ACABA EL SOROLL
        </p>
    </div>

    <hr style="border:0;border-top:1px solid #ccc6bb;">

    <p style="text-align:center;font-size:12px;
              letter-spacing:2px;color:#777;">
        ${category}
    </p>

    <h1 style="text-align:center;font-weight:normal;
               line-height:1.2;font-size:32px;">
        ${title}
    </h1>

    <p style="text-align:center;font-style:italic;">
        ${description}
    </p>

    ${image ? `
        <img src="${escapeHTML(image)}"
             alt="${title}"
             style="width:100%;height:auto;margin:20px 0;">
    ` : ""}

    ${fragment ? `
        <div style="font-size:17px;margin:30px 0;">
            ${fragment}
        </div>
    ` : ""}

    <p style="text-align:center;margin:35px 0;">
        <a href="${escapeHTML(url || DOMAIN)}"
           style="display:inline-block;background:#393630;
                  color:#f5f2eb;text-decoration:none;
                  padding:12px 24px;">
            ${audio ? "Escoltar" : "Continuar llegint"} →
        </a>
    </p>

    <hr style="border:0;border-top:1px solid #ccc6bb;">

    <p style="text-align:center;font-style:italic;
              font-size:14px;">
        Sense publicitat. Sense soroll. Només paraules.
    </p>

    <p style="text-align:center;font-size:12px;color:#777;">
        Reps este correu perquè t'has subscrit
        voluntàriament a On acaba el soroll.
    </p>

    <p style="text-align:center;font-size:12px;">
        <a href="${unsubscribe}" style="color:#777;">
            Donar-me de baixa
        </a>
    </p>

</div>
</body>
</html>`;
}

export async function onRequestGet({ request }) {
    try {
        const tipus = new URL(request.url)
            .searchParams.get("tipus");

        const response = await fetch(
            DOMAIN + "/api/publicacions.json"
        );

        if (!response.ok) {
            throw new Error("Error de consulta");
        }

        const publicacions = await response.json();

        const p = tipus
            ? publicacions.find(p => p.type === tipus)
            : publicacions[0];

        if (!p) {
            return new Response("No hi ha publicacions", {
                status: 404
            });
        }

        return new Response(buildNewsletter(p, true), {
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Robots-Tag": "noindex, nofollow"
            }
        });

    } catch {
        return new Response("Error de previsualització", {
            status: 500
        });
    }
}
