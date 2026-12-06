"use client";

import { useEffect } from "react";
import { useClerk, useUser } from "@clerk/nextjs";

export interface ClerkUserState {
  isLoaded: boolean;
  isSignedIn: boolean;
  email: string | null;
  fullName: string | null;
  openSignIn: () => void;
}

export function ClerkAuthBridge({
  onChange,
}: {
  onChange: (state: ClerkUserState) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn } = useClerk();

  useEffect(() => {
    onChange({
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      email: user?.primaryEmailAddress?.emailAddress || null,
      fullName: user?.fullName || user?.firstName || null,
      openSignIn: () => openSignIn(),
    });
  }, [isLoaded, isSignedIn, user, openSignIn, onChange]);

  return null;
}
