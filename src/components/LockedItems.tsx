import type { ReactNode } from "react";

const PREVIEW = 2;

/** Shows what comes next and folds the rest of a long locked list. */
export default function LockedItems({ children, lockedFrom, noun }: { children: ReactNode[]; lockedFrom: number; noun: string }) {
  const visible = lockedFrom < 0 ? children.length : lockedFrom + PREVIEW;
  const hidden = children.slice(visible);
  if (hidden.length < 2) return children;
  return <>
    {children.slice(0, visible)}
    <details className="locked-items">
      <summary><span className="when-closed">Show {hidden.length} more locked {noun}s</span><span className="when-open">Show fewer {noun}s</span></summary>
      <div className="locked-items-list">{hidden}</div>
    </details>
  </>;
}
