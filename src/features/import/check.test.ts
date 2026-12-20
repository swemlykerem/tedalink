import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { canCheck, checkRows, errorCsv, parseDate, parseNumber, parseUnit } from "./check";
import { suggest } from "./columns";
import { decodeCsv, parseCsv } from "./csv";
import { readFile } from "./file";

const header = "Fiş No;CARI UNVANI;Stok Adı;Br;Miktar;Fiyat;Tarih;Termin;Kabul Tarihi;Kabul Miktarı";
const line = "A;Çizgili;Halka;ad;10;1.234,56;01/12/2026;2026-12-12;";
function check(csv: string) {
  const [first, ...data] = parseCsv(header + "\n" + csv);
  return checkRows(data, suggest(first.cells));
}

describe("local import", () => {
  it.each([";", ",", "\t"])("reads quoted records separated by %s", sep => {
    expect(parseCsv('\r\nA' + sep + 'B\r\n"X' + sep + '""Y""\nZ"' + sep + '5\nlast' + sep + '6'))
      .toEqual([{ number: 2, cells: ["A", "B"] }, { number: 3, cells: ["X" + sep + '"Y"\nZ', "5"] },
        { number: 5, cells: ["last", "6"] }]);
  });
  it("decodes Turkish exports", () => {
    expect(decodeCsv(Uint8Array.of(0xdd, 0xfe, 0xfd, 0xf0, 0xfd))).toBe("İşığı");
    expect(decodeCsv(new TextEncoder().encode("İşığı"))).toBe("İşığı");
    expect(() => parseCsv('a;"b')).toThrow();
  });
  it("parses numbers, dates and unit aliases", () => {
    for (const n of ["1.234,56", "1234,56", "1234.56", 1234.56]) expect(parseNumber(n)).toBe(1234.56);
    expect(parseNumber("12abc")).toBeNaN();
    for (const d of ["01.01.2024", "01/01/2024", "2024-01-01", new Date("2024-01-01"), 45292, "45292.5"]) {
      expect(parseDate(d)).toBe("2024-01-01");
    }
    expect(parseDate("31/02/2024")).toBeUndefined();
    expect(["AD", "adet", "PCS", "ade", "kg", "KİLO", "kilogram", "lt", "l", "litre", "KOLİ", "Rulo", "palet"].map(parseUnit))
      .toEqual(["adet", "adet", "adet", "adet", "kg", "kg", "kg", "lt", "lt", "lt", "koli", "rulo", "palet"]);
  });
  it("suggests Turkish headers, skips unmapped data and reports original file lines", () => {
    const mapping = suggest(header.split(";"));
    expect(canCheck(mapping)).toBe(true);
    expect(canCheck({ ...mapping, unit: mapping.qty })).toBe(false);
    const result = check(line + ";;private\n\n" + line.replace("ad;", "ton;") + "31/11/2026;4");
    expect(result.rows).toHaveLength(1);
    expect(JSON.stringify(result.rows)).not.toContain("private");
    expect(result.rows[0].promisedDispatchDate).toBe("2026-12-12");
    expect(result.errors.map(e => [e.number, e.column])).toEqual([[4, "Birim"], [4, "Teslim alma tarihi"]]);
    expect(errorCsv(result.errors)).toContain("adet, kg, lt, koli, rulo, palet");
  });
  it("names the unrecognized unit in the preview and CSV and distinguishes a missing unit", () => {
    const { errors } = check(line.replace(";ad;", "; metre ;"));
    const message = "“metre” birimi tanınmadı. Desteklenen birimler: adet, kg, lt, koli, rulo, palet.";
    expect(errors).toEqual([{ number: 2, column: "Birim", message }]);
    expect(errorCsv(errors)).toContain(message);
    expect(check(line.replace(";ad;", ";;")).errors[0].message).toBe("Bu alanı doldur.");
  });
  it("uses the completion date, or the last incomplete receipt", () => {
    const parts = line + "12.12.2026;6\n" + line + "10.12.2026;4\n" + line + "15.12.2026;1";
    expect(check(parts).rows).toMatchObject([{ qty: 10, acceptedQty: 11, deliveryDate: "2026-12-12" }]);
    expect(check(parts.replaceAll(";10;", ";12;")).rows[0].deliveryDate).toBe("2026-12-15");
  });
  it.each(["Çizgili", "Halka", "10"])("rejects the whole conflicting group for %s", field => {
    const result = check(line + "10.12.2026;4\n" + line.replace(field, "11") + "12.12.2026;6");
    expect(result.rows).toHaveLength(0);
    expect(result.errors.map(e => e.number)).toEqual([2, 3]);
  });
  it("checks the downloadable sample and enforces limits", async () => {
    const file = new File([readFileSync("public/ornek/siparis-gecmisi.csv")], "sample.csv");
    const [{ rows: [first, ...data] }] = await readFile(file);
    const result = checkRows(data, suggest(first.cells));
    expect(result.errors).toHaveLength(1);
    expect(result.rows).toHaveLength(55);
    expect(new Set(result.rows.map(row => row.supplier)).size).toBe(4);
    expect(new Set(result.rows.map(row => row.material)).size).toBe(6);
    expect(result.rows[1]).toMatchObject({ qty: 40, acceptedQty: 40, waybillQty: 40, invoicedQty: 40 });
    expect(() => checkRows(Array(20001).fill(data[0]), {})).toThrow(/20.000/);
    await expect(readFile(new File([new Uint8Array(5242881)], "a.xls"))).rejects.toThrow(/5 MB/);
  });
});
