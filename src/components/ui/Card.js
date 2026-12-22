export default function Card({ children, className = "" }) {
  return (
    <div className={`min-w-0 rounded-panel border border-line bg-surface shadow-panel ${className}`}>
      {children}
    </div>
  );
}
