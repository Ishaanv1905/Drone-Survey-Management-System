import { LoaderCircle } from "lucide-react";
import { Link } from "react-router-dom";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-55 aria-disabled:opacity-55";

const VARIANTS = {
  primary: "bg-accent text-white hover:bg-accent-strong",
  secondary: "border border-line bg-surface text-ink hover:bg-canvas",
  danger: "bg-red-700 text-white hover:bg-red-800",
  ghost: "text-muted hover:bg-canvas hover:text-ink",
};

export function Button({
  variant = "secondary",
  icon: Icon,
  busy = false,
  className = "",
  children,
  ...props
}) {
  return (
    <button
      type="button"
      disabled={busy}
      className={`${BASE} ${VARIANTS[variant]} ${className}`}
      {...props}
    >
      {busy ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className="size-4" aria-hidden />
      )}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "secondary", icon: Icon, className = "", children, to }) {
  return (
    <Link to={to} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {Icon && <Icon className="size-4" aria-hidden />}
      {children}
    </Link>
  );
}
