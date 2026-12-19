import { z } from "zod";
import { domains } from "./clients.js";
import records from "./community.json" with { type: "json" };
export const licenses = [
    "cc0-1.0",
    "cc-by-4.0",
    "cc-by-sa-4.0",
    "odc-by",
    "odbl-1.0",
    "pddl-1.0",
    "mit",
    "apache-2.0",
];
const text = (min, max) => z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^<>\p{Cc}\p{Cf}]+$/u);
export const entryFields = {
    provider: z.enum(["zenodo", "huggingface"]),
    id: z
        .string()
        .max(140)
        .regex(/^(?:[1-9]\d{0,14}|[\w-][\w.-]*\/[\w-][\w.-]*)$/),
    title: text(3, 240),
    domain: z.enum(Object.keys(domains)),
    license: z.enum(licenses),
    checked_on: z.iso.date(),
    keywords: z.array(text(2, 48)).min(1).max(10),
    doi: z
        .string()
        .max(200)
        .regex(/^10\.\d{4,9}\/[a-zA-Z0-9._/()-]+$/)
        .optional(),
};
export const entry = z.strictObject(entryFields).superRefine((v, ctx) => {
    if ((v.provider === "zenodo") !== /^\d+$/.test(v.id))
        ctx.addIssue({
            code: "custom",
            message: "Use a numeric Zenodo record ID or Hugging Face owner/name",
        });
    if (v.checked_on > new Date().toISOString().slice(0, 10))
        ctx.addIssue({
            code: "custom",
            message: "Review date cannot be in the future",
        });
    if (new Set(v.keywords.map((k) => k.toLowerCase())).size !== v.keywords.length)
        ctx.addIssue({ code: "custom", message: "Duplicate keyword" });
});
export function catalog(input) {
    const rows = z.array(entry).parse(input);
    const keys = new Set();
    for (const r of rows) {
        for (const key of [r.provider + ":" + r.id, r.doi].filter(Boolean)) {
            if (keys.has(key.toLowerCase()))
                throw Error("Duplicate community ID or DOI: " + key);
            keys.add(key.toLowerCase());
        }
    }
    return rows;
}
export const community = catalog(records);
export function landing(provider, id) {
    return provider === "zenodo"
        ? "https://zenodo.org/records/" + id
        : "https://huggingface.co/datasets/" + id;
}
export function prepare(input) {
    const parsed = entry.safeParse(input);
    if (!parsed.success)
        return {
            submitted: false,
            valid: false,
            issues: parsed.error.issues.map((i) => i.message),
        };
    try {
        catalog([...community, parsed.data]);
    }
    catch {
        return {
            submitted: false,
            valid: false,
            issues: ["Already in the catalog. Submit a correction instead."],
        };
    }
    const r = parsed.data;
    return {
        submitted: false,
        valid: true,
        record: r,
        source: landing(r.provider, r.id),
        guide: "https://github.com/anoopjhn02-hue/open-research-hub/blob/main/CONTRIBUTING.md",
        issue: "https://github.com/anoopjhn02-hue/open-research-hub/issues/new?template=dataset.yml",
        next: "Draft only. Check access, license and title at the source. Submit the metadata for human review. Do not attach data or credentials.",
    };
}
