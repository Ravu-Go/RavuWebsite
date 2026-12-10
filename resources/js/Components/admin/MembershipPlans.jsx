import { CircleDollarSign, Info } from "lucide-react";

/* ==========================================================================
   Membership plans — read from the RAVU app's membership_plans. Plans and
   prices are changed in the RAVU Admin console, where each change is approved
   before it goes live; this page shows what members can choose today.
   ========================================================================== */

const money = new Intl.NumberFormat("en-US");

export default function MembershipPlans({ data, onViewRevenue }) {
    if (!data) {
        return (
            <div className="animate-pulse space-y-4" aria-busy="true">
                <div className="h-10 w-80 rounded-lg bg-slate-200/70" />
                <div className="h-64 rounded-2xl bg-white" />
            </div>
        );
    }

    const plans = data.plans || [];

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#111D38]">Membership</p>
                    <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-950">Plans</h2>
                    <p className="mt-0.5 text-[13px] text-slate-500">The plans people choose when they join RAVU in the app.</p>
                </div>
                <button
                    type="button"
                    onClick={onViewRevenue}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-950"
                >
                    <CircleDollarSign size={14} /> Revenue by plan
                </button>
            </div>

            <p className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-600">
                <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-[#111D38]" />
                Plans and prices are changed in the RAVU Admin console, where every change is approved before members see it.
            </p>

            {plans.length === 0 ? (
                <p className="rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-[13px] text-slate-500">
                    No membership plans in the RAVU app yet.
                </p>
            ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <table className="w-full text-left text-[13px]">
                        <thead className="border-b border-slate-200 bg-slate-50 text-[12px] font-medium text-slate-500">
                            <tr>
                                <th scope="col" className="px-4 py-2.5">Plan</th>
                                <th scope="col" className="px-4 py-2.5 text-right">Price per year</th>
                                <th scope="col" className="hidden px-4 py-2.5 text-right sm:table-cell">Per month</th>
                                <th scope="col" className="px-4 py-2.5">Status</th>
                                <th scope="col" className="hidden px-4 py-2.5 lg:table-cell">Benefits</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {plans.map((plan) => (
                                <tr key={plan.id}>
                                    <td className="px-4 py-3">
                                        <p className="font-semibold text-slate-900">{plan.name}</p>
                                        <p className="text-[12px] text-slate-500">{plan.slug}</p>
                                    </td>
                                    <td className="px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                                        {plan.currency} {money.format(plan.price)}
                                    </td>
                                    <td className="hidden px-4 py-3 text-right text-slate-600 tabular-nums sm:table-cell">
                                        {plan.currency} {money.format(plan.monthly_price)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium ${
                                                plan.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                                            }`}
                                        >
                                            {plan.status === "active" ? "Open for sign-up" : "Retired"}
                                        </span>
                                    </td>
                                    <td className="hidden px-4 py-3 text-slate-600 lg:table-cell">
                                        {plan.benefits.length ? plan.benefits.join(", ") : "—"}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            <p className="text-[12px] text-slate-500">
                The app reads this list from <code className="rounded bg-slate-100 px-1 py-0.5">{data.endpoint}</code>.
            </p>
        </div>
    );
}
