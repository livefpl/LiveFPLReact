import { cn } from '@/lib/utils';

interface StoryDividerProps {
  number?: number;
  title: string;
  subtitle?: string;
  className?: string;
}

export function StoryDivider({ number, title, subtitle, className }: StoryDividerProps) {
  return (
    <div className={cn("relative py-8 md:py-10", className)}>
      {/* Line */}
      <div className="absolute left-0 right-0 top-1/2 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
      
      {/* Content */}
      <div className="relative flex flex-col items-center gap-1">
        {number && (
          <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-bold mb-1">
            {number}
          </span>
        )}
        <h2 className="bg-background px-4 text-base md:text-lg font-display font-bold text-foreground">
          {title}
        </h2>
        {subtitle && (
          <p className="bg-background px-4 text-xs md:text-sm text-muted-foreground text-center max-w-md">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
}
