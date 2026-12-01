import type { ReactNode } from "react";
import { SystemCursor } from "@/components/SystemCursor";

export default function BareLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SystemCursor />
      {children}
    </>
  );
}
