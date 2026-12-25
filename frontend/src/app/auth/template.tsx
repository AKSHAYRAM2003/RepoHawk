import type { ReactNode } from "react";

/** Remounts when the auth page changes, so each form eases in. */
export default function AuthTemplate({ children }: { children: ReactNode }) {
  return <div className="auth-page">{children}</div>;
}
