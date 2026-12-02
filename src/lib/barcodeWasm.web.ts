import { setZXingModuleOverrides } from 'barcode-detector';
import { assetUrl } from './assetUrl';

/** Serve the barcode reader's WebAssembly from the app itself (works offline, no third-party CDN). */
export function setupBarcodeWasm() {
  const url = assetUrl('wasm/zxing_reader.wasm');
  if (!url) return;
  setZXingModuleOverrides({ locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? url : prefix + path) });
}
