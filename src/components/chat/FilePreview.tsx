import { useEffect, useRef, useState } from 'react';
import { Alert, Spin, Tabs } from 'antd';

// Everything is rendered on this device; no document leaves for a third-party viewer.
const MAX_ROWS = 300;
const MAX_COLUMNS = 40;
const MAX_PAGES = 50;
interface Sheet { name: string; rows: string[][] }

export default function FilePreview({ kind, load }: { kind: string; load: () => Promise<Blob> }) {
  const [url, setUrl] = useState<string>();
  const [sheets, setSheets] = useState<Sheet[]>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const word = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(0);
  const loader = useRef(load);

  useEffect(() => {
    let active = true;
    let made: string | undefined;
    const show = async () => {
      const blob = await loader.current();
      if (!active) return;
      if (kind === 'webp') {
        made = URL.createObjectURL(new Blob([blob], { type: 'image/webp' }));
        setUrl(made);
      } else if (kind === 'pdf') {
        // Drawn onto canvases: a blob: iframe is blocked by the server's CSP, and
        // phone browsers do not show PDFs inside a frame at all.
        const [pdfjs, { default: workerSrc }] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url'),
        ]);
        pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
        const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
        try {
          const document_ = await task.promise;
          for (let n = 1; n <= Math.min(document_.numPages, MAX_PAGES); n += 1) {
            const page = await document_.getPage(n);
            const target = pages.current;
            if (!active || !target) return;
            const viewport = page.getViewport({ scale: 1.5 * Math.min(window.devicePixelRatio || 1, 2) });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            canvas.setAttribute('role', 'img');
            canvas.setAttribute('aria-label', `Trang ${n}`);
            await page.render({ canvas, viewport }).promise;
            target.append(canvas);
            setState('ready');
          }
          if (active) setHidden(Math.max(0, document_.numPages - MAX_PAGES));
        } finally {
          void task.destroy();
        }
      } else if (kind === 'docx') {
        const { renderAsync } = await import('docx-preview');
        const target = word.current;
        if (!target) return;
        // altChunk would embed arbitrary HTML from the document.
        await renderAsync(blob, target, undefined, { renderAltChunks: false });
        // Links come from the document: keep web and mail addresses only.
        target.querySelectorAll('a[href]').forEach((link) => {
          const href = link.getAttribute('href') ?? '';
          if (/^(https?:|mailto:)/i.test(href)) {
            link.setAttribute('target', '_blank');
            link.setAttribute('rel', 'noopener noreferrer');
          } else if (!href.startsWith('#')) link.removeAttribute('href');
        });
      } else {
        const { default: ExcelJS } = await import('exceljs');
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(await blob.arrayBuffer());
        setSheets(
          book.worksheets.map((sheet) => {
            const columns = Math.min(sheet.columnCount, MAX_COLUMNS);
            const rows = Array.from({ length: Math.min(sheet.rowCount, MAX_ROWS) }, (_, r) =>
              Array.from({ length: columns }, (_, c) => sheet.getRow(r + 1).getCell(c + 1).text),
            );
            return { name: sheet.name, rows };
          }),
        );
      }
      if (active) setState('ready');
    };
    show().catch(() => active && setState('failed'));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [kind]);

  return (
    <div className="chat-preview">
      {state === 'loading' && <Spin />}
      {state === 'failed' && <Alert type="warning" showIcon message="Không xem trước được. Hãy tải tệp về." />}
      {kind === 'pdf' && <div ref={pages} className="chat-preview__pdf" />}
      {hidden > 0 && <Alert type="info" message={`Còn ${hidden} trang. Hãy tải tệp về để xem hết.`} />}
      {url && kind === 'webp' && <img className="chat-lightbox" src={url} alt="Xem trước" />}
      {kind === 'docx' && <div ref={word} />}
      {sheets && (
        <Tabs
          items={sheets.map((sheet, index) => ({
            key: String(index),
            label: sheet.name,
            children: (
              <div className="chat-preview__sheet">
                <table>
                  <tbody>
                    {sheet.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, c) => <td key={c}>{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ),
          }))}
        />
      )}
    </div>
  );
}
