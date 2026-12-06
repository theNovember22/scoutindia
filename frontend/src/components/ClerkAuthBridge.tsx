"use client";

import { useEffect } from "react";
import { useClerk, useUser } from "@clerk/nextjs";

export interface ClerkUserState {
  isLoaded: boolean;
  isSignedIn: boolean;
  email: string | null;
  fullName: string | null;
  imageUrl: string | null;
  openSignIn: () => void;
  signOut: () => Promise<void>;
}

export function ClerkAuthBridge({
  onChange,
}: {
  onChange: (state: ClerkUserState) => void;
}) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openSignIn, signOut } = useClerk();

  useEffect(() => {
    onChange({
      isLoaded,
      isSignedIn: Boolean(isSignedIn),
      email: user?.primaryEmailAddress?.emailAddress || null,
      fullName: user?.fullName || user?.firstName || null,
      imageUrl: user?.imageUrl || null,
      openSignIn: () => openSignIn(),
      signOut: async () => {
        await signOut();
      },
    });
  }, [isLoaded, isSignedIn, user, openSignIn, signOut, onChange]);

  return null;
}
