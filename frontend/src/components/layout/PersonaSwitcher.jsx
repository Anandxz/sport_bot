import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDemoPersona } from '../../context/DemoPersonaContext.jsx';

function ChevronIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

export default function PersonaSwitcher() {
  const {
    personas,
    selectedPersona,
    selectedPersonaId,
    setSelectedPersonaId,
    status,
    retry,
  } = useDemoPersona();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const closeOnOutsidePress = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        containerRef.current?.querySelector('.persona-trigger')?.focus();
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePress);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePress);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      menuRef.current?.querySelector('[aria-checked="true"]')?.focus();
    }
  }, [open]);

  function handleMenuKeyDown(event) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...menuRef.current.querySelectorAll('[role="menuitemradio"]')];
    const currentIndex = items.indexOf(document.activeElement);
    let nextIndex = currentIndex;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = items.length - 1;
    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % items.length;
    if (event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + items.length) % items.length;
    items[nextIndex]?.focus();
  }

  if (status === 'loading') {
    return (
      <div className="persona-status" role="status">
        <span className="loading-dot" aria-hidden="true" />
        <span>Loading profiles</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="persona-status persona-status--error">
        <span>Demo profiles couldn&apos;t be loaded.</span>
        <button className="text-button" type="button" onClick={retry}>Retry</button>
      </div>
    );
  }

  if (status === 'empty') {
    return <div className="persona-status">No demo profiles</div>;
  }

  return (
    <div className="persona-switcher" ref={containerRef}>
      <button
        className="persona-trigger"
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className="persona-trigger__avatar" aria-hidden="true">
          {selectedPersona?.name?.slice(0, 1).toUpperCase()}
        </span>
        <span className="persona-trigger__copy">
          <span className="persona-trigger__label">Demo persona</span>
          <span className="persona-trigger__name">
            {selectedPersona?.name}
            <span> · {selectedPersona?.locationLabel?.split(',')[0]}</span>
          </span>
        </span>
        <ChevronIcon />
      </button>

      {open && (
        <div
          className="persona-menu"
          ref={menuRef}
          role="menu"
          aria-label="Switch demo persona"
          onKeyDown={handleMenuKeyDown}
        >
          <div className="persona-menu__header">
            <strong>Switch demo persona</strong>
            <span>Fictional profiles for this prototype</span>
          </div>
          <div className="persona-menu__options">
            {personas.map((persona) => (
              <button
                key={persona.id}
                className="persona-option"
                type="button"
                role="menuitemradio"
                aria-checked={persona.id === selectedPersonaId}
                onClick={() => {
                  setSelectedPersonaId(persona.id);
                  setOpen(false);
                }}
              >
                <span className="persona-option__avatar" aria-hidden="true">
                  {persona.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="persona-option__copy">
                  <strong>{persona.name}</strong>
                  <span>{persona.locationLabel}</span>
                </span>
                <span className="persona-option__check" aria-hidden="true">
                  <svg viewBox="0 0 16 16"><path d="m3 8 3 3 7-7" /></svg>
                </span>
              </button>
            ))}
          </div>
          <Link className="persona-menu__preferences" to="/subscribe" onClick={() => setOpen(false)}>
            Player preferences
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      )}
    </div>
  );
}
