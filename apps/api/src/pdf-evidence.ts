import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { z } from 'zod';

const extractedText = z.object({
  pages: z.array(z.object({ page: z.number().int().positive(), text: z.string().min(1) })).min(1).max(20),
  totalPages: z.number().int().min(1).max(20),
  truncated: z.boolean(),
});

export class EvidenceProcessingError extends Error {}

export function extractPdfText(bytes: Uint8Array): Promise<z.infer<typeof extractedText>> {
  return new Promise((resolveResult, reject) => {
    const script = resolve(__dirname, '../../../scripts/extract-pdf.py');
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
      /^(path|systemroot|windir|temp|tmp|lang|appdata|localappdata|userprofile)$/i.test(name),
    ));
    const child = execFile(process.env.PDF_PYTHON || 'python', ['-P', script], {
      env, timeout: 15_000, maxBuffer: 512 * 1024, windowsHide: true,
    }, (error, stdout) => {
      if (error) {
        reject(new EvidenceProcessingError(error.killed ? 'PDF extraction timed out.' : 'PDF extraction is unavailable. Check the Python and pypdf setup.'));
        return;
      }
      try {
        const result: unknown = JSON.parse(stdout);
        const reported = z.object({ error: z.string() }).safeParse(result);
        if (reported.success) throw new EvidenceProcessingError(reported.data.error);
        resolveResult(extractedText.parse(result));
      } catch (error) {
        reject(error instanceof EvidenceProcessingError ? error : new EvidenceProcessingError('PDF extraction returned invalid data.'));
      }
    });
    child.stdin?.on('error', () => {});
    child.stdin?.end(bytes);
  });
}
