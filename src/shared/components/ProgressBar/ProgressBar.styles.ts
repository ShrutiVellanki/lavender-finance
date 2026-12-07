import type { ProgressBarVariant } from "./ProgressBar.types"

export const variantColors: Record<ProgressBarVariant, string> = {
  default: "bg-primary",
  success: "bg-[#0f7a3d] dark:bg-[#6ee7a0]",
  warning: "bg-[#9a5b00] dark:bg-[#f5b041]",
  danger: "bg-destructive",
}

export const sizeClasses: Record<string, string> = {
  sm: "h-1.5",
  default: "h-1.5",
  lg: "h-4",
}
