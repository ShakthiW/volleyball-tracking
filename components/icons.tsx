// One icon family for the whole app: 24px grid, 2px rounded strokes, outline only.
// Decorative by default (aria-hidden); give the surrounding control an accessible name.

const PATHS = {
  plus: "M12 5v14M5 12h14",
  more: "M12 6.5h.01M12 12h.01M12 17.5h.01",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  edit: "M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4",
  back: "M15 18l-6-6 6-6",
  next: "M9 18l6-6-6-6",
  first: "M17 18l-6-6 6-6M7 6v12",
  last: "M7 18l6-6-6-6M17 6v12",
  download: "M12 4v11m0 0-4-4m4 4 4-4M5 20h14",
  play: "M8 5v14l11-7L8 5Z",
  pause: "M8 5v14M16 5v14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5l4.5 4.5L19 7",
  report: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  users: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3 3-5 6-5s6 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 3 0 6 2 6 5",
  list: "M4 6h16M4 12h16M4 18h10",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9c0-4 3-6 7-6s7 2 7 6",
  steps: "M5 6l6 6-6 6M13 6l6 6-6 6",
  cube: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3ZM4 7.5l8 4.5 8-4.5M12 12v9",
  court: "M6 3h12v18H6zM3 12h18",
  whistle: "M10 14a5 5 0 1 0 0-.01M14.5 11.5 21 8V5l-9 4",
  filter: "M4 5h16l-6 7v6l-4 2v-8L4 5Z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, className = "", label }: { name: IconName; size?: number; className?: string; label?: string }) {
  const filled = name === "play";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
