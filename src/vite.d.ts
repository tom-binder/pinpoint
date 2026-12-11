import type { Plugin } from 'vite';
export interface PinpointOptions {
  /** JSON store, relative to the Vite root. Default: reviews/pinpoint.json */
  store?: string;
  /** Language of the Markdown log and the overlay: 'de' | 'en' */
  lang?: 'de' | 'en';
}
export default function pinpoint(options?: PinpointOptions): Plugin;
export function injectTag(opts?: { lang?: string }): string;
