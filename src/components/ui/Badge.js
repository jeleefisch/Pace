export default function Badge({ children, className = "" }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-[#F0EDFA] px-2.5 py-1 text-[11px] font-semibold text-[#7566B3] ${className}`}>
      {children}
    </span>
  );
}
