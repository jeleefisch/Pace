export default function ProgressBar({
  value,
  label,
  tone = "purple",
  className = "",
  fillClassName = "",
  trackClassName = "",
}) {
  const fillColor = tone === "blue" ? "bg-blue" : "bg-accent";

  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={value}
      className={`h-2 overflow-hidden rounded-full ${trackClassName || "bg-tint"} ${className}`}
      role="progressbar"
    >
      <div
        className={`h-full origin-left rounded-full motion-safe:animate-pace-progress ${fillClassName || fillColor}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
