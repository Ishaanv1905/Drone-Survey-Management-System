// A list of name and value pairs.
export function Details({ items, className = "grid-cols-2" }) {
  return (
    <dl className={`grid gap-x-6 gap-y-4 ${className}`}>
      {items.map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs text-muted">{name}</dt>
          <dd className="mt-0.5 text-sm font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
