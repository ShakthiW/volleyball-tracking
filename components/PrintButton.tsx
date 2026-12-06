"use client";

import { Icon } from "./icons";

/** Opens the browser's print dialog, where "Save as PDF" makes a PDF of the page. */
export function PrintButton({ className = "" }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      <Icon name="report" size={18} />
      Print / Save as PDF
    </button>
  );
}
