import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

// What counts as the person using the page. Each one only marks activity; pings are throttled.
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart', 'input'];

const signOut = () => window.location.assign('/login?signed_out=idle');

/**
 * Idle-only session timeout for the signed-in portals.
 *
 * The server ends a session after auth.idleSeconds without a request. While the person is
 * using the page (typing, clicking, scrolling) this pings the keep-alive route at most once a
 * minute, so an active session never expires. Once they stop, the countdown runs out: a
 * warning appears in the last minute, then the page goes to the sign-in screen. Tabs of the
 * same account share one deadline, so activity in any tab keeps all of them open.
 */
export default function SessionTimeout() {
    const { auth } = usePage().props;
    const seconds = auth?.idleSeconds || 0;
    const userId = auth?.user?.id;
    const [remaining, setRemaining] = useState(seconds);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const deadline = useRef(Date.now() + seconds * 1000);
    const lastServerTouch = useRef(Date.now());
    const pinging = useRef(false);
    const dialog = useRef(null);
    const channel = useRef(null);
    const leaving = useRef(false);
    const warning = seconds > 0 && remaining <= Math.min(60, seconds / 2);
    const warningRef = useRef(warning);
    warningRef.current = warning;

    useEffect(() => {
        if (!seconds) return undefined;
        leaving.current = false;
        const reset = (duration, broadcast = true) => {
            deadline.current = Date.now() + duration * 1000;
            lastServerTouch.current = Date.now();
            setRemaining(duration);
            setError('');
            if (broadcast) channel.current?.postMessage(deadline.current);
        };
        reset(seconds, false);
        if ('BroadcastChannel' in window) {
            channel.current = new BroadcastChannel(`session-${userId}`);
            channel.current.onmessage = ({ data }) => {
                if (typeof data === 'number' && data > deadline.current) {
                    deadline.current = data;
                    lastServerTouch.current = Date.now();
                    setRemaining(Math.ceil((data - Date.now()) / 1000));
                }
            };
        }

        // Every server response that carries the timeout renews it (see bootstrap.js).
        const renewed = (event) => reset(event.detail);
        const removeNavigate = router.on('navigate', (event) => {
            const duration = event.detail.page.props.auth?.idleSeconds;
            if (duration > 0) reset(duration);
        });

        // Activity in the page: tell the server the person is still here, at most once per
        // interval. Passive activity does not dismiss the warning; that takes the button.
        const interval = Math.min(60, seconds / 5) * 1000;
        const ping = async () => {
            if (pinging.current || leaving.current || warningRef.current) return;
            if (Date.now() - lastServerTouch.current < interval || Date.now() >= deadline.current) return;
            pinging.current = true;
            try {
                await window.axios.post('/session/keep-alive');
            } catch (failure) {
                if ([401, 419].includes(failure.response?.status) && !leaving.current) {
                    leaving.current = true;
                    signOut();
                }
                // Other failures (offline, a blip) are retried on the next activity.
                lastServerTouch.current = Date.now() - interval + 10000;
            } finally {
                pinging.current = false;
            }
        };
        ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, ping, { passive: true, capture: true }));

        const tick = () => {
            const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
            setRemaining(left);
            if (left === 0 && !leaving.current) {
                leaving.current = true;
                // The server enforces expiry and supplies the sign-out reason.
                signOut();
            }
        };
        const timer = window.setInterval(tick, 1000);
        window.addEventListener('session-active', renewed);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(timer);
            removeNavigate();
            ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, ping, { capture: true }));
            window.removeEventListener('session-active', renewed);
            document.removeEventListener('visibilitychange', tick);
            channel.current?.close();
            channel.current = null;
        };
    }, [seconds, userId]);

    useEffect(() => {
        if (!dialog.current) return;
        if (warning && !dialog.current.open) dialog.current.showModal();
        if (!warning && dialog.current.open) dialog.current.close();
    }, [warning]);

    const stay = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await window.axios.post('/session/keep-alive');
        } catch (failure) {
            if ([401, 419].includes(failure.response?.status)) {
                signOut();
            } else {
                setError('Could not extend your session. Check your connection and try again.');
            }
        } finally {
            setBusy(false);
        }
    };

    if (!seconds) return null;

    return (
        <dialog ref={dialog} onCancel={(event) => event.preventDefault()}
            aria-labelledby="session-warning-title" aria-describedby="session-warning-description"
            className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
            <h2 id="session-warning-title" className="text-lg font-semibold">Stay signed in?</h2>
            <p id="session-warning-description" className="mt-2 text-sm text-slate-600">
                Your session is about to end due to inactivity. Stay signed in to continue working.
            </p>
            <p className="mt-3 text-sm font-semibold" role="timer">Signing out in {remaining} seconds</p>
            {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button type="button" disabled={busy} onClick={() => router.post('/logout')}
                    className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold disabled:opacity-50">Sign out</button>
                <button type="button" autoFocus disabled={busy} onClick={stay}
                    className="min-h-11 rounded-xl bg-[#040D35] px-4 text-sm font-semibold text-white disabled:opacity-50">
                    {busy ? 'Keeping you signed in…' : 'Stay signed in'}
                </button>
            </div>
        </dialog>
    );
}
