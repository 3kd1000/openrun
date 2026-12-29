import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * 화살표까지 우리가 그리는 <select>.
 *
 * 왜 필요한가: 기본 <select> 의 화살표는 브라우저가 그리기 때문에 플랫폼마다
 * 다르게 보인다. 데스크톱 크롬은 작은 꺾쇠를 오른쪽 끝에 붙이고, iOS 사파리는
 * 자체 모양을 쓰며 padding 을 무시하는 경우가 있고, 안드로이드는 또 다르다.
 * appearance-none 으로 기본 화살표를 끄고 직접 그려야 셋이 같아진다.
 *
 * pr-9 는 화살표가 앉을 자리다. 이게 없으면 긴 글자가 화살표 밑으로 들어간다.
 */
export function NativeSelect({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div className="relative w-full">
      <select
        className={cn(
          "h-9 w-full appearance-none rounded-md border border-input bg-background",
          "pl-3 pr-9 text-sm shadow-xs ring-offset-background",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        size={16}
        aria-hidden
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
