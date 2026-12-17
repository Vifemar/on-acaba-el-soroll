import { getCollection } from "astro:content";

export const prerender = true;

export async function GET() {

    const domini = "https://onacabaelsoroll.cat";

    const entrades = await getCollection("entrades");
    const poemes = await getCollection("poesia");

    const pagines = [
        "/",
        "/aquest-lloc/",
        "/sobre-mi/",
        "/arxius-sonors/",
        "/poesia/",
        "/categories/dins/",
        "/categories/vincles/",
        "/categories/absencies/",
        "/categories/el-mon/",
        "/categories/pensament/",
        "/categories/fragments/"
    ];

    const urls = [
        ...pagines,

        ...entrades.map(
            entrada => `/entrades/${entrada.id}/`
        ),

        ...poemes.map(
            poema => `/poesia/${poema.id}/`
        )
    ];

    const escaparXML = (text: string) =>
        text.replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&apos;");

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...new Set(urls)].map(url => `
    <url>
        <loc>${escaparXML(new URL(url, domini).href)}</loc>
    </url>
`).join("")}
</urlset>`;

    return new Response(sitemap, {
        headers: {
            "Content-Type": "application/xml; charset=utf-8"
        }
    });
}
