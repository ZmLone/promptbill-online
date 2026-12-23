import type { createPreviewData } from './data';

export type PrototypeId = 'a' | 'b' | 'c' | 'foundation';
export type PreviewSnapshot = ReturnType<typeof createPreviewData> & {
  metadata: {
    baselineMain: string;
    checkoutCommit: string;
    catalogSha256: string;
    dataSha256: string;
  };
};

export interface PreviewContext {
  prototype: PrototypeId;
  snapshot: PreviewSnapshot;
  /** Links to the separately running existing platform, never a prototype route. */
  platformUrl(path: string): string;
}

/** Each prototype owns its DOM, styles, theme, navigation and motion. */
export type MountPrototype = (root: HTMLElement, context: PreviewContext) => void | Promise<void>;
