import { LoaderCircle, RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "./Button";

export function Loading({ label = "Loading" }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 px-4 py-16 text-sm text-muted"
    >
      <LoaderCircle className="size-4 animate-spin" aria-hidden />
      {label}…
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-16 text-center">
      <TriangleAlert className="size-6 text-red-700" aria-hidden />
      <p className="text-sm">{error.message}</p>
      {onRetry && (
        <Button icon={RotateCw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
      {Icon && <Icon className="size-7 text-slate-400" aria-hidden />}
      <p className="font-medium">{title}</p>
      {children && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}

// Shows the right state for a query, and calls `children` with its data once
// there is some. Data that is already on screen stays there during a refetch.
export function QueryState({ query, label, children }) {
  if (query.data !== undefined) return children(query.data);
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return <Loading label={label} />;
}
