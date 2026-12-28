import React from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CalendarSync, CloudDownload, Loader2 } from "lucide-react";
import { adminCatalogAPI, apiErrorMessage } from "@/utils/api";
import { useCatalogStatus, useInvalidatingMutation } from "@/hooks/queries";
import { qk } from "@/hooks/query-keys";

type Props = { action: "import-tmdb" | "rebuild-schedule" };

/**
 * "Import from TMDB" (Manage Movies) and "Refresh schedule" (Manage Showtimes).
 * The lists update by themselves afterwards: the server broadcasts the changes.
 */
const CatalogSyncButton: React.FC<Props> = ({ action }) => {
  const status = useCatalogStatus().data ?? null;
  // The server also broadcasts the changes; invalidating here refreshes this tab at once.
  const changed = [qk.movies.all, qk.showtimes.all, qk.home, qk.theaters.all, qk.admin.all];
  const importTmdb = useInvalidatingMutation(() => adminCatalogAPI.importTmdb(), changed);
  const rebuildSchedule = useInvalidatingMutation(() => adminCatalogAPI.rebuildSchedule(), changed);
  const busy = importTmdb.isPending || rebuildSchedule.isPending;

  const isImport = action === "import-tmdb";
  const available = status ? (isImport ? status.tmdbConfigured : status.autoScheduleDays > 0) : false;
  const hint = !status
    ? "Checking server settings..."
    : isImport
      ? status.tmdbConfigured
        ? `Fetch now-playing and upcoming movies for region ${status.tmdbRegion} from TMDB`
        : "Set TMDB_API_KEY in backend/.env (free key from themoviedb.org) and restart the server"
      : status.autoScheduleDays > 0
        ? `Regenerate automatic shows nobody has booked for the next ${status.autoScheduleDays} days, so new movies get screen time`
        : "The automatic schedule is off (AUTO_SCHEDULE_DAYS=0)";

  const run = async () => {
    try {
      if (isImport) {
        const { movies, showtimes } = await importTmdb.mutateAsync(undefined);
        toast.success(
          `TMDB: ${movies.created} new, ${movies.updated} updated` +
            (movies.skipped ? `, ${movies.skipped} skipped (no poster or synopsis)` : "") +
            `. Schedule: ${showtimes.created} shows added.`
        );
      } else {
        const { showtimes } = await rebuildSchedule.mutateAsync(undefined);
        toast.success(`Schedule refreshed: ${showtimes.removed} unbooked shows replaced, ${showtimes.created} created.`);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, isImport ? "TMDB import failed." : "Could not refresh the schedule."));
    }
  };

  const Icon = busy ? Loader2 : isImport ? CloudDownload : CalendarSync;
  return (
    <span title={hint} className="w-full sm:w-auto">
      <Button
        variant="outline"
        className="w-full sm:w-auto border-white/20 text-white bg-transparent hover:bg-white/10"
        disabled={!available || busy}
        onClick={run}
      >
        <Icon className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
        {isImport ? "Import from TMDB" : "Refresh schedule"}
      </Button>
    </span>
  );
};

export default CatalogSyncButton;
