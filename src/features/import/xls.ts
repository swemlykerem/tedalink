import { nonEmpty, type Cell, type Sheet } from "./csv";

const invalid = "XLS dosyası okunamadı. Dosyayı XLSX olarak kaydedip tekrar dene.";
const u16 = (view: DataView, offset: number) => view.getUint16(offset, true);
const u32 = (view: DataView, offset: number) => view.getUint32(offset, true);
const utf16 = new TextDecoder("utf-16le");
function ensure(valid: unknown): asserts valid {
  if (!valid) throw new Error(invalid);
}

// OLE compound files store the workbook in a chain of sectors, or in the
// root entry's mini-stream for workbooks smaller than 4096 bytes.
function workbook(bytes: Uint8Array) {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const size = 2 ** u16(header, 30);
  ensure(u32(header, 0) === 0xe011cfd0 && (size === 512 || size === 4096));
  const sectors = Math.floor(bytes.length / size) - 1;
  function sector(id: number) {
    ensure(id < sectors);
    return new DataView(bytes.buffer, bytes.byteOffset + (1 + id) * size, size);
  }
  // With the 5 MB cap the header's 109 FAT pointers suffice.
  const count = u32(header, 44);
  ensure(count <= 109);
  const fat = Array.from({ length: count }, (_, i) => sector(u32(header, 76 + 4 * i)));
  function stream(first: number, storage?: { root: Uint8Array; table: DataView }) {
    const stride = storage ? 64 : size;
    const source = storage ? storage.root : bytes.subarray(size);
    const ids = new Set<number>();
    for (let id = first; id !== 0xfffffffe;) {
      ensure(!ids.has(id) && (id + 1) * stride <= source.length);
      ids.add(id);
      id = storage ? u32(storage.table, id * 4) : u32(fat[Math.floor(id * 4 / size)], id * 4 % size);
    }
    const data = new Uint8Array(ids.size * stride);
    let offset = 0;
    for (const id of ids) {
      data.set(source.subarray(id * stride, (id + 1) * stride), offset);
      offset += stride;
    }
    return data;
  }
  const directory = stream(u32(header, 48));
  const entries = new DataView(directory.buffer);
  for (let p = 128; p < directory.length; p += 128) {
    const name = utf16.decode(directory.subarray(p, p + 64)).split("\0")[0];
    if (!/^(Workbook|Book)$/i.test(name)) continue;
    const first = u32(entries, p + 116);
    const length = u32(entries, p + 120);
    const data = length >= 4096 ? stream(first) : stream(first, {
      root: stream(u32(entries, 116)), table: new DataView(stream(u32(header, 60)).buffer),
    });
    ensure(length <= data.length);
    return new DataView(data.buffer, 0, length);
  }
  throw new Error(invalid);
}

function record(view: DataView, offset: number) {
  const size = u16(view, offset + 2);
  return {
    id: u16(view, offset), data: new DataView(view.buffer, view.byteOffset + offset + 4, size),
    next: offset + 4 + size,
  };
}

// BIFF8 shared strings can switch encoding across CONTINUE boundaries.
function strings(chunks: DataView[], offset: number, count: number) {
  let chunk = 0;
  function byte() {
    if (offset === chunks[chunk].byteLength) { chunk++; offset = 0; }
    return chunks[chunk].getUint8(offset++);
  }
  const word = () => byte() + 256 * byte();
  const result: string[] = [];
  for (let i = 0; i < count; i++) {
    const length = word();
    const flags = byte();
    const runs = flags & 8 ? word() : 0;
    const extra = flags & 4 ? word() + 65536 * word() : 0;
    let wide = flags & 1;
    let text = "";
    for (let j = 0; j < length; j++) {
      if (offset === chunks[chunk].byteLength) wide = byte() & 1;
      text += String.fromCharCode(wide ? word() : byte());
    }
    for (let j = 0; j < runs * 4 + extra; j++) byte();
    result.push(text);
  }
  return result;
}

function rk(value: number) {
  const buffer = new DataView(new ArrayBuffer(8));
  buffer.setUint32(4, value & ~3, true);
  const n = value & 2 ? value >> 2 : buffer.getFloat64(0, true);
  return value & 1 ? n / 100 : n;
}

export function readXls(bytes: Uint8Array): Sheet[] {
  const view = workbook(bytes);
  const sheets: { sheet: string; offset: number }[] = [];
  let shared: string[] = [];
  let pos = 0;
  while (pos < view.byteLength) {
    const { id, data, next } = record(view, pos);
    pos = next;
    if (id === 0x0a) break;
    ensure(id !== 0x2f); // encrypted
    if (id === 0x85 && data.getUint8(5) === 0) {
      const length = data.getUint8(6);
      let sheet = "";
      for (let i = 0; i < length; i++) {
        sheet += String.fromCharCode(data.getUint8(7) & 1 ? u16(data, 8 + 2 * i) : data.getUint8(8 + i));
      }
      sheets.push({ sheet, offset: u32(data, 0) });
    }
    if (id === 0xfc) {
      const chunks = [data];
      while (pos < view.byteLength && u16(view, pos) === 0x3c) {
        const continuation = record(view, pos);
        chunks.push(continuation.data);
        pos = continuation.next;
      }
      shared = strings(chunks, 8, u32(data, 4));
    }
  }
  ensure(sheets.length && new Set(sheets.map(s => s.offset)).size === sheets.length);
  return sheets.map(({ sheet, offset }) => {
    const rows = new Map<number, Cell[]>();
    for (let p = offset; p < view.byteLength;) {
      const { id, data, next } = record(view, p);
      p = next;
      if (id === 0x0a) break;
      if (![0xfd, 0x204, 0x203, 0x27e, 0xbd, 0x06].includes(id)) continue;
      const row = u16(data, 0) + 1;
      const column = u16(data, 2);
      ensure(column <= 255);
      const cells = rows.get(row) ?? [];
      rows.set(row, cells);
      if (id === 0xfd) {
        const value = shared[u32(data, 6)];
        ensure(value !== undefined);
        cells[column] = value;
      } else if (id === 0x204) cells[column] = strings([data], 6, 1)[0];
      else if (id === 0x27e) cells[column] = rk(u32(data, 6));
      else if (id === 0xbd) {
        for (let j = 6; j + 4 <= data.byteLength - 2; j += 6) cells[column + (j - 6) / 6] = rk(u32(data, j));
      } else if (id === 0x06 && u16(data, 12) === 0xffff) {
        if (data.getUint8(6) === 0) cells[column] = strings([record(view, p).data], 0, 1)[0];
      } else cells[column] = data.getFloat64(6, true);
    }
    return { sheet, rows: Array.from(rows, ([number, cells]) => ({ number, cells: Array.from(cells, c => c ?? null) }))
      .filter(row => nonEmpty(row.cells)).sort((a, b) => a.number - b.number) };
  });
}
