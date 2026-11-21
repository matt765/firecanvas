import "@/styles/common/tooltip.css";

import type { CSSProperties, ReactNode } from "react";

interface HoverTooltipProps {
  text: string;
  placement?: "top" | "bottom";
  offset?: string;
  delay?: string;
  bubbleId?: string;
  hoverOnly?: boolean;
  children: ReactNode;
}

export const HoverTooltip = ({
  text,
  placement = "top",
  offset = "0rem",
  delay = "0ms",
  bubbleId,
  hoverOnly,
  children,
}: HoverTooltipProps) => (
  <span
    className="tooltip"
    data-placement={placement}
    data-hover-only={hoverOnly || undefined}
    style={
      {
        "--tooltip-offset": offset,
        "--tooltip-delay": delay,
      } as CSSProperties
    }
  >
    {children}
    <span className="bubble" id={bubbleId} aria-hidden="true">
      {text}
    </span>
  </span>
);
