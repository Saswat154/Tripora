import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/format';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors',
  {
    variants: {
      variant: {
        emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        teal: 'bg-teal-50 text-teal-700 border border-teal-200',
        navy: 'bg-navy-900 text-white',
        slate: 'bg-slate-100 text-slate-700',
        amber: 'bg-amber-50 text-amber-800 border border-amber-200',
        red: 'bg-red-50 text-red-700 border border-red-200',
      },
    },
    defaultVariants: {
      variant: 'slate',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
