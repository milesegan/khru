import { LuSearch, LuSlidersHorizontal } from "react-icons/lu";

type HeroHeaderProps = {
  onOpenBrowser?: () => void;
  onOpenSettings?: () => void;
};

/**
 * Renders the minimal app wordmark and utility triggers above the study controls.
 */
export function HeroHeader({ onOpenBrowser, onOpenSettings }: HeroHeaderProps) {
  const iconButtonClassName =
    "studio-surface inline-flex h-9 items-center gap-1.5 rounded-xl border border-edge bg-surface px-3 text-xs font-medium text-muted transition-colors duration-150 hover:border-accent hover:bg-surface-hover hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

  return (
    <div className="study-brand flex items-center justify-between gap-4">
      <p className="m-0 flex items-center gap-2 font-mono text-[0.72rem] font-semibold uppercase tracking-[0.22em] text-muted">
        <span
          aria-hidden="true"
          className="inline-block h-2 w-2 rounded-[3px] bg-accent"
        />
        <span>Khru Thai Tutor</span>
      </p>
      {(onOpenBrowser || onOpenSettings) && (
        <div className="flex items-center gap-2">
          {onOpenBrowser && (
            <button
              type="button"
              className={iconButtonClassName}
              aria-label="Browse and search deck"
              onClick={onOpenBrowser}
            >
              <LuSearch aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Browse</span>
            </button>
          )}
          {onOpenSettings && (
            <button
              type="button"
              className={iconButtonClassName}
              aria-label="Open study settings"
              onClick={onOpenSettings}
            >
              <LuSlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
