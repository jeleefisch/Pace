import OrbitArt from "@/components/ui/OrbitArt";

export default function EmptyStatePanel({ icon: Icon, title, description, action, className = "" }) {
  return (
    <section className={`grid min-h-[210px] min-w-0 overflow-hidden rounded-panel border border-line bg-surface shadow-panel transition-[translate,box-shadow,border-color] duration-250 ease-pace [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-lift motion-safe:[@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 md:grid-cols-[1fr_.62fr] ${className}`}>
      <div className="flex flex-col items-start justify-center px-5 py-6 sm:px-7">
        <span className="inline-flex items-center gap-2 rounded-full bg-selection px-3 py-1.5 text-xs font-bold text-purple-deep"><span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />Nothing here yet</span>
        <h3 className="mt-4 font-display text-2xl font-medium leading-tight tracking-tight">{title}</h3>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted">{description}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
      <div aria-hidden="true" className="relative isolate grid min-h-32 place-items-center overflow-hidden border-t border-line bg-pace-mist md:border-t-0 md:border-l">
        <OrbitArt className="absolute -z-10 w-[min(110%,22rem)] -translate-x-[12%] text-purple/45 motion-safe:animate-pace-orbit" />
        <span className="grid size-16 place-items-center rounded-[22px] border border-white bg-surface/80 text-purple shadow-panel"><Icon aria-hidden="true" size={27} strokeWidth={1.7} /></span>
      </div>
    </section>
  );
}
