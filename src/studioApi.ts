export type StoredMedia = { mediaId: string; mimeType: string; name: string };
export type ImageData = { base64: string; mimeType: string };
export type ImageModel = 'gemini-nano-banana-3' | 'gemini-3-pro-image' | 'gemini-nano-banana-2.1' | 'gemini-3.1-flash-image' | 'gemini-3.1-flash-lite-image';
export type Resolution = '1K' | '2K' | '4K';
export type AiProvider = 'local' | 'gemini';
export type LocalQuality = 'fast' | 'quality' | 'advanced';
export type LocalInstallProgress = { phase: string; file?: string; downloaded: number; total: number };

export const IMAGE_MODELS: ReadonlyArray<{ id: ImageModel; label: string }> = [
  { id: 'gemini-nano-banana-3', label: 'Nano Banana 3' },
  { id: 'gemini-3-pro-image', label: 'Nano Banana Pro' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1' },
  { id: 'gemini-3.1-flash-image', label: 'Nano Banana 2' },
  { id: 'gemini-3.1-flash-lite-image', label: 'Nano Banana 2 Lite' },
];

export type AiSettings = {
  model: ImageModel;
  resolution: Resolution;
  provider: AiProvider;
  localQuality: LocalQuality;
  hasKey: boolean;
  encrypted: boolean;
  keyError?: string | null;
  localReady: boolean;
  localVisionReady: boolean;
  localAdvancedReady: boolean;
  localAdvancedDownloaded: number;
  localAdvancedTotal: number;
  localDownloaded: number;
  localTotal: number;
};

type SettingsUpdate = { model: ImageModel; resolution: Resolution; provider?: AiProvider; localQuality?: LocalQuality; key?: string; removeKey?: boolean };
type MediaInput = { mediaId: string };
type DownloadInput = ImageData & { filename: string; folderToken?: string };
type ImageGeneration = { prompt: string; referenceImageMediaIds: string[]; aspectRatio: string; purpose?: 'texture' | 'object' | 'lighting' | 'zone' | 'render' | 'enhance' | 'cleanup'; selection?: { x: number; y: number; w: number; h: number } | null };

interface DesktopApi {
  storageGet(key: string): unknown;
  storageSet(key: string, value: unknown): void;
  selectMedia(options: { maxCount: number; filter: 'image' }): Promise<StoredMedia[]>;
  uploadMedia(options: ImageData & { name: string }): Promise<StoredMedia>;
  mediaUrl(options: MediaInput): Promise<{ url: string }>;
  mediaData(options: MediaInput): Promise<ImageData>;
  download(options: DownloadInput): Promise<{ saved: boolean }>;
  exportFolder(): Promise<string | null>;
  finishExport(token: string): Promise<boolean>;
  getSettings(): Promise<AiSettings>;
  saveSettings(options: SettingsUpdate): Promise<AiSettings>;
  checkSettings(options: { key?: string; model: ImageModel }): Promise<{ keyAccepted: boolean; modelListed: boolean; modelName: string }>;
  openKeyPage(): Promise<void>;
  openRateLimitPage(): Promise<void>;
  openBillingPage(): Promise<void>;
  openFlux3License(): Promise<void>;
  installLocal(advanced?: boolean): Promise<AiSettings>;
  cancelLocalInstall(): Promise<void>;
  onLocalInstallProgress(callback: (progress: LocalInstallProgress) => void): () => void;
  onLocalGenerationProgress(callback: (stage: string) => void): () => void;
  generateImage(options: ImageGeneration): Promise<StoredMedia>;
  generateText(prompt: string, options: { images: ImageData[] }): Promise<{ text: string }>;
  generateLayers(options: MediaInput & { prompt: string }): Promise<{ collectionId: string; layers: (StoredMedia & { label?: string })[] }>;
}

declare global {
  interface Window {
    studioDesktop: DesktopApi;
  }
}

const desktop = window.studioDesktop;

export const Studio = {
  storage: {
    getItem: (key: string) => desktop.storageGet(key),
    setItem: (key: string, value: unknown) => desktop.storageSet(key, value),
  },
  media: {
    selectMultiple: (options: { maxCount: number; filter: 'image' }) => desktop.selectMedia(options),
    getUrl: (options: MediaInput) => desktop.mediaUrl(options),
    getBase64: (options: MediaInput) => desktop.mediaData(options),
  },
  upload: (options: ImageData & { name: string }) => desktop.uploadMedia(options),
  download: (options: DownloadInput) => desktop.download(options),
  exportFolder: () => desktop.exportFolder(),
  finishExport: (token: string) => desktop.finishExport(token),
  settings: {
    get: () => desktop.getSettings(),
    save: (options: SettingsUpdate) => desktop.saveSettings(options),
    check: (options: { key?: string; model: ImageModel }) => desktop.checkSettings(options),
    openKeyPage: () => desktop.openKeyPage(),
    openRateLimitPage: () => desktop.openRateLimitPage(),
    openBillingPage: () => desktop.openBillingPage(),
    openFlux3License: () => desktop.openFlux3License(),
    installLocal: (advanced = false) => desktop.installLocal(advanced),
    cancelLocalInstall: () => desktop.cancelLocalInstall(),
    onLocalInstallProgress: (callback: (progress: LocalInstallProgress) => void) => desktop.onLocalInstallProgress(callback),
  },
  generate: {
    image: (options: ImageGeneration) => desktop.generateImage(options),
    text: (prompt: string, options: { images: ImageData[] }) => desktop.generateText(prompt, options),
    imageLayers: (options: MediaInput & { prompt: string }) => desktop.generateLayers(options),
    onLocalProgress: (callback: (stage: string) => void) => desktop.onLocalGenerationProgress(callback),
  },
};

export async function importLocalImages(files: FileList | File[]) {
  const selected = Array.from(files).filter((file) => file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name)).slice(0, 10);
  if (!selected.length) throw new Error('Выберите изображение PNG, JPEG или WebP.');
  const result: StoredMedia[] = [];
  for (const file of selected) {
    if (file.size > 75 * 1024 * 1024) throw new Error('Размер изображения превышает 75 МБ.');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
      reader.readAsDataURL(file);
    });
    let match = /^data:(image\/(?:png|jpeg|webp));base64,(.*)$/i.exec(dataUrl);
    if (!match) {
      const image = await loadImage(dataUrl);
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Не удалось подготовить изображение.');
      context.drawImage(image, 0, 0);
      match = /^data:(image\/png);base64,(.*)$/.exec(canvas.toDataURL('image/png'));
    }
    if (!match) throw new Error('Не удалось открыть изображение.');
    result.push(await Studio.upload({ mimeType: match[1], base64: match[2], name: file.name }));
  }
  return result;
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (url.startsWith('studio-media:')) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Не удалось открыть изображение.'));
    image.src = url;
  });
}
