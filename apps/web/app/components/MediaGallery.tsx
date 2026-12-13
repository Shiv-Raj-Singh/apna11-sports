import { mediaSrc, videoEmbedSrc, type MediaRow } from "../lib/api";

/**
 * TOURNAMENT-012: public media rendering — hero (featured image),
 * image grid, embedded videos. Server-component safe (no hooks).
 */
export function MediaGallery({ media, title }: { media: MediaRow[]; title?: string }) {
  if (media.length === 0) return null;
  const images = media.filter((m) => m.kind === "image");
  const videos = media.filter((m) => m.kind === "video");
  const hero = images.find((m) => m.featured);
  const gallery = images.filter((m) => m !== hero);

  return (
    <section className="space-y-3">
      {title && (
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">{title}</h2>
      )}
      {hero && (
        <figure className="overflow-hidden rounded-2xl border border-slate-800">
          <img src={mediaSrc(hero.src)} alt={hero.caption ?? "tournament poster"} className="w-full object-cover" />
          {hero.caption && (
            <figcaption className="bg-slate-900/70 px-4 py-2 text-sm text-slate-300">{hero.caption}</figcaption>
          )}
        </figure>
      )}
      {gallery.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {gallery.map((m) => (
            <figure key={m.id} className="overflow-hidden rounded-xl border border-slate-800">
              <img src={mediaSrc(m.src)} alt={m.caption ?? "tournament photo"} className="aspect-[4/3] w-full object-cover" loading="lazy" />
              {m.caption && (
                <figcaption className="bg-slate-900/70 px-2 py-1 text-xs text-slate-400">{m.caption}</figcaption>
              )}
            </figure>
          ))}
        </div>
      )}
      {videos.map((m) => {
        const embed = m.src ? videoEmbedSrc(m.src) : null;
        return embed ? (
          <div key={m.id} className="overflow-hidden rounded-xl border border-slate-800">
            <iframe
              src={embed}
              title={m.caption ?? "tournament video"}
              className="aspect-video w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
            {m.caption && <p className="bg-slate-900/70 px-3 py-1.5 text-xs text-slate-400">{m.caption}</p>}
          </div>
        ) : (
          <a key={m.id} href={m.src ?? "#"} target="_blank" rel="noreferrer" className="block rounded-xl border border-slate-800 px-4 py-2.5 text-sm text-amber-400 hover:text-amber-300">
            {m.caption ?? m.src} ↗
          </a>
        );
      })}
    </section>
  );
}
