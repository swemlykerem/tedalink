import { decodeCsv, nonEmpty, parseCsv, type Sheet } from "./csv";
import { readXls } from "./xls";

const messages = {
  size: "Dosya boyutu 5 MB’ı aşamaz.",
  type: "CSV, XLSX veya XLS dosyası seç.",
  invalid: "Dosya okunamadı. Biçimini kontrol edip tekrar dene.",
  empty: "Dosyada veri yok. Başlık ve sipariş satırları olan bir dosya seç.",
};

export async function readFile(file: File): Promise<Sheet[]> {
  if (file.size > 5 * 1024 * 1024) throw new Error(messages.size);
  if (!/\.(csv|xlsx?)$/i.test(file.name)) throw new Error(messages.type);
  const bytes = new Uint8Array(await file.arrayBuffer());
  let sheets: Sheet[];
  if (/\.csv$/i.test(file.name)) {
    sheets = [{ sheet: file.name, rows: parseCsv(decodeCsv(bytes)) }];
  } else {
    try {
      if (bytes[0] === 0xd0) sheets = readXls(bytes);
      else {
        const { default: readExcel } = await import("read-excel-file/browser");
        sheets = (await readExcel(bytes, { worker: typeof Worker !== "undefined" })).map(({ sheet, data }) => ({
          sheet, rows: data.map((cells, i) => ({ number: i + 1, cells })).filter(row => nonEmpty(row.cells)),
        }));
      }
    } catch {
      throw new Error(messages.invalid);
    }
  }
  if (!sheets.some(s => s.rows.length)) throw new Error(messages.empty);
  return sheets;
}
