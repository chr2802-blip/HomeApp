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

const PILL = "press-button flex h-10 flex-1 items-center justify-center rounded-full border text-sm font-semibold";
const SHAPES = {
  pill: { idle: `${PILL} border-slate-200 bg-white text-slate-600`, lit: `${PILL} border-[var(--accent)] bg-[var(--accent)] text-white` },
  arrow: {
    idle: "press-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600",
    lit: "press-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600",
  },
};

/**
 * A link to another period (a pill) or stretch of days (an arrow). `current` is what the
 * server drew; while a press is on its way the pressed link is the lit one instead.
 */
export function ChartsLink({
  href,
  shape,
  current = false,
  label,
  children,
}: {
  href: string;
  shape: keyof typeof SHAPES;
  current?: boolean;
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
      className={lit ? SHAPES[shape].lit : SHAPES[shape].idle}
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
