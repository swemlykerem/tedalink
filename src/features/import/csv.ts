export type Cell = string | number | Date | boolean | null;
export type FileRow = { number: number; cells: Cell[] };
export type Sheet = { sheet: string; rows: FileRow[] };

export function nonEmpty(cells: Cell[]) {
  return cells.some(cell => String(cell ?? "").trim() !== "");
}

export function decodeCsv(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1254").decode(bytes);
  }
}

// Count separators outside quotes. Prefer a separator repeated across records
// over a decimal comma or punctuation in an introductory line.
function delimiter(input: string) {
  const candidates = [";", "\t", ","];
  const scores = candidates.map(() => 0);
  let counts = candidates.map(() => 0);
  let quoted = false;
  for (let i = 0, lines = 0; i <= input.length && lines < 12; i++) {
    const c = input[i];
    if (c === '"') quoted = !quoted;
    if (quoted) continue;
    const index = candidates.indexOf(c);
    if (index >= 0) counts[index]++;
    if (c === "\n" || c === "\r" || i === input.length) {
      if (counts.some(Boolean)) lines++;
      counts.forEach((n, j) => { if (n) scores[j] += 10 + n; });
      counts = candidates.map(() => 0);
    }
  }
  return candidates[scores.indexOf(Math.max(...scores))];
}

export function parseCsv(source: string): FileRow[] {
  const input = source.replace(/^\uFEFF/, "");
  const sep = delimiter(input);
  const rows: FileRow[] = [];
  let cells: string[] = [];
  let value = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  for (let i = 0; i <= input.length; i++) {
    const c = input[i];
    if (quoted && c === '"') {
      if (input[i + 1] === '"') { value += '"'; i++; }
      else quoted = false;
    } else if (!quoted && c === '"' && !value) {
      quoted = true;
    } else if (!quoted && c === sep) {
      cells.push(value);
      value = "";
    } else if (c === "\n" || c === "\r" || i === input.length) {
      if (c === "\r" && input[i + 1] === "\n") i++;
      line++;
      if (quoted) {
        if (i === input.length) throw new Error("CSV dosyasında kapanmamış tırnak var.");
        value += "\n";
        continue;
      }
      cells.push(value);
      if (nonEmpty(cells)) rows.push({ number: start, cells });
      cells = [];
      value = "";
      start = line;
    } else {
      value += c;
    }
  }
  return rows;
}
