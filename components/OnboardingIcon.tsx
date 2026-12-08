"use client";

import { m } from "motion/react";

/** Circle as a path so every stroke can be drawn with pathLength. */
const c = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

// One drawn family for the onboarding choices: 24px grid, 1.75 stroke, round caps.
const icons: Record<string, string[]> = {
  target: [c(12, 12, 9), c(12, 12, 5), c(12, 12, 1)],
  radar: [c(12, 12, 9), "M12 7a5 5 0 1 0 5 5", "M12 12l6-6"],
  compass: [c(12, 12, 9), "m15.5 8.5-2 5-5 2 2-5 5-2Z"],
  gift: ["M4.5 10.5h15V20h-15z", "M3 7h18v3.5H3z", "M12 7v13", "M12 7c-1.6-3.6-5-3.4-4.6-1.2C7.7 7 12 7 12 7Z", "M12 7c1.6-3.6 5-3.4 4.6-1.2C16.3 7 12 7 12 7Z"],
  clock: [c(12, 12, 9), "M12 7v5l3.2 2"],
  rocket: ["M12 3c3 2.2 4.6 5.6 4.6 9.4L15 16H9l-1.6-3.6C7.4 8.6 9 5.2 12 3Z", c(12, 10, 1.7), "M9.5 18.5 12 21l2.5-2.5"],
  coins: ["M4 7c0-1.4 3.1-2.5 7-2.5S18 5.6 18 7s-3.1 2.5-7 2.5S4 8.4 4 7Z", "M4 7v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V7", "M4 12v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5"],
  home: ["M4 11.5 12 4.5l8 7", "M6 9.8V20h12V9.8", "M10 20v-5h4v5"],
  trending: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  heart: ["M12 20s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 2.7C19.5 15.6 12 20 12 20Z"],
  shield: ["M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3Z", "m9 12 2 2 4-4"],
  check: [c(12, 12, 9), "m8 12.2 2.8 2.8L16 9.5"],
  sparkle: ["M11 3.5l1.8 5.2 5.2 1.8-5.2 1.8L11 17.5l-1.8-5.2L4 10.5l5.2-1.8L11 3.5Z", "M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"],
  code: ["m8 8-4 4 4 4", "m16 8 4 4-4 4", "m13.5 5-3 14"],
  pulse: ["M3 12h4l2-5 4 10 2-5h6"],
  briefcase: ["M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z", "M8.5 8V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2", "M3 13h18"],
  users: [c(9, 8, 3.5), "M2.5 20a6.5 6.5 0 0 1 13 0", "M16 4.5a3.5 3.5 0 0 1 0 7", "M18 14a6.5 6.5 0 0 1 3.5 6"],
  chip: ["M7 7h10v10H7z", "M10 10h4v4h-4z", "M9.5 3v4", "M14.5 3v4", "M9.5 17v4", "M14.5 17v4", "M3 9.5h4", "M3 14.5h4", "M17 9.5h4", "M17 14.5h4"],
  layers: ["m12 3 9 5-9 5-9-5 9-5Z", "m3 12.5 9 5 9-5", "m3 16.5 9 5 9-5"],
  pen: ["M14.5 4.5l5 5L9 20H4v-5L14.5 4.5Z", "M12.5 6.5l5 5"],
  megaphone: ["M3 10v4h4l8 5V5l-8 5H3Z", "M18.5 9a4 4 0 0 1 0 6"],
  chart: ["M3 20h18", "M6 20v-7", "M11 20V5", "M16 20v-10"],
  cog: [c(12, 12, 3.2), "M12 2.5v3", "M12 18.5v3", "M2.5 12h3", "M18.5 12h3", "M5.3 5.3l2.1 2.1", "M16.6 16.6l2.1 2.1", "M5.3 18.7l2.1-2.1", "M16.6 7.4l2.1-2.1"],
  seed: ["M12 21v-8", "M12 13c0-4 3-7 7-7 0 4-3 7-7 7Z", "M12 15.5c0-3-2.5-5.5-6-5.5 0 3.5 2.5 5.5 6 5.5Z"],
  graduation: ["m2 9.5 10-5 10 5-10 5-10-5Z", "M6 11.5V16c3 2 9 2 12 0v-4.5", "M22 9.5V14"],
  level1: ["M3.5 20h17", "M6 20v-5"],
  level2: ["M3.5 20h17", "M6 20v-5", "M11 20v-9"],
  star: ["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"],
  crown: ["M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8Z"],
  zap: ["M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"],
  eye: ["M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z", c(12, 12, 3)],
  send: ["M21 3 10.5 13.5", "M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"],
  message: ["M4 5h16v11H9l-5 4V5Z", "M8 10.5h8"],
  search: [c(11, 11, 7), "m20 20-3.5-3.5"],
  hourglass: ["M6 3h12", "M6 21h12", "M7 3c0 5 10 5 10 9s-10 4-10 9", "M17 3c0 5-10 5-10 9s10 4 10 9"],
  hash: ["M9 3 7 21", "M17 3l-2 18", "M4 9h17", "M3 15h17"],
  play: [c(12, 12, 9), "M10 8.5v7l6-3.5-6-3.5Z"],
  dots: ["M6 12h.01", "M12 12h.01", "M18 12h.01"],
  passport: ["M6 3h12v18H6z", c(12, 10, 3), "M9 16.5h6"],
  globe: [c(12, 12, 9), "M3 12h18", "M12 3c3 3 3 15 0 18", "M12 3c-3 3-3 15 0 18"],
  help: [c(12, 12, 9), "M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7", "M12 17h.01"],
};

export function hasOnboardingIcon(name: string) {
  return name in icons;
}

/**
 * Draws itself on first paint and again each time it is selected; the tile
 * tilts on hover through the parent's `whileHover` variant.
 */
export function OnboardingIcon({ name, selected }: { name: string; selected: boolean }) {
  const paths = icons[name];
  if (!paths) return <>{name}</>;
  return (
    <m.svg
      className="onboarding-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      variants={{ hover: { rotate: -6, scale: 1.08 } }}
      transition={{ type: "spring", stiffness: 380, damping: 18 }}
    >
      {paths.map((d, position) => (
        <m.path
          // Re-keying on selection replays the drawing.
          key={`${d}-${selected}`}
          d={d}
          initial={{ pathLength: 0, opacity: 0.3 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: selected ? 0.42 : 0.6, delay: position * 0.06, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
    </m.svg>
  );
}
