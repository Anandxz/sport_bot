import { useEffect, useRef, useState } from 'react';

function ComposerIcon({ type }) {
  if (type === 'send') {
    return <svg viewBox="0 0 24 24"><path d="m3 20 18-8L3 4v6l13 2-13 2v6Z" /></svg>;
  }
  if (type === 'smile') {
    return <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01" /></svg>;
  }
  return <svg viewBox="0 0 24 24"><path d="M9 12.5 15.5 6a3 3 0 0 1 4.25 4.25l-8.5 8.5a5 5 0 0 1-7.07-7.07l8-8" /></svg>;
}

export default function ChatComposer({ enabled, placeholder, submitLabel = 'Send', onSubmit }) {
  const [value, setValue] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    setValue('');
    if (enabled) requestAnimationFrame(() => inputRef.current?.focus());
  }, [enabled, placeholder]);

  function submit(event) {
    event.preventDefault();
    const normalized = value.trim();
    if (!enabled || !normalized) return;
    onSubmit(normalized);
    setValue('');
  }

  return (
    <form className="wa-composer" onSubmit={submit}>
      <button className="wa-icon-button" type="button" disabled aria-label="Emoji picker unavailable in demo">
        <ComposerIcon type="smile" />
      </button>
      <button className="wa-icon-button" type="button" disabled aria-label="Attachments unavailable in demo">
        <ComposerIcon type="attach" />
      </button>
      <input
        ref={inputRef}
        aria-label={enabled ? placeholder : 'Message input unavailable for this question'}
        disabled={!enabled}
        maxLength={enabled ? 750 : undefined}
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <button className="wa-send-button" type="submit" disabled={!enabled || !value.trim()} aria-label={submitLabel}>
        <ComposerIcon type="send" />
      </button>
    </form>
  );
}
