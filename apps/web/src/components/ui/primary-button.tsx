import * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function PrimaryButton({ className, ...props }: ButtonProps): React.JSX.Element {
  return (
    <Button
      {...props}
      variant="default"
      className={cn(
        'bg-[#123D67] text-white shadow-sm hover:bg-[#245B85] focus-visible:ring-[#239E9C]',
        className,
      )}
    />
  );
}
