import type { ReactElement, ReactNode } from "react";
import type { IconComponent } from "../../../shared/ui/icons";

/** Fork (L-588): the small pieces every section of the composer panel uses. */

export const PANEL_ICON_BUTTON =
  "flex size-6 shrink-0 items-center justify-center rounded-md text-content/40 transition-colors duration-100 hover:bg-content/10 hover:text-content";

export const PANEL_INPUT =
  "w-full rounded-md border border-content/15 bg-content/3 px-2.5 py-1.5 text-[12.5px] text-content outline-none placeholder:text-content/35 focus:border-content/35";

export function PanelSection({
  title,
  count,
  actions,
  children,
}: {
  title: string;
  count: number;
  actions?: ReactNode;
  children: ReactNode;
}): ReactElement {
  return (
    <section aria-label={title} className="px-1 py-1.5">
      <div className="flex h-7 items-center gap-1.5 pl-2 pr-1">
        <h3 className="text-[12px] font-medium text-content/80">{title}</h3>
        {count > 0 ? (
          <span className="text-[11px] tabular-nums text-content/40">{count}</span>
        ) : null}
        <div className="ml-auto flex items-center gap-0.5">{actions}</div>
      </div>
      {children}
    </section>
  );
}

export function PanelTextButton({
  icon: Icon,
  expanded,
  pressed,
  title,
  onClick,
  children,
}: {
  icon: IconComponent;
  expanded?: boolean;
  /** For a button that switches something on and off. */
  pressed?: boolean;
  title: string;
  onClick: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <button
      type="button"
      title={title}
      aria-expanded={expanded}
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex h-6 items-center gap-1 rounded-md px-1.5 text-[11.5px] transition-[color,background-color,scale] duration-100 hover:bg-content/10 hover:text-content active:scale-96 ${
        pressed ? "bg-accent/15 text-accent" : expanded ? "text-content" : "text-content/55"
      }`}
    >
      <Icon aria-hidden className="size-3.5" strokeWidth={1.75} />
      {children}
    </button>
  );
}

export function PanelEmpty({ children }: { children: ReactNode }): ReactElement {
  return <p className="px-2 pb-1.5 text-[11.5px] leading-relaxed text-pretty text-content/40">{children}</p>;
}

export function PanelProblem({ id, children }: { id?: string; children: ReactNode }): ReactElement {
  return (
    <p id={id} role="alert" className="break-words px-2 py-1 text-[11.5px] leading-relaxed text-red-400">
      {children}
    </p>
  );
}
