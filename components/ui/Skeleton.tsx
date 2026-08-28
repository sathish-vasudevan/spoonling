import type { CSSProperties, HTMLAttributes } from "react";

type SkeletonProps = HTMLAttributes<HTMLSpanElement> & {
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  rounded?: boolean;
};

export function Skeleton({ width, height, rounded = false, className = "", style, ...props }: SkeletonProps) {
  return (
    <span
      className={`skeleton ${rounded ? "skeleton-rounded" : ""} ${className}`.trim()}
      style={{ width, height, ...style }}
      aria-hidden="true"
      {...props}
    />
  );
}

const pillWidths = [128, 104, 142, 96, 122, 112, 136, 154, 82, 146, 118, 132];

export function CuisineSkeletons() {
  return (
    <div className="pill-grid skeleton-pill-grid" aria-hidden="true">
      {pillWidths.map((width, index) => (
        <Skeleton key={index} width={width} height={38} rounded />
      ))}
    </div>
  );
}
