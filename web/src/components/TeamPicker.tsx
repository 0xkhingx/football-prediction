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
function rank(query: string): string[] {
  const q = norm(query);
  const scored = TEAMS.map((t) => {
    const n = norm(t);
    const hit = !q ? 1 : n.startsWith(q) ? 3 : n.split(" ").some((w) => w.startsWith(q)) ? 2 : n.includes(q) ? 1 : 0;
    return { t, s: hit ? hit * 10 + (CLUB_CREST[t] ? 5 : 0) : 0 };
  }).filter((x) => x.s > 0);
  scored.sort((a, b) => b.s - a.s || a.t.localeCompare(b.t));
  return scored.slice(0, 8).map((x) => x.t);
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
  const known = TEAMS.includes(value);

  function choose(t: string) {
    onChange(t);
    setQuery(null);
    setOpen(false);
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
      <div className="mt-2 flex h-16 items-center gap-3 rounded-2xl border border-white/20 bg-white/[0.08] px-3 backdrop-blur transition-colors focus-within:border-lime">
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
