export default function Card({ children, className = "" }) {
  return (
    <div className={`rounded-2xl border border-[#ECEBF2] bg-white shadow-[0_2px_8px_rgba(36,33,63,0.035)] ${className}`}>
      {children}
    </div>
  );
}
