const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Square ends and corners, for the toolbar's icons. */
const sharpIconProps = {
  ...iconProps,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
} as const;

export function EyeIcon() {
  return (
    <svg {...iconProps}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function EyeClosedIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 10c2.2 3 5.3 5 9 5s6.8-2 9-5" />
      <path d="m5.5 13.5-2 2.5M9.5 15l-1 3M14.5 15l1 3M18.5 13.5l2 2.5" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function FlipHorizontalIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M12 3v2M12 9v2M12 13v2M12 19v2" />
      <path d="M9 6 4 18h5V6ZM15 6l5 12h-5V6Z" />
    </svg>
  );
}

export function FlipVerticalIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M3 12h2M9 12h2M13 12h2M19 12h2" />
      <path d="M6 9 18 4v5H6ZM6 15l12 5v-5H6Z" />
    </svg>
  );
}

export function BringForwardIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M9 9H4v11h11v-5" />
      <path d="M9 4h11v11H9z" fill="currentColor" />
    </svg>
  );
}

export function SendBackIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M9 4h11v11h-5V9H9z" fill="currentColor" />
      <path d="M4 9h11v11H4z" />
    </svg>
  );
}

export function TrashIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </svg>
  );
}

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg {...sharpIconProps} width={12} height={12} className={className}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** A line with arrows at both ends: the box hugs its text. */
export function FitTextIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </svg>
  );
}

/** A line turning down to the next: the text wraps. */
export function WrapTextIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4M15 16l-2 2 2 2M4 18h5" />
    </svg>
  );
}

export function AlignLeftIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />
    </svg>
  );
}

export function AlignCenterIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />
    </svg>
  );
}

export function AlignRightIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />
    </svg>
  );
}

/** Light letters on a dark strip. */
export function HighlightIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="m9 15 8.5-8.5 3 3L12 18Z" />
      <path d="m9 15-1 3 1 1 3-1" />
      <path d="m8 18-2 2H3" />
      <path d="M14 21h7" />
    </svg>
  );
}

export function EraserIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M8.5 19.5 3.5 14.5 13 5l7 7-7.5 7.5Z" />
      <path d="m8.5 9.5 7 7" />
      <path d="M8.5 19.5H21" />
    </svg>
  );
}

export function SidebarIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M3 5h18v14H3zM9 5v14" />
    </svg>
  );
}

export function MoreIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </svg>
  );
}

export function XIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function LayersIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="m12 4-9 5 9 5 9-5-9-5Z" />
      <path d="m3 14 9 5 9-5" />
    </svg>
  );
}

export function StyleIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M3 7h11M18 7h3M3 17h3M10 17h11" />
      <path d="M14 5h4v4h-4zM6 15h4v4H6z" />
    </svg>
  );
}

export function CanvasIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M4 6h16v12H4z" />
    </svg>
  );
}

export function ExportIcon() {
  return (
    <svg {...sharpIconProps}>
      <path d="M12 15V4M7 9l5-5 5 5" />
      <path d="M4 14v6h16v-6" />
    </svg>
  );
}
