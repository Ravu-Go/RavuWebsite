import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

export default function SessionTimeoutWarning() {
    const { auth } = usePage().props;
    const seconds = auth?.idleSeconds || 0;
    const [remaining, setRemaining] = useState(seconds);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const deadline = useRef(Date.now() + seconds * 1000);
    const dialog = useRef(null);
    const channel = useRef(null);
    const leaving = useRef(false);
    const warning = seconds > 0 && remaining <= Math.min(60, seconds / 2);

    useEffect(() => {
        if (!seconds) return;
        const reset = (duration, broadcast = true) => {
            deadline.current = Date.now() + duration * 1000;
            setRemaining(duration);
            setError('');
            if (broadcast) channel.current?.postMessage(deadline.current);
        };
        reset(seconds, false);
        if ('BroadcastChannel' in window) {
            channel.current = new BroadcastChannel(`partner-session-${auth.user.id}`);
            channel.current.onmessage = ({ data }) => {
                if (typeof data === 'number' && data > deadline.current) {
                    deadline.current = data;
                    setRemaining(Math.ceil((data - Date.now()) / 1000));
                }
            };
        }
        const active = (event) => reset(event.detail);
        const removeNavigate = router.on('navigate', (event) => {
            const duration = event.detail.page.props.auth?.idleSeconds;
            if (duration > 0) reset(duration);
        });
        const tick = () => {
            const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
            setRemaining(left);
            if (left === 0 && !leaving.current) {
                leaving.current = true;
                // The server enforces expiry and supplies the sign-out reason.
                window.location.assign('/login?signed_out=idle');
            }
        };
        const timer = window.setInterval(tick, 1000);
        window.addEventListener('partner-session-active', active);
        document.addEventListener('visibilitychange', tick);
        return () => {
            clearInterval(timer);
            removeNavigate();
            window.removeEventListener('partner-session-active', active);
            document.removeEventListener('visibilitychange', tick);
            channel.current?.close();
            channel.current = null;
        };
    }, [seconds, auth?.user?.id]);

    useEffect(() => {
        if (warning && !dialog.current.open) dialog.current.showModal();
        if (!warning && dialog.current.open) dialog.current.close();
    }, [warning]);

    const stay = async () => {
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await window.axios.post('/partner/session/keep-alive');
        } catch (failure) {
            if ([401, 419].includes(failure.response?.status)) {
                window.location.assign('/login?signed_out=idle');
            } else {
                setError('Could not extend your session. Check your connection and try again.');
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <dialog ref={dialog} onCancel={(event) => event.preventDefault()}
            aria-labelledby="session-warning-title" aria-describedby="session-warning-description"
            className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50">
            <h2 id="session-warning-title" className="text-lg font-bold">Stay signed in?</h2>
            <p id="session-warning-description" className="mt-2 text-sm text-slate-600">
                Your session is about to end due to inactivity. Stay signed in to continue working.
            </p>
            <p className="mt-3 text-sm font-semibold" role="timer">Signing out in {remaining} seconds</p>
            {error && <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
                <button type="button" disabled={busy} onClick={() => router.post('/logout')}
                    className="min-h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold disabled:opacity-50">Sign out</button>
                <button type="button" autoFocus disabled={busy} onClick={stay}
                    className="min-h-11 rounded-xl bg-[#00289a] px-4 text-sm font-semibold text-white disabled:opacity-50">
                    {busy ? 'Keeping you signed in…' : 'Stay signed in'}
                </button>
            </div>
        </dialog>
    );
}
