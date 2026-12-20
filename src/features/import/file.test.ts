import { crc32 } from "node:zlib";
import { expect, it } from "vitest";
import { readFile } from "./file";

// A small, uncompressed ZIP for testing the browser entry without an Excel writer.
function workbook(files: Record<string, string>) {
  const entries: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(files)) {
    const data = Buffer.from(xml);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(path.length, 26);
    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50);
    header.copy(index, 6, 4);
    index.writeUInt32LE(offset, 42);
    directory.push(index, Buffer.from(path));
    entries.push(header, Buffer.from(path), data);
    offset += 30 + path.length + data.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2, 8);
  end.writeUInt16LE(directory.length / 2, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return new File([Buffer.concat([...entries, central, end])], "history.xlsx");
}

it("reads multiple XLSX sheets and keeps original row numbers", async () => {
  const type = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet";
  const sheet = '<worksheet><sheetData><row r="3"><c r="A3"><v>123</v></c></row></sheetData></worksheet>';
  const file = workbook({
    "xl/workbook.xml": '<workbook><sheets><sheet name="Bir" sheetId="1" r:id="r1"/><sheet name="İki" sheetId="2" r:id="r2"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": '<Relationships>' + [1, 2].map(i =>
      '<Relationship Id="r' + i + '" Type="' + type + '" Target="worksheets/sheet' + i + '.xml"/>').join("") + "</Relationships>",
    "xl/worksheets/sheet1.xml": sheet,
    "xl/worksheets/sheet2.xml": sheet.replace("123", "456"),
  });
  expect(await readFile(file)).toEqual([
    { sheet: "Bir", rows: [{ number: 3, cells: [123] }] },
    { sheet: "İki", rows: [{ number: 3, cells: [456] }] },
  ]);
});

it("reads legacy OLE/BIFF shared strings, compact numbers and rejects a cyclic chain", async () => {
  const bytes = Buffer.alloc(11 * 512);
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  bytes.writeUInt16LE(9, 30);
  bytes.writeUInt32LE(1, 44);
  bytes.writeUInt32LE(1, 48);
  bytes.writeUInt32LE(0xfffffffe, 516);
  for (let i = 2; i <= 9; i++) bytes.writeUInt32LE(i === 9 ? 0xfffffffe : i + 1, 512 + i * 4);
  const directory = 1024 + 128;
  bytes.write("Workbook", directory, "utf16le");
  bytes.writeUInt32LE(2, directory + 116);
  bytes.writeUInt32LE(4096, directory + 120);
  let pos = 1536;
  function record(id: number, length: number) {
    bytes.writeUInt16LE(id, pos);
    bytes.writeUInt16LE(length, pos + 2);
    pos += length + 4;
    return bytes.subarray(pos - length, pos);
  }
  const bound = record(0x85, 9);
  bound.set([1, 0, 65], 6);
  const sst = record(0xfc, 17);
  sst.writeUInt32LE(1, 0);
  sst.writeUInt32LE(1, 4);
  sst.set([3, 0, 1], 8);
  sst.write("Fiş", 11, "utf16le");
  record(0x0a, 0);
  bound.writeUInt32LE(pos - 1536);
  record(0xfd, 10);
  const amount = record(0x27e, 10);
  amount.writeUInt16LE(1);
  amount.writeUInt32LE(12345 * 4 + 3, 6);
  record(0x0a, 0);
  expect(await readFile(new File([bytes], "history.xls"))).toEqual([
    { sheet: "A", rows: [{ number: 1, cells: ["Fiş"] }, { number: 2, cells: [123.45] }] },
  ]);
  bytes.writeUInt32LE(2, 520);
  await expect(readFile(new File([bytes], "history.xls"))).rejects.toThrow(/Dosya/);
});
