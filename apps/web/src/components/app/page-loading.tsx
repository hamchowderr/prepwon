import { Panel, pageFrame } from "@/components/app/parts";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A page's outline, shown as soon as its link is clicked while the server reads its data.
 * Each page opts in with its own loading.tsx. Pages that can answer 404 (a report, the beta
 * admin page) have none, because the outline is sent with a 200 before they can.
 */
export function PageLoading() {
  return (
    <div role="status" aria-label="Loading" className={pageFrame}>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-44 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <Panel key={i} className="flex flex-col gap-3 p-5">
            <Skeleton className="h-5 w-32 max-w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </Panel>
        ))}
      </div>
      <Panel className="flex flex-col gap-4 p-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-10 w-full" />
        ))}
      </Panel>
    </div>
  );
}
