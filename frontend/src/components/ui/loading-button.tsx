"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ShadcnButtonProps = React.ComponentProps<typeof Button>;

interface LoadingButtonProps extends ShadcnButtonProps {
  loading?: boolean;
  loadingText?: string;
}

/**
 * Thin wrapper over shadcn Button that adds an inline spinner + optional
 * loading text. Keeps the rest of the shadcn API (variant, size, etc.) intact.
 */
export function LoadingButton({
  loading,
  loadingText,
  disabled,
  className,
  children,
  ...props
}: LoadingButtonProps) {
  return (
    <Button {...props} disabled={disabled || loading} className={cn(className)}>
      {loading ? (
        <>
          <Loader2 className="animate-spin" />
          <span>{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </Button>
  );
}
