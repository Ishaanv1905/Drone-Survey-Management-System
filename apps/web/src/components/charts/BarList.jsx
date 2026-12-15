// Horizontal bars for comparing named things. Every bar carries its own label
// and value, so it needs no axis and no tooltip. `data` is
// [{ id, label, value, detail }].
export function BarList({ data, format }) {
  const largest = Math.max(...data.map(({ value }) => value), 1);

  return (
    <ul className="space-y-4 p-4">
      {data.map(({ id, label, value, detail }) => (
        <li key={id} className="text-sm">
          <div className="flex justify-between gap-3">
            <span className="truncate font-medium">{label}</span>
            <span className="shrink-0 text-muted">{detail}</span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            {/* The bar may take up all the space that its value leaves over. */}
            <div className="min-w-0 flex-1" aria-hidden>
              <div
                className="h-3 min-w-0.5 rounded-r bg-chart"
                style={{ width: `${(value / largest) * 100}%` }}
              />
            </div>
            <span className="w-24 shrink-0 text-right tabular-nums">{format(value)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
