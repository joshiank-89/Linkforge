import { useEffect, useRef, useState } from 'react';

const HISTORY_KEY = 'linkforge.recent-links';
const HISTORY_LIMIT = 12;

function parseWebUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\/[^/?#\\]/i.test(value)) return null;

  try {
    const url = new URL(value);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

function isLink(link) {
  return (
    link &&
    typeof link.code === 'string' &&
    Boolean(parseWebUrl(link.url) && parseWebUrl(link.shortUrl))
  );
}

function readHistory() {
  try {
    const links = JSON.parse(localStorage.getItem(HISTORY_KEY));
    return Array.isArray(links) ? links.filter(isLink).slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

function CopyButton({ value }) {
  const [status, setStatus] = useState('idle');
  const timeout = useRef();

  useEffect(() => () => clearTimeout(timeout.current), []);

  async function copyLink() {
    clearTimeout(timeout.current);

    try {
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }

    timeout.current = setTimeout(() => setStatus('idle'), 3500);
  }

  return (
    <>
      <button className="copy-button" type="button" onClick={copyLink} title={`Copy ${value}`}>
        <span className={status === 'copied' ? 'icon-check' : 'icon-copy'} aria-hidden="true" />
        {status === 'copied' ? 'Copied' : 'Copy'}
      </button>
      <span className="sr-only" role="status">
        {status === 'copied' && 'Short link copied to the clipboard.'}
        {status === 'failed' && 'Could not copy the link. Use your browser’s copy link address command.'}
      </span>
      {status === 'failed' && <span className="copy-error" aria-hidden="true">Couldn’t copy</span>}
    </>
  );
}

function ShortLink({ href }) {
  return (
    <a className="short-link" href={href} target="_blank" rel="noreferrer" title={href}>
      <span>{href.replace(/^https?:\/\//i, '')}</span>
      <span className="outward-arrow" aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function LinkActions({ link, onDelete }) {
  return (
    <div className="link-actions">
      <CopyButton value={link.shortUrl} />
      <button
        className="delete-button"
        type="button"
        aria-label={`Delete ${link.shortUrl}`}
        onClick={() => onDelete(link)}
      >
        Delete
      </button>
    </div>
  );
}

function LinkIllustration() {
  return (
    <div className="illustration" aria-hidden="true">
      <div className="illustration-orbit illustration-orbit-outer" />
      <div className="illustration-orbit illustration-orbit-inner" />
      <div className="illustration-cross illustration-cross-top" />
      <div className="illustration-cross illustration-cross-bottom" />
      <div className="illustration-chain">
        <div className="illustration-link illustration-link-left" />
        <div className="illustration-link illustration-link-right" />
      </div>
      <div className="illustration-spark illustration-spark-top" />
      <div className="illustration-spark illustration-spark-bottom" />
    </div>
  );
}

export default function App() {
  const [url, setUrl] = useState('');
  const [alias, setAlias] = useState('');
  const [showAlias, setShowAlias] = useState(false);
  const [links, setLinks] = useState(readHistory);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deletePending, setDeletePending] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState('');
  const destinationInput = useRef();
  const aliasInput = useRef();
  const deleteDialog = useRef();
  const tokenInput = useRef();
  const historyTitle = useRef();

  useEffect(() => {
    if (showAlias) aliasInput.current?.focus();
  }, [showAlias]);

  useEffect(() => {
    if (deleteTarget) {
      deleteDialog.current.showModal();
      tokenInput.current.focus();
    }
  }, [deleteTarget]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(links));
    } catch {
      // History remains available in this tab if storage is unavailable.
    }
  }, [links]);

  async function shortenLink(event) {
    event.preventDefault();

    const destination = url.trim();
    const customAlias = showAlias ? alias.trim() : '';
    setError('');

    if (!parseWebUrl(destination)) {
      setError('Enter a full URL starting with http:// or https:// and without login credentials.');
      destinationInput.current?.focus();
      return;
    }

    if (customAlias && !/^[A-Za-z0-9_-]{3,32}$/.test(customAlias)) {
      setError('Use 3 to 32 letters, numbers, hyphens, or underscores for your alias.');
      aliasInput.current?.focus();
      return;
    }

    setResult(null);
    setPending(true);

    try {
      const body = customAlias ? { url: destination, alias: customAlias } : { url: destination };
      const response = await fetch('/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);

      if (!response.ok || !isLink(data)) {
        setError(typeof data?.error === 'string' ? data.error : 'Couldn’t create a short link. Try again.');
        return;
      }

      setResult(data);
      setLinks((previous) => [
        data,
        ...previous.filter((link) => link.shortUrl !== data.shortUrl),
      ].slice(0, HISTORY_LIMIT));
      setUrl('');
      setAlias('');
      setShowAlias(false);
    } catch {
      setError('Couldn’t reach Linkforge. Try again.');
    } finally {
      setPending(false);
    }
  }

  function openDeleteDialog(link) {
    setDeleteError('');
    setDeleteStatus('');
    setDeleteTarget(link);
  }

  async function deleteLink(event) {
    event.preventDefault();
    if (deletePending || !deleteTarget) return;

    const token = tokenInput.current.value.trim();
    if (!/^[\x21-\x7e\xa0-\xff]+$/.test(token) || /\s/.test(token)) {
      setDeleteError('Enter a valid deletion token without spaces.');
      tokenInput.current.focus();
      return;
    }

    setDeleteError('');
    setDeletePending(true);

    try {
      const { code, shortUrl } = deleteTarget;
      const response = await fetch(`/api/links/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = response.status === 204 ? null : await response.json().catch(() => null);
      const alreadyDeleted = response.status === 404 && data?.error === 'Short link not found.';

      if (response.status !== 204 && !alreadyDeleted) {
        const message = typeof data?.error === 'string' ? data.error : 'Couldn’t delete the short link. Try again.';
        setDeleteError(response.status === 404
          ? 'Link deletion is unavailable on this server.'
          : message);
        return;
      }

      setLinks((previous) => previous.filter((link) => link !== deleteTarget));
      setResult((previous) => previous === deleteTarget ? null : previous);
      setDeleteStatus(alreadyDeleted ? `${shortUrl} was already deleted.` : `${shortUrl} was deleted.`);
      deleteDialog.current.close();
      historyTitle.current.focus();
    } catch {
      setDeleteError('Couldn’t reach Linkforge. Try again.');
    } finally {
      setDeletePending(false);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="page-width header-inner">
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden="true"><span className="icon-chain" /></span>
            Linkforge
          </a>
          <a className="history-nav" href="#recent-links">
            Recent links <span aria-hidden="true">↓</span>
          </a>
        </div>
      </header>

      <main className="page-width">
        <section className="hero" aria-labelledby="page-title">
          <div className="hero-copy">
            <h1 id="page-title">Long links.<br /><em>Short story.</em></h1>
            <p>Turn a long URL into a short link that’s ready to share.</p>
          </div>
          <LinkIllustration />
        </section>

        <section className="shortener" aria-label="Shorten a link">
          <form onSubmit={shortenLink} noValidate aria-busy={pending}>
            <label className="field-label" htmlFor="destination">Destination URL</label>
            <div className="form-row">
              <div className="input-wrap">
                <span className="icon-chain" aria-hidden="true" />
                <input
                  id="destination"
                  ref={destinationInput}
                  type="url"
                  inputMode="url"
                  placeholder="https://example.com/your-long-link"
                  value={url}
                  onChange={(event) => {
                    setUrl(event.target.value);
                    setError('');
                  }}
                  autoComplete="off"
                  required
                  disabled={pending}
                />
              </div>
              <button className="shorten-button" type="submit" disabled={pending}>
                {pending ? 'Shortening…' : 'Shorten link'} <span aria-hidden="true">→</span>
              </button>
            </div>

            <button
              className="alias-toggle"
              type="button"
              aria-expanded={showAlias}
              aria-controls="custom-alias-field"
              disabled={pending}
              onClick={() => {
                setShowAlias(!showAlias);
                setError('');
              }}
            >
              <span className="alias-symbol" aria-hidden="true">{showAlias ? '−' : '+'}</span>
              Custom alias <span className="optional">(optional)</span>
            </button>
            <div className="alias-field" id="custom-alias-field" hidden={!showAlias}>
              <label className="field-label" htmlFor="custom-alias">Alias</label>
              <input
                id="custom-alias"
                ref={aliasInput}
                type="text"
                placeholder="my-link"
                aria-describedby="alias-help"
                value={alias}
                onChange={(event) => {
                  setAlias(event.target.value);
                  setError('');
                }}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={pending}
              />
              <p className="alias-help" id="alias-help">3–32 letters, numbers, hyphens, or underscores.</p>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
          </form>

          <div className="sr-only" role="status">{result && `Short link created: ${result.shortUrl}`}</div>
          {result && (
            <div className="result" key={result.shortUrl}>
              <span className="result-mark" aria-hidden="true"><span className="icon-check" /></span>
              <div className="result-content">
                <span className="result-label">Your short link</span>
                <ShortLink href={result.shortUrl} />
              </div>
              <LinkActions link={result} onDelete={openDeleteDialog} />
            </div>
          )}
        </section>

        <section className="history" id="recent-links" aria-labelledby="history-title">
          <div className="history-heading">
            <h2 id="history-title" ref={historyTitle} tabIndex={-1}>Recent links</h2>
            <p>Saved in this browser</p>
          </div>
          <div className="sr-only" role="status">{deleteStatus}</div>
          {links.length > 0 ? (
            <ul className="history-list">
              {links.map((link) => (
                <li className="history-item" key={link.shortUrl}>
                  <span className="history-mark" aria-hidden="true"><span className="icon-chain" /></span>
                  <div className="history-item-content">
                    <ShortLink href={link.shortUrl} />
                    <span className="destination" title={link.url}>{link.url}</span>
                  </div>
                  <LinkActions link={link} onDelete={openDeleteDialog} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-history">
              <span className="history-mark" aria-hidden="true"><span className="icon-chain" /></span>
              <p>No links yet</p>
            </div>
          )}
        </section>

        <dialog
          className="delete-dialog"
          ref={deleteDialog}
          aria-labelledby="delete-title"
          aria-describedby="delete-description"
          onCancel={(event) => {
            if (deletePending) event.preventDefault();
          }}
          onClose={() => {
            tokenInput.current.value = '';
            setDeleteTarget(null);
          }}
        >
          <form onSubmit={deleteLink} aria-busy={deletePending}>
            <h2 id="delete-title">Delete short link?</h2>
            <p className="delete-dialog-description" id="delete-description">
              <strong>{deleteTarget?.shortUrl}</strong> will stop redirecting. This can’t be undone.
            </p>
            <label className="field-label" htmlFor="delete-token">Deletion token</label>
            <input id="delete-token" ref={tokenInput} type="password" autoComplete="off" required readOnly={deletePending} />
            {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
            <div className="delete-dialog-actions">
              <button className="copy-button" type="button" disabled={deletePending} onClick={() => deleteDialog.current.close()}>
                Cancel
              </button>
              <button className="delete-button" type="submit" disabled={deletePending}>
                {deletePending ? 'Deleting…' : 'Delete link'}
              </button>
            </div>
          </form>
        </dialog>
      </main>
    </>
  );
}
