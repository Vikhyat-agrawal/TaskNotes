import { useEffect, useId, useRef, useState } from 'react';
import { Inbox, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { message } from '../../services/api';
export function Empty({ text = 'Nothing here yet.' }) {
  return <div className="empty"><Inbox size={26} /><p>{text}</p></div>;
}
export function Result({ resource, children, empty = 'Nothing here yet.' }) {
  if (resource.error) return <div className="notice" role="alert">{resource.error} <button onClick={resource.reload}>Retry</button></div>;
  if (!resource.data && resource.loading) return <div className="skeletons" aria-label="Loading" aria-busy="true"><i/><i/><i/></div>;
  if (!resource.data || (Array.isArray(resource.data) && !resource.data.length)) return <Empty text={empty}/>;
  return children(resource.data);
}
export function Button({ children, variant = 'primary', type = 'button', ...props }) {
  return <button className={'button ' + variant} type={type} {...props}>{children}</button>;
}
export function Field({ label, error, children }) {
  return <label className="field"><span>{label}</span>{children}{error && <small role="alert">{error}</small>}</label>;
}
export function Modal({ title, onClose, children, className }) {
  const titleId = useId();
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} className={className} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}><header><h2 id={titleId} title={title}>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={20}/></button></header>{children}</dialog>;
}
export function ConfirmDialog({ title, description, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  return <Modal title={title} onClose={() => { if (!busy) onClose(); }}><p>{description}</p><div className="actions"><Button disabled={busy} variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy} variant="danger" onClick={async () => {
    setBusy(true);
    try { await onConfirm(); onClose(); } catch (error) { toast.error(message(error)); } finally { setBusy(false); }
  }}>{busy ? 'Deleting…' : 'Delete'}</Button></div></Modal>;
}
export function Heading({ title, description, children }) {
  return <header className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</header>;
}
export function Pagination({ result, setPage }) {
  if (result.total <= result.limit) return null;
  const pages = Math.ceil(result.total / result.limit);
  return <nav className="pagination" aria-label="Pagination"><Button variant="secondary" disabled={result.page <= 1} onClick={() => setPage(result.page - 1)}>Previous</Button><span>Page {result.page} of {pages}</span><Button variant="secondary" disabled={result.page >= pages} onClick={() => setPage(result.page + 1)}>Next</Button></nav>;
}
