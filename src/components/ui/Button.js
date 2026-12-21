export default function Button({ children, className = "", type = "button", ...props }) {
  return (
    <button
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#7566B3] px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#6658A0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7566B3] ${className}`}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
