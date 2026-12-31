import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  desc?: string;
  badge?: string;
  disabled?: boolean;
};

type Props = {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
  icon?: React.ReactNode;
  triggerLabel?: string;
  className?: string;
  menuAlign?: "left" | "right";
  menuMinWidth?: number;
};

export function AppleSelect({
  value,
  options,
  onChange,
  ariaLabel,
  title,
  disabled = false,
  icon,
  triggerLabel,
  className = "",
  menuAlign = "left",
  menuMinWidth = 180,
}: Props) {
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(0);
  const [pos, setPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    width: number;
  } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) || options[0];

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return;
    const measure = () => {
      const r = btnRef.current!.getBoundingClientRect();
      const width = Math.max(r.width, menuMinWidth);
      const maxLeft = Math.max(8, window.innerWidth - width - 10);
      const rawLeft = menuAlign === "right" ? r.right - width : r.left;
      const left = Math.min(maxLeft, Math.max(8, rawLeft));
      const estHeight = Math.min(340, options.length * 44 + 16);
      const spaceBelow = window.innerHeight - r.bottom;
      if (spaceBelow < estHeight && r.top > spaceBelow) {
        setPos({
          left,
          bottom: window.innerHeight - r.top + 6,
          width,
        });
      } else {
        setPos({ left, top: r.bottom + 6, width });
      }
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, options.length, menuAlign, menuMinWidth]);

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(
      0,
      options.findIndex((o) => o.value === value),
    );
    setFocusIdx(idx);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (
        !btnRef.current?.contains(t) &&
        !menuRef.current?.contains(t)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % Math.max(1, options.length));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusIdx(
          (i) => (i - 1 + options.length) % Math.max(1, options.length),
        );
      } else if (e.key === "Enter") {
        e.preventDefault();
        const opt = options[focusIdx];
        if (opt && !opt.disabled) {
          onChange(opt.value);
          setOpen(false);
          btnRef.current?.focus();
        }
      }
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, options, value, focusIdx, onChange]);

  return (
    <div className={"appleSelectWrap " + className}>
      <button
        ref={btnRef}
        type="button"
        className={"appleSelectBtn " + (open ? "open" : "")}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={title}
        disabled={disabled}
        onClick={() => !disabled && setOpen((v) => !v)}
      >
        {icon && <span className="appleSelectIcon">{icon}</span>}
        <span className="appleSelectText">
          {triggerLabel ?? selected?.label ?? ""}
        </span>
        <ChevronDown className="appleSelectChev" />
      </button>
      {open && pos && (
        <div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          className="appleSelectMenu"
          style={{
            left: pos.left,
            top: pos.top,
            bottom: pos.bottom,
            minWidth: pos.width,
          }}
        >
          {options.map((opt, idx) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value + ":" + idx}
                type="button"
                role="option"
                aria-selected={active}
                disabled={opt.disabled}
                className={
                  "appleSelectOpt " +
                  (active ? "active " : "") +
                  (idx === focusIdx ? "hl" : "")
                }
                onMouseEnter={() => setFocusIdx(idx)}
                onClick={() => {
                  if (opt.disabled) return;
                  onChange(opt.value);
                  setOpen(false);
                }}
              >
                <span className="appleSelectCheck">
                  {active ? <Check /> : null}
                </span>
                <span className="appleSelectOptBody">
                  <span className="appleSelectOptRow">
                    <b>{opt.label}</b>
                    {opt.badge && <small className="appleSelectBadge">{opt.badge}</small>}
                  </span>
                  {opt.desc && <small className="appleSelectDesc">{opt.desc}</small>}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
