import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CalendarSync, CloudDownload, Loader2 } from "lucide-react";
import { adminCatalogAPI, apiErrorMessage, type CatalogStatus } from "@/utils/api";

type Props = { action: "import-tmdb" | "rebuild-schedule" };

/**
 * "Import from TMDB" (Manage Movies) and "Refresh schedule" (Manage Showtimes).
 * The lists update by themselves afterwards: the server broadcasts the changes.
 */
const CatalogSyncButton: React.FC<Props> = ({ action }) => {
  const [status, setStatus] = useState<CatalogStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    adminCatalogAPI.getStatus().then(setStatus).catch(() => setStatus(null));
  }, []);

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
    setBusy(true);
    try {
      if (isImport) {
        const { movies, showtimes } = await adminCatalogAPI.importTmdb();
        toast.success(
          `TMDB: ${movies.created} new, ${movies.updated} updated` +
            (movies.skipped ? `, ${movies.skipped} skipped (no poster or synopsis)` : "") +
            `. Schedule: ${showtimes.created} shows added.`
        );
      } else {
        const { showtimes } = await adminCatalogAPI.rebuildSchedule();
        toast.success(`Schedule refreshed: ${showtimes.removed} unbooked shows replaced, ${showtimes.created} created.`);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, isImport ? "TMDB import failed." : "Could not refresh the schedule."));
    } finally {
      setBusy(false);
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
