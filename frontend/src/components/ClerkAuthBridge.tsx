"use client";

import { useEffect } from "react";
import { useUser } from "@clerk/nextjs";

export interface ClerkUserState {
  isLoaded: boolean;
  isSignedIn: boolean;
  email: string | null;
  fullName: string | null;
}

export function ClerkAuthBridge({
  onChange,
}: {
  onChange: (state: ClerkUserState) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();

  useEffect(() => {
    onChange({
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      email: user?.primaryEmailAddress?.emailAddress || null,
      fullName: user?.fullName || user?.firstName || null,
    });
  }, [isLoaded, isSignedIn, user, onChange]);

  return null;
}
