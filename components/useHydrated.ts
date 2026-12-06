import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** False on the server and during hydration, true afterwards: for output that depends on the phone (time zone, locale). */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

/**
 * A date in the phone's own language and time zone. The server and the first render in the browser use a fixed
 * format, so the page hydrates without a mismatch; then it switches to the local one.
 */
export function useDateFormat() {
  const local = useHydrated();
  return (d: Date | string, o: Intl.DateTimeFormatOptions) => new Date(d).toLocaleDateString(local ? undefined : "en-GB", local ? o : { ...o, timeZone: "UTC" });
}
