"use client";

import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { clsx } from "clsx";

const BASE_INPUT_CLASS =
  "w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)]/80 px-3.5 py-2.5 text-sm text-[var(--text)] placeholder:text-[var(--text-subtle)] backdrop-blur-md transition-colors focus:border-[var(--border-strong)] outline-none disabled:opacity-40";

export const GlassInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function GlassInput({ className, ...props }, ref) {
    return <input ref={ref} className={clsx(BASE_INPUT_CLASS, className)} {...props} />;
  }
);

export const GlassTextarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function GlassTextarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={clsx(BASE_INPUT_CLASS, className)} {...props} />;
});

export const GlassSelect = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  function GlassSelect({ className, children, ...props }, ref) {
    return (
      <select ref={ref} className={clsx(BASE_INPUT_CLASS, "cursor-pointer", className)} {...props}>
        {children}
      </select>
    );
  }
);
