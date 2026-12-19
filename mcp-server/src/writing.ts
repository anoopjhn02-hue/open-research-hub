import { createHash } from "node:crypto";
import { z } from "zod";
import { doi } from "./clients.js";
import { bib, risEntry } from "./exports.js";
import { validDOI } from "./fulltext.js";
import { LibraryError } from "./personal.js";
import { mapSchema } from "./trace.js";

const text = (max: number) => z.string().max(max).regex(/\S/);
const identifier = text(300)
  .refine(validDOI)
  .refine((s) => !/[\p{Cc}\p{Cf}\p{Cs}<>]/u.test(s));
const citation = z.object({
  doi: identifier,
  title: text(1000),
  authors: z.array(text(150)).max(25).optional(),
  year: z.number().int().min(1000).max(2100).optional(),
});
export const manuscriptSchema = z.object({
  text: text(50000).describe(
    "Plain manuscript with [@doi:10.…/…] markers. All matching text is processed, including code blocks.",
  ),
  records: z
    .array(citation)
    .max(25)
    .describe("Supplied metadata only. No lookup or verification."),
});

type Citation = z.infer<typeof citation>;
const link = (key: string) =>
  "https://doi.org/" +
  key
    .split("/")
    .map((part) =>
      encodeURIComponent(part).replace(
        /[!'()*]/g,
        (c) => "%" + c.charCodeAt(0).toString(16),
      ),
    )
    .join("/");

export async function manuscript(input: z.input<typeof manuscriptSchema>) {
  const { text, records } = manuscriptSchema.parse(input);
  const byDoi = new Map<string, Citation | null>();
  for (const record of records) {
    const key = doi(record.doi);
    const normalized = { ...record, doi: key, authors: record.authors ?? [] };
    const prior = byDoi.get(key);
    // Conflicting metadata cannot be resolved by which record appeared first.
    byDoi.set(
      key,
      prior !== undefined &&
        JSON.stringify(prior) !== JSON.stringify(normalized)
        ? null
        : normalized,
    );
  }
  const rows: (Citation & { authors: string[]; url: string })[] = [];
  const resolved = new Map<string, string>();
  const unresolved = new Map<string, string>();
  const warnings = [
    "Supplied metadata only. Verify the references and check generated keys before merging.",
  ];
  let markers = 0;
  const rewritten = text.replace(
    /\[@doi:([^\]\r\n]*)\]/gi,
    (marker, raw: string) => {
      if (++markers > 250)
        throw new LibraryError(
          "Split the manuscript into sections of at most 250 DOI markers.",
        );
      const key = doi(raw);
      const record = byDoi.get(key);
      if (!record) {
        unresolved.set(
          marker,
          record === null
            ? "conflicting_records"
            : identifier.safeParse(raw).success
              ? "missing_record"
              : "invalid_doi",
        );
        return marker;
      }
      if (!resolved.has(key)) {
        rows.push({ ...record, authors: record.authors ?? [], url: link(key) });
        resolved.set(key, "hub" + rows.length);
        if (!record.authors?.length || !record.year)
          warnings.push("Incomplete author or year metadata for " + key);
      }
      return "[@" + resolved.get(key) + "]";
    },
  );
  if (!markers) warnings.push("No complete DOI markers found.");
  if (unresolved.size)
    warnings.push(
      "Unresolved markers were left unchanged and omitted from both bibliographies.",
    );
  if (/@hub\d+\b/i.test(text))
    warnings.push(
      "Existing hub citation keys may collide. Review the rewritten text before use.",
    );
  return {
    text: rewritten,
    resolved: Array.from(resolved, ([doi, key]) => ({ doi, key })),
    unresolved: Array.from(unresolved, ([marker, reason]) => ({
      marker,
      reason,
    })),
    bibtex: rows.map(bib).join("\n"),
    ris: rows.map(risEntry).join("\r\n"),
    warnings,
  };
}

const note = citation.extend({
  id: text(700).trim().describe("Stable source ID, never a file path."),
  doi: identifier.optional(),
  notes: text(3000).optional(),
  passages: mapSchema.shape.passages.max(5).optional(),
});
export const vaultSchema = z.object({
  records: z.array(note).min(1).max(25),
  dry_run: z
    .boolean()
    .optional()
    .describe(
      "Defaults to true. False returns Markdown strings. No files are written.",
    ),
});

// Keep all untrusted formatting inert, including wikilinks, HTML and block markers.
const literal = (value: string) =>
  value
    .replace(/[\p{Cc}\u2028\u2029]+/gu, " ")
    .replace(/[^\p{L}\p{M}\p{N} ]/gu, (c) => "&#" + c.codePointAt(0) + ";");

export async function vault(input: z.input<typeof vaultSchema>) {
  const { records, dry_run = true } = vaultSchema.parse(input);
  const used = new Set<string>();
  let bytes = 0;
  const files = records.map((record) => {
    const source_id = record.id;
    const path =
      "paper-" +
      createHash("sha256").update(source_id).digest("hex").slice(0, 24) +
      ".md";
    if (used.has(path))
      throw new LibraryError("Provide a unique record ID for each note.");
    used.add(path);
    const file = { path, source_id };
    if (dry_run) return file;
    const lines = [
      "# " + literal(record.title),
      "",
      "Source ID · " + literal(source_id),
    ];
    if (record.doi) lines.push("", "[Open DOI](" + link(doi(record.doi)) + ")");
    if (record.authors?.length)
      lines.push("", record.authors.map(literal).join(", "));
    if (record.year) lines.push("", String(record.year));
    if (record.notes) lines.push("", "## Notes", "", literal(record.notes));
    for (const p of record.passages ?? []) {
      lines.push(
        "",
        "## Supplied passage",
        "",
        "> " + literal(p.text),
        "",
        [
          p.source_id ?? source_id,
          p.title,
          p.tag,
          p.section,
          p.page && "Page " + p.page,
          p.url,
        ]
          .filter((v): v is string => typeof v === "string")
          .map(literal)
          .join(" · "),
      );
    }
    const content = lines.join("\n") + "\n";
    bytes += Buffer.byteLength(content);
    if (bytes > 250000)
      throw new LibraryError(
        "Split notes into batches under 250 KB of Markdown.",
      );
    return { ...file, content };
  });
  return {
    dry_run,
    files,
    warnings: [
      "No files written. Verify supplied provenance and check for existing filenames before saving. Private notes may be synced by your vault.",
    ],
  };
}
