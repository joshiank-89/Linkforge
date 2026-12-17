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

function RecentLink({ link, onDelete }) {
  const [showToken, setShowToken] = useState(false);
  const [operatorToken, setOperatorToken] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const deleteButton = useRef();
  const tokenInput = useRef();

  useEffect(() => {
    if (showToken) tokenInput.current?.focus();
  }, [showToken]);

  async function deleteLink(token) {
    setPending(true);
    setError('');

    try {
      const response = await fetch(`/api/links/${encodeURIComponent(link.code)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 204) {
        onDelete(link);
        return;
      }

      const data = await response.json().catch(() => null);
      if (response.status === 404 && data?.error === 'Short link not found.') {
        onDelete(link, `Removed ${link.code} from Recent links. The short link was already gone.`);
        return;
      }
      setError(typeof data?.error === 'string' ? data.error : 'Couldn’t delete the short link. Try again.');
    } catch {
      setError('Couldn’t reach Linkforge. Try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="history-item" aria-busy={pending}>
      <div className="history-item-row">
        <span className="history-mark" aria-hidden="true"><span className="icon-chain" /></span>
        <div className="history-item-content">
          <ShortLink href={link.shortUrl} />
          <span className="destination" title={link.url}>{link.url}</span>
        </div>
        <div className="history-actions">
          <CopyButton value={link.shortUrl} />
          <button
            className="delete-button"
            type="button"
            ref={deleteButton}
            aria-label={`Delete ${link.code}`}
            aria-expanded={link.deletionToken ? undefined : showToken}
            disabled={pending}
            onClick={() => {
              if (link.deletionToken) {
                deleteLink(link.deletionToken);
              } else {
                setShowToken(true);
                tokenInput.current?.focus();
              }
            }}
          >
            Delete
          </button>
        </div>
      </div>
      {showToken && (
        <form className="delete-token-form" onSubmit={(event) => {
          event.preventDefault();
          if (operatorToken.trim()) deleteLink(operatorToken.trim());
        }}>
          <label>
            Operator token for this older link
            <input ref={tokenInput} type="password" autoComplete="off" required disabled={pending}
              value={operatorToken} onChange={(event) => setOperatorToken(event.target.value)} />
          </label>
          <button className="delete-button" type="submit" disabled={pending || !operatorToken.trim()}>Delete link</button>
          <button className="copy-button" type="button" disabled={pending} onClick={() => {
            setShowToken(false);
            setOperatorToken('');
            setError('');
            deleteButton.current?.focus();
          }}>Cancel</button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </li>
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
  const [deletionStatus, setDeletionStatus] = useState('');
  const destinationInput = useRef();
  const aliasInput = useRef();
  const historyTitle = useRef();

  useEffect(() => {
    if (showAlias) aliasInput.current?.focus();
  }, [showAlias]);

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

      const link = { ...data, deletionToken: response.headers.get('Link-Deletion-Token') };
      setResult(link);
      setLinks((previous) => [
        link,
        ...previous.filter((entry) => entry.shortUrl !== link.shortUrl),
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

  function removeDeletedLink(link, status = `Short link ${link.code} deleted.`) {
    setLinks((previous) => previous.filter((entry) => entry !== link));
    setResult((current) => current === link ? null : current);
    setDeletionStatus(status);
    historyTitle.current?.focus({ preventScroll: true });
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
              <CopyButton value={result.shortUrl} />
            </div>
          )}
        </section>

        <section className="history" id="recent-links" aria-labelledby="history-title">
          <div className="history-heading">
            <h2 id="history-title" ref={historyTitle} tabIndex={-1}>Recent links</h2>
            <p>Saved in this browser</p>
          </div>
          <p className="sr-only" role="status">{deletionStatus}</p>
          {links.length > 0 ? (
            <ul className="history-list">
              {links.map((link) => (
                <RecentLink key={link.shortUrl} link={link} onDelete={removeDeletedLink} />
              ))}
            </ul>
          ) : (
            <div className="empty-history">
              <span className="history-mark" aria-hidden="true"><span className="icon-chain" /></span>
              <p>No links yet</p>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
