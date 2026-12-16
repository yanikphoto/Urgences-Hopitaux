"use client";

export function BrandLogo({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Overlapping rounded medical cross inspired by the reference palette */}
      <rect
        x="15"
        y="4"
        width="10"
        height="32"
        rx="5"
        className="fill-[#0F6E9B] dark:fill-[#2E8E97]"
      />
      <rect
        x="4"
        y="15"
        width="32"
        height="10"
        rx="5"
        className="fill-[#19A89D] dark:fill-[#6BAFB6]"
        fillOpacity="0.92"
      />
    </svg>
  );
}
