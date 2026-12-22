
import { getCollection } from "astro:content";

export const prerender = true;

export async function GET() {
    const entrades = await getCollection("entrades");
    const poesia = await getCollection("poesia");
    const sonors = await getCollection("arxiusSonors");

    const base = "https://onacabaelsoroll.cat";

    const publicacions = [
        ...entrades.map(p => ({
            key: `entrades/${p.id}`,
            type: "entrada",
            title: p.data.title,
            date: p.data.date.toISOString(),
            category: p.data.category,
            description: p.data.description,
            image: p.data.image ?? null,
            excerpt: p.body?.split(/\n\s*\n/)[0] ?? "",
            url: `${base}/entrades/${p.id}/`
        })),

        ...poesia.map(p => ({
            key: `poesia/${p.id}`,
            type: "poesia",
            title: p.data.title,
            date: p.data.date.toISOString(),
            category: p.data.category,
            description: p.data.description ?? "",
            image: p.data.image ?? null,
            excerpt: p.body?.split(/\n\s*\n/)[0] ?? "",
            url: `${base}/poesia/${p.id}/`
        })),

        ...sonors.map(p => ({
            key: `arxius-sonors/${p.id}`,
            type: "arxiu-sonor",
            title: p.data.title,
            date: p.data.date.toISOString(),
            category: "Arxius sonors",
            description: p.data.description,
            image: null,
            excerpt: "",
            url: `${base}/arxius-sonors/${p.id}/`
        }))
    ];

    publicacions.sort(
        (a, b) => b.date.localeCompare(a.date)
    );

    return new Response(
        JSON.stringify(publicacions, null, 2),
        {
            headers: {
                "Content-Type": "application/json; charset=utf-8"
            }
        }
    );
}
