/** Browser side of PDF export. Loaded only when someone downloads, because the embedded fonts are large. */
import PDFDocument from 'pdfkit';
import regular from '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf?inline';
import semibold from '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf?inline';
import bold from '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf?inline';
import devanagari from '@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf?inline';
import devanagariBold from '@expo-google-fonts/noto-sans-devanagari/600SemiBold/NotoSansDevanagari_600SemiBold.ttf?inline';
import emoji from '@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf?inline';
import logo from '@/assets/archlens-logo.png?inline';
import { fileName, type Doc } from '../../../../src/domain/document';
import { renderPdf, type PdfAssets } from './pdf/render';

const bytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));

export async function buildPdf(doc: Doc): Promise<{ blob: Blob; name: string; replaced: boolean }> {
  const assets: PdfAssets = {
    regular: bytes(regular), semibold: bytes(semibold), bold: bytes(bold),
    devanagari: bytes(devanagari), devanagariBold: bytes(devanagariBold), emoji: bytes(emoji), logo,
  };
  const { parts, replaced } = await renderPdf(PDFDocument, assets, doc);
  return { blob: new Blob(parts as BlobPart[], { type: 'application/pdf' }), name: fileName(doc), replaced };
}
