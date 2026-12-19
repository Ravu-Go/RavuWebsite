import { DatabaseZap } from "lucide-react";
import InfoTip from "../InfoTip";
import { cardClass } from "./portalUi";

/** Shown in place of a workspace page whose RAVU API tables are not in the database yet. */
export default function SetupPending({ page = "This page" }) {
    return (
        <section className={`${cardClass} flex flex-col items-center px-6 py-14 text-center`}>
            <span className="grid size-11 place-items-center rounded-full bg-[#1864E8]/10 text-[#1864E8]">
                <DatabaseZap className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 flex items-center gap-1.5 text-lg font-semibold text-[#040D35]">
                {page} is waiting for a database update
                <InfoTip label={`Why ${page} is not ready`}>
                    This page needs the latest RAVU API database update (its migrations). Once that update has run on this
                    server, the page fills in on its own with your business's data. Nothing you have recorded is lost.
                </InfoTip>
            </h2>
            <p className="mt-1 text-sm text-slate-600">Your data will appear here once the update has run.</p>
        </section>
    );
}
