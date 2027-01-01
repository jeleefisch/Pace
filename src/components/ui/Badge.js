export default function Badge({ children, className = "", tone = "purple" }) {
  const toneClasses = tone === "blue" ? "bg-blue-tint text-blue-ink" : "bg-selection text-purple-deep";

  return (
    <span className={`inline-flex min-h-7 items-center rounded-full px-3 py-1 text-xs leading-5 font-bold tracking-[0.01em] ${toneClasses} ${className}`}>
      {children}
    </span>
  );
}
