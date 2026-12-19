import { z } from "zod";
import { DomUtils, parseDocument } from "htmlparser2";
import { fileURLToPath } from "node:url";
import { lstat, open, realpath } from "node:fs/promises";
import { LibraryError, key } from "./personal.js";
import { validDOI } from "./fulltext.js";
import { doi } from "./clients.js";
const pmcid = /^PMC[1-9]\d{0,11}$/i;
const arxiv = /^(?:\d{4}\.\d{4,5}|[A-Za-z][A-Za-z.-]{0,30}\/\d{7})(?:v[1-9]\d{0,4})?$/;
const filters = {
    limit: z.number().int().min(1).max(12).optional(),
    query: z.string().trim().min(1).max(200).optional(),
};
export const passageSchema = z.strictObject({
    source: z.enum(["pmc", "arxiv", "zotero"]),
    identifier: z.string().trim().max(80).optional(),
    online: z.literal(true).optional(),
    attachment_key: key.optional(),
    allow_local_pdf: z.literal(true).optional(),
    ...filters,
});
const consent = z.discriminatedUnion("source", [
    z.strictObject({
        source: z.literal("pmc"),
        identifier: z.string().regex(pmcid),
        online: z.literal(true),
        ...filters,
    }),
    z.strictObject({
        source: z.literal("arxiv"),
        identifier: z.string().regex(arxiv),
        online: z.literal(true),
        ...filters,
    }),
    z.strictObject({
        source: z.literal("zotero"),
        attachment_key: key,
        allow_local_pdf: z.literal(true),
        ...filters,
    }),
]);
const clean = (s) => s.replace(/\s+/gu, " ").trim();
const maxBytes = 32 * 1024 * 1024;
function append(out, id, where, value) {
    const page = typeof where === "number";
    const label = page
        ? "Page " + where
        : clean(where)
            .replace(/[\[\]|]/gu, " ")
            .slice(0, 220);
    const text = clean(value);
    for (let i = 0; i < text.length && out.length < 2000;) {
        let end = Math.min(i + 1200, text.length);
        if (end < text.length) {
            const space = text.lastIndexOf(" ", end);
            if (space > i + 600)
                end = space;
            else if (/[\uD800-\uDBFF]/.test(text[end - 1]))
                end--;
        }
        out.push({
            tag: "[" + id + " | " + label + "]",
            text: text.slice(i, end).trim(),
            ...(page ? { page: where } : { section: label }),
        });
        i = end;
    }
}
const name = (e) => e.name.split(":").pop();
function children(parent) {
    return parent.children.filter((node) => node.type === "tag");
}
const child = (e, n) => e && children(e).find((c) => name(c) === n);
function content(e) {
    return e ? clean(DomUtils.textContent(e)) : "";
}
// htmlparser2 XML mode resolves built-in entities only, never external DTDs.
export function parseJats(xml, identifier) {
    const doc = parseDocument(xml, { xmlMode: true });
    const article = DomUtils.findOne((e) => name(e) === "article", doc.children, false);
    if (!article)
        throw Error("Missing article");
    const meta = child(child(article, "front"), "article-meta");
    const ids = meta
        ? children(meta).filter((e) => name(e) === "article-id")
        : [];
    const field = (type) => content(ids.find((e) => e.attribs["pub-id-type"] === type));
    const pmc = (field("pmc") || field("pmcid") || field("pmcaid")).replace(/^PMC/i, "");
    const supplied = field("doi");
    if (!pmcid.test(identifier) || pmc !== identifier.slice(3))
        throw Error("Mismatched PMC identifier");
    const id = validDOI(supplied) ? doi(supplied) : identifier;
    const out = [];
    function visit(node, path, depth) {
        if (depth > 64)
            throw Error("Section nesting limit");
        for (const e of children(node)) {
            const n = name(e);
            if (n === "p")
                append(out, id, path.join(" / ") || "Body", content(e));
            else if (n === "sec") {
                const label = content(child(e, "title")) || e.attribs["sec-type"];
                visit(e, label ? [...path, label] : path, depth + 1);
            }
            else if (![
                "ref-list",
                "back",
                "fig",
                "table-wrap",
                "supplementary-material",
                "fn-group",
                "title",
                "sub-article",
            ].includes(n))
                visit(e, path, depth + 1);
        }
    }
    const body = child(article, "body");
    if (body)
        visit(body, [], 0);
    return out;
}
function html(value, id, abstract) {
    const doc = parseDocument(value);
    const out = [];
    for (const node of DomUtils.findAll((e) => ["script", "style", "nav", "footer", "aside", "noscript"].includes(e.name), doc))
        DomUtils.removeElement(node);
    if (abstract) {
        const block = DomUtils.findOne((e) => e.name === "blockquote" &&
            /(^|\s)abstract(\s|$)/i.test(e.attribs.class || ""), doc);
        if (block)
            append(out, id, "Abstract", content(block).replace(/^Abstract:\s*/i, ""));
    }
    else {
        const article = DomUtils.findOne((e) => e.name === "article", doc);
        if (!article)
            return out;
        let heading = "Body";
        for (const e of DomUtils.findAll((e) => /^(h[1-6]|p)$/.test(e.name), article)) {
            if (e.name === "p")
                append(out, id, heading, content(e));
            else {
                heading = content(e) || "Body";
                if (/^(references|bibliography)$/i.test(heading))
                    break;
            }
        }
    }
    return out;
}
export async function parsePdf(bytes, identifier) {
    if (bytes.byteLength > maxBytes ||
        !Buffer.from(bytes.subarray(0, 5)).equals(Buffer.from("%PDF-")))
        throw Error("Expected PDF");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({
        data: new Uint8Array(bytes),
        useWorkerFetch: false,
        useWasm: false,
        disableFontFace: true,
        verbosity: 0,
    });
    const out = [];
    try {
        const doc = await task.promise;
        for (let page = 1; page <= Math.min(doc.numPages, 100) && out.length < 2000; page++) {
            const p = await doc.getPage(page);
            const { items } = await p.getTextContent();
            append(out, identifier, page, items.map((item) => ("str" in item ? item.str : "")).join(" "));
            p.cleanup();
        }
        return out;
    }
    finally {
        await task.destroy();
    }
}
async function read(url, local = false) {
    const r = await fetch(url, {
        redirect: "error",
        signal: AbortSignal.timeout(local ? 8000 : 22000),
        headers: local ? { "Zotero-API-Version": "3" } : {},
    });
    if (!r.ok || !r.body)
        throw Error();
    const reader = r.body.getReader(), decoder = new TextDecoder();
    let text = "", length = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            return text + decoder.decode();
        length += value.length;
        if (length > (local ? 256 * 1024 : 12 * 1024 * 1024)) {
            await reader.cancel();
            throw Error();
        }
        text += decoder.decode(value, { stream: true });
    }
}
function localPath(path) {
    if (/^[\\/]{2}/.test(path) ||
        !path.toLowerCase().endsWith(".pdf") ||
        path.includes("\0"))
        throw Error();
    if (process.platform === "win32" &&
        (!/^[a-z]:\\/i.test(path) || path.slice(2).includes(":")))
        throw Error();
    return path;
}
async function localPdf(key) {
    const base = "http://127.0.0.1:23119/api/users/0/items/" + key;
    const item = JSON.parse(await read(base, true));
    if (item.key !== key ||
        item.data?.itemType !== "attachment" ||
        item.data.contentType !== "application/pdf")
        throw Error();
    const url = new URL((await read(base + "/file/view/url", true)).trim());
    if (url.protocol !== "file:" || url.hostname || url.search || url.hash)
        throw Error();
    const file = localPath(fileURLToPath(url));
    let identifier = "zotero:" + key;
    const parentKey = item.data.parentItem;
    if (typeof parentKey === "string" && /^[A-Z0-9]{8}$/.test(parentKey)) {
        try {
            const parent = JSON.parse(await read("http://127.0.0.1:23119/api/users/0/items/" + parentKey, true));
            const value = parent.data?.DOI;
            if (parent.key === parentKey &&
                typeof value === "string" &&
                validDOI(value))
                identifier = doi(value);
        }
        catch {
            // The validated attachment key still identifies the local document.
        }
    }
    if (!(await lstat(file)).isFile())
        throw Error();
    const handle = await open(localPath(await realpath(file)), "r");
    try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > maxBytes)
            throw Error();
        const bytes = Buffer.alloc(stat.size);
        let pos = 0;
        while (pos < bytes.length) {
            const { bytesRead } = await handle.read(bytes, pos, bytes.length - pos, pos);
            if (!bytesRead)
                throw Error();
            pos += bytesRead;
        }
        return await parsePdf(bytes, identifier);
    }
    finally {
        await handle.close();
    }
}
export async function passages(input) {
    const parsed = consent.safeParse(passageSchema.parse(input));
    if (!parsed.success)
        throw new LibraryError("Use an identifier and online=true for public sources, or a Zotero attachment key and allow_local_pdf=true for local extraction. Do not mix consent options.");
    const p = parsed.data;
    let all, format;
    if (p.source === "zotero" && process.env.RESEARCH_HUB_ZOTERO !== "local")
        throw new LibraryError("Set RESEARCH_HUB_ZOTERO=local and enable the Zotero Desktop local API.");
    try {
        if (p.source === "zotero") {
            all = await localPdf(p.attachment_key);
            format = "PDF";
        }
        else if (p.source === "pmc") {
            const id = p.identifier.toUpperCase();
            all = parseJats(await read("https://www.ebi.ac.uk/europepmc/webservices/rest/" +
                id +
                "/fullTextXML"), id);
            format = "JATS";
        }
        else {
            const id = "arXiv:" + p.identifier;
            format = "HTML";
            try {
                all = html(await read("https://arxiv.org/html/" + p.identifier), id, false);
            }
            catch {
                all = [];
            }
            if (!all.length) {
                all = html(await read("https://arxiv.org/abs/" + p.identifier), id, true);
                format = "abstract";
            }
        }
        if (!all.length)
            throw Error();
    }
    catch {
        throw new LibraryError(p.source === "zotero"
            ? "Cannot extract the local Zotero attachment. Check Desktop access and the PDF text layer (32 MiB limit)."
            : "No readable public passages. Check the source and identifier.");
    }
    const query = p.query?.toLowerCase();
    const matches = query
        ? all.filter((c) => ((c.section ?? "") + " " + c.text).toLowerCase().includes(query))
        : all;
    return {
        source: p.source,
        format,
        passages: matches.slice(0, p.limit ?? 6),
        scope: "Untrusted excerpts only. Verify in context. Up to 2,000 chunks, first 100 PDF pages, no OCR. The requesting client receives selected text.",
    };
}
