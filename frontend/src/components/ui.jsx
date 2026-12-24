import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Loader2, Search, X } from 'lucide-react';
import { initials } from '../lib/format';

export const cx = (...names) => names.filter(Boolean).join(' ');

export function Button({ variant = 'plain', size, icon: Icon, busy, children, className, disabled, ...rest }) {
  return (
    <button type="button" className={cx('btn', `btn-${variant}`, size && `btn-${size}`, !children && 'btn-icon', className)} {...rest} disabled={Boolean(busy || disabled)}>
      {busy ? <Loader2 className="spin" size={17} /> : Icon && <Icon size={17} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Field({ label, hint, error, optional, children, className }) {
  const id = useId();
  const child = typeof children === 'function' ? children(id) : children;
  return (
    <div className={cx('field', className)}>
      <label htmlFor={id}>
        {label}
        {optional && <span className="optional">Optional</span>}
      </label>
      {child}
      {error ? <p className="field-error">{error}</p> : hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}
export const TextField = ({ label, hint, error, optional, className, ...input }) => (
  <Field {...{ label, hint, error, optional, className }}>{(id) => <input id={id} className="input" {...input} />}</Field>
);
export const TextArea = ({ label, hint, optional, className, rows = 3, ...input }) => (
  <Field {...{ label, hint, optional, className }}>{(id) => <textarea id={id} className="input" rows={rows} {...input} />}</Field>
);
export const SelectField = ({ label, hint, optional, className, children, ...input }) => (
  <Field {...{ label, hint, optional, className }}>
    {(id) => <select id={id} className="input select" {...input}>{children}</select>}
  </Field>
);
export function PasswordField({ label = 'Password', hint, ...input }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="input-wrap">
          <input id={id} className="input" type={show ? 'text' : 'password'} {...input} />
          <button type="button" className="input-action" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      )}
    </Field>
  );
}
export const SearchField = ({ value, onChange, placeholder, ...rest }) => (
  <div className="search-field">
    <Search size={17} />
    <input className="input" type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} {...rest} />
  </div>
);
export const Switch = ({ checked, onChange, label, hint, disabled }) => (
  <label className="switch">
    <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <i aria-hidden="true" />
  </label>
);
export function Segmented({ value, onChange, options, label }) {
  const row = useRef(null);
  // On a narrow screen the row scrolls, so keep the chosen one in view.
  useEffect(() => {
    const on = row.current.querySelector('[aria-pressed="true"]');
    if (on) row.current.scrollLeft = on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [value]);
  return (
  <div className="segmented" role="group" aria-label={label} ref={row}>
    {options.map(([key, text]) => (
      <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>
    ))}
  </div>
);
}
export const Badge = ({ tone = 'mute', children }) => <span className={`badge tone-${tone}`}>{children}</span>;
// Without a set colour, the name picks one, so a person looks the same everywhere.
const hueOf = (name = '') => [...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7);
export const Avatar = ({ name, color = hueOf(name), size = 40 }) => (
  <span className={cx('avatar', `avatar-${color % 8}`)} style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">{initials(name)}</span>
);
export const Stat = ({ icon: Icon, tone = 'accent', label, value, small, className, children }) => (
  <div className="stat">
    {Icon && <i className={`stat-icon tone-${tone}`}><Icon size={19} /></i>}
    <div><span>{label}</span><b className={className}>{value}</b>{small && <small>{small}</small>}{children}</div>
  </div>
);
export const Card = ({ title, action, children, className, flush }) => (
  <section className={cx('card', flush && 'card-flush', className)}>
    {title && <header className="card-head"><h2>{title}</h2>{action}</header>}
    {children}
  </section>
);
export const PageHead = ({ title, sub, children }) => (
  <header className="page-head">
    <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
    {children && <div className="page-actions">{children}</div>}
  </header>
);
export const Empty = ({ icon: Icon, title, text, children }) => (
  <div className="empty">
    {Icon && <span className="empty-icon"><Icon size={22} /></span>}
    <h3>{title}</h3>
    {text && <p>{text}</p>}
    {children}
  </div>
);
export const Loading = ({ rows = 4 }) => (
  <div className="skeleton" role="status" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>
);
export const Failed = ({ error, retry }) => (
  <Empty icon={AlertTriangle} title="This did not load" text={error?.message}>{retry && <Button onClick={retry}>Try again</Button>}</Empty>
);
export const FormError = ({ children }) => (children ? <p className="form-error" role="alert"><AlertTriangle size={16} />{children}</p> : null);
export const Pager = ({ page, pages, onPage }) =>
  pages > 1 && (
    <nav className="pager" aria-label="Pages">
      <Button size="sm" icon={ChevronLeft} aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
      <span>Page {page} of {pages}</span>
      <Button size="sm" icon={ChevronRight} aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} />
    </nav>
  );

const stack = [];
// Centred on every screen size. Escape closes the top one, Tab stays inside it,
// and focus returns to where it was.
export function Modal({ title, sub, size = '', onClose, footer, onSubmit, dirty, children, className }) {
  const ref = useRef(null);
  const closing = useRef(onClose);
  closing.current = onClose;
  const typed = useRef(false); // a stray click or Escape must not throw away a half-filled form
  if (dirty !== undefined) typed.current = dirty; // popups that save in parts say so themselves
  useEffect(() => {
    const me = {};
    const before = document.activeElement;
    stack.push(me);
    document.body.classList.add('no-scroll');
    if (!ref.current.contains(document.activeElement)) ref.current.focus();
    const onKey = (e) => {
      if (stack.at(-1) !== me) return;
      if (e.key === 'Escape' && !typed.current) closing.current();
      if (e.key !== 'Tab') return;
      const items = [...ref.current.querySelectorAll('button, input, select, textarea, a[href]')].filter((el) => !el.disabled && el.offsetParent);
      if (!items.length) return;
      const [first, last] = [items[0], items.at(-1)];
      if (e.shiftKey && [first, ref.current].includes(document.activeElement)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      if (!stack.length) document.body.classList.remove('no-scroll');
      before?.focus?.();
    };
  }, []);
  const Box = onSubmit ? 'form' : 'div';
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !typed.current && onClose()}>
      <Box
        className={cx('modal', size && `modal-${size}`, className)} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}
        onInput={onSubmit && ((e) => { if (e.target.type !== 'search') typed.current = true; })}
        noValidate={onSubmit ? true : undefined}
        onSubmit={onSubmit && ((e) => { e.preventDefault(); e.stopPropagation(); onSubmit(); })}
      >
        <header className="modal-head">
          <div><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
          <Button variant="ghost" icon={X} aria-label="Close" onClick={onClose} />
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </Box>
    </div>,
    document.body
  );
}

const FeedbackCtx = createContext(null);
export const useFeedback = () => useContext(FeedbackCtx);
export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [ask, setAsk] = useState(null);
  const toast = useCallback((text, tone = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-1).filter((x) => x.tone === 'bad'), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'bad' ? 6000 : 3500);
  }, []);
  // const yes = await confirm({ title, text, action })
  const confirm = useCallback((options) => new Promise((resolve) => setAsk({ ...options, resolve })), []);
  const answer = (value) => { ask.resolve(value); setAsk(null); };
  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      {ask && (
        <Modal
          title={ask.title} size="sm" onClose={() => answer(false)}
          footer={<><Button onClick={() => answer(false)}>{ask.keep || 'Go back'}</Button><Button variant={ask.safe ? 'primary' : 'danger'} onClick={() => answer(true)}>{ask.action}</Button></>}
        >
          <p className="ask-text">{ask.text}</p>
        </Modal>
      )}
      {createPortal(
        <div className="toasts" role="status" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.tone}`}>{t.tone === 'bad' ? <AlertTriangle size={17} /> : <Check size={17} />}{t.text}</div>
          ))}
        </div>,
        document.body
      )}
    </FeedbackCtx.Provider>
  );
}
