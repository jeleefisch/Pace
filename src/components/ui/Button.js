export default function Button({ children, className = "", type = "button", ...props }) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-purple-deep hover:shadow-md active:bg-purple-deep ${className}`}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
