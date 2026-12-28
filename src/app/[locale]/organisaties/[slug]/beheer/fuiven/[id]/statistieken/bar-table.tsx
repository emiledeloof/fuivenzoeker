/** A chart that is a table: every row has its number, with a bar as long as its share of the highest. */
export function BarTable({
  caption,
  headers,
  rows,
  format,
}: {
  caption: string;
  headers: [string, string];
  rows: { key: number; label: string; count: number }[];
  format: (count: number) => string;
}) {
  const most = Math.max(...rows.map(({ count }) => count));
  return (
    <table className="w-full">
      <caption className="pb-2 text-left text-lg font-bold">{caption}</caption>
      <thead className="text-left text-sm">
        <tr>
          <th scope="col" className="pr-3">
            {headers[0]}
          </th>
          <th scope="col">{headers[1]}</th>
        </tr>
      </thead>
      <tbody className="tabular-nums">
        {rows.map(({ key, label, count }) => (
          <tr key={key}>
            <th scope="row" className="py-0.5 pr-3 text-left text-sm font-normal whitespace-nowrap">
              {label}
            </th>
            <td className="w-full border-l-2 border-ink py-0.5">
              <div className="flex items-center gap-2">
                {count > 0 && (
                  <div
                    className="h-4 min-w-0.5 rounded-r bg-brand"
                    // The rest is room for the number.
                    style={{ width: `calc((100% - 4rem) * ${count / most})` }}
                  />
                )}
                <span className="text-sm">{format(count)}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
