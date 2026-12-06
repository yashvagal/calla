import { APP_NAME } from "@calcom/lib/constants";
import classNames from "@calcom/ui/classNames";

// Two images rather than one with dark:invert: inverting turned colored marks (Calla's blue)
// into their opposite color in dark mode.
export function Logo({
  small,
  large,
  icon,
  inline = true,
  className,
  src = "/api/logo",
}: {
  small?: boolean;
  large?: boolean;
  icon?: boolean;
  inline?: boolean;
  className?: string;
  src?: string;
}) {
  const type = icon ? "icon" : "logo";
  const sizeClass = icon
    ? "mx-auto w-9"
    : classNames(small ? "h-4" : large ? "h-11 sm:h-14" : "h-8", "w-auto");
  const withType = (variant: string) => `${src}${src.includes("?") ? "&" : "?"}type=${variant}`;

  return (
    <h3 className={classNames("logo", inline && "inline", className)}>
      <strong>
        <img
          className={classNames(sizeClass, "dark:hidden")}
          alt={APP_NAME}
          title={APP_NAME}
          src={withType(type)}
        />
        <img
          className={classNames(sizeClass, icon ? "hidden dark:block" : "hidden dark:inline")}
          alt=""
          aria-hidden="true"
          src={withType(`${type}-dark`)}
        />
      </strong>
    </h3>
  );
}
