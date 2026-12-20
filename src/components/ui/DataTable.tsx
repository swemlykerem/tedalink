import { Fragment, type Key, type ReactNode } from "react";

const alignment = {
  left: "text-left",
  center: "text-center",
  right: "text-right tabular-nums",
};

export type Column<Row> = {
  header: ReactNode;
  align?: keyof typeof alignment;
} & (
  | { key: keyof Row & string; render?: undefined }
  | { key: string; render: (row: Row, index: number) => ReactNode }
);

type DataTableProps<Row> = {
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey?: (row: Row, index: number) => Key;
  emptyText?: string;
  /** Content shown in a full-width row under a row, e.g. a form opened from it; null for none. */
  expanded?: (row: Row, index: number) => ReactNode;
};

export function DataTable<Row extends object>({
  columns,
  rows,
  rowKey,
  emptyText = "Henüz kayıt yok.",
  expanded,
}: DataTableProps<Row>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-ink">
        <thead className="border-b border-line text-muted">
          <tr>
            {columns.map(({ key, header, align = "left" }) => (
              <th key={key} scope="col" className={`px-4 py-3 text-[11px] font-semibold tracking-[0.1em] whitespace-nowrap uppercase ${alignment[align]}`}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-10 text-center text-muted">
                {emptyText}
              </td>
            </tr>
          )}
          {rows.map((row, index) => {
            const extra = expanded?.(row, index);
            return (
              <Fragment key={rowKey?.(row, index) ?? index}>
                <tr className={extra ? "bg-paper" : "hover:bg-paper"}>
                  {columns.map((column) => (
                    <td key={column.key} className={`px-4 py-3 ${alignment[column.align ?? "left"]}`}>
                      {column.render
                        ? column.render(row, index)
                        : String(row[column.key] ?? "—")}
                    </td>
                  ))}
                </tr>
                {extra && (
                  <tr className="bg-paper">
                    <td colSpan={columns.length} className="px-4 pt-0 pb-5">
                      {extra}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
