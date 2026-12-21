export default function ProgressBar({ value, label, tone = "purple", className = "" }) {
  const fillColor = tone === "blue" ? "bg-[#7895C9]" : "bg-[#7566B3]";

  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={value}
      className={`h-2 overflow-hidden rounded-full bg-[#F0EFF5] ${className}`}
      role="progressbar"
    >
      <div className={`h-full rounded-full ${fillColor}`} style={{ width: `${value}%` }} />
    </div>
  );
}
