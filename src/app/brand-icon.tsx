import { ImageResponse } from "next/og";

import { CLUB_PATHS } from "@/app/brand-icon-svg";

const BRAND_BACKGROUND = "#000";

const clubPaths = CLUB_PATHS.map((d) => <path key={d} d={d} />);

export type BrandIconOptions = {
  size: number;
  shape: "circle" | "square";
  glyphScale: number;
};

export function createBrandIcon({ size, shape, glyphScale }: BrandIconOptions) {
  const glyphSize = Math.round(size * glyphScale);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_BACKGROUND,
        borderRadius: shape === "circle" ? "9999px" : 0,
      }}
    >
      <svg
        width={glyphSize}
        height={glyphSize}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#fff"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <g>{clubPaths}</g>
        <g transform="translate(24,0) scale(-1,1)">{clubPaths}</g>
      </svg>
    </div>,
    { width: size, height: size },
  );
}
