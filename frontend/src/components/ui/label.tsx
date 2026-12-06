import * as React from 'react';
import { cn } from '@/utils/format';

export const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement>
>(({ className, ...props }, ref) => (
  <label
    ref={ref}
    className={cn('text-sm font-medium text-navy-800 leading-none', className)}
    {...props}
  />
));
Label.displayName = 'Label';
