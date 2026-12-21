export default function ProgressBar({ value, label, tone = "purple", className = "" }) {
  const fillColor = tone === "blue" ? "bg-blue" : "bg-accent";

  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={value}
      className={`h-2 overflow-hidden rounded-full bg-tint ${className}`}
      role="progressbar"
    >
      <div className={`h-full rounded-full ${fillColor}`} style={{ width: `${value}%` }} />
    </div>
  );
}
