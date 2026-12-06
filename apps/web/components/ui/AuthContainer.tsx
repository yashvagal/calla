import { Logo } from "@calcom/ui/components/logo";

import Loader from "@components/Loader";

interface Props {
  footerText?: React.ReactNode | string;
  showLogo?: boolean;
  heading?: string;
  loading?: boolean;
}

// The logo sits with the heading and card as one group; pinning it to the top of the
// viewport left it floating far from the form on tall screens.
export default function AuthContainer(props: React.PropsWithChildren<Props>) {
  return (
    <div className="bg-subtle dark:bg-default flex min-h-screen flex-col items-center justify-center px-4 py-12">
      {props.loading && (
        <div className="bg-cal-muted absolute inset-0 z-50 flex items-center">
          <Loader />
        </div>
      )}
      <div className="w-full sm:max-w-md">
        {props.showLogo && (
          <div className="mb-8 flex justify-center">
            <Logo large />
          </div>
        )}
        {props.heading && (
          <h1 className="font-cal text-emphasis text-center text-2xl sm:text-3xl">{props.heading}</h1>
        )}
        <div className="bg-default dark:bg-cal-muted border-subtle mt-6 rounded-xl border p-6 shadow-sm sm:p-10">
          {props.children}
        </div>
        {props.footerText && <div className="text-default mt-6 text-center text-sm">{props.footerText}</div>}
      </div>
    </div>
  );
}
