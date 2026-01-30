import clsx from 'clsx';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export function Avatar({ src, name, size = 'md', className }: AvatarProps) {
  const imageSrc =
    src && src.trim() !== ''
      ? src
      : '/users/anonymous_orange.png';

  return (
    <img
      src={imageSrc}
      alt={name || 'User avatar'}
      suppressHydrationWarning
      className={clsx(
        'rounded-full object-cover',
        size === 'sm' && 'w-8 h-8',
        size === 'md' && 'w-10 h-10',
        size === 'lg' && 'w-12 h-12',
        size === 'xl' && 'w-24 h-24',
        className
      )}
    />
  );
}
