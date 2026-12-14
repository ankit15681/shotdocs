// The floating card that lists PDF exports while they run and when they finish.
// Jobs arrive over server events, so exports started from any tab show up here.
import { useEffect, useId, useState } from 'react';
import type { ExportJob } from '@shotdocs/shared';
import { api } from '../lib/api.ts';
import { formatBytes } from '../lib/format.ts';
import { onServerEvent } from '../lib/server-events.ts';
import { Button, ButtonLink, IconButton, ProgressBar } from '../ui/index.ts';

const isRunning = (j: ExportJob) => j.status === 'queued' || j.status === 'rendering';

export function ExportsPanel() {
  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState(true);
  const headingId = useId();
  const listId = useId();

  useEffect(() => {
    api.exports().then((list) => setJobs(list.filter(isRunning)));
    return onServerEvent((event, job: ExportJob) => {
      if (event !== 'export') return;
      setOpen(true);
      setJobs((prev) => (prev.some((j) => j.id === job.id) ? prev.map((j) => (j.id === job.id ? job : j)) : [job, ...prev]));
    });
  }, []);

  const visible = jobs.filter((j) => !hidden.has(j.id));
  if (!visible.length) return null;
  const running = visible.filter(isRunning).length;
  const failed = visible.filter((j) => j.status === 'failed');

  return (
    <section className="exports" aria-labelledby={headingId}>
      <div className="exports-head">
        <h2 id={headingId}>Exports</h2>
        <span className="sub" aria-live="polite">
          {running ? `${running} in progress · you can keep editing` : 'All done'}
        </span>
        <IconButton bare icon={open ? 'chevron-down' : 'chevron-up'} label={open ? 'Collapse exports' : 'Expand exports'} aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} />
        {!running && <IconButton bare icon="close" label="Clear finished exports" onClick={() => setHidden(new Set([...hidden, ...visible.map((j) => j.id)]))} />}
      </div>
      {open && (
        <div className="exports-list" id={listId}>
          <ul className="plain-list job-list">
            {visible.map((j) => (
              <JobItem key={j.id} job={j} />
            ))}
          </ul>
          {failed.length > 1 && (
            <Button size="small" onClick={() => failed.forEach((j) => api.retryExport(j.id))}>
              Retry failed ({failed.length})
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

function JobItem({ job: j }: { job: ExportJob }) {
  const name = `${j.title}.pdf`;
  return (
    <li className="job">
      <div className="job-row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="job-name" title={name}>
            {name}
          </div>
          <JobStatus job={j} />
        </div>
        {j.status === 'ready' && (
          <>
            <ButtonLink size="small" variant="ghost" href={`/api/exports/${j.id}/download?inline=1`} target="_blank" rel="noreferrer" aria-label={`Open ${name} in a new tab`}>
              Open
            </ButtonLink>
            <ButtonLink size="small" variant="primary" href={`/api/exports/${j.id}/download`} download aria-label={`Download ${name}`}>
              Download
            </ButtonLink>
          </>
        )}
        {j.status === 'failed' && (
          <Button size="small" onClick={() => api.retryExport(j.id)} aria-label={`Retry ${name}`}>
            Retry
          </Button>
        )}
      </div>
      {isRunning(j) && <ProgressBar label={`Exporting ${name}`} value={j.status === 'rendering' ? j.progress : undefined} />}
    </li>
  );
}

function JobStatus({ job: j }: { job: ExportJob }) {
  if (j.status === 'failed') return <div className="job-meta bad">Failed · {j.error}</div>;
  if (j.status !== 'ready') return <div className="job-meta">{j.status === 'queued' ? 'Queued' : 'Rendering…'}</div>;
  const details = [j.pages && `${j.pages} pages`, j.bytes && formatBytes(j.bytes), j.cached && 'unchanged since last export'].filter(Boolean);
  return <div className="job-meta ok">{['Ready', ...details].join(' · ')}</div>;
}
