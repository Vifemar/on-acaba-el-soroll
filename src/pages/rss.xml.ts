
import { getCollection } from "astro:content";

export const prerender = true;

const base = "https://onacabaelsoroll.cat";

function escapeXml(text: string) {
    return String(text ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

export async function GET() {
    const entrades = (await getCollection("entrades")).map(item => ({
        ...item,
        url: `${base}/entrades/${item.id}/`,
        guid: `${base}/entrades/${item.id}/`,
        categoria: item.data.category
    }));

    const poesia = (await getCollection("poesia")).map(item => ({
        ...item,
        url: `${base}/poesia/${item.id}/`,
        guid: `${base}/poesia/${item.id}/`,
        categoria: "Poesia"
    }));

    const arxiusSonors = (await getCollection("arxiusSonors")).map(item => ({
        ...item,
        url: `${base}/arxius-sonors/`,
        guid: `urn:onacabaelsoroll:audio:${item.id}`,
        categoria: "Arxius sonors"
    }));

    const publicacions = [
        ...entrades,
        ...poesia,
        ...arxiusSonors
    ].sort((a, b) =>
        b.data.date.valueOf() - a.data.date.valueOf()
    );

    const items = publicacions.map(item => `
        <item>
            <title>${escapeXml(item.data.title)}</title>
            <link>${escapeXml(item.url)}</link>
            <guid isPermaLink="false">${escapeXml(item.guid)}</guid>
            <description>${escapeXml(item.data.description)}</description>
            <pubDate>${item.data.date.toUTCString()}</pubDate>
            <category>${escapeXml(item.categoria)}</category>
        </item>
    `).join("");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"
         xmlns:atom="http://www.w3.org/2005/Atom">
        <channel>
            <title>On acaba el soroll</title>
            <link>${base}/</link>
            <description>Paraules, pensaments, poesia i silencis.</description>
            <language>ca</language>
            <atom:link href="${base}/rss.xml"
                       rel="self"
                       type="application/rss+xml" />
            ${items}
        </channel>
    </rss>`;

    return new Response(xml, {
        headers: {
            "Content-Type": "application/rss+xml; charset=utf-8"
        }
    });
}
