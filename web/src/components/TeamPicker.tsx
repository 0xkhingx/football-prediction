"use client";

import { useId, useMemo, useRef, useState } from "react";
import { CLUB_CREST } from "@/lib/clubCrests";
import { TEAMS } from "@/lib/teams";
import { TeamCrest } from "./TeamCrest";

function norm(s: string) {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Current clubs (with crests) first, then everyone else; prefix matches
    rank above substring matches. */
function rank(query: string, limit = 8): string[] {
  const q = norm(query);
  const scored = TEAMS.map((t) => {
    const n = norm(t);
    const hit = !q ? 1 : n.startsWith(q) ? 3 : n.split(" ").some((w) => w.startsWith(q)) ? 2 : n.includes(q) ? 1 : 0;
    return { t, s: hit ? hit * 10 + (CLUB_CREST[t] ? 5 : 0) : 0 };
  }).filter((x) => x.s > 0);
  scored.sort((a, b) => b.s - a.s || a.t.localeCompare(b.t));
  return scored.slice(0, limit).map((x) => x.t);
}

/**
 * Accessible combobox for picking a team: type to filter, arrows to move,
 * Enter to choose, Escape to close. The chosen club's crest sits inside
 * the field. Free text still works — the backend resolver forgives typos.
 */
export function TeamPicker({
  label,
  value,
  onChange,
  disabled,
  placeholder,
  dropUp = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /** open the list above the field (when it sits near a clipped edge) */
  dropUp?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState<string | null>(null); // null = showing the chosen value
  const inputRef = useRef<HTMLInputElement>(null);
  const options = useMemo(() => rank(query ?? ""), [query]);
  // phones: a full-width sheet instead of the dropdown (native <dialog>: focus trap, Escape and Back for free)
  const sheetRef = useRef<HTMLDialogElement>(null);
  const [sheetQuery, setSheetQuery] = useState("");
  const sheetOptions = useMemo(() => rank(sheetQuery, 40), [sheetQuery]);
  const known = TEAMS.includes(value);

  function choose(t: string) {
    onChange(t);
    setQuery(null);
    setOpen(false);
    sheetRef.current?.close();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(options.length - 1, open ? a + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && open && options[active]) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setQuery(null);
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="text-[11px] text-white/80 font-medium">
        {label}
      </label>
      <button
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${value || "choose a team"}`}
        onClick={() => {
          setSheetQuery("");
          sheetRef.current?.showModal();
        }}
        className="pressable mt-2 flex h-16 w-full items-center gap-3 rounded-2xl border border-white/20 bg-white/[0.08] px-3 text-left backdrop-blur disabled:opacity-60 sm:hidden"
      >
        <TeamCrest name={known ? value : ""} className="h-10 w-10 text-[11px]" />
        <span className="min-w-0 flex-1 truncate font-display text-2xl uppercase text-white">{value || placeholder}</span>
        <span aria-hidden className="text-white/80">▾</span>
      </button>

      <dialog
        ref={sheetRef}
        aria-label={label}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="sheet fixed inset-x-0 bottom-0 top-auto m-0 h-[85dvh] max-h-none w-full max-w-none flex-col rounded-t-3xl bg-white p-0 text-ink backdrop:bg-ink/50 open:flex"
      >
        <form
          className="flex items-center gap-2 border-b border-ink/10 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const pick = sheetOptions[0] ?? sheetQuery.trim();
            if (pick) choose(pick);
          }}
        >
          <input
            autoFocus
            type="search"
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            aria-label={`Search ${label.toLowerCase()}`}
            placeholder={`Search ${label.toLowerCase()}`}
            value={sheetQuery}
            onChange={(e) => setSheetQuery(e.target.value)}
            className="h-12 min-w-0 flex-1 rounded-full bg-mist px-5 font-medium outline-none placeholder:text-ink/50 focus:ring-2 focus:ring-royal"
          />
          <button type="button" onClick={() => sheetRef.current?.close()} aria-label="Close" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-mist text-lg">
            ✕
          </button>
        </form>
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          {sheetOptions.map((t) => (
            <li key={t}>
              <button type="button" onClick={() => choose(t)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-left active:bg-royal/[0.08]">
                <TeamCrest name={t} className="h-9 w-9 text-[10px]" />
                <span className="font-semibold">{t}</span>
                {!CLUB_CREST[t] && <span className="ml-auto text-[11px] font-medium text-ink/60">past season</span>}
              </button>
            </li>
          ))}
          {sheetOptions.length === 0 && <li className="p-6 text-center text-sm text-ink/60">No club matches. Press done to use what you typed.</li>}
        </ul>
      </dialog>

      <div className="mt-2 hidden h-16 items-center gap-3 rounded-2xl border border-white/20 bg-white/[0.08] px-3 backdrop-blur transition-colors focus-within:border-lime sm:flex">
        <TeamCrest name={known ? value : ""} className="h-10 w-10 text-[11px]" />
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          disabled={disabled}
          value={query ?? value}
          placeholder={placeholder}
          onFocus={(e) => {
            e.currentTarget.select();
            setQuery("");
            setActive(0);
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            onChange(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onBlur={() => {
            // let a click on an option land first
            setTimeout(() => {
              setOpen(false);
              setQuery(null);
            }, 120);
          }}
          onKeyDown={onKeyDown}
          className="min-w-0 flex-1 bg-transparent font-display text-2xl uppercase text-white outline-none placeholder:text-white/30 disabled:opacity-60"
        />
        <span aria-hidden className="text-white/80">▾</span>
      </div>

      {open && options.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          style={{ ["--pop-origin" as string]: dropUp ? "bottom center" : "top center" }}
          className={`pop-in absolute left-0 right-0 z-30 max-h-72 ${dropUp ? "bottom-full mb-2" : "top-full mt-2"} overflow-auto rounded-2xl bg-white p-1.5 text-ink shadow-[0_24px_60px_-20px_rgba(6,18,90,.6)]`}
        >
          {options.map((t, i) => (
            <li
              key={t}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(t);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${i === active ? "bg-royal/[0.08]" : ""}`}
            >
              <TeamCrest name={t} className="h-8 w-8 text-[10px]" />
              <span className="font-semibold">{t}</span>
              {!CLUB_CREST[t] && <span className="ml-auto text-[11px] text-ink/60 font-medium">past season</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
