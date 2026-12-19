type Row = {
  record_id: string;
  title: string;
  decision?: string;
  notes?: string;
  cells: { column: string; value: string; citation: string }[];
};
const csvCell = (s: string) =>
  '"' +
  (/^[\s\p{Cc}]*[=+@\-]/u.test(s) ? "'" : "") +
  s.replaceAll('"', '""') +
  '"';
const md = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/[\\|`*_\[\]~]/g, "\\$&")
    .replace(/\r\n?|\n/g, "<br>");
const label = (s: string) =>
  s
    .replace(/\s+/gu, " ")
    .replace(/[^\p{L}\p{M}\p{N} .,\-]/gu, (c) => "#" + c.codePointAt(0) + ";");
function base(id: string, x: number, y: number, seed: number) {
  return {
    id,
    x,
    y,
    angle: 0,
    seed,
    version: 1,
    versionNonce: seed,
    updated: 1,
    isDeleted: false,
    groupIds: [],
    frameId: null,
    link: null,
    locked: false,
    strokeColor: "#164e63",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    roundness: null,
  };
}
function textNode(
  id: string,
  raw: string,
  x: number,
  y: number,
  seed: number,
  arrows: string[],
) {
  const text = raw
    .split(/\r\n?|\n/)
    .map((line) => line.match(/.{1,36}/gu)?.join("\n") ?? "")
    .join("\n");
  return {
    ...base(id, x, y, seed),
    type: "text",
    width: 400,
    height: text.split("\n").length * 20,
    fontSize: 16,
    fontFamily: 3,
    lineHeight: 1.25,
    text,
    originalText: text,
    autoResize: false,
    textAlign: "left",
    verticalAlign: "top",
    containerId: null,
    boundElements: arrows.map((id) => ({ id, type: "arrow" })),
  };
}
function arrow(
  id: string,
  y: number,
  toY: number,
  seed: number,
  start: string,
  end: string,
) {
  return {
    ...base(id, 405, y, seed),
    type: "arrow",
    width: 100,
    height: Math.abs(toY - y),
    points: [
      [0, 0],
      [100, toY - y],
    ],
    startBinding: { elementId: start, focus: 0, gap: 5 },
    endBinding: { elementId: end, focus: 0, gap: 5 },
    startArrowhead: null,
    endArrowhead: "arrow",
    lastCommittedPoint: null,
    elbowed: false,
    boundElements: [],
  };
}
export function formats(columns: string[], rows: Row[]) {
  const headings = [
    "Record ID",
    "Title",
    "Decision",
    "Notes",
    ...columns.flatMap((c) => [c, c + " citation"]),
  ];
  const table = [
    headings,
    ...rows.map((r) => [
      r.record_id,
      r.title,
      r.decision ?? "",
      r.notes ?? "",
      ...columns.flatMap((c) => {
        const cell = r.cells.find((v) => v.column === c);
        return [cell?.value ?? "", cell?.citation ?? ""];
      }),
    ]),
  ];
  const csv =
    table.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  const markdown =
    [headings, headings.map(() => "---"), ...table.slice(1)]
      .map((row) => "| " + row.map(md).join(" | ") + " |")
      .join("\n") + "\n";
  const elements: object[] = [],
    graph = ["flowchart LR"];
  let y = 0;
  rows.forEach((row, i) => {
    const p = "paper" + i,
      d = "decision" + i,
      n = "notes" + i,
      a = "a" + i,
      b = "b" + i,
      seed = i * 5 + 1;
    const title = row.record_id + " · " + row.title,
      decision = row.decision ?? "Undecided",
      note = row.notes ?? "No notes";
    graph.push(
      p + '["' + label(title) + '"]',
      p + " --> " + d + '["' + label(decision) + '"]',
      p + " --> " + n + '["' + label(note) + '"]',
    );
    const outcome = textNode(d, decision, 510, y, seed + 1, [a]);
    const notes = textNode(n, note, 510, y + outcome.height + 40, seed + 2, [
      b,
    ]);
    const paper = textNode(p, title, 0, y, seed, [a, b]);
    const h = Math.max(paper.height, notes.y + notes.height - y);
    paper.y += (h - paper.height) / 2;
    elements.push(
      paper,
      outcome,
      notes,
      arrow(a, y + h / 2, outcome.y + outcome.height / 2, seed + 3, p, d),
      arrow(b, y + h / 2, notes.y + notes.height / 2, seed + 4, p, n),
    );
    y += h + 80;
  });
  return {
    csv,
    markdown,
    excalidraw: JSON.stringify({
      type: "excalidraw",
      version: 2,
      source: "Open Research Hub",
      elements,
      appState: { viewBackgroundColor: "#ffffff" },
      files: {},
    }),
    mermaid: graph.join("\n") + "\n",
  };
}
