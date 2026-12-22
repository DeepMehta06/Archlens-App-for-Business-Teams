import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import { ErrorBox, Spinner } from '@/components/common';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/hooks';

/** Forge caps a UI request at 500 KB, which is about 350 KB of file once encoded. Text files are read in the browser. */
const MAX_BYTES = 350_000;
const TEXT = ['txt', 'md', 'csv', 'log'];
const FORMATS: Record<string, string> = {
  wav: 'wav', mp3: 'mp3', ogg: 'ogg', opus: 'ogg', m4a: 'm4a', aac: 'aac', flac: 'flac',
  pdf: 'pdf', png: 'png', jpg: 'jpg', jpeg: 'jpg', webp: 'webp',
};
const ACCEPT = [...TEXT, ...Object.keys(FORMATS)].map((e) => `.${e}`).join(',');

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('The file could not be read.'));
    reader.readAsDataURL(file);
  });

export function FileUpload({ onText, maxChars }: { onText: (text: string) => void; maxChars: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function upload(file: File) {
    setError('');
    setDone('');
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const format = FORMATS[extension];
    if (!format && !TEXT.includes(extension)) return setError('This file type is not supported. Use text, audio, PDF or an image.');
    if (format && file.size > MAX_BYTES) return setError(`This file is ${Math.ceil(file.size / 1000)} KB. Audio, PDF and images can be up to ${MAX_BYTES / 1000} KB.`);
    setBusy(true);
    try {
      const text = format
        ? (await api<{ text: string }>('transcribeFile', { dataBase64: await toBase64(file), format })).text
        : (await file.text()).trim();
      if (!text) return setError('The file is empty.');
      if (text.length > maxChars) return setError(`This file has ${text.length.toLocaleString()} characters. The limit here is ${maxChars.toLocaleString()}.`);
      onText(text);
      setDone(format ? `Read ${file.name}. Check the text against the original before you continue.` : `Added ${file.name}.`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void upload(file);
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          <Upload /> Upload file
        </Button>
        {busy && <Spinner label="Reading the file…" />}
        <span className="text-xs text-muted-foreground">
          {done || 'Text or WhatsApp export, audio, PDF or screenshot. All but text go to Google Gemini and are limited to 350 KB.'}
        </span>
      </div>
      {error && <ErrorBox error={error} />}
    </div>
  );
}
