import { avatarUrl } from '../supabase/profile';

/** The first letters of a name (first and last word), for an avatar without a picture. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts.at(-1)] : [parts[0]];
  return letters
    .map((part) => part?.[0] ?? '')
    .join('')
    .toLocaleUpperCase();
}

interface AvatarProps {
  name: string;
  /** A picture of the avatars bucket, or null for the initials. */
  path: string | null;
  size?: 'small' | 'large';
  /** What the picture shows; empty when the name stands next to it anyway. */
  alt?: string;
}

/** Someone's picture, or the first letters of their name on a coloured circle. */
export function Avatar({ name, path, size = 'small', alt = '' }: AvatarProps) {
  const url = avatarUrl(path);
  const className = `avatar avatar--${size}`;
  if (url) return <img className={className} src={url} alt={alt} width={256} height={256} />;
  return (
    <span
      className={className}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      {initials(name)}
    </span>
  );
}
