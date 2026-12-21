export default function Card({ children, className = "" }) {
  return (
    <div className={`rounded-panel border border-line bg-surface shadow-panel ${className}`}>
      {children}
    </div>
  );
}
