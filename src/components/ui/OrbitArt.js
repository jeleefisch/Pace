export default function OrbitArt({ className = "" }) {
  return (
    <svg aria-hidden="true" className={`pointer-events-none ${className}`} viewBox="0 0 400 292" fill="none">
      <g stroke="currentColor" strokeWidth="0.9">
        {Array.from({ length: 12 }, (_, index) => (
          <ellipse key={index} cx="253" cy="159" rx={83 + index * 6} ry={32 + index * 4.6} transform={`rotate(${-35 + index * 5} 253 159)`} />
        ))}
        <path d="M253 73v16m-8-8h16M122 200v12m-6-6h12M345 101v14m-7-7h14" />
      </g>
      <circle cx="323" cy="220" r="4" fill="currentColor" />
      <circle cx="162" cy="114" r="2.5" fill="currentColor" />
    </svg>
  );
}
