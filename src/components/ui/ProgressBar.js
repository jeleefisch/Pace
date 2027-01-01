export default function ProgressBar({
  value,
  label,
  tone = "purple",
  className = "",
  fillClassName = "",
  trackClassName = "",
}) {
  const trackColor = tone === "blue" ? "bg-[#dce6f5]" : "bg-[#e6dbf0]";
  const fillColor = tone === "blue"
    ? "bg-linear-to-r from-[#4d659b] via-[#6681b6] to-[#849fcf]"
    : "bg-linear-to-r from-[#6c4b9c] via-[#8669b6] to-[#8a93cb]";

  return (
    <div
      aria-label={label}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={value}
      className={`h-2.5 overflow-hidden rounded-full ring-1 ring-inset ring-black/5 ${trackClassName || trackColor} ${className}`}
      role="progressbar"
    >
      <div
        className={`h-full origin-left rounded-full shadow-[inset_0_1px_0_#ffffff52] transition-[width] duration-500 ease-pace motion-safe:animate-pace-progress ${fillClassName || fillColor}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
