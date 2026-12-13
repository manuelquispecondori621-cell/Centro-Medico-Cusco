import * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function SecondaryButton({ className, ...props }: ButtonProps): React.JSX.Element {
  return (
    <Button
      {...props}
      variant="outline"
      className={cn(
        'border-[#CFDbe2] bg-white text-[#123D67] hover:border-[#239E9C] hover:bg-[#EAF6F6] hover:text-[#123D67]',
        className,
      )}
    />
  );
}
