import { useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl, initial } from '@/lib/format';

export function Brand({ caption }: { caption: string }) {
  return (
    <Link
      to="/"
      className="flex min-h-11 shrink-0 items-center gap-3"
      data-testid="link-home"
    >
      <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 21c4.97 0 9-3.58 9-8H3c0 4.42 4.03 8 9 8Z" />
          <path
            d="M7 13c0-4 3-7 8-8-1 4-3 7-8 8Z"
            fill="#F4B74F"
            stroke="#F4B74F"
          />
        </svg>
      </span>
      <span className="flex flex-col">
        <span className="font-display text-xl font-bold leading-tight text-primary">
          نِعمة
        </span>
        <span className="text-xs text-muted-foreground">{caption}</span>
      </span>
    </Link>
  );
}

/** Organization logo with an initial as the fallback. */
export function OrgMark({
  name,
  logoUrl,
  className = 'size-12 text-xl',
}: {
  name: string;
  logoUrl?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-leaf font-display font-bold text-primary ${className}`}
      aria-hidden="true"
    >
      {logoUrl && !failed ? (
        <img
          src={logoUrl.startsWith("blob:") ? logoUrl : assetUrl(logoUrl)}
          alt=""
          className="size-full object-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        initial(name)
      )}
    </span>
  );
}
