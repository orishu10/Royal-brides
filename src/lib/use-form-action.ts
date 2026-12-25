"use client";

import { startTransition, useActionState, useState } from "react";
import { isConnectionError, OFFLINE_MESSAGE } from "@/lib/offline";

/**
 * Like useActionState, but the form keeps its values when the action returns an error
 * (React's default <form action> resets every field after submit), and a dropped connection
 * gives a message in `offline` instead of replacing the page with an error.
 * Usage: const [state, onSubmit, pending, offline] = useFormAction(action, null);  <form onSubmit={onSubmit}>
 */
export function useFormAction<S>(action: (prev: Awaited<S>, formData: FormData) => Promise<S>, initial: Awaited<S>) {
  const [offline, setOffline] = useState<string | null>(null);
  const [state, dispatch, pending] = useActionState<S, FormData>(async (prev, data) => {
    try {
      const next = await action(prev, data);
      setOffline(null);
      return next;
    } catch (e) {
      if (!isConnectionError(e)) throw e; // includes Next.js redirects
      setOffline(OFFLINE_MESSAGE);
      return prev as S;
    }
  }, initial);
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // include the clicked button (name/value), like a normal form submit would
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };
  return [state, onSubmit, pending, offline] as const;
}
