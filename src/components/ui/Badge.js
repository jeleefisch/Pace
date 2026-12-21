export default function Badge({ children, className = "" }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-selection px-2.5 py-1 text-[11px] font-bold text-purple-deep ${className}`}>
      {children}
    </span>
  );
}
