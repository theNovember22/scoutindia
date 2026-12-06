"use client";

import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/nextjs";

export function AuthHeaderControls({ clerkEnabled }: { clerkEnabled: boolean }) {
  if (!clerkEnabled) return null;

  return (
    <div className="flex items-center gap-2">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl text-xs font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
          >
            Sign in
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button
            type="button"
            className="px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-95 transition cursor-pointer"
          >
            Sign up
          </button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
