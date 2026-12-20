import { type ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { LuDownload, LuUpload, LuX } from "react-icons/lu";
import {
  attachLightDismissFallback,
  closeModalDialog,
  openModalDialog,
} from "../lib/dialog";
import { getResolvedSystemScheme } from "../lib/theme";
import type { ImportResult } from "../state/study";
import type { StudyPreferences, ThemePreference } from "../types";

type SettingsDialogProps = {
  open: boolean;
  theme: ThemePreference;
  preferences: StudyPreferences;
  onThemeChange: (theme: ThemePreference) => void;
  onPreferencesChange: (patch: Partial<StudyPreferences>) => void;
  onExportProgress: () => string;
  onImportProgress: (rawJson: string) => ImportResult;
  onClose: () => void;
};

/**
 * Native modal <dialog closedby="any"> for theme, Thai typography, audio, and backup settings.
 */
export function SettingsDialog({
  open,
  theme,
  preferences,
  onThemeChange,
  onPreferencesChange,
  onExportProgress,
  onImportProgress,
  onClose,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const [backupFeedback, setBackupFeedback] = useState<string>("");
  const systemScheme = getResolvedSystemScheme();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      openModalDialog(dialog);
      return attachLightDismissFallback(dialog, onClose);
    }

    closeModalDialog(dialog);
    return undefined;
  }, [open, onClose]);

  function handleExport() {
    const json = onExportProgress();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `khru-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setBackupFeedback("Progress exported as JSON.");
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const text = await file.text();
    const result = onImportProgress(text);
    setBackupFeedback(
      result.ok ? "Progress imported successfully." : result.error,
    );
  }

  const segmentClass = (active: boolean) =>
    `flex-1 rounded-[0.55rem] px-3 py-1.5 text-xs font-medium transition-colors ${
      active ? "bg-ink text-paper" : "text-muted hover:text-ink"
    }`;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      className="app-dialog m-auto max-h-[85dvh] w-[min(30rem,calc(100%-2rem))] overflow-y-auto rounded-2xl p-6 shadow-xl"
    >
      <div className="flex items-center justify-between gap-4 border-b border-edge/50 pb-3">
        <h1
          id={titleId}
          className="m-0 font-display text-xl font-semibold tracking-[-0.02em] text-ink"
        >
          Study settings
        </h1>
        <button
          type="button"
          aria-label="Close settings"
          onClick={() => {
            if (dialogRef.current) {
              closeModalDialog(dialogRef.current);
              if (typeof dialogRef.current.close !== "function") {
                onClose();
              }
            }
          }}
          className="inline-grid h-8 w-8 place-items-center rounded-xl border border-edge bg-surface text-muted hover:border-accent hover:text-ink"
        >
          <LuX aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-5 grid gap-5">
        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Appearance
          </legend>
          <div className="flex rounded-xl border border-edge bg-surface p-0.5">
            {(
              [
                ["dark", "Dark"],
                ["light", "Light"],
                ["system", `System (${systemScheme})`],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => onThemeChange(value)}
                className={segmentClass(theme === value)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Thai script font
          </legend>
          <div className="flex rounded-xl border border-edge bg-surface p-0.5">
            {(
              [
                ["looped", "Looped"],
                ["loopless", "Loopless"],
                ["mix", "Mix"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={preferences.fontStyle === value}
                onClick={() => onPreferencesChange({ fontStyle: value })}
                className={segmentClass(preferences.fontStyle === value)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="m-0 text-xs text-muted">
            Switch between traditional looped glyphs (Sarabun) and modern
            loopless street/sign typography (IBM Plex Sans Thai).
          </p>
        </fieldset>

        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Audio speed
          </legend>
          <div className="flex rounded-xl border border-edge bg-surface p-0.5">
            {([1, 0.75] as const).map((rate) => (
              <button
                key={rate}
                type="button"
                aria-pressed={preferences.playbackRate === rate}
                onClick={() => onPreferencesChange({ playbackRate: rate })}
                className={segmentClass(preferences.playbackRate === rate)}
              >
                {rate === 0.75 ? "0.75× Slow" : "1× Normal"}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3">
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-ink">
            <span>Auto-play pronunciation on reveal</span>
            <input
              type="checkbox"
              checked={preferences.autoPlayOnReveal}
              onChange={(event) =>
                onPreferencesChange({ autoPlayOnReveal: event.target.checked })
              }
              className="h-4 w-4 accent-accent"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 text-sm text-ink">
            <span>Show syllable &amp; tone decode on reveal</span>
            <input
              type="checkbox"
              checked={preferences.showDecodeByDefault}
              onChange={(event) =>
                onPreferencesChange({
                  showDecodeByDefault: event.target.checked,
                })
              }
              className="h-4 w-4 accent-accent"
            />
          </label>
        </div>

        <div className="grid gap-2 border-t border-edge/50 pt-4">
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-muted">
            Backup &amp; transfer
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="studio-surface inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:border-accent"
            >
              <LuDownload aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="studio-surface inline-flex items-center gap-1.5 rounded-xl border border-edge bg-surface px-3.5 py-1.5 text-xs font-medium text-ink hover:border-accent"
            >
              <LuUpload aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Import JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => void handleImportFile(event)}
            />
          </div>
          {backupFeedback && (
            <p className="m-0 text-xs text-accent" role="status">
              {backupFeedback}
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
