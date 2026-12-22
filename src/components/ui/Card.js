export default function Card({ children, className = "" }) {
  return (
    <div className={`min-w-0 rounded-panel border border-line bg-surface shadow-panel transition-[translate,box-shadow,border-color] duration-250 ease-pace [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-lift motion-safe:[@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 ${className}`}>
      {children}
    </div>
  );
}
