import { useEffect, useRef, useState } from 'react';
import { Alert, Spin, Tabs } from 'antd';

// Everything is rendered on this device; no document leaves for a third-party viewer.
const MAX_ROWS = 300;
const MAX_COLUMNS = 40;
interface Sheet { name: string; rows: string[][] }

export default function FilePreview({ kind, load }: { kind: string; load: () => Promise<Blob> }) {
  const [url, setUrl] = useState<string>();
  const [sheets, setSheets] = useState<Sheet[]>();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const word = useRef<HTMLDivElement>(null);
  const loader = useRef(load);

  useEffect(() => {
    let active = true;
    let made: string | undefined;
    const show = async () => {
      const blob = await loader.current();
      if (!active) return;
      if (kind === 'pdf' || kind === 'webp') {
        made = URL.createObjectURL(new Blob([blob], { type: kind === 'pdf' ? 'application/pdf' : 'image/webp' }));
        setUrl(made);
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
      {url && kind === 'pdf' && <iframe className="chat-preview__pdf" src={url} title="Xem trước PDF" />}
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
