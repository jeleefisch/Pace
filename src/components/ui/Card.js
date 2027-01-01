export default function Card({ children, className = "" }) {
  return (
    <div data-pace-card="" className={`min-w-0 rounded-panel border border-line/70 bg-surface shadow-panel transition-[border-color,box-shadow,translate] duration-200 ease-pace hover:border-purple/20 hover:shadow-lift ${className}`}>
      {children}
    </div>
  );
}
