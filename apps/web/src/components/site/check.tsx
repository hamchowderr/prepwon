/** Small circled check used in lists on the Night pages. */
export function CircleCheck() {
  return (
    <svg className="flex-none" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7.25" fill="none" stroke="#f2b89a" strokeOpacity=".55" />
      <path
        d="M5 8.2l2 2 4-4.2"
        fill="none"
        stroke="#f2b89a"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Plain green check used in lists on the Day pages. */
export function Check() {
  return (
    <svg
      className="mt-[3px] flex-none"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="#2f6b45"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}
