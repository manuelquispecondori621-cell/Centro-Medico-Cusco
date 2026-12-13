'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
}: ModalProps): React.JSX.Element {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-h-[90vh] overflow-y-auto border-border bg-white p-0',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <div className="flex h-1 w-full">
          <div className="h-full w-2/3 bg-[#123D67]" />
          <div className="h-full w-1/4 bg-[#239E9C]" />
          <div className="h-full flex-1 bg-[#D9B96C]" />
        </div>
        <div className="space-y-4 p-6">
          <DialogHeader>
            <DialogTitle className="text-[#123D67]">{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          <div>{children}</div>
          {footer ? <DialogFooter>{footer}</DialogFooter> : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
