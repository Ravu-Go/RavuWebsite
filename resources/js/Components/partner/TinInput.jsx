import { useRef } from 'react';

const formatTin = (value) => String(value ?? '').replace(/\D/g, '').slice(0, 9).match(/.{1,3}/g)?.join('-') || '';

/** Keep the readable 123-456-789 format while allowing edits inside any group. */
export default function TinInput({ value, onChange, ...props }) {
    const input = useRef(null);

    const change = (event) => {
        const raw = event.target.value;
        const digitsBeforeCursor = raw.slice(0, event.target.selectionStart).replace(/\D/g, '').length;
        const formatted = formatTin(raw);
        const cursor = Math.min(formatted.length, digitsBeforeCursor + Math.max(0, Math.floor((digitsBeforeCursor - 1) / 3)));
        onChange(formatted);
        requestAnimationFrame(() => {
            if (document.activeElement === input.current) input.current.setSelectionRange(cursor, cursor);
        });
    };

    const skipSeparator = (event) => {
        const field = event.currentTarget;
        const position = field.selectionStart;
        if (position !== field.selectionEnd) return;
        if (event.key === 'Backspace' && field.value[position - 1] === '-') {
            field.setSelectionRange(position - 1, position - 1);
        } else if (event.key === 'Delete' && field.value[position] === '-') {
            field.setSelectionRange(position + 1, position + 1);
        }
    };

    return <input {...props} ref={input} type="text" inputMode="numeric" autoCorrect="off" spellCheck={false}
        placeholder="123-456-789" maxLength={11} pattern="[0-9]{3}-[0-9]{3}-[0-9]{3}"
        value={formatTin(value)} onChange={change} onKeyDown={skipSeparator} />;
}
