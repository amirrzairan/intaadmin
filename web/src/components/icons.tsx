/**
 * Inline SVG icon set (stroke-based, 24x24 grid).
 * Kept dependency-free so the bundle stays small and offline installs work.
 */
type IconProps = { className?: string; strokeWidth?: number };

function base(children: React.ReactNode, { className = 'h-5 w-5', strokeWidth = 1.8 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const Icon = {
  dashboard: (p: IconProps = {}) => base(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>, p),
  inbox: (p: IconProps = {}) => base(<><path d="M3 12h4l2 3h6l2-3h4" /><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" /></>, p),
  chat: (p: IconProps = {}) => base(<><path d="M21 12a8 8 0 0 1-8 8H8l-5 3 1.6-4.8A8 8 0 1 1 21 12Z" /></>, p),
  channels: (p: IconProps = {}) => base(<><path d="M9 3v4M15 3v4" /><rect x="4" y="7" width="16" height="12" rx="3" /><path d="M9 13h.01M15 13h.01M9 17h6" /></>, p),
  contacts: (p: IconProps = {}) => base(<><circle cx="9" cy="8" r="3.2" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M17 8.5a3 3 0 0 1 0 5.8M18.5 20a5.5 5.5 0 0 0-2-4.3" /></>, p),
  labels: (p: IconProps = {}) => base(<><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0l-7.2-7.2A2 2 0 0 1 3 12V5a2 2 0 0 1 2-2h7a2 2 0 0 1 1.4.6l7.2 7.2a2 2 0 0 1 0 2.6Z" /><circle cx="7.5" cy="7.5" r="1.3" /></>, p),
  reports: (p: IconProps = {}) => base(<><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>, p),
  team: (p: IconProps = {}) => base(<><circle cx="12" cy="8" r="3.2" /><path d="M5 20a7 7 0 0 1 14 0" /><path d="M3 9.5 5 8M21 9.5 19 8" /></>, p),
  settings: (p: IconProps = {}) => base(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>, p),
  shield: (p: IconProps = {}) => base(<><path d="M12 3 4.5 6v5.5c0 4.4 3 8.3 7.5 9.5 4.5-1.2 7.5-5.1 7.5-9.5V6L12 3Z" /><path d="m9 12 2 2 4-4" /></>, p),
  search: (p: IconProps = {}) => base(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>, p),
  bell: (p: IconProps = {}) => base(<><path d="M18 8a6 6 0 1 0-12 0c0 5-2 6-2 6h16s-2-1-2-6" /><path d="M10.3 20a2 2 0 0 0 3.4 0" /></>, p),
  sun: (p: IconProps = {}) => base(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>, p),
  moon: (p: IconProps = {}) => base(<><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.5 6.5 0 0 0 9.8 9.8Z" /></>, p),
  logout: (p: IconProps = {}) => base(<><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" /><path d="M10 17l-5-5 5-5M5 12h11" /></>, p),
  plus: (p: IconProps = {}) => base(<><path d="M12 5v14M5 12h14" /></>, p),
  check: (p: IconProps = {}) => base(<><path d="m4 12 5 5L20 6" /></>, p),
  close: (p: IconProps = {}) => base(<><path d="M6 6l12 12M18 6 6 18" /></>, p),
  send: (p: IconProps = {}) => base(<><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7Z" /></>, p),
  note: (p: IconProps = {}) => base(<><path d="M4 4h11l5 5v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /><path d="M14 4v6h6M8 14h6M8 18h4" /></>, p),
  bolt: (p: IconProps = {}) => base(<><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" /></>, p),
  download: (p: IconProps = {}) => base(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 21h16" /></>, p),
  filter: (p: IconProps = {}) => base(<><path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" /></>, p),
  user: (p: IconProps = {}) => base(<><circle cx="12" cy="8" r="3.4" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0" /></>, p),
  clock: (p: IconProps = {}) => base(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>, p),
  fire: (p: IconProps = {}) => base(<><path d="M12 22c4 0 6.5-2.6 6.5-6 0-4-3-6-4.5-9-1 2-2 2.5-2 4.5C12 9 9 8 9 5c-2 2.5-3.5 5.5-3.5 9 0 4 2.5 6.5 6.5 6.5Z" /></>, p),
  external: (p: IconProps = {}) => base(<><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M20 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h4" /></>, p),
  menu: (p: IconProps = {}) => base(<><path d="M4 6h16M4 12h16M4 18h16" /></>, p),
  chevronLeft: (p: IconProps = {}) => base(<><path d="m15 5-7 7 7 7" /></>, p),
  chevronDown: (p: IconProps = {}) => base(<><path d="m6 9 6 6 6-6" /></>, p),
  trash: (p: IconProps = {}) => base(<><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" /></>, p),
  copy: (p: IconProps = {}) => base(<><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></>, p),
  sparkles: (p: IconProps = {}) => base(<><path d="M12 3l1.8 4.6L18 9.4l-4.2 1.8L12 16l-1.8-4.8L6 9.4l4.2-1.8L12 3Z" /><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" /></>, p),
  eye: (p: IconProps = {}) => base(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>, p),
  building: (p: IconProps = {}) => base(<><path d="M4 21V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15" /><path d="M14 10h4a2 2 0 0 1 2 2v9" /><path d="M7 8h4M7 12h4M7 16h4M17 14h1M17 18h1M2 21h20" /></>, p),
};
