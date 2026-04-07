import { forwardRef, ButtonHTMLAttributes } from 'react';
import { clsx } from 'clsx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'default';
  size?: 'sm' | 'md' | 'lg' | 'icon' | 'default';
  isLoading?: boolean;
}

type ButtonVariant = NonNullable<ButtonProps['variant']>;
type ButtonSize = NonNullable<ButtonProps['size']>;

export function buttonVariants({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const resolvedVariant = variant === 'default' ? 'primary' : variant;
  const resolvedSize = size === 'default' ? 'md' : size;
  return clsx(
    'inline-flex items-center justify-center font-medium transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]',
    {
      'bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-glow':
        resolvedVariant === 'primary',
      'bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border':
        resolvedVariant === 'secondary',
      'hover:bg-muted text-muted-foreground hover:text-foreground':
        resolvedVariant === 'ghost',
      'bg-destructive hover:bg-destructive/90 text-destructive-foreground':
        resolvedVariant === 'danger',
      'border border-border bg-transparent hover:bg-muted text-foreground':
        resolvedVariant === 'outline',
      'text-sm px-3 py-1.5 rounded-lg': resolvedSize === 'sm',
      'text-sm px-5 py-2.5 rounded-xl': resolvedSize === 'md',
      'text-base px-6 py-3 rounded-xl': resolvedSize === 'lg',
      'h-9 w-9 p-0 rounded-lg': resolvedSize === 'icon',
    },
    className
  );
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={clsx(
          'inline-flex items-center justify-center font-medium transition-all duration-200',
          'focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-ring',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          'active:scale-[0.98]',
          {
            // Variants - Updated to use CSS variables
            'bg-primary hover:bg-primary/90 text-primary-foreground hover:shadow-glow':
              variant === 'primary' || variant === 'default',
            'bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border':
              variant === 'secondary',
            'hover:bg-muted text-muted-foreground hover:text-foreground':
              variant === 'ghost',
            'bg-destructive hover:bg-destructive/90 text-destructive-foreground':
              variant === 'danger',
            'border border-border bg-transparent hover:bg-muted text-foreground':
              variant === 'outline',
            // Sizes
            'text-sm px-3 py-1.5 rounded-lg': size === 'sm',
            'text-sm px-5 py-2.5 rounded-xl': size === 'md' || size === 'default',
            'text-base px-6 py-3 rounded-xl': size === 'lg',
            'h-9 w-9 p-0 rounded-lg': size === 'icon',
          },
          className
        )}
        {...props}
      >
        {isLoading ? (
          <>
            <svg
              className="animate-spin -ml-1 mr-2 h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            Loading...
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
