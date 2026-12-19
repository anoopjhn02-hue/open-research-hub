import { z } from "zod";
import { bundledPapers } from "./semantic.js";
import { LibraryError } from "./personal.js";
import { mapSchema, verifySchema } from "./trace.js";
import { studySchema, prepareStudy } from "./study.js";

const selection = {
  passages: mapSchema.shape.passages
    .optional()
    .describe("Original supplied passages. Use this or paper_ids, never both."),
  paper_ids: z
    .array(z.string().trim().min(1).max(500))
    .min(1)
    .max(12)
    .optional()
    .describe(
      "Exact IDs from the bundled snapshot. Uses available abstracts only.",
    ),
};
export const mappingInput = z.strictObject({
  ...mapSchema.shape,
  ...selection,
});
export const checkInput = z.strictObject({
  ...verifySchema.shape,
  ...selection,
});
export const studyInput = z.strictObject({
  ...studySchema.shape,
  ...selection,
});

type Selection = z.infer<typeof mappingInput>;
export async function resolvePassages(
  input: Pick<Selection, "passages" | "paper_ids">,
) {
  const { passages, paper_ids } = input;
  if ((passages === undefined) === (paper_ids === undefined))
    throw new LibraryError("Choose either passages or paper_ids.");
  if (passages)
    return {
      passages,
      source_scope:
        "Supplied text only. Source labels are supplied by the caller.",
    };
  const papers = new Map((await bundledPapers()).map((p) => [p.id, p]));
  const records = [...new Set(paper_ids)].map((id) => {
    const p = papers.get(id);
    if (!p)
      throw new LibraryError(
        "Unknown snapshot ID. Check the current search results.",
      );
    if (!p.abstract?.trim())
      throw new LibraryError(
        "An abstract is missing. Select papers with abstracts or supply passages.",
      );
    const url = p.landing_url || p.open_access_url;
    return {
      source_id: id,
      title: p.title,
      tag: "[" + id + " | Abstract]",
      section: "Abstract",
      text: p.abstract,
      ...(/^https?:\/\//i.test(url) ? { url } : {}),
    };
  });
  return {
    passages: records,
    source_scope:
      "Bundled abstract excerpts only. They may be truncated. Recheck the original publication.",
  };
}
export async function studentBrief(input: z.input<typeof studyInput>) {
  const p = studyInput.parse(input);
  const { passages, source_scope } = await resolvePassages(p);
  const { paper_ids, ...study } = p;
  return { ...prepareStudy({ ...study, passages }), source_scope };
}
