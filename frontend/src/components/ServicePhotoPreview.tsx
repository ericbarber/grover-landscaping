import { useState } from 'react';

function imageSource(value?: string) {
  if (!value) return undefined;
  if (/^(https?:\/\/|blob:)/i.test(value)) return value;
  return undefined;
}

export function ServicePhotoPreview({ thumbnail, original, label }: {
  thumbnail?: string; original?: string; label: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = [imageSource(thumbnail), imageSource(original)].find((url) => url && !failed.includes(url));
  if (!src) return <p className="p-3 text-sm text-slate-600">Photo preview unavailable</p>;
  const fullSize = imageSource(original);
  return (
    <a
      aria-label={`Open ${label} in a new tab`}
      href={fullSize && !failed.includes(fullSize) ? fullSize : src}
      rel="noreferrer"
      target="_blank"
    >
      <img
        alt={label}
        className="max-h-72 w-full rounded-lg bg-slate-100 object-contain"
        loading="lazy"
        onError={() => setFailed((current) => [...current, src])}
        src={src}
      />
    </a>
  );
}
