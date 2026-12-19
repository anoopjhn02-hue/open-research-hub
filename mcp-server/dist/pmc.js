import { json } from "./http.js";
import { fullXML } from "./clients.js";
// Both endpoints expose the PMC open-access subset only.
export async function article(id, max) {
    let text = "", kind = "JATS", license = null;
    try {
        text = await fullXML(id);
    }
    catch {
        /* try the independent PMC OA feed */
    }
    if (!text) {
        kind = "BioC";
        const records = await json("https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/" +
            id +
            "/unicode");
        const doc = records[0]?.documents?.[0];
        if (!doc ||
            String(doc.passages?.[0]?.infons?.["article-id_pmcid"] ?? doc.id).replace(/^PMC/i, "") !== id.slice(3))
            throw Error("Unexpected PMC record");
        license = doc.infons?.license || null;
        let section = "";
        for (const p of doc.passages) {
            const name = p.infons?.section_type;
            if (!p.text || ["REF", "SUPPL", "TABLE", "FIG"].includes(name))
                continue;
            if (name && name !== section) {
                section = name;
                text += "\n## " + name + "\n";
            }
            text += p.text + "\n";
        }
    }
    if (!text.trim())
        throw Error("Full text unavailable");
    return {
        source: "https://pmc.ncbi.nlm.nih.gov/articles/" + id + "/",
        license,
        kind,
        text: text.slice(0, max),
        truncated: text.length > max,
    };
}
