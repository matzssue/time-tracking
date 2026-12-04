import type { ComponentProps, ReactElement } from "react";
import "./button.scss";

export type ButtonVariant = "primary" | "secondary" | "danger";

type ButtonProps = Omit<ComponentProps<"button">, "type" | "className"> & {
  variant?: ButtonVariant;
  isFullWidth?: boolean;
};

export function buttonClassName(variant: ButtonVariant, isFullWidth = false): string {
  const widthClass = isFullWidth ? " button--full-width" : "";
  return `button button--${variant}${widthClass}`;
}

export function Button({
  variant = "secondary",
  isFullWidth = false,
  ...buttonProps
}: ButtonProps): ReactElement {
  return (
    <button type="button" className={buttonClassName(variant, isFullWidth)} {...buttonProps} />
  );
}
