export default function Button({ children, className = "", type = "button", ...props }) {
  return (
    <button
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent bg-(image:--pace-action) px-4 py-2 text-sm font-bold text-white shadow-[0_2px_6px_#55467f2b] transition-[background-color,box-shadow,filter,scale,translate] duration-200 ease-pace hover:-translate-y-0.5 hover:shadow-[0_4px_12px_#55467f48] hover:brightness-110 motion-safe:enabled:active:translate-y-0 motion-safe:enabled:active:scale-[.97] active:brightness-95 active:duration-100 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
