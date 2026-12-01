"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, useContext, useState } from "react";

/**
 * The charts' answer to a press on a period or an arrow, before the server has drawn the
 * new period: the pressed pill lights at once and the charts dim until the new ones land.
 * Only the address's search changes, so the press is cleared when that does — the same
 * shape as `usePendingHref`, which keys on the path.
 */
const Pending = createContext<{ pending: string | null; press: (href: string) => void }>({
  pending: null,
  press: () => {},
});

export function ChartsPending({ children }: { children: React.ReactNode }) {
  const search = useSearchParams().toString();
  const [pressed, setPressed] = useState<{ href: string; from: string } | null>(null);
  if (pressed && pressed.from !== search) setPressed(null);
  const pending = pressed && pressed.from === search ? pressed.href : null;
  return (
    <Pending.Provider value={{ pending, press: (href) => setPressed({ href, from: search }) }}>{children}</Pending.Provider>
  );
}

/**
 * A link to another period or stretch of days. `current` is what the server drew; while a
 * press is on its way the pressed link is the lit one instead.
 */
export function ChartsLink({
  href,
  current = false,
  className,
  litClassName = className,
  label,
  children,
}: {
  href: string;
  current?: boolean;
  className: string;
  litClassName?: string;
  label?: string;
  children: React.ReactNode;
}) {
  const { pending, press } = useContext(Pending);
  const lit = pending ? pending === href : current;
  return (
    <Link
      href={href}
      replace
      scroll={false}
      onNavigate={() => press(href)}
      aria-current={current ? "page" : undefined}
      aria-label={label}
      className={lit ? litClassName : className}
    >
      {children}
    </Link>
  );
}

/** The charts themselves, dimmed while another period is on its way. */
export function ChartsBody({ children }: { children: React.ReactNode }) {
  const { pending } = useContext(Pending);
  return (
    <div
      aria-busy={pending !== null}
      data-pending={pending !== null ? "" : undefined}
      className={`space-y-4 transition-opacity duration-(--dur-quick) ease-(--ease-arrive) ${pending !== null ? "opacity-40" : ""}`}
    >
      {children}
    </div>
  );
}
