# Study with evidence

These tools work offline. Your AI client can still send results to its provider. Use public passages unless your client is approved for private research.

## Rehearse a defence

Try the MCP prompt `viva_practice` with a topic, or call `prepare_viva` with this synthetic example.

```json
{
  "claims": [{"id":"growth","text":"Shade increased maple height by 45%."}],
  "passages": [{"source_id":"saplings","tag":"[saplings | Results]","text":"Shade did not increase maple height by 30% at the fenced plot."}]
}
```

Answer the question and follow-up aloud. Repeat with `"reveal": true` to inspect evidence hints. Here the numbers differ and the source contains a negation. Explain why this passage cannot establish the claim. No grade is assigned.

## Build cards

Call `create_research_flashcards` with the same input, omitting reveal. Both tools also accept bundled `paper_ids` instead of passages. Check quotes, cautions and source tags. Unmatched claims do not produce cards.

Save the decoded `anki_tsv` as UTF-8 text. In Anki preview a tab-separated import with HTML off. Map the two fields to Front and Back. Check first-field duplicates and update settings before importing. The Hub does not schedule reviews or modify your deck.

## Format journal references

Call `format_citations` with one to 25 items or bundled paper_ids. Try this fictional record.

```json
{
  "style": "apa",
  "items": [{"id":"saplings","title":"Maple saplings under shade","authors":[{"family":"Chen","given":"Ari"}],"venue":"Example Journal","year":2025,"volume":"2","pages":"10-15"}]
}
```

Choose `apa`, `ieee` or `mla`. Supply records in citation order. Match bibliography entries by bibliography_ids because a style may reorder them. Use literal names for organizations or unsplit names. Verify missing fields, author order and publication type against the publisher. Output is plain text with English locale conventions. Restore italics in your editor. Titles remain in their published language.

See the [research report](LEARNING-RESEARCH.md) and [style credits](csl/NOTICE.md).
