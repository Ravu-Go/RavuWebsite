import { Bike, Loader2, Phone } from "lucide-react";
import { useState } from "react";
import InfoTip from "../InfoTip";
import { primaryButton, secondaryButton, tzs } from "./portalUi";
import { Pill, when } from "./workspaceUi";

const PILL = { searching: "pending", delivered: "completed", cancelled: "cancelled", expired: "cancelled", returned: "failed" };

/**
 * A RAVU driver carrying this delivery order: ask for one, show them the code when goods change hands,
 * and confirm the cash they bring back. The driver and the server move everything else.
 */
export default function DriverPanel({ detail, busy, post }) {
    const [asking, setAsking] = useState(null); // the action waiting for a second press
    const { trip, can_request: canRequest, refusal, fee } = detail.driver;
    if (!trip && !canRequest && !refusal) return null;

    const send = async (path, body, label) => {
        setAsking(null);
        await post(`/partner/transactions/${detail.id}/driver${path}`, body, label);
    };
    // Actions that cannot be taken back are pressed twice.
    const twice = (id, first, second, run, className = secondaryButton) => (
        <button type="button" disabled={Boolean(busy)} onClick={() => (asking === id ? run() : setAsking(id))} className={asking === id ? primaryButton : className}>
            {busy === id && <Loader2 size={15} className="animate-spin" />}
            {asking === id ? second : first}
        </button>
    );
    const { goods_debt: goods, fee_debt: owedFee } = trip || {};

    return (
        <section className="mt-5 rounded-xl border border-slate-200 p-4" aria-live="polite">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-950">RAVU driver</h3>
                <InfoTip label="About RAVU drivers">
                    A RAVU driver collects the order from your branch and takes it to the client. The client pays the driver in cash for the goods and the delivery fee, then gives the
                    driver their code. The driver keeps the fee and brings you the money for the goods within 24 hours.
                </InfoTip>
                {trip && <Pill status={PILL[trip.status] || trip.status} label={trip.status_label} />}
            </div>

            {trip?.driver && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <p className="flex min-w-0 items-center gap-2.5 text-sm text-slate-900">
                        <Bike size={18} className="shrink-0 text-slate-500" aria-hidden="true" />
                        <span className="min-w-0">
                            <span className="block break-words font-semibold">{trip.driver.name}</span>
                            <span className="block text-slate-600">{[trip.vehicle, trip.driver.plate].filter(Boolean).join(", ")}</span>
                        </span>
                    </p>
                    {trip.driver.phone && (
                        <a href={`tel:${trip.driver.phone}`} className={secondaryButton}>
                            <Phone size={15} /> {trip.driver.phone}
                        </a>
                    )}
                </div>
            )}

            {trip?.code && <HandoverCode code={trip.code} busy={busy} onRenew={() => send("/code", {}, "driver-code")} />}

            {trip?.live && trip.status !== "returning" && (
                <p className="mt-3 text-sm text-slate-700">
                    The driver collects <span className="font-semibold tabular-nums">{tzs(trip.collects)}</span> from the client
                    {trip.goods > 0 ? `: ${tzs(trip.goods)} for you and ${tzs(trip.fee)} delivery fee.` : ", their delivery fee. The goods are already paid."}
                </p>
            )}
            {trip?.return_reason && (
                <p className="mt-3 text-sm text-slate-700">
                    {trip.return_reason}
                    {trip.return_note ? `: ${trip.return_note}` : "."}
                </p>
            )}

            {goods && (
                <div className="mt-3">
                    <p className="text-sm text-slate-700">
                        {goods.status === "settled" ? (
                            <>
                                You received <Amount value={goods.amount} /> from the driver on {when(goods.settled_at)}.
                            </>
                        ) : goods.status === "disputed" ? (
                            <>
                                You said <Amount value={goods.amount} /> did not arrive. RAVU will contact you and the driver.
                            </>
                        ) : goods.status === "reported" ? (
                            <>
                                The driver says they paid you <Amount value={goods.amount} />.
                            </>
                        ) : (
                            <>
                                The driver owes you <Amount value={goods.amount} />, due by {when(goods.due_at)}.
                            </>
                        )}
                    </p>
                    {goods.status !== "settled" && trip.can_take_cash && (
                        <div className="mt-3 flex flex-wrap gap-2">
                            {twice("driver-paid", "I received the money", `Confirm: I have ${tzs(goods.amount)}`, () => send("/cash", { answer: "received" }, "driver-paid"), primaryButton)}
                            {goods.status === "reported" &&
                                twice("driver-unpaid", "I did not receive it", "Confirm: the money did not arrive", () => send("/cash", { answer: "not_received" }, "driver-unpaid"))}
                        </div>
                    )}
                </div>
            )}

            {owedFee && (
                <div className="mt-3">
                    <p className="text-sm text-slate-700">
                        {owedFee.status === "settled" ? (
                            <>
                                You paid the driver <Amount value={owedFee.amount} /> for the trip.
                            </>
                        ) : owedFee.status === "open" ? (
                            <>
                                Pay the driver <Amount value={owedFee.amount} /> for the trip, because the client did not.
                            </>
                        ) : (
                            <>
                                Waiting for the driver to confirm your <Amount value={owedFee.amount} />.
                            </>
                        )}
                    </p>
                    {owedFee.status === "open" && trip.can_take_cash && (
                        <div className="mt-3">{twice("driver-fee", "I paid the driver", `Confirm: I paid ${tzs(owedFee.amount)}`, () => send("/cash", { answer: "fee_paid" }, "driver-fee"))}</div>
                    )}
                </div>
            )}

            {refusal && <p className="mt-3 text-sm text-slate-700">{refusal}</p>}

            {(canRequest || trip?.can_cancel) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                    {canRequest && (
                        <button type="button" disabled={Boolean(busy)} onClick={() => send("", { version: detail.version }, "driver")} className={primaryButton}>
                            {busy === "driver" ? <Loader2 size={15} className="animate-spin" /> : <Bike size={16} />}
                            {trip ? "Ask for a driver again" : "Ask for a driver"}
                        </button>
                    )}
                    {canRequest && fee && <span className="text-sm text-slate-600">The client pays the driver {tzs(fee)} for the delivery.</span>}
                    {trip?.can_cancel && twice("driver-cancel", "Cancel driver", "Confirm: cancel driver", () => send("/cancel", { version: detail.version }, "driver-cancel"))}
                </div>
            )}
        </section>
    );
}

function Amount({ value }) {
    return <span className="font-semibold tabular-nums text-slate-950">{tzs(value)}</span>;
}

/** The code the driver types when goods change hands. Whoever stands at the counter reads it out. */
function HandoverCode({ code, busy, onRenew }) {
    const pickup = code.kind === "pickup";
    return (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#EBF3FE] px-4 py-3 text-[#040D35]">
            <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                    {pickup ? "Pickup code" : "Return code"}
                    <InfoTip label={pickup ? "About the pickup code" : "About the return code"}>
                        {pickup
                            ? "Give the driver this code only when you hand them the order. It proves they took it."
                            : "Give the driver this code only when you have the goods back. It proves they returned them."}
                    </InfoTip>
                </p>
                {code.locked ? (
                    <p className="mt-0.5 text-sm">The driver entered too many wrong codes. Make a new one.</p>
                ) : (
                    <p className="mt-0.5 font-mono text-2xl font-semibold tracking-[0.2em]">{code.value}</p>
                )}
            </div>
            {code.locked && (
                <button type="button" disabled={Boolean(busy)} onClick={onRenew} className={secondaryButton}>
                    {busy === "driver-code" && <Loader2 size={15} className="animate-spin" />} Make a new code
                </button>
            )}
        </div>
    );
}
