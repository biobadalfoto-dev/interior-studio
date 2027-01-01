import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Studio, IMAGE_MODELS, importLocalImages, type AiSettings } from './studioApi';
import { AiSettingsDialog } from './AiSettingsDialog';
import { LayerStage, composeLayerImage } from './LayerStage';
import { ComparisonStage } from './ComparisonStage';
import { useFlowState } from './hooks/useFlowState';
import { MATERIAL_CATEGORIES } from './constants/materials';
import {
  ImagePlus,
  Sparkles,
  Download,
  Layers,
  Armchair,
  Sun,
  ArrowLeftRight,
  Trash2,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Crosshair,
  Eye,
  EyeOff,
  Scan,
  Edit2,
  Ruler,
  Square,
  Circle,
  Wand2,
  Settings2,
} from 'lucide-react';
type EditMode = 'texture' | 'object' | 'lighting' | 'zone' | 'render';
type SelectionBox = {
  x: number;
  y: number;
  w: number;
  h: number;
};
type RulerLine = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lengthValue: string;
};
type ObjectShape = {
  type: 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  widthValue: string;
  heightValue: string;
};
type LayerItem = {
  id: string;
  mediaId: string;
  label: string;
  visible: boolean;
  offsetX: number;
  offsetY: number;
};
type LightSourceItem = {
  id: string;
  name: string;
  intensity: number;
};
type DraftModelItem = {
  id: string;
  name: string;
  description: string;
  refMediaList: StoredMedia[];
};
type StoredMedia = {
  mediaId: string;
  mimeType: string;
  name: string;
};
type HistoryItem = {
  id: string;
  mediaId: string;
  mode: EditMode;
  label: string;
  createdAt: number;
  source?: StoredMedia;
};
type AppState = {
  baseMedia: StoredMedia | null;
  baseMediaList: StoredMedia[];
  refMediaList: StoredMedia[];
  mode: EditMode;
  targetSurface: string;
  detectedSurfaces: string[];
  materialCategory: string;
  materialPreset: string;
  targetObject: string;
  detectedObjects: string[];
  lightingPreset: string;
  lightSources: LightSourceItem[];
  draftModels: DraftModelItem[];
  renderStylePrompt: string;
  zonePrompt: string;
  customPrompt: string;
  aspectRatio: string;
  generationCount: 1 | 2 | 4;
  addPeople: boolean;
  addWindowView: boolean;
  downloadFormat: 'png' | 'jpeg';
  selectionBox: SelectionBox | null;
  rulerLine: RulerLine | null;
  objectShape: ObjectShape | null;
  layers: LayerItem[];
  layerCollectionId: string | null;
  history: HistoryItem[];
  activeResultId: string | null;
};
const DEFAULT_STATE: AppState = {
  baseMedia: null,
  baseMediaList: [],
  refMediaList: [],
  mode: 'texture',
  targetSurface: 'Стены',
  detectedSurfaces: [],
  materialCategory: 'wood',
  materialPreset: 'Светлый дуб',
  targetObject: 'Диван',
  detectedObjects: [],
  lightingPreset: 'Тёплый закат',
  lightSources: [],
  draftModels: [],
  renderStylePrompt: '',
  zonePrompt: '',
  customPrompt: '',
  aspectRatio: '16:9',
  generationCount: 4,
  addPeople: false,
  addWindowView: false,
  downloadFormat: 'png',
  selectionBox: null,
  rulerLine: null,
  objectShape: null,
  layers: [],
  layerCollectionId: null,
  history: [],
  activeResultId: null,
};
function isStoredMedia(v: unknown): v is StoredMedia {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.mediaId === 'string' &&
    typeof o.mimeType === 'string' &&
    typeof o.name === 'string'
  );
}
function isHistoryItem(v: unknown): v is HistoryItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.mediaId === 'string' &&
    (o.mode === 'texture' ||
      o.mode === 'object' ||
      o.mode === 'lighting' ||
      o.mode === 'zone' ||
      o.mode === 'render') &&
    typeof o.label === 'string' &&
    typeof o.createdAt === 'number' &&
    (o.source === undefined || isStoredMedia(o.source))
  );
}
function isSelectionBox(v: unknown): v is SelectionBox {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.x === 'number' &&
    typeof o.y === 'number' &&
    typeof o.w === 'number' &&
    typeof o.h === 'number'
  );
}
function isLayerItem(v: unknown): v is LayerItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.mediaId === 'string' &&
    typeof o.label === 'string' &&
    typeof o.visible === 'boolean' &&
    typeof o.offsetX === 'number' &&
    typeof o.offsetY === 'number'
  );
}
function isLightSourceItem(v: unknown): v is LightSourceItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    typeof o.intensity === 'number'
  );
}
function isDraftModelItem(v: unknown): v is DraftModelItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === 'string' &&
    typeof o.name === 'string' &&
    typeof o.description === 'string' &&
    Array.isArray(o.refMediaList) &&
    o.refMediaList.every(isStoredMedia)
  );
}
function isRulerLine(v: unknown): v is RulerLine {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.x1 === 'number' &&
    typeof o.y1 === 'number' &&
    typeof o.x2 === 'number' &&
    typeof o.y2 === 'number' &&
    typeof o.lengthValue === 'string'
  );
}
function isObjectShape(v: unknown): v is ObjectShape {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    (o.type === 'rect' || o.type === 'ellipse') &&
    typeof o.x === 'number' &&
    typeof o.y === 'number' &&
    typeof o.w === 'number' &&
    typeof o.h === 'number' &&
    typeof o.widthValue === 'string' &&
    typeof o.heightValue === 'string'
  );
}
function isAppState(raw: unknown): raw is AppState {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return (
    (o.baseMedia === null || isStoredMedia(o.baseMedia)) &&
    Array.isArray(o.baseMediaList) &&
    o.baseMediaList.every(isStoredMedia) &&
    Array.isArray(o.refMediaList) &&
    o.refMediaList.every(isStoredMedia) &&
    (o.mode === 'texture' ||
      o.mode === 'object' ||
      o.mode === 'lighting' ||
      o.mode === 'zone' ||
      o.mode === 'render') &&
    typeof o.targetSurface === 'string' &&
    Array.isArray(o.detectedSurfaces) &&
    o.detectedSurfaces.every((item) => typeof item === 'string') &&
    typeof o.materialCategory === 'string' &&
    typeof o.materialPreset === 'string' &&
    typeof o.targetObject === 'string' &&
    Array.isArray(o.detectedObjects) &&
    o.detectedObjects.every((item) => typeof item === 'string') &&
    typeof o.lightingPreset === 'string' &&
    Array.isArray(o.lightSources) &&
    o.lightSources.every(isLightSourceItem) &&
    Array.isArray(o.draftModels) &&
    o.draftModels.every(isDraftModelItem) &&
    typeof o.renderStylePrompt === 'string' &&
    typeof o.zonePrompt === 'string' &&
    typeof o.customPrompt === 'string' &&
    typeof o.aspectRatio === 'string' &&
    (o.generationCount === 1 ||
      o.generationCount === 2 ||
      o.generationCount === 4) &&
    typeof o.addPeople === 'boolean' &&
    typeof o.addWindowView === 'boolean' &&
    (o.downloadFormat === 'png' || o.downloadFormat === 'jpeg') &&
    (o.selectionBox === null || isSelectionBox(o.selectionBox)) &&
    (o.rulerLine === null || isRulerLine(o.rulerLine)) &&
    (o.objectShape === null || isObjectShape(o.objectShape)) &&
    Array.isArray(o.layers) &&
    o.layers.every(isLayerItem) &&
    (o.layerCollectionId === null || typeof o.layerCollectionId === 'string') &&
    Array.isArray(o.history) &&
    o.history.every(isHistoryItem) &&
    (o.activeResultId === null || typeof o.activeResultId === 'string')
  );
}
const SURFACE_OPTIONS = [
  'Стены',
  'Потолок',
  'Пол',
  'Диван / Обивка',
  'Кухонный фартук / Столешница',
  'Шторы / Текстиль',
  'Фасады мебели',
];
const SURFACE_NAMES_EN: Record<string, string> = {
  'Стены': 'walls',
  'Потолок': 'ceiling',
  'Пол': 'floor',
  'Диван / Обивка': 'sofa upholstery',
  'Кухонный фартук / Столешница': 'kitchen backsplash and countertop',
  'Шторы / Текстиль': 'curtains and textiles',
  'Фасады мебели': 'cabinet fronts',
};
const MATERIAL_PRESETS = [
  { label: 'Покраска стен', en: 'smooth matte painted wall finish in a clean architectural color' },
  { label: 'Светлый дуб', en: 'natural light oak wood planks with subtle grain' },
  { label: 'Орех американский', en: 'rich dark American walnut wood with satin finish' },
  { label: 'Мрамор Калакатта', en: 'polished white Calacatta marble with warm grey veining' },
  { label: 'Травертин', en: 'honed natural beige travertine stone with subtle pores' },
  { label: 'Венецианская штукатурка', en: 'matte warm Venetian plaster with soft artisanal texture' },
  { label: 'Микроцемент', en: 'smooth architectural warm grey microcement' },
  { label: 'Букле (крем)', en: 'cozy cream boucle fabric upholstery' },
  { label: 'Замша / Нубук', en: 'soft matte camel suede nubuck upholstery' },
  { label: 'Терраццо', en: 'architectural terrazzo with natural stone chips' },
  { label: 'Терракотовая плитка', en: 'handmade matte terracotta ceramic tiles' },
  { label: 'Декоративный кирпич', en: 'textured painted whitewashed brick wall' },
  { label: 'Латунь матовая', en: 'brushed warm satin brass metal surface' },
];
const OBJECT_OPTIONS = [
  'Диван',
  'Журнальный столик',
  'Кресло',
  'Люстра / Светильник',
  'Ковёр',
  'Картина / Декор',
  'Потолок (геометрия)',
];
const LIGHTING_PRESETS = [
  { label: 'Улучшить свет и тени', en: 'naturally balanced architectural lighting and refined realistic soft shadows, improved dynamic range and depth without changing the color temperature or time of day' },
  { label: 'Тёплый закат', en: 'warm golden hour sunset sunlight streaming through windows, long soft shadows, 3200K warm glow' },
  { label: 'Мягкий дневной', en: 'bright diffused overcast natural daylight, even soft shadows, clean airy atmosphere' },
  { label: 'Вечерний уют', en: 'cozy evening ambient lighting, warm 2700K practical lamps and sconces glowing softly against dusk' },
  { label: 'Холодный сканди', en: 'crisp cool Nordic morning light, 5500K-6500K clean daylight, subtle cool highlights' },
  { label: 'Студийный акцент', en: 'architectural gallery spotlighting, dramatic accent pools of light on furniture and walls' },
  { label: 'Драматичная тень', en: 'moody chiaroscuro natural side light, high contrast architectural shadows' },
];
const ASPECT_RATIOS = [
  { label: 'Как фото', value: 'auto' },
  { label: 'Альбомная', value: '16:9' },
  { label: 'Книжная', value: '9:16' },
  { label: 'Квадратная', value: '1:1' },
];
const EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
function sanitizeFilename(name: string, mimeType: string): string {
  const ext = EXT_MAP[mimeType] ?? 'png';
  const clean = name
    .replace(/\.[^.]*$/, '')
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 30);
  return `${clean || 'interior'}.${ext}`;
}
export function App() {
  const [app, setApp, hydrated] = useFlowState<AppState>(
    'interior_studio.v18',
    DEFAULT_STATE,
    isAppState,
  );
  const [resolvedUrls, setResolvedUrls] = useState<Record<string, string>>({});
  const loadingUrls = useRef(new Set<string>());
  const currentBaseId = useRef<string | null>(null);
  currentBaseId.current = app.baseMedia?.mediaId ?? null;
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState({ completed: 0, succeeded: 0, total: 0 });
  const [generationStage, setGenerationStage] = useState('');
  const [isDecomposing, setIsDecomposing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isScanningMaterials, setIsScanningMaterials] = useState(false);
  const [isScanningLights, setIsScanningLights] = useState(false);
  const [isScanningDraft, setIsScanningDraft] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiSettings, setAiSettings] = useState<AiSettings>({ model: 'gemini-nano-banana-3', resolution: '1K', provider: 'gemini', localQuality: 'quality', hasKey: false, encrypted: false, localReady: false, localVisionReady: false, localAdvancedReady: false, localAdvancedDownloaded: 0, localAdvancedTotal: 0, localDownloaded: 0, localTotal: 0 });
  const [settingsOpen, setSettingsOpen] = useState(false);
  useEffect(() => {
    Studio.settings.get().then(setAiSettings).catch(() => setError('Не удалось загрузить настройки ИИ.'));
    const unsubscribe = Studio.generate.onLocalProgress(setGenerationStage);
    const onStorageError = (event: Event) => setError((event as CustomEvent<string>).detail);
    window.addEventListener('studio:storage-error', onStorageError);
    return () => { unsubscribe(); window.removeEventListener('studio:storage-error', onStorageError); };
  }, []);
  const [compareMode, setCompareMode] = useState<'split' | 'result' | 'original' | 'layers'>('split');
  const [sliderPos, setSliderPos] = useState(50);
  const [isBaseHovered, setIsBaseHovered] = useState(false);
  const [isRefHovered, setIsRefHovered] = useState(false);
  const [isMainHovered, setIsMainHovered] = useState(false);
  const [isSelectingRegion, setIsSelectingRegion] = useState(false);
  const [isDrawingRuler, setIsDrawingRuler] = useState(false);
  const [isDrawingShape, setIsDrawingShape] = useState(false);
  const [shapeToolType, setShapeToolType] = useState<'rect' | 'ellipse'>('rect');
  const [selectionColor, setSelectionColor] = useState<'green' | 'red'>('green');
  const [draftBox, setDraftBox] = useState<SelectionBox | null>(null);
  const [draftRuler, setDraftRuler] = useState<RulerLine | null>(null);
  const [draftShape, setDraftShape] = useState<ObjectShape | null>(null);
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const baseDropRef = useRef<HTMLButtonElement>(null);
  const refDropRef = useRef<HTMLButtonElement>(null);
  const mainDropRef = useRef<HTMLElement>(null);
  const baseImgRef = useRef<HTMLImageElement>(null);
  const selectionStart = useRef<{ x: number; y: number } | null>(null);
  const rulerStart = useRef<{ x: number; y: number } | null>(null);
  const shapeStart = useRef<{ x: number; y: number } | null>(null);
  const shapeDragRef = useRef<{
    handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e' | 'move';
    startX: number;
    startY: number;
    orig: ObjectShape;
  } | null>(null);
  const activeResult = app.history.find((h) => h.id === app.activeResultId) ?? null;
  // Hydrate URLs for all referenced mediaIds
  useEffect(() => {
    if (!hydrated) return;
    const ids = new Set<string>();
    if (app.baseMedia?.mediaId) ids.add(app.baseMedia.mediaId);
    app.baseMediaList.forEach((m) => ids.add(m.mediaId));
    app.refMediaList.forEach((m) => ids.add(m.mediaId));
    app.draftModels.forEach((m) => {
      m.refMediaList.forEach((r) => ids.add(r.mediaId));
    });
    app.layers.forEach((l) => ids.add(l.mediaId));
    app.history.forEach((h) => ids.add(h.mediaId));
    ids.forEach((mediaId) => {
      if (resolvedUrls[mediaId] || loadingUrls.current.has(mediaId)) return;
      loadingUrls.current.add(mediaId);
      Studio.media
        .getUrl({ mediaId })
        .then(({ url }) => {
          setResolvedUrls((prev) => (prev[mediaId] ? prev : { ...prev, [mediaId]: url }));
        })
        .catch(() => {
          // Clear broken mediaId from persisted state
          setApp((prev) => ({
            ...prev,
            baseMedia: prev.baseMedia?.mediaId === mediaId ? null : prev.baseMedia,
            baseMediaList: prev.baseMediaList.filter((m) => m.mediaId !== mediaId),
            refMediaList: prev.refMediaList.filter((m) => m.mediaId !== mediaId),
            draftModels: prev.draftModels.map((dm) => ({
              ...dm,
              refMediaList: dm.refMediaList.filter((r) => r.mediaId !== mediaId),
            })),
            history: prev.history.filter((h) => h.mediaId !== mediaId),
            layers: prev.layers.filter((layer) => layer.mediaId !== mediaId),
            activeResultId:
              prev.activeResultId &&
              prev.history.find((h) => h.id === prev.activeResultId)?.mediaId === mediaId
                ? null
                : prev.activeResultId,
          }));
        })
        .finally(() => loadingUrls.current.delete(mediaId));
    });
  }, [hydrated, app.baseMedia, app.baseMediaList, app.refMediaList, app.draftModels, app.layers, app.history, resolvedUrls, setApp]);
  const applyBaseMedia = useCallback((mediaList: StoredMedia[], append = false) => {
    if (mediaList.length === 0) return;
    setError(null);
    setCompareMode('original');
    setIsSelectingRegion(false);
    setIsDrawingRuler(false);
    setIsDrawingShape(false);
    setActiveLayerId(null);
    setApp((prev) => {
      const selected = mediaList[0];
      const changed = prev.baseMedia?.mediaId !== selected.mediaId;
      const merged = append
        ? [...mediaList, ...prev.baseMediaList.filter((item) => !mediaList.some((media) => media.mediaId === item.mediaId))].slice(0, 10)
        : mediaList.slice(0, 10);
      return {
        ...prev,
        baseMedia: selected,
        baseMediaList: merged,
        ...(changed ? {
          selectionBox: null, rulerLine: null, objectShape: null,
          layers: [], layerCollectionId: null, activeResultId: null,
          detectedSurfaces: [], detectedObjects: [], lightSources: [], draftModels: [],
          targetSurface: SURFACE_OPTIONS.includes(prev.targetSurface) ? prev.targetSurface : DEFAULT_STATE.targetSurface,
          targetObject: OBJECT_OPTIONS.includes(prev.targetObject) ? prev.targetObject : DEFAULT_STATE.targetObject,
        } : {}),
      };
    });
  }, [setApp]);
  const applyRefMedia = useCallback((mediaList: StoredMedia[]) => {
    if (mediaList.length === 0) return;
    setError(null);
    setApp((prev) => ({
      ...prev,
      refMediaList: [...prev.refMediaList, ...mediaList.filter((media) => !prev.refMediaList.some((item) => item.mediaId === media.mediaId))].slice(0, 10),
    }));
  }, [setApp]);
  const handleSelectBase = async () => {
    try {
      setError(null);
      applyBaseMedia(await Studio.media.selectMultiple({ maxCount: 10, filter: 'image' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выбрать изображения');
    }
  };
  const handleSelectRef = async () => {
    try {
      setError(null);
      applyRefMedia(await Studio.media.selectMultiple({ maxCount: 10, filter: 'image' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выбрать референсы');
    }
  };
  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files') || (event.dataTransfer?.files?.length ?? 0) > 0;
    const dropZone = (event: DragEvent) => {
      if (event.target instanceof Node && refDropRef.current?.contains(event.target)) return 'reference';
      if (event.target instanceof Node && baseDropRef.current?.contains(event.target)) return 'base';
      return 'main';
    };
    const hover = (zone: 'reference' | 'base' | 'main' | null) => {
      setIsRefHovered(zone === 'reference');
      setIsBaseHovered(zone === 'base');
      setIsMainHovered(zone === 'main');
    };
    const onDrag = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      hover(settingsOpen ? null : dropZone(event));
    };
    const onDragLeave = (event: DragEvent) => { if (!event.relatedTarget) hover(null); };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      // Capture the drop before Chromium can navigate to the dropped file.
      event.preventDefault();
      event.stopPropagation();
      hover(null);
      if (settingsOpen || !event.dataTransfer?.files.length) return;
      const zone = dropZone(event);
      const files = Array.from(event.dataTransfer.files);
      setError(null);
      void importLocalImages(files).then((loaded) => {
        if (zone === 'reference') applyRefMedia(loaded);
        else applyBaseMedia(loaded, true);
      }).catch((err) => setError(err instanceof Error ? err.message : 'Не удалось загрузить изображение'));
    };
    window.addEventListener('dragenter', onDrag, true);
    window.addEventListener('dragover', onDrag, true);
    window.addEventListener('dragleave', onDragLeave, true);
    window.addEventListener('drop', onDrop, true);
    return () => {
      window.removeEventListener('dragenter', onDrag, true);
      window.removeEventListener('dragover', onDrag, true);
      window.removeEventListener('dragleave', onDragLeave, true);
      window.removeEventListener('drop', onDrop, true);
    };
  }, [applyBaseMedia, applyRefMedia, settingsOpen]);
  const ensureAi = () => {
    if (aiSettings.provider === 'local') {
      if (aiSettings.localVisionReady) return true;
      setSettingsOpen(true);
      return false;
    }
    if (aiSettings.hasKey) return true;
    setSettingsOpen(true);
    return false;
  };
  const ensureGeneration = () => {
    if (aiSettings.provider === 'local') {
      if (aiSettings.localReady && (aiSettings.localQuality !== 'advanced' || aiSettings.localAdvancedReady)) return true;
      setSettingsOpen(true);
      return false;
    }
    return ensureAi();
  };
  const runVariants = async (
    tasks: (() => Promise<StoredMedia>)[],
    mode: EditMode,
    makeLabel: (index: number) => string,
    baseId: string | null,
  ) => {
    let succeeded = 0;
    let lastError: Error | null = null;
    const batchId = Date.now();
    setGenerationStage('');
    setGenerationProgress({ completed: 0, succeeded: 0, total: tasks.length });
    for (const [index, task] of tasks.entries()) {
      try {
        const result = await task();
        const item: HistoryItem = {
          id: `${batchId}_${index}_${Math.random().toString(36).slice(2, 6)}`,
          mediaId: result.mediaId,
          mode,
          label: makeLabel(index + 1),
          createdAt: batchId + index,
          source: app.baseMedia ?? undefined,
        };
        const first = succeeded === 0;
        succeeded++;
        setApp((prev) => ({
          ...prev,
          history: (() => {
            const next = [...prev.history];
            const batchLength = next.filter((history) => history.id.startsWith(`${batchId}_`)).length;
            next.splice(batchLength, 0, item);
            return next.slice(0, 24);
          })(),
          activeResultId: first && (prev.baseMedia?.mediaId ?? null) === baseId ? item.id : prev.activeResultId,
        }));
        if (first && currentBaseId.current === baseId) setCompareMode('split');
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Не удалось создать вариант.');
        // If the first call cannot start, avoid sending the remaining paid/quota-limited requests.
        if (!succeeded || /HTTP (401|403|404|429)\b/.test(lastError.message)) break;
      } finally {
        setGenerationProgress({ completed: index + 1, succeeded, total: tasks.length });
      }
    }
    if (lastError && !succeeded) throw lastError;
    if (lastError) setError(`Готово ${succeeded} из ${tasks.length} вариантов. ${lastError.message}`);
  };
  const handleGenerate = async () => {
    if (!app.baseMedia) {
      setError('Сначала выберите или перетащите фотографию интерьера.');
      return;
    }
    if (isGenerating || !ensureGeneration()) return;
    if (app.mode === 'texture' && !app.materialPreset.trim() && !app.customPrompt.trim() && app.refMediaList.length === 0) {
      setError('Выберите материал, загрузите его фотографию или опишите желаемую отделку.');
      return;
    }
    const generationBaseId = app.baseMedia?.mediaId ?? null;
    setIsGenerating(true);
    setError(null);
    try {
      const referenceImageMediaIds = [app.baseMedia.mediaId];
      app.refMediaList.forEach((r) => {
        if (referenceImageMediaIds.length < 14) {
          referenceImageMediaIds.push(r.mediaId);
        }
      });
      const hasGlobalRefs = app.refMediaList.length > 0;
      const isLocal = aiSettings.provider === 'local';
      const allMaterials = MATERIAL_CATEGORIES.flatMap((c) => c.items);
      const presetObj = allMaterials.find((p) => p.label === app.materialPreset);
      const materialDesc = presetObj ? presetObj.en : app.materialPreset.trim();
      const lightObj = LIGHTING_PRESETS.find((p) => p.label === app.lightingPreset);
      const lightDesc = lightObj ? lightObj.en : app.lightingPreset;
      let basePrompt = '';
      let label = '';
      if (app.mode === 'texture') {
        const extra = app.customPrompt.trim();
        const refClause = hasGlobalRefs
          ? 'Use the additional reference image(s) as the exact material/texture reference only.'
          : '';
        const surface = SURFACE_NAMES_EN[app.targetSurface] || app.targetSurface;
        const finish = materialDesc || (hasGlobalRefs ? 'the finish shown in the additional reference image(s)' : extra);
        basePrompt = isLocal
          ? `Change only the ${surface} in the first image to ${finish}. ${refClause} ${extra === finish ? '' : extra} Apply the new finish evenly with physically realistic texture scale and the existing light and shadows. Preserve the exact camera, room geometry, all straight architectural edges, furniture, other material colors, and original lighting and exposure.`
          : `Photorealistic interior architectural edit of the first image. Keep the exact room layout, camera angle, perspective, lighting, shadows, and all other furniture unchanged. Replace the texture and material of "${app.targetSurface}" with ${finish}, applied evenly and uniformly across the entire surface from edge to edge with consistent color, grain, and pattern scale. ${refClause} ${extra === finish ? '' : extra} Seamless realistic reflections, natural lighting integration, high-end architectural photography.`;
        label = `${app.targetSurface}: ${extra || app.materialPreset || 'По референсу'}`;
      } else if (app.mode === 'object') {
        const extra = app.customPrompt.trim();
        const refClause = hasGlobalRefs
          ? 'Replace it with the exact object/furniture shown from different angles in the additional reference image(s).'
          : '';
        basePrompt = `Photorealistic interior architectural edit of the first image. Keep the exact room architecture, walls, floor, lighting, shadows, and surrounding items unchanged. Replace the "${app.targetObject}" in the scene. ${refClause} ${extra ? `New object description: ${extra}.` : ''} Match perspective, scale, contact shadows, and ambient room lighting naturally.`;
        label = `${app.targetObject}: ${extra || 'Замена по референсу'}`;
      } else if (app.mode === 'lighting') {
        const extra = app.customPrompt.trim();
        const refClause = hasGlobalRefs
          ? 'Match the lighting mood and color temperature of the additional reference image(s).'
          : '';
        const sourcesClause =
          app.lightSources.length > 0
            ? `Adjust individual light sources as follows: ${app.lightSources
                .map((s) => `"${s.name}" at ${s.intensity}% brightness`)
                .join(', ')}.`
            : '';
        basePrompt = `Photorealistic interior relighting of the first image. Keep the exact room architecture, furniture, textures, and camera angle unchanged. Change the lighting atmosphere to: ${lightDesc}. ${sourcesClause} ${refClause} ${extra} Realistic light bounce, natural shadows, high-end architectural photography.`;
        label = `Свет: ${extra || app.lightingPreset}`;
      } else if (app.mode === 'zone') {
        const zoneDesc = app.zonePrompt.trim() || app.customPrompt.trim() || 'Improve and refine this area naturally';
        const refClause = hasGlobalRefs
          ? 'Use the additional reference image(s) as visual guidance for this change.'
          : '';
        basePrompt = `Photorealistic interior edit of the first image. Keep everything outside the target area completely unchanged. Requested change: ${zoneDesc}. ${refClause} Seamless perspective, natural shadows, high-end architectural photography.`;
        label = `Зона: ${zoneDesc}`;
      } else {
        const replacementParts: string[] = [];
        for (const m of app.draftModels) {
          const refIndices: number[] = [];
          for (const rm of m.refMediaList) {
            if (referenceImageMediaIds.length < 14) {
              referenceImageMediaIds.push(rm.mediaId);
              refIndices.push(referenceImageMediaIds.length);
            }
          }
          const refIdxText =
            refIndices.length > 0
              ? ` using reference image(s) #${refIndices.join(', #')}`
              : '';
          if (m.description.trim().length > 0 || refIdxText) {
            replacementParts.push(
              `Replace draft "${m.name}"${refIdxText}${
                m.description.trim() ? ` (${m.description.trim()})` : ''
              }`,
            );
          }
        }
        const modelReplacements = replacementParts.join('. ');
        const styleExtra = app.renderStylePrompt.trim() || app.customPrompt.trim();
        const refClause = hasGlobalRefs
          ? 'Match the architectural mood, materials, and lighting style of the additional reference image(s).'
          : '';
        basePrompt = `Transform this draft/clay/sketch 3D interior render into a photorealistic architectural photograph. Strictly preserve the exact room geometry, perspective, camera angle, and layout. ${
          modelReplacements
            ? `Model and material replacements: ${modelReplacements}.`
            : 'Replace all draft placeholder models and surfaces with realistic high-end furniture and architectural materials.'
        } ${styleExtra ? `Overall style and atmosphere: ${styleExtra}.` : ''} ${refClause} Natural global illumination, realistic reflections, soft contact shadows, magazine-quality interior photography.`;
        label = `Рендер: ${styleExtra || 'Фотореализм'}`;
      }
      const variationCues = [
        'Subtle variation 1: balanced composition.',
        'Subtle variation 2: slightly softer contrast and natural depth.',
        'Subtle variation 3: crisp architectural detail and rich tonal range.',
        'Subtle variation 4: warm organic nuance and refined surface detail.',
      ];
      const regionClause = app.selectionBox
        ? ` Focus the edit specifically on the selected region located at ${Math.round(
            app.selectionBox.x * 100,
          )}% from left, ${Math.round(
            app.selectionBox.y * 100,
          )}% from top, width ${Math.round(
            app.selectionBox.w * 100,
          )}%, height ${Math.round(
            app.selectionBox.h * 100,
          )}% of the image, keeping everything outside this region completely unchanged.`
        : '';
      const extrasClause = [
        app.addPeople
          ? 'Naturally include 1-2 stylishly dressed people relaxing or interacting in the interior with realistic scale, lighting, and shadows.'
          : '',
        app.addWindowView
          ? 'Add a realistic, scenic exterior view visible through the windows (natural greenery, sky, or soft architectural cityscape) matching the room lighting.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      const rulerClause =
        app.rulerLine && app.rulerLine.lengthValue.trim()
          ? ` Scale reference: the segment from (${Math.round(
              app.rulerLine.x1 * 100,
            )}%, ${Math.round(app.rulerLine.y1 * 100)}%) to (${Math.round(
              app.rulerLine.x2 * 100,
            )}%, ${Math.round(
              app.rulerLine.y2 * 100,
            )}%) on the image equals a real-world physical length of "${app.rulerLine.lengthValue.trim()}". Strictly respect this physical scale and proportions for all objects and furniture.`
          : '';
      const shapeClause =
        app.objectShape &&
        (app.objectShape.widthValue.trim() || app.objectShape.heightValue.trim())
          ? ` Target replacement object shape & physical dimensions: a ${
              app.objectShape.type === 'ellipse'
                ? 'circular/elliptical'
                : 'rectangular'
            } area at (${Math.round(app.objectShape.x * 100)}%, ${Math.round(
              app.objectShape.y * 100,
            )}%) with width ${Math.round(
              app.objectShape.w * 100,
            )}% and height ${Math.round(
              app.objectShape.h * 100,
            )}% of the image represents the object being replaced with real-world physical dimensions${
              app.objectShape.widthValue.trim()
                ? ` width ${app.objectShape.widthValue.trim()}`
                : ''
            }${
              app.objectShape.heightValue.trim()
                ? ` height ${app.objectShape.heightValue.trim()}`
                : ''
            }. Strictly match these exact proportions and physical size when generating the replacement object.`
          : '';
      const activeCues = isLocal ? Array<string>(app.generationCount).fill('') : variationCues.slice(0, app.generationCount);
      await runVariants(
        activeCues.map((cue) => () =>
          Studio.generate.image({
            prompt: `${basePrompt}${regionClause}${rulerClause}${shapeClause}${extrasClause ? ` ${extrasClause}` : ''} ${cue}`,
            referenceImageMediaIds,
            aspectRatio: app.aspectRatio,
            purpose: app.mode,
            selection: app.selectionBox,
          }),
        ),
        app.mode,
        (index) => `${label.slice(0, 42)} #${index}`,
        generationBaseId,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ошибка генерации. Попробуйте изменить описание или повторить.',
      );
    } finally {
      setIsGenerating(false);
    }
  };
  const handleEnhanceTexturesAndLight = async () => {
    if (!app.baseMedia) {
      setError('Сначала выберите или перетащите фотографию интерьера.');
      return;
    }
    if (isGenerating || !ensureGeneration()) return;
    const generationBaseId = app.baseMedia?.mediaId ?? null;
    setIsGenerating(true);
    setError(null);
    try {
      const referenceImageMediaIds = [app.baseMedia.mediaId];
      const isLocal = aiSettings.provider === 'local';
      const basePrompt = isLocal
        ? 'Refine this interior as a clean, realistically exposed architectural photograph. Improve fine detail and subtle existing material texture, remove rendering noise and gently open shadows. Maintain the exact original camera, straight architectural edges, room geometry, furniture, decor, material colors and existing light sources and color temperature. Keep natural, balanced exposure and realistic diffuse lighting. Avoid newly introduced sunlight, strong contrast and glare.'
        : 'Photorealistic architectural interior enhancement of the image. Keep the exact room geometry, colors, furniture, decor, and camera angle completely unchanged. Enhance surface material micro-textures (wood grain, fabric weave, plaster, stone reflections) and refine natural lighting, dynamic range, and realistic soft contact shadows.';
      const variationCues = isLocal ? Array<string>(app.generationCount).fill('') : [
        'Subtle variation 1: crisp material realism and balanced daylight.',
        'Subtle variation 2: rich tactile textures and soft natural shadows.',
        'Subtle variation 3: clean architectural clarity and refined reflections.',
        'Subtle variation 4: warm depth and realistic surface detail.',
      ].slice(0, app.generationCount);
      await runVariants(
        variationCues.map((cue) => () =>
          Studio.generate.image({
            prompt: `${basePrompt} ${cue}`,
            referenceImageMediaIds,
            aspectRatio: app.aspectRatio,
            purpose: 'enhance',
          }),
        ),
        'texture',
        (index) => `Улучшение #${index}`,
        generationBaseId,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ошибка улучшения. Попробуйте ещё раз.',
      );
    } finally {
      setIsGenerating(false);
    }
  };
  const handleCleanArtifacts = async () => {
    const sourceMediaId = activeResult?.mediaId ?? app.baseMedia?.mediaId;
    if (!sourceMediaId) {
      setError('Сначала выберите или сгенерируйте изображение.');
      return;
    }
    if (isGenerating || !ensureGeneration()) return;
    const generationBaseId = app.baseMedia?.mediaId ?? null;
    setIsGenerating(true);
    setError(null);
    try {
      const referenceImageMediaIds = [sourceMediaId];
      const regionClause = app.selectionBox
        ? ` Focus the restoration specifically on the selected region at ${Math.round(
            app.selectionBox.x * 100,
          )}% from left, ${Math.round(
            app.selectionBox.y * 100,
          )}% from top, width ${Math.round(
            app.selectionBox.w * 100,
          )}%, height ${Math.round(
            app.selectionBox.h * 100,
          )}% of the image, keeping everything outside this region completely unchanged.`
        : '';
      const isLocal = aiSettings.provider === 'local';
      const basePrompt = isLocal
        ? 'Restore this exact interior image. Remove unintended rendering artifacts, pixel noise, irregular patches and defective seams. Preserve the real material grain, reflections, texture scale, original colors, existing light and shadows, exact camera, sharp straight edges and all furniture. Clean, naturally exposed architectural detail.'
        : 'Re-render this interior photograph as clean, sharp, high-end architectural photography while strictly preserving the exact room layout, furniture, materials, colors, and lighting. Make every wall, ceiling, floor, and furniture surface completely uniform, continuous, and evenly textured from edge to edge with smooth natural light gradients, neutral white balance, and crisp straight architectural edges.';
      const variationCues = isLocal ? Array<string>(app.generationCount).fill('') : [
        'Subtle variation 1: even seamless surface textures, neutral white balance, crisp architectural focus.',
        'Subtle variation 2: uniform continuous material finish, accurate natural colors, sharp edges.',
        'Subtle variation 3: smooth consistent wall and floor tones, high-definition optical clarity.',
        'Subtle variation 4: clean editorial interior photography, uniform texture grain, balanced daylight.',
      ].slice(0, app.generationCount);
      await runVariants(
        variationCues.map((cue) => () =>
          Studio.generate.image({
            prompt: `${basePrompt}${regionClause} ${cue}`,
            referenceImageMediaIds,
            aspectRatio: app.aspectRatio,
            purpose: 'cleanup',
            selection: app.selectionBox,
          }),
        ),
        'texture',
        (index) => `Очистка #${index}`,
        generationBaseId,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Ошибка очистки артефактов. Попробуйте ещё раз.',
      );
    } finally {
      setIsGenerating(false);
    }
  };
  const handleScanMaterials = async () => {
    if (!app.baseMedia || isScanningMaterials || !ensureAi()) return;
    const scanBaseId = app.baseMedia.mediaId;
    setIsScanningMaterials(true);
    setError(null);
    try {
      const { base64, mimeType } = await Studio.media.getBase64({
        mediaId: app.baseMedia.mediaId,
      });
      const res = await Studio.generate.text(
        'Проанализируй это фото интерьера и перечисли основные поверхности и материалы, которые можно перекрасить или заменить (на русском, кратко 1-3 слова, например: "Стены", "Потолок", "Паркет", "Обивка дивана", "Столешница", "Шторы"). Верни ТОЛЬКО JSON-массив строк без markdown и пояснений.',
        {
          images: [{ base64, mimeType }],
        },
      );
      const raw = res.text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const items = parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 12);
        if (items.length > 0) {
          setApp((prev) => prev.baseMedia?.mediaId === scanBaseId ? ({
            ...prev,
            detectedSurfaces: items,
            targetSurface: items[0],
            mode: 'texture',
          }) : prev);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось распознать материалы на фото',
      );
    } finally {
      setIsScanningMaterials(false);
    }
  };
  const handleScanLights = async () => {
    if (!app.baseMedia || isScanningLights || !ensureAi()) return;
    const scanBaseId = app.baseMedia.mediaId;
    setIsScanningLights(true);
    setError(null);
    try {
      const { base64, mimeType } = await Studio.media.getBase64({
        mediaId: app.baseMedia.mediaId,
      });
      const res = await Studio.generate.text(
        'Проанализируй это фото интерьера и перечисли все источники света (окна, люстры, бра, торшеры, настольные лампы, скрытая подсветка) на русском языке (кратко, 1-3 слова каждый). Верни ТОЛЬКО JSON-массив строк без markdown и пояснений.',
        {
          images: [{ base64, mimeType }],
        },
      );
      const raw = res.text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const items: LightSourceItem[] = parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 8)
          .map((name, idx) => ({
            id: `${Date.now()}_${idx}`,
            name: name.trim(),
            intensity: 100,
          }));
        if (items.length > 0) {
          setApp((prev) => prev.baseMedia?.mediaId === scanBaseId ? ({
            ...prev,
            lightSources: items,
            mode: 'lighting',
          }) : prev);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось распознать источники света',
      );
    } finally {
      setIsScanningLights(false);
    }
  };
  const handleScanDraftRender = async () => {
    if (!app.baseMedia || isScanningDraft || !ensureAi()) return;
    const scanBaseId = app.baseMedia.mediaId;
    setIsScanningDraft(true);
    setError(null);
    try {
      const { base64, mimeType } = await Studio.media.getBase64({
        mediaId: app.baseMedia.mediaId,
      });
      const res = await Studio.generate.text(
        'Проанализируй этот черновой рендер / 3D-болванку / эскиз интерьера и перечисли все черновые модели, болванки мебели и поверхности, которые нужно заменить настоящими материалами и мебелью (на русском, кратко 1-4 слова каждый, например: "Черновой диван", "Болванка стола", "Стены", "Пол", "Светильник"). Верни ТОЛЬКО JSON-массив строк без markdown и пояснений.',
        {
          images: [{ base64, mimeType }],
        },
      );
      const raw = res.text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const items: DraftModelItem[] = parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 10)
          .map((name, idx) => ({
            id: `${Date.now()}_${idx}`,
            name: name.trim(),
            description: '',
            refMediaList: [],
          }));
        if (items.length > 0) {
          setApp((prev) => prev.baseMedia?.mediaId === scanBaseId ? ({
            ...prev,
            draftModels: items,
            mode: 'render',
          }) : prev);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось просканировать черновой рендер',
      );
    } finally {
      setIsScanningDraft(false);
    }
  };
  const handleScanFurniture = async () => {
    if (!app.baseMedia || isScanning || !ensureAi()) return;
    const scanBaseId = app.baseMedia.mediaId;
    setIsScanning(true);
    setError(null);
    try {
      const { base64, mimeType } = await Studio.media.getBase64({
        mediaId: app.baseMedia.mediaId,
      });
      const res = await Studio.generate.text(
        'Проанализируй это фото интерьера и перечисли всю видимую мебель, светильники и крупные предметы декора на русском языке (кратко, 1-3 слова каждый, например: "Диван", "Журнальный столик", "Торшер"). Верни ТОЛЬКО JSON-массив строк без markdown и пояснений.',
        {
          images: [{ base64, mimeType }],
        },
      );
      const raw = res.text.trim().replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const items = parsed
          .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          .slice(0, 14);
        if (items.length > 0) {
          setApp((prev) => prev.baseMedia?.mediaId === scanBaseId ? ({
            ...prev,
            detectedObjects: items,
            targetObject: items[0],
            mode: 'object',
          }) : prev);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось распознать предметы на фото',
      );
    } finally {
      setIsScanning(false);
    }
  };
  const handleDecomposeLayers = async () => {
    if (!app.baseMedia || isDecomposing || !ensureAi()) return;
    const layerBaseId = app.baseMedia.mediaId;
    setGenerationStage('');
    setIsDecomposing(true);
    setError(null);
    try {
      const res = await Studio.generate.imageLayers({
        mediaId: app.baseMedia.mediaId,
        prompt: 'Separate the room background (walls, floor, ceiling) from individual foreground furniture and decor objects.',
      });
      const newLayers: LayerItem[] = res.layers.map((layer, idx) => ({
        id: `${Date.now()}_${idx}`,
        mediaId: layer.mediaId,
        label: idx === 0 ? 'Фон комнаты' : layer.label || `Слой ${idx}`,
        visible: true,
        offsetX: 0,
        offsetY: 0,
      }));
      setApp((prev) => prev.baseMedia?.mediaId === layerBaseId ? ({
        ...prev,
        layers: newLayers,
        layerCollectionId: res.collectionId ?? null,
      }) : prev);
      if (newLayers.length > 0 && currentBaseId.current === layerBaseId) {
        setActiveLayerId(newLayers[newLayers.length - 1].id);
        setIsSelectingRegion(false);
        setCompareMode('layers');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось разбить изображение на слои',
      );
    } finally {
      setIsDecomposing(false);
    }
  };
  const handleDownload = async (targetResolution: '1k' | '2k' | '4k' = '1k') => {
    if (!activeResult) return;
    setIsDownloading(true);
    setError(null);
    try {
      const { base64, mimeType } = await Studio.media.getBase64({
        mediaId: activeResult.mediaId,
      });
      const targetMime =
        app.downloadFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      if (targetResolution === '1k' && mimeType === targetMime) {
        await Studio.download({
          base64,
          mimeType: targetMime,
          filename: sanitizeFilename(`interior_${activeResult.id}`, targetMime),
        });
        return;
      }
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Не удалось декодировать изображение'));
        img.src = `data:${mimeType};base64,${base64}`;
      });
      const targetLongEdge =
        targetResolution === '4k'
          ? 3840
          : targetResolution === '2k'
          ? 2048
          : Math.max(img.naturalWidth, img.naturalHeight);
      const scale = targetLongEdge / Math.max(img.naturalWidth, img.naturalHeight);
      const outW = Math.round(img.naturalWidth * scale);
      const outH = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D недоступен');
      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, outW, outH);
      const dataUrl =
        targetMime === 'image/jpeg'
          ? canvas.toDataURL('image/jpeg', 0.94)
          : canvas.toDataURL('image/png');
      const outBase64 = dataUrl.replace(/^data:image\/(png|jpeg);base64,/, '');
      await Studio.download({
        base64: outBase64,
        mimeType: targetMime,
        filename: sanitizeFilename(
          `interior_${activeResult.id}_${targetResolution}`,
          targetMime,
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось скачать файл');
    } finally {
      setIsDownloading(false);
    }
  };
  const handleDownloadAll = async () => {
    if (app.history.length === 0 || isDownloading) return;
    setIsDownloading(true);
    setError(null);
    let folderToken: string | null = null;
    try {
      folderToken = await Studio.exportFolder();
      if (!folderToken) return;
      const targetMime =
        app.downloadFormat === 'jpeg' ? 'image/jpeg' : 'image/png';
      for (let i = 0; i < app.history.length; i++) {
        const item = app.history[i];
        const { base64, mimeType } = await Studio.media.getBase64({
          mediaId: item.mediaId,
        });
        if (mimeType === targetMime) {
          await Studio.download({
            base64,
            mimeType: targetMime,
            filename: sanitizeFilename(`interior_${i + 1}`, targetMime),
            folderToken,
          });
          continue;
        }
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new Error('Не удалось декодировать изображение'));
          img.src = `data:${mimeType};base64,${base64}`;
        });
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D недоступен');
        if (targetMime === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.drawImage(img, 0, 0);
        const dataUrl =
          targetMime === 'image/jpeg'
            ? canvas.toDataURL('image/jpeg', 0.94)
            : canvas.toDataURL('image/png');
        const outBase64 = dataUrl.replace(/^data:image\/(png|jpeg);base64,/, '');
        await Studio.download({
          base64: outBase64,
          mimeType: targetMime,
          filename: sanitizeFilename(`interior_${i + 1}`, targetMime),
          folderToken,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось скачать все файлы',
      );
    } finally {
      if (folderToken) await Studio.finishExport(folderToken).catch(() => {});
      setIsDownloading(false);
    }
  };
  const handleUseResultAsBase = (item?: HistoryItem) => {
    const target = item ?? activeResult;
    if (!target) return;
    applyBaseMedia([{ mediaId: target.mediaId, mimeType: 'image/png', name: target.label }], true);
  };
  const selectHistoryItem = (item: HistoryItem) => {
    if (item.source && item.source.mediaId !== app.baseMedia?.mediaId) applyBaseMedia([item.source], true);
    setApp((prev) => ({ ...prev, activeResultId: item.id }));
    setIsSelectingRegion(false);
    setIsDrawingRuler(false);
    setIsDrawingShape(false);
    setCompareMode((previous) => previous === 'result' ? 'result' : 'split');
    setSliderPos(50);
  };
  const baseUrl = app.baseMedia ? resolvedUrls[app.baseMedia.mediaId] : null;
  const resultUrl = activeResult ? resolvedUrls[activeResult.mediaId] : null;
  const handleLayerComposition = async (asBase: boolean) => {
    if (!baseUrl || !app.layers.some((layer) => layer.visible) || isDownloading) return;
    setIsDownloading(true);
    setError(null);
    try {
      const mimeType = asBase || app.downloadFormat === 'png' ? 'image/png' : 'image/jpeg';
      const base64 = await composeLayerImage(app.layers, resolvedUrls, baseUrl, mimeType);
      const name = sanitizeFilename(`interior_layers_${Date.now()}`, mimeType);
      if (asBase) {
        const media = await Studio.upload({ base64, mimeType, name });
        applyBaseMedia([media], true);
      } else {
        await Studio.download({ base64, mimeType, filename: name });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось собрать слои.');
    } finally {
      setIsDownloading(false);
    }
  };
  const avgLightIntensity =
    app.lightSources.length > 0
      ? app.lightSources.reduce((sum, s) => sum + s.intensity, 0) /
        app.lightSources.length
      : 100;
  const realtimeLightFilter =
    app.mode === 'lighting' && app.lightSources.length > 0
      ? `brightness(${(avgLightIntensity / 100).toFixed(2)})`
      : undefined;
  const isResultLoading = Boolean(
    (isGenerating && generationProgress.succeeded === 0) || (activeResult && !resolvedUrls[activeResult.mediaId]),
  );
  const startShapeDrag = (
    e: React.PointerEvent,
    handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e' | 'move',
  ) => {
    if (!baseImgRef.current || !app.objectShape) return;
    e.stopPropagation();
    const rect = baseImgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    shapeDragRef.current = {
      handle,
      startX: (e.clientX - rect.left) / rect.width,
      startY: (e.clientY - rect.top) / rect.height,
      orig: { ...app.objectShape },
    };
  };
  const updateShapeDrag = (clientX: number, clientY: number) => {
    const drag = shapeDragRef.current;
    if (!drag || !baseImgRef.current) return;
    const rect = baseImgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const dx = nx - drag.startX;
    const dy = ny - drag.startY;
    const minSize = 0.03;
    const o = drag.orig;
    let x = o.x;
    let y = o.y;
    let w = o.w;
    let h = o.h;
    if (drag.handle === 'move') {
      x = Math.max(0, Math.min(1 - o.w, o.x + dx));
      y = Math.max(0, Math.min(1 - o.h, o.y + dy));
    } else {
      if (drag.handle.includes('w')) {
        const nextX = Math.max(0, Math.min(o.x + o.w - minSize, o.x + dx));
        w = o.x + o.w - nextX;
        x = nextX;
      }
      if (drag.handle.includes('e')) {
        w = Math.max(minSize, Math.min(1 - o.x, o.w + dx));
      }
      if (drag.handle.includes('n')) {
        const nextY = Math.max(0, Math.min(o.y + o.h - minSize, o.y + dy));
        h = o.y + o.h - nextY;
        y = nextY;
      }
      if (drag.handle.includes('s')) {
        h = Math.max(minSize, Math.min(1 - o.y, o.h + dy));
      }
    }
    setApp((prev) =>
      prev.objectShape
        ? { ...prev, objectShape: { ...prev.objectShape, x, y, w, h } }
        : prev,
    );
  };
  return (
    <div className="flex flex-col h-full w-full bg-[#f5f4ef] text-[#2b2a27] overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-[#e5e3da]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#c25e38] text-white"><Armchair size={21} strokeWidth={1.7} /></span>
          <h1 className="truncate text-sm font-semibold tracking-tight text-[#2b2a27]">Студия Интерьера</h1>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="hidden sm:block text-[11px] text-[#78716c]">{aiSettings.provider === 'local' ? aiSettings.localQuality === 'advanced' ? 'FLUX 3 · локально' : `FLUX.2 · ${aiSettings.localQuality === 'quality' ? 'детально' : 'быстро'}` : `${IMAGE_MODELS.find((model) => model.id === aiSettings.model)?.label} · ${aiSettings.resolution}`}</span>
          <button type="button" disabled={isGenerating || isDecomposing} onClick={() => setSettingsOpen(true)} className={`flex items-center gap-1.5 rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${aiSettings.hasKey || aiSettings.localReady ? 'border-[#d6d3c9] text-[#2b2a27] hover:border-[#c25e38]' : 'border-[#c25e38] text-[#a94e2c] bg-[#c25e38]/10 hover:bg-[#c25e38]/15'}`}>
            <Settings2 size={15} />{aiSettings.hasKey || aiSettings.localReady ? 'Настройки ИИ' : 'Подключить ИИ'}
          </button>
        </div>
      </header>
      {error && (
        <div role="alert" className="flex shrink-0 items-start justify-between gap-3 border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <div className="flex min-w-0 items-start gap-2"><AlertCircle size={18} className="mt-0.5 shrink-0" /><p className="break-words font-medium max-h-32 overflow-auto">{error}</p></div>
          <div className="flex shrink-0 items-center gap-2">
            {/HTTP 429|квот|тариф/i.test(error) && <button type="button" onClick={() => void Studio.settings.openRateLimitPage().catch((err) => setError(String(err)))} className="rounded-sm border border-red-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-red-100">Тариф и лимиты</button>}
            <button type="button" onClick={() => setError(null)} aria-label="Закрыть сообщение" className="rounded-sm p-1.5 hover:bg-red-100"><X size={17} /></button>
          </div>
        </div>
      )}
      {isGenerating && (
        <div role="status" className="flex shrink-0 items-center gap-3 border-b border-[#e5e3da] bg-[#fff9f3] px-4 py-2.5 text-xs text-[#2b2a27]">
          <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#c25e38] border-t-transparent" />
          <span className="font-medium">Генерация · готово {generationProgress.succeeded} из {generationProgress.total || app.generationCount}</span>
          <div className="h-1.5 min-w-28 max-w-72 flex-1 overflow-hidden rounded-full bg-[#e5e3da]"><div className="h-full bg-[#c25e38] transition-all" style={{width: `${generationProgress.total ? generationProgress.completed / generationProgress.total * 100 : 0}%`}} /></div>
          <span className="text-[#78716c]">{aiSettings.provider === 'local' && generationStage ? generationStage : 'Обработка может занять несколько минут'}</span>
        </div>
      )}
      {(isScanning || isScanningMaterials || isScanningLights || isScanningDraft) && <div role="status" className="flex shrink-0 items-center gap-2 border-b border-[#e5e3da] bg-[#fff9f3] px-4 py-2.5 text-xs font-medium text-[#2b2a27]"><span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#c25e38] border-t-transparent" />Сканируем интерьер… {aiSettings.provider === 'local' && <span className="font-normal text-[#78716c]">Qwen3-VL</span>}</div>}
      {settingsOpen && <AiSettingsDialog settings={aiSettings} onSaved={(next) => { setAiSettings(next); setError(null); }} onClose={() => setSettingsOpen(false)} />}
      <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden" style={{ fontFamily: "'Segoe UI', Arial, sans-serif" }}>
        {/* Main Viewport: bounded top pane on <md, flex-1 on md+ */}
        <main
          ref={mainDropRef}
          className="order-1 md:order-2 shrink-0 min-h-[240px] max-h-[42vh] md:max-h-none md:min-h-0 md:flex-1 flex flex-col bg-[#ebe9e1] relative overflow-hidden"
        >
          {isMainHovered && (
            <div className="absolute inset-2 z-30 border-2 border-dashed border-[#c25e38] bg-[#c25e38]/10 rounded-sm flex items-center justify-center pointer-events-none">
              <div className="px-4 py-2 bg-white/95 rounded-sm shadow-sm border border-[#e5e3da] text-xs font-medium text-[#2b2a27]">
                Отпустите, чтобы загрузить фото интерьера
              </div>
            </div>
          )}
          {/* Top Bar inside Viewport */}
          <div className="studio-toolbar flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 bg-white/90 border-b border-[#e5e3da] z-10 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={!baseUrl}
                  onClick={() => {
                    setIsSelectingRegion((v) => !v);
                    setIsDrawingRuler(false);
                    setIsDrawingShape(false);
                    setCompareMode('original');
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors flex items-center gap-1.5 border disabled:opacity-40 ${
                    isSelectingRegion
                      ? 'bg-[#c25e38] text-white border-[#c25e38]'
                      : 'bg-white text-[#2b2a27] border-[#d6d3c9] hover:border-[#2b2a27]'
                  }`}
                >
                  <Crosshair size={13} />
                  {isSelectingRegion ? 'Выделение активно' : 'Выделить фрагмент'}
                </button>
                <button
                  type="button"
                  disabled={!baseUrl}
                  onClick={() => {
                    setIsDrawingRuler((v) => !v);
                    setIsSelectingRegion(false);
                    setIsDrawingShape(false);
                    setCompareMode('original');
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors flex items-center gap-1.5 border disabled:opacity-40 ${
                    isDrawingRuler
                      ? 'bg-[#2b2a27] text-white border-[#2b2a27]'
                      : 'bg-white text-[#2b2a27] border-[#d6d3c9] hover:border-[#2b2a27]'
                  }`}
                >
                  <Ruler size={13} />
                  {isDrawingRuler ? 'Проведите линию...' : 'Линейка'}
                </button>
                {app.rulerLine && (
                  <div className="flex items-center gap-1 bg-[#f5f4ef] border border-[#d6d3c9] rounded-sm px-2 py-0.5">
                    <input
                      type="text"
                      value={app.rulerLine.lengthValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        setApp((prev) =>
                          prev.rulerLine
                            ? { ...prev, rulerLine: { ...prev.rulerLine, lengthValue: val } }
                            : prev,
                        );
                      }}
                      placeholder="Размер (напр. 240 см)"
                      className="w-28 text-xs bg-transparent focus:outline-none text-[#2b2a27]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setApp((prev) => ({ ...prev, rulerLine: null }))
                      }
                      className="text-[#78716c] hover:text-[#c25e38]"
                      title="Удалить линейку"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
                {app.selectionBox && (
                  <button
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({ ...prev, selectionBox: null }))
                    }
                    className="px-2 py-1 text-xs text-[#78716c] hover:text-[#c25e38] flex items-center gap-1"
                    title="Сбросить выделенную область"
                  >
                    <X size={12} />
                    Сбросить область
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDecomposeLayers}
                  disabled={isDecomposing || isGenerating || !baseUrl}
                  className="px-2.5 py-1 text-xs font-medium rounded-sm transition-colors flex items-center gap-1.5 border bg-white text-[#2b2a27] border-[#d6d3c9] hover:border-[#2b2a27] disabled:opacity-50"
                >
                  <Layers size={13} />
                  {isDecomposing ? 'Разбиваем...' : 'Разбить на слои'}
                </button>
                {app.layers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSelectingRegion(false);
                      setIsDrawingRuler(false);
                      setIsDrawingShape(false);
                      setCompareMode('layers');
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors flex items-center gap-1.5 ${
                      compareMode === 'layers' && !isSelectingRegion && !isDrawingShape
                        ? 'bg-[#2b2a27] text-white'
                        : 'bg-[#f5f4ef] text-[#2b2a27] hover:bg-[#e5e3da]'
                    }`}
                  >
                    Слои ({app.layers.length})
                  </button>
                )}
                {([
                  { value: 'split', label: 'Сравнение', icon: true },
                  { value: 'result', label: 'Результат', icon: false },
                  { value: 'original', label: 'Оригинал', icon: false },
                ] as const).map((option) => {
                  const available = option.value === 'original' ? Boolean(baseUrl) : Boolean(resultUrl && baseUrl);
                  const active = available && (compareMode === option.value || (option.value === 'original' && !resultUrl && compareMode !== 'layers'));
                  return (
                    <button key={option.value} type="button" disabled={!available} aria-pressed={active} onClick={() => {
                      setIsSelectingRegion(false); setIsDrawingRuler(false); setIsDrawingShape(false); setCompareMode(option.value);
                    }} className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors flex items-center gap-1.5 disabled:opacity-40 ${active ? 'bg-[#2b2a27] text-white' : 'bg-[#f5f4ef] text-[#2b2a27] hover:bg-[#e5e3da]'}`}>
                      {option.icon && <ArrowLeftRight size={14} />}{option.label}
                    </button>
                  );
                })}
              </div>
              {resultUrl && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleUseResultAsBase()}
                    className="px-2.5 py-1 text-xs font-medium bg-white border border-[#d6d3c9] hover:border-[#2b2a27] text-[#2b2a27] rounded-sm transition-colors flex items-center gap-1.5"
                    title="Взять этот вариант как основу для дальнейшего редактирования"
                  >
                    <Edit2 size={13} />
                    Редактировать вариант
                  </button>
                  <div className="flex items-center border border-[#d6d3c9] rounded-sm overflow-hidden bg-[#f5f4ef]">
                    <button
                      type="button"
                      onClick={() =>
                        setApp((prev) => ({ ...prev, downloadFormat: 'png' }))
                      }
                      className={`px-2 py-1 text-[11px] font-medium transition-colors ${
                        app.downloadFormat === 'png'
                          ? 'bg-[#2b2a27] text-white'
                          : 'text-[#78716c] hover:text-[#2b2a27]'
                      }`}
                    >
                      PNG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setApp((prev) => ({ ...prev, downloadFormat: 'jpeg' }))
                      }
                      className={`px-2 py-1 text-[11px] font-medium transition-colors ${
                        app.downloadFormat === 'jpeg'
                          ? 'bg-[#2b2a27] text-white'
                          : 'text-[#78716c] hover:text-[#2b2a27]'
                      }`}
                    >
                      JPEG
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownload('1k')}
                    disabled={isDownloading}
                    className="px-2.5 py-1 text-xs font-medium bg-[#c25e38] hover:bg-[#a94e2c] text-white rounded-sm transition-colors flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Download size={13} />
                    {isDownloading ? 'Экспорт...' : 'Скачать'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('2k')}
                    disabled={isDownloading}
                    className="px-2 py-1 text-xs font-medium bg-white border border-[#c25e38] text-[#c25e38] hover:bg-[#c25e38] hover:text-white rounded-sm transition-colors disabled:opacity-50"
                    title="Скачать в разрешении 2K (2048px)"
                  >
                    2K
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload('4k')}
                    disabled={isDownloading}
                    className="px-2 py-1 text-xs font-medium bg-white border border-[#c25e38] text-[#c25e38] hover:bg-[#c25e38] hover:text-white rounded-sm transition-colors disabled:opacity-50"
                    title="Скачать в разрешении 4K (3840px)"
                  >
                    4K
                  </button>
                  {app.history.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDownloadAll}
                      disabled={isDownloading}
                      className="px-2.5 py-1 text-xs font-medium bg-[#2b2a27] hover:bg-[#1c1917] text-white rounded-sm transition-colors disabled:opacity-50"
                      title="Скачать все сгенерированные варианты по очереди"
                    >
                      Скачать все ({app.history.length})
                    </button>
                  )}
                </div>
              )}
            </div>
          {/* Canvas / Preview Area */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-3 md:p-6 relative overflow-hidden">
            {!baseUrl ? (
              <button type="button" onClick={handleSelectBase} className="text-center max-w-sm px-4 rounded-sm" aria-label="Загрузить фотографию интерьера">
                <div className="w-14 h-14 mx-auto mb-3 rounded-full bg-white border border-[#e5e3da] flex items-center justify-center text-[#c25e38]">
                  <ImagePlus size={24} strokeWidth={1.6} />
                </div>
                <p
                  className="text-lg md:text-xl italic text-[#1c1917] mb-1.5"
                  style={{ fontFamily: 'Georgia, serif' }}
                >
                  Загрузите интерьер
                </p>
                <p className="text-xs text-[#78716c] leading-relaxed">
                  Нажмите, чтобы выбрать фотографию с компьютера, или перетащите её прямо в это окно.
                </p>
              </button>
            ) : (
              <div className="relative w-full h-full flex items-center justify-center select-none touch-none overflow-hidden">
                {isSelectingRegion || isDrawingRuler || isDrawingShape ? (
                  <div
                    className="relative w-full h-full flex items-center justify-center cursor-crosshair"
                    onPointerDown={(e) => {
                      if (!baseImgRef.current) return;
                      const rect = baseImgRef.current.getBoundingClientRect();
                      if (rect.width <= 0 || rect.height <= 0) return;
                      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                      if (isSelectingRegion) {
                        selectionStart.current = { x: nx, y: ny };
                        setDraftBox({ x: nx, y: ny, w: 0, h: 0 });
                      } else if (isDrawingRuler) {
                        rulerStart.current = { x: nx, y: ny };
                        setDraftRuler({
                          x1: nx,
                          y1: ny,
                          x2: nx,
                          y2: ny,
                          lengthValue: app.rulerLine?.lengthValue || '200 см',
                        });
                      } else if (isDrawingShape) {
                        shapeStart.current = { x: nx, y: ny };
                        setDraftShape({
                          type: shapeToolType,
                          x: nx,
                          y: ny,
                          w: 0,
                          h: 0,
                          widthValue: app.objectShape?.widthValue || '200 см',
                          heightValue: app.objectShape?.heightValue || '90 см',
                        });
                      }
                    }}
                    onPointerMove={(e) => {
                      if (!baseImgRef.current) return;
                      const rect = baseImgRef.current.getBoundingClientRect();
                      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                      if (isSelectingRegion && selectionStart.current) {
                        const sx = selectionStart.current.x;
                        const sy = selectionStart.current.y;
                        setDraftBox({
                          x: Math.min(sx, nx),
                          y: Math.min(sy, ny),
                          w: Math.abs(nx - sx),
                          h: Math.abs(ny - sy),
                        });
                      } else if (isDrawingRuler && rulerStart.current) {
                        setDraftRuler((prev) =>
                          prev
                            ? { ...prev, x2: nx, y2: ny }
                            : null,
                        );
                      } else if (isDrawingShape && shapeStart.current) {
                        const sx = shapeStart.current.x;
                        const sy = shapeStart.current.y;
                        setDraftShape((prev) =>
                          prev
                            ? {
                                ...prev,
                                type: shapeToolType,
                                x: Math.min(sx, nx),
                                y: Math.min(sy, ny),
                                w: Math.abs(nx - sx),
                                h: Math.abs(ny - sy),
                              }
                            : null,
                        );
                      }
                    }}
                    onPointerUp={() => {
                      if (isSelectingRegion && selectionStart.current) {
                        selectionStart.current = null;
                        if (draftBox && draftBox.w > 0.02 && draftBox.h > 0.02) {
                          setApp((prev) => ({ ...prev, selectionBox: draftBox }));
                        }
                        setDraftBox(null);
                        setIsSelectingRegion(false);
                      } else if (isDrawingRuler && rulerStart.current) {
                        rulerStart.current = null;
                        if (
                          draftRuler &&
                          Math.hypot(
                            draftRuler.x2 - draftRuler.x1,
                            draftRuler.y2 - draftRuler.y1,
                          ) > 0.03
                        ) {
                          setApp((prev) => ({ ...prev, rulerLine: draftRuler }));
                        }
                        setDraftRuler(null);
                        setIsDrawingRuler(false);
                      } else if (isDrawingShape && shapeStart.current) {
                        shapeStart.current = null;
                        if (draftShape && draftShape.w > 0.02 && draftShape.h > 0.02) {
                          setApp((prev) => ({ ...prev, objectShape: draftShape }));
                        }
                        setDraftShape(null);
                        setIsDrawingShape(false);
                      }
                    }}
                  >
                    <img
                      ref={baseImgRef}
                      src={baseUrl}
                      alt="Оригинал интерьера"
                      style={{ filter: realtimeLightFilter }}
                      className="max-w-full max-h-full w-auto h-auto object-contain shadow-sm pointer-events-none transition-[filter] duration-75"
                    />
                    {(draftBox || app.selectionBox) && baseImgRef.current && (
                      <div
                        className={`absolute border-2 border-dashed pointer-events-none ${
                          selectionColor === 'green'
                            ? 'border-emerald-500 bg-emerald-500/20'
                            : 'border-red-500 bg-red-500/20'
                        }`}
                        style={{
                          left: `${
                            baseImgRef.current.offsetLeft +
                            (draftBox || app.selectionBox)!.x * baseImgRef.current.offsetWidth
                          }px`,
                          top: `${
                            baseImgRef.current.offsetTop +
                            (draftBox || app.selectionBox)!.y * baseImgRef.current.offsetHeight
                          }px`,
                          width: `${
                            (draftBox || app.selectionBox)!.w * baseImgRef.current.offsetWidth
                          }px`,
                          height: `${
                            (draftBox || app.selectionBox)!.h * baseImgRef.current.offsetHeight
                          }px`,
                        }}
                      />
                    )}
                    {(draftRuler || app.rulerLine) && baseImgRef.current && (
                      <svg
                        className="absolute pointer-events-none"
                        style={{
                          left: `${baseImgRef.current.offsetLeft}px`,
                          top: `${baseImgRef.current.offsetTop}px`,
                          width: `${baseImgRef.current.offsetWidth}px`,
                          height: `${baseImgRef.current.offsetHeight}px`,
                        }}
                      >
                        {(() => {
                          const r = (draftRuler || app.rulerLine)!;
                          const w = baseImgRef.current!.offsetWidth;
                          const h = baseImgRef.current!.offsetHeight;
                          const x1 = r.x1 * w;
                          const y1 = r.y1 * h;
                          const x2 = r.x2 * w;
                          const y2 = r.y2 * h;
                          return (
                            <g>
                              <line
                                x1={x1}
                                y1={y1}
                                x2={x2}
                                y2={y2}
                                stroke="#f59e0b"
                                strokeWidth={2.5}
                                strokeDasharray="5 3"
                              />
                              <circle cx={x1} cy={y1} r={4} fill="#f59e0b" />
                              <circle cx={x2} cy={y2} r={4} fill="#f59e0b" />
                            </g>
                          );
                        })()}
                      </svg>
                    )}
                    {(draftShape || app.objectShape) && baseImgRef.current && (
                      <svg
                        className="absolute pointer-events-none"
                        style={{
                          left: `${baseImgRef.current.offsetLeft}px`,
                          top: `${baseImgRef.current.offsetTop}px`,
                          width: `${baseImgRef.current.offsetWidth}px`,
                          height: `${baseImgRef.current.offsetHeight}px`,
                        }}
                      >
                        {(() => {
                          const s = (draftShape || app.objectShape)!;
                          const w = baseImgRef.current!.offsetWidth;
                          const h = baseImgRef.current!.offsetHeight;
                          const sx = s.x * w;
                          const sy = s.y * h;
                          const sw = s.w * w;
                          const sh = s.h * h;
                          const dimText = [s.widthValue.trim(), s.heightValue.trim()]
                            .filter(Boolean)
                            .join(' × ');
                          return (
                            <g>
                              {s.type === 'ellipse' ? (
                                <ellipse
                                  cx={sx + sw / 2}
                                  cy={sy + sh / 2}
                                  rx={sw / 2}
                                  ry={sh / 2}
                                  fill="rgba(2, 132, 199, 0.16)"
                                  stroke="#0284c7"
                                  strokeWidth={2}
                                  strokeDasharray="6 3"
                                />
                              ) : (
                                <rect
                                  x={sx}
                                  y={sy}
                                  width={sw}
                                  height={sh}
                                  fill="rgba(2, 132, 199, 0.16)"
                                  stroke="#0284c7"
                                  strokeWidth={2}
                                  strokeDasharray="6 3"
                                />
                              )}
                              {dimText && sw > 24 && (
                                <text
                                  x={sx + sw / 2}
                                  y={Math.max(14, sy - 6)}
                                  textAnchor="middle"
                                  fill="#0369a1"
                                  fontSize="11"
                                  fontWeight="600"
                                >
                                  {dimText}
                                </text>
                              )}
                            </g>
                          );
                        })()}
                      </svg>
                    )}
                  </div>
                ) : compareMode === 'layers' && app.layers.length > 0 ? (
                  <LayerStage
                    layers={app.layers}
                    resolvedUrls={resolvedUrls}
                    baseUrl={baseUrl}
                    activeId={activeLayerId}
                    onSelect={setActiveLayerId}
                    onMove={(id, x, y) => setApp((prev) => ({
                      ...prev,
                      layers: prev.layers.map((layer) => layer.id === id ? { ...layer, offsetX: x, offsetY: y } : layer),
                    }))}
                  />
                ) : compareMode === 'original' || !resultUrl ? (
                  <div
                    className="relative w-full h-full flex items-center justify-center"
                    onPointerMove={(e) => {
                      if (shapeDragRef.current) {
                        updateShapeDrag(e.clientX, e.clientY);
                      }
                    }}
                    onPointerUp={() => {
                      shapeDragRef.current = null;
                    }}
                    onPointerCancel={() => {
                      shapeDragRef.current = null;
                    }}
                  >
                    <img
                      ref={baseImgRef}
                      src={baseUrl}
                      alt="Оригинал интерьера"
                      style={{ filter: realtimeLightFilter }}
                      className="max-w-full max-h-full w-auto h-auto object-contain shadow-sm transition-[filter] duration-75"
                    />
                    {app.selectionBox && baseImgRef.current && (
                      <div
                        className={`absolute border-2 border-dashed pointer-events-none ${
                          selectionColor === 'green'
                            ? 'border-emerald-500 bg-emerald-500/20'
                            : 'border-red-500 bg-red-500/20'
                        }`}
                        style={{
                          left: `${
                            baseImgRef.current.offsetLeft +
                            app.selectionBox.x * baseImgRef.current.offsetWidth
                          }px`,
                          top: `${
                            baseImgRef.current.offsetTop +
                            app.selectionBox.y * baseImgRef.current.offsetHeight
                          }px`,
                          width: `${
                            app.selectionBox.w * baseImgRef.current.offsetWidth
                          }px`,
                          height: `${
                            app.selectionBox.h * baseImgRef.current.offsetHeight
                          }px`,
                        }}
                      />
                    )}
                    {app.rulerLine && baseImgRef.current && (
                      <svg
                        className="absolute pointer-events-none"
                        style={{
                          left: `${baseImgRef.current.offsetLeft}px`,
                          top: `${baseImgRef.current.offsetTop}px`,
                          width: `${baseImgRef.current.offsetWidth}px`,
                          height: `${baseImgRef.current.offsetHeight}px`,
                        }}
                      >
                        {(() => {
                          const r = app.rulerLine!;
                          const w = baseImgRef.current!.offsetWidth;
                          const h = baseImgRef.current!.offsetHeight;
                          const x1 = r.x1 * w;
                          const y1 = r.y1 * h;
                          const x2 = r.x2 * w;
                          const y2 = r.y2 * h;
                          return (
                            <g>
                              <line
                                x1={x1}
                                y1={y1}
                                x2={x2}
                                y2={y2}
                                stroke="#f59e0b"
                                strokeWidth={2.5}
                                strokeDasharray="5 3"
                              />
                              <circle cx={x1} cy={y1} r={4} fill="#f59e0b" />
                              <circle cx={x2} cy={y2} r={4} fill="#f59e0b" />
                            </g>
                          );
                        })()}
                      </svg>
                    )}
                    {app.objectShape && baseImgRef.current && (
                      <svg
                        className="absolute pointer-events-none"
                        style={{
                          left: `${baseImgRef.current.offsetLeft}px`,
                          top: `${baseImgRef.current.offsetTop}px`,
                          width: `${baseImgRef.current.offsetWidth}px`,
                          height: `${baseImgRef.current.offsetHeight}px`,
                        }}
                      >
                        {(() => {
                          const s = app.objectShape!;
                          const w = baseImgRef.current!.offsetWidth;
                          const h = baseImgRef.current!.offsetHeight;
                          const sx = s.x * w;
                          const sy = s.y * h;
                          const sw = s.w * w;
                          const sh = s.h * h;
                          const dimText = [s.widthValue.trim(), s.heightValue.trim()]
                            .filter(Boolean)
                            .join(' × ');
                          return (
                            <g>
                              {s.type === 'ellipse' ? (
                                <ellipse
                                  cx={sx + sw / 2}
                                  cy={sy + sh / 2}
                                  rx={sw / 2}
                                  ry={sh / 2}
                                  fill="rgba(2, 132, 199, 0.16)"
                                  stroke="#0284c7"
                                  strokeWidth={2}
                                  strokeDasharray="6 3"
                                />
                              ) : (
                                <rect
                                  x={sx}
                                  y={sy}
                                  width={sw}
                                  height={sh}
                                  fill="rgba(2, 132, 199, 0.16)"
                                  stroke="#0284c7"
                                  strokeWidth={2}
                                  strokeDasharray="6 3"
                                />
                              )}
                              {dimText && sw > 24 && (
                                <text
                                  x={sx + sw / 2}
                                  y={Math.max(14, sy - 6)}
                                  textAnchor="middle"
                                  fill="#0369a1"
                                  fontSize="11"
                                  fontWeight="600"
                                >
                                  {dimText}
                                </text>
                              )}
                            </g>
                          );
                        })()}
                      </svg>
                    )}
                    {app.objectShape && baseImgRef.current && (
                      <div
                        onPointerDown={(e) => startShapeDrag(e, 'move')}
                        className="absolute cursor-move"
                        style={{
                          left: `${
                            baseImgRef.current.offsetLeft +
                            app.objectShape.x * baseImgRef.current.offsetWidth
                          }px`,
                          top: `${
                            baseImgRef.current.offsetTop +
                            app.objectShape.y * baseImgRef.current.offsetHeight
                          }px`,
                          width: `${
                            app.objectShape.w * baseImgRef.current.offsetWidth
                          }px`,
                          height: `${
                            app.objectShape.h * baseImgRef.current.offsetHeight
                          }px`,
                        }}
                      >
                        {(
                          [
                            { id: 'nw', pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                            { id: 'ne', pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                            { id: 'sw', pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                            { id: 'se', pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                            { id: 'n', pos: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                            { id: 's', pos: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                            { id: 'w', pos: 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize' },
                            { id: 'e', pos: 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize' },
                          ] as const
                        ).map((h) => (
                          <div
                            key={h.id}
                            onPointerDown={(e) => startShapeDrag(e, h.id)}
                            className={`absolute w-3 h-3 rounded-full bg-white border-2 border-[#0284c7] shadow-sm ${h.pos}`}
                            title="Потяните, чтобы изменить размер"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : compareMode === 'result' ? (
                  <img
                    src={resultUrl}
                    alt="Результат"
                    className="max-w-full max-h-full w-auto h-auto object-contain shadow-sm"
                  />
                ) : (
                  <ComparisonStage before={baseUrl} after={resultUrl} position={sliderPos} onChange={setSliderPos} />
                )}
                {(isResultLoading || isDecomposing) && (
                  <div className="absolute inset-0 bg-[#f5f4ef]/75 backdrop-blur-xs flex flex-col items-center justify-center z-20">
                    <div className="w-8 h-8 border-2 border-[#c25e38] border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-xs font-medium text-[#2b2a27]">
                      {isDecomposing
                        ? generationStage && aiSettings.provider === 'local' ? generationStage : 'Разбиваем интерьер на слои...'
                        : isGenerating
                        ? 'Применяем изменения...'
                        : 'Загрузка изображения...'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          {/* Layers Strip */}
          {compareMode === 'layers' && app.layers.length > 0 && (
            <div className="px-4 py-2 bg-white/95 border-t border-[#e5e3da] flex items-center gap-2 overflow-x-auto shrink-0">
              <span className="text-[10px] uppercase tracking-[0.12em] text-[#78716c] font-semibold shrink-0 mr-1">
                Слои
              </span>
              <button type="button" disabled={isDownloading || !app.layers.some((layer) => layer.visible)} onClick={() => void handleLayerComposition(false)} className="shrink-0 flex items-center gap-1 rounded-sm px-2 py-1 border border-[#d6d3c9] text-[11px] hover:border-[#c25e38] disabled:opacity-40"><Download size={12} />Скачать композицию</button>
              <button type="button" disabled={isDownloading || !app.layers.some((layer) => layer.visible)} onClick={() => void handleLayerComposition(true)} className="shrink-0 flex items-center gap-1 rounded-sm px-2 py-1 border border-[#d6d3c9] text-[11px] hover:border-[#c25e38] disabled:opacity-40"><Edit2 size={12} />Как основу</button>
              {app.layers.map((layer) => {
                const thumb = resolvedUrls[layer.mediaId];
                const isSelected = layer.id === activeLayerId;
                return (
                  <div
                    key={layer.id}
                    onClick={() => setActiveLayerId(layer.id)}
                    className={`flex items-center gap-1.5 px-2 py-1 rounded-sm border cursor-pointer shrink-0 transition-colors ${
                      isSelected
                        ? 'border-[#c25e38] bg-[#c25e38]/8'
                        : 'border-[#e5e3da] bg-white hover:border-[#2b2a27]'
                    }`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={layer.label}
                        className="w-7 h-7 object-contain bg-[#f5f4ef] rounded-xs"
                      />
                    ) : (
                      <div className="w-7 h-7 bg-[#ebe9e1] animate-pulse rounded-xs" />
                    )}
                    <span className="text-[11px] font-medium text-[#2b2a27]">
                      {layer.label}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setApp((prev) => ({
                          ...prev,
                          layers: prev.layers.map((l) =>
                            l.id === layer.id ? { ...l, visible: !l.visible } : l,
                          ),
                        }));
                      }}
                      className="p-0.5 text-[#78716c] hover:text-[#2b2a27]"
                      title={layer.visible ? 'Скрыть слой' : 'Показать слой'}
                    >
                      {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setApp((prev) => ({
                          ...prev,
                          layers: prev.layers.filter((l) => l.id !== layer.id),
                        }));
                      }}
                      className="p-0.5 text-[#78716c] hover:text-[#c25e38]"
                      title="Удалить слой"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {/* History Strip */}
            <div
              onWheel={(e) => {
                if (e.deltaY !== 0) {
                  e.currentTarget.scrollLeft += e.deltaY;
                }
              }}
              className="studio-variants px-4 py-2 min-h-[74px] bg-white/95 border-t border-[#e5e3da] flex items-center gap-2.5 overflow-x-auto shrink-0"
            >
              <span className="text-[10px] uppercase tracking-[0.12em] text-[#78716c] font-semibold shrink-0 mr-1">
                Варианты
              </span>
              {isGenerating && Array.from({ length: Math.max(0, (generationProgress.total || app.generationCount) - generationProgress.completed) }, (_, index) => (
                <div key={`pending-${index}`} title="Вариант создаётся" className="w-14 h-14 shrink-0 rounded-sm border border-dashed border-[#d6d3c9] bg-[#f5f4ef] flex items-center justify-center"><div className="w-4 h-4 border-2 border-[#c25e38] border-t-transparent rounded-full animate-spin" /></div>
              ))}
              {!isGenerating && app.history.length === 0 && <span className="text-xs text-[#78716c]">Здесь появятся сгенерированные варианты</span>}
              {app.history.map((item) => {
                const thumb = resolvedUrls[item.mediaId];
                const isActive = item.id === app.activeResultId;
                return (
                  <div
                    key={item.id}
                    className={`relative group shrink-0 w-14 h-14 rounded-sm overflow-hidden border transition-all ${
                      isActive
                        ? 'border-[#c25e38] ring-1 ring-[#c25e38]'
                        : 'border-[#e5e3da] hover:border-[#2b2a27]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectHistoryItem(item)}
                      aria-pressed={isActive}
                      className="w-full h-full block"
                      title={item.label}
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.label}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#ebe9e1] animate-pulse" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setApp((prev) => {
                          const nextHistory = prev.history.filter(
                            (h) => h.id !== item.id,
                          );
                          const nextActive =
                            prev.activeResultId === item.id
                              ? nextHistory[0]?.id ?? null
                              : prev.activeResultId;
                          return {
                            ...prev,
                            history: nextHistory,
                            activeResultId: nextActive,
                          };
                        });
                      }}
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-xs bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-[#c25e38] transition-opacity flex items-center justify-center"
                      title="Удалить вариант"
                    >
                      <X size={10} />
                    </button>
                    {isActive && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUseResultAsBase(item);
                        }}
                        className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-xs bg-[#2b2a27]/85 text-white flex items-center justify-center hover:bg-[#c25e38] transition-colors"
                        title="Редактировать этот вариант"
                      >
                        <Edit2 size={10} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
        </main>
        {/* Controls Sidebar: scrollable flex-1 pane on <md, fixed-width column on md+ */}
        <aside className="order-2 md:order-1 flex-1 min-h-0 overflow-y-auto w-full md:w-84 md:flex-none md:shrink-0 md:h-full bg-white border-t md:border-t-0 md:border-r border-[#e5e3da] flex flex-col">
          <div className="p-4 md:p-5 space-y-5 flex-1">
            {/* Hero 1-sentence description */}
            <p className="text-xs text-[#78716c] leading-relaxed">
              Меняйте материалы отделки и предметы мебели на фотографиях интерьера с сохранением геометрии и света.
            </p>
            {/* Base Image Slot */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                  1. Фотографии интерьера (до 10)
                </label>
                {(app.baseMedia || app.baseMediaList.length > 0) && (
                  <button
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({
                        ...prev,
                        baseMedia: null,
                        baseMediaList: [],
                        activeResultId: null,
                        selectionBox: null,
                        rulerLine: null,
                        objectShape: null,
                        layers: [],
                        layerCollectionId: null,
                      }))
                    }
                    className="text-[11px] text-[#78716c] hover:text-[#c25e38] flex items-center gap-1"
                  >
                    <Trash2 size={11} />
                    Убрать
                  </button>
                )}
              </div>
              <button
                ref={baseDropRef}
                type="button"
                onClick={handleSelectBase}
                className={`w-full relative rounded-sm border border-dashed transition-colors p-3 text-left flex items-center gap-3 ${
                  isBaseHovered
                    ? 'border-[#c25e38] bg-[#c25e38]/5'
                    : 'border-[#d6d3c9] hover:border-[#2b2a27] bg-[#f5f4ef]/60'
                }`}
              >
                {baseUrl ? (
                  <>
                    <img
                      src={baseUrl}
                      alt={app.baseMedia?.name || 'Основа'}
                      className="w-12 h-12 object-cover rounded-sm shrink-0 border border-[#e5e3da]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#2b2a27] truncate">
                        {app.baseMedia?.name || 'Выбранное фото'}
                      </p>
                      <p className="text-[11px] text-[#78716c]">
                        Нажмите, чтобы выбрать до 10 фото
                      </p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-sm bg-white border border-[#e5e3da] flex items-center justify-center text-[#c25e38] shrink-0">
                      <ImagePlus size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#2b2a27]">
                        Выбрать или перетащить фото
                      </p>
                      <p className="text-[11px] text-[#78716c]">
                        До 10 фото с компьютера
                      </p>
                    </div>
                  </>
                )}
              </button>
              {app.baseMediaList.length > 1 && (
                <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                  {app.baseMediaList.map((item, idx) => {
                    const thumb = resolvedUrls[item.mediaId];
                    const isActive = app.baseMedia?.mediaId === item.mediaId;
                    return (
                      <div
                        key={item.mediaId}
                        onClick={() =>
                          applyBaseMedia([item], true)
                        }
                        className={`relative shrink-0 w-12 h-12 rounded-sm overflow-hidden border cursor-pointer transition-all ${
                          isActive
                            ? 'border-[#c25e38] ring-1 ring-[#c25e38]'
                            : 'border-[#e5e3da] hover:border-[#2b2a27]'
                        }`}
                        title={item.name || `Фото ${idx + 1}`}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#ebe9e1] animate-pulse" />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {/* Mode Switcher */}
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                2. Режим редактирования
              </label>
              <div className="grid grid-cols-5 gap-1 p-1 bg-[#f5f4ef] rounded-sm border border-[#e5e3da]">
                <button
                  type="button"
                  onClick={() => setApp((prev) => ({ ...prev, mode: 'texture' }))}
                  className={`py-2 px-0.5 text-[10px] font-medium rounded-sm flex flex-col items-center justify-center gap-1 transition-colors ${
                    app.mode === 'texture'
                      ? 'bg-white text-[#2b2a27] shadow-xs border border-[#e5e3da]'
                      : 'text-[#78716c] hover:text-[#2b2a27]'
                  }`}
                >
                  <Layers size={12} />
                  Текстуры
                </button>
                <button
                  type="button"
                  onClick={() => setApp((prev) => ({ ...prev, mode: 'object' }))}
                  className={`py-2 px-0.5 text-[10px] font-medium rounded-sm flex flex-col items-center justify-center gap-1 transition-colors ${
                    app.mode === 'object'
                      ? 'bg-white text-[#2b2a27] shadow-xs border border-[#e5e3da]'
                      : 'text-[#78716c] hover:text-[#2b2a27]'
                  }`}
                >
                  <Armchair size={12} />
                  Предметы
                </button>
                <button
                  type="button"
                  onClick={() => setApp((prev) => ({ ...prev, mode: 'lighting' }))}
                  className={`py-2 px-0.5 text-[10px] font-medium rounded-sm flex flex-col items-center justify-center gap-1 transition-colors ${
                    app.mode === 'lighting'
                      ? 'bg-white text-[#2b2a27] shadow-xs border border-[#e5e3da]'
                      : 'text-[#78716c] hover:text-[#2b2a27]'
                  }`}
                >
                  <Sun size={12} />
                  Свет
                </button>
                <button
                  type="button"
                  onClick={() => setApp((prev) => ({ ...prev, mode: 'zone' }))}
                  className={`py-2 px-0.5 text-[10px] font-medium rounded-sm flex flex-col items-center justify-center gap-1 transition-colors ${
                    app.mode === 'zone'
                      ? 'bg-white text-[#2b2a27] shadow-xs border border-[#e5e3da]'
                      : 'text-[#78716c] hover:text-[#2b2a27]'
                  }`}
                >
                  <Crosshair size={12} />
                  Зона
                </button>
                <button
                  type="button"
                  onClick={() => setApp((prev) => ({ ...prev, mode: 'render' }))}
                  className={`py-2 px-0.5 text-[10px] font-medium rounded-sm flex flex-col items-center justify-center gap-1 transition-colors ${
                    app.mode === 'render'
                      ? 'bg-white text-[#2b2a27] shadow-xs border border-[#e5e3da]'
                      : 'text-[#78716c] hover:text-[#2b2a27]'
                  }`}
                >
                  <Sparkles size={12} />
                  Рендер
                </button>
              </div>
            </div>
            {/* Mode-Specific Controls */}
            {app.mode === 'texture' ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                      Поверхность
                    </label>
                    <button
                      type="button"
                      onClick={handleScanMaterials}
                      disabled={!app.baseMedia || isScanningMaterials}
                      className="text-[11px] font-medium text-[#c25e38] hover:text-[#a94e2c] disabled:opacity-40 flex items-center gap-1"
                    >
                      <Scan size={12} />
                      {isScanningMaterials ? 'Сканирую...' : 'Сканировать материалы'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(app.detectedSurfaces.length > 0
                      ? app.detectedSurfaces
                      : SURFACE_OPTIONS
                    ).map((surf) => (
                      <button
                        key={surf}
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, targetSurface: surf }))
                        }
                        className={`px-2.5 py-1 text-xs rounded-sm border transition-colors ${
                          app.targetSurface === surf
                            ? 'bg-[#2b2a27] text-white border-[#2b2a27]'
                            : 'bg-[#f5f4ef] text-[#2b2a27] border-[#e5e3da] hover:border-[#2b2a27]'
                        }`}
                      >
                        {surf}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Категория материала
                  </label>
                  <select
                    value={app.materialCategory}
                    onChange={(e) =>
                      setApp((prev) => ({
                        ...prev,
                        materialCategory: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 mb-2.5 text-xs bg-white border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27] text-[#2b2a27]"
                  >
                    {MATERIAL_CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Материал / Текстура
                  </label>
                  <input
                    type="text"
                    value={app.materialPreset}
                    onChange={(e) =>
                      setApp((prev) => ({ ...prev, materialPreset: e.target.value }))
                    }
                    placeholder="Впишите свой материал или выберите превью ниже..."
                    className="w-full px-3 py-2 mb-2 text-xs bg-[#f5f4ef]/60 border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27]"
                  />
                  <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {(
                      MATERIAL_CATEGORIES.find(
                        (c) => c.id === app.materialCategory,
                      ) ?? MATERIAL_CATEGORIES[0]
                    ).items.map((preset) => {
                      const active = app.materialPreset === preset.label;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setApp((prev) => ({
                              ...prev,
                              materialPreset: preset.label,
                            }))
                          }
                          className={`px-2 py-1.5 text-xs text-left rounded-sm border transition-colors flex items-center gap-2 ${
                            active
                              ? 'border-[#c25e38] bg-[#c25e38]/8 text-[#2b2a27] font-medium'
                              : 'border-[#e5e3da] bg-white text-[#2b2a27] hover:border-[#2b2a27]'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-xs border border-black/15 shrink-0"
                            style={{ background: preset.swatch }}
                          />
                          <span className="truncate min-w-0 flex-1">
                            {preset.label}
                          </span>
                          {active && (
                            <Check size={12} className="text-[#c25e38] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : app.mode === 'object' ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                      Что заменить
                    </label>
                    <button
                      type="button"
                      onClick={handleScanFurniture}
                      disabled={!app.baseMedia || isScanning}
                      className="text-[11px] font-medium text-[#c25e38] hover:text-[#a94e2c] disabled:opacity-40 flex items-center gap-1"
                    >
                      <Scan size={12} />
                      {isScanning ? 'Сканирую...' : 'Сканировать фото'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(app.detectedObjects.length > 0
                      ? app.detectedObjects
                      : OBJECT_OPTIONS
                    ).map((obj) => (
                      <button
                        key={obj}
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, targetObject: obj }))
                        }
                        className={`px-2.5 py-1 text-xs rounded-sm border transition-colors ${
                          app.targetObject === obj
                            ? 'bg-[#2b2a27] text-white border-[#2b2a27]'
                            : 'bg-[#f5f4ef] text-[#2b2a27] border-[#e5e3da] hover:border-[#2b2a27]'
                        }`}
                      >
                        {obj}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : app.mode === 'lighting' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Сценарий освещения
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {LIGHTING_PRESETS.map((preset) => {
                      const active = app.lightingPreset === preset.label;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setApp((prev) => ({
                              ...prev,
                              lightingPreset: preset.label,
                            }))
                          }
                          className={`px-2.5 py-2 text-xs text-left rounded-sm border transition-colors flex items-center justify-between gap-1 ${
                            active
                              ? 'border-[#c25e38] bg-[#c25e38]/8 text-[#2b2a27] font-medium'
                              : 'border-[#e5e3da] bg-white text-[#2b2a27] hover:border-[#2b2a27]'
                          }`}
                        >
                          <span className="truncate min-w-0">{preset.label}</span>
                          {active && (
                            <Check size={12} className="text-[#c25e38] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                      Источники света
                    </label>
                    <button
                      type="button"
                      onClick={handleScanLights}
                      disabled={!app.baseMedia || isScanningLights}
                      className="text-[11px] font-medium text-[#c25e38] hover:text-[#a94e2c] disabled:opacity-40 flex items-center gap-1"
                    >
                      <Scan size={12} />
                      {isScanningLights ? 'Сканирую...' : 'Сканировать источники'}
                    </button>
                  </div>
                  {app.lightSources.length > 0 ? (
                    <div className="space-y-2.5 p-2.5 bg-[#f5f4ef]/60 border border-[#e5e3da] rounded-sm">
                      {app.lightSources.map((src) => (
                        <div key={src.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#2b2a27] truncate min-w-0">
                              {src.name}
                            </span>
                            <span className="text-[11px] text-[#78716c] tabular-nums shrink-0 ml-2">
                              {src.intensity}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={200}
                            step={10}
                            value={src.intensity}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setApp((prev) => ({
                                ...prev,
                                lightSources: prev.lightSources.map((item) =>
                                  item.id === src.id
                                    ? { ...item, intensity: val }
                                    : item,
                                ),
                              }));
                            }}
                            className="w-full accent-[#c25e38] cursor-pointer"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#78716c]">
                      Нажмите «Сканировать источники», чтобы настроить яркость каждого светильника или окна отдельно.
                    </p>
                  )}
                </div>
              </div>
            ) : app.mode === 'zone' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Выделение зоны на фото
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!app.baseMedia}
                      onClick={() => {
                        setIsSelectingRegion((v) => !v);
                        setCompareMode('original');
                      }}
                      className={`flex-1 py-2 px-3 text-xs font-medium rounded-sm border transition-colors flex items-center justify-center gap-1.5 disabled:opacity-40 ${
                        isSelectingRegion
                          ? 'bg-[#c25e38] text-white border-[#c25e38]'
                          : 'bg-white text-[#2b2a27] border-[#d6d3c9] hover:border-[#2b2a27]'
                      }`}
                    >
                      <Crosshair size={14} />
                      {isSelectingRegion
                        ? 'Обведите зону на фото...'
                        : app.selectionBox
                        ? 'Перевыделить зону'
                        : 'Выделить зону'}
                    </button>
                    {app.selectionBox && (
                      <button
                        type="button"
                        onClick={() =>
                          setApp((prev) => ({ ...prev, selectionBox: null }))
                        }
                        className="p-2 text-xs text-[#78716c] hover:text-[#c25e38] border border-[#e5e3da] rounded-sm"
                        title="Сбросить выделение"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="text-[11px] text-[#78716c]">
                      Цвет рамки:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectionColor('green')}
                        className={`px-2 py-0.5 text-[11px] rounded-sm border transition-colors ${
                          selectionColor === 'green'
                            ? 'bg-emerald-500 text-white border-emerald-500'
                            : 'bg-white text-[#2b2a27] border-[#e5e3da]'
                        }`}
                      >
                        Зелёный
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectionColor('red')}
                        className={`px-2 py-0.5 text-[11px] rounded-sm border transition-colors ${
                          selectionColor === 'red'
                            ? 'bg-red-500 text-white border-red-500'
                            : 'bg-white text-[#2b2a27] border-[#e5e3da]'
                        }`}
                      >
                        Красный
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#78716c] mt-1.5">
                    {app.selectionBox
                      ? 'Область выбрана — изменения коснутся только её.'
                      : 'Нажмите кнопку и обведите прямоугольником нужный участок на фото.'}
                  </p>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Что изменить в этой зоне
                  </label>
                  <textarea
                    value={app.zonePrompt}
                    onChange={(e) =>
                      setApp((prev) => ({ ...prev, zonePrompt: e.target.value }))
                    }
                    rows={3}
                    placeholder="Например: заменить старое кресло на минималистичный торшер с тёплым светом..."
                    className="w-full px-3 py-2 text-xs bg-[#f5f4ef]/60 border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27] resize-none"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                      Черновые модели на рендере
                    </label>
                    <button
                      type="button"
                      onClick={handleScanDraftRender}
                      disabled={!app.baseMedia || isScanningDraft}
                      className="text-[11px] font-medium text-[#c25e38] hover:text-[#a94e2c] disabled:opacity-40 flex items-center gap-1"
                    >
                      <Scan size={12} />
                      {isScanningDraft ? 'Сканирую...' : 'Сканировать рендер'}
                    </button>
                  </div>
                  {app.draftModels.length > 0 ? (
                    <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                      {app.draftModels.map((model) => {
                        return (
                          <div
                            key={model.id}
                            className="p-2 bg-[#f5f4ef]/60 border border-[#e5e3da] rounded-sm space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#2b2a27] truncate min-w-0">
                                {model.name}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    const pickedList = await Studio.media.selectMultiple({
                                      maxCount: 6,
                                      filter: 'image',
                                    });
                                    if (!pickedList || pickedList.length === 0) return;
                                    const mapped: StoredMedia[] = pickedList.map((p) => ({
                                      mediaId: p.mediaId,
                                      mimeType: p.mimeType,
                                      name: p.name,
                                    }));
                                    setApp((prev) => ({
                                      ...prev,
                                      draftModels: prev.draftModels.map((m) =>
                                        m.id === model.id
                                          ? {
                                              ...m,
                                              refMediaList: [
                                                ...m.refMediaList,
                                                ...mapped.filter(
                                                  (nm) =>
                                                    !m.refMediaList.some(
                                                      (em) => em.mediaId === nm.mediaId,
                                                    ),
                                                ),
                                              ].slice(0, 6),
                                            }
                                          : m,
                                      ),
                                    }));
                                  } catch (err) {
                                    setError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Не удалось выбрать референсы',
                                    );
                                  }
                                }}
                                className="text-[10px] font-medium text-[#c25e38] hover:text-[#a94e2c] shrink-0"
                              >
                                + Референсы ({model.refMediaList.length})
                              </button>
                            </div>
                            {model.refMediaList.length > 0 && (
                              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                                {model.refMediaList.map((rm) => {
                                  const url = resolvedUrls[rm.mediaId];
                                  return (
                                    <div
                                      key={rm.mediaId}
                                      className="relative group shrink-0 w-8 h-8 rounded-xs overflow-hidden border border-[#e5e3da]"
                                    >
                                      {url ? (
                                        <img
                                          src={url}
                                          alt={rm.name}
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <div className="w-full h-full bg-[#ebe9e1] animate-pulse" />
                                      )}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setApp((prev) => ({
                                            ...prev,
                                            draftModels: prev.draftModels.map((m) =>
                                              m.id === model.id
                                                ? {
                                                    ...m,
                                                    refMediaList: m.refMediaList.filter(
                                                      (r) => r.mediaId !== rm.mediaId,
                                                    ),
                                                  }
                                                : m,
                                            ),
                                          }))
                                        }
                                        className="absolute top-0 right-0 w-3.5 h-3.5 bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center"
                                        title="Убрать"
                                      >
                                        <X size={9} />
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            <input
                              type="text"
                              value={model.description}
                              onChange={(e) => {
                                const val = e.target.value;
                                setApp((prev) => ({
                                  ...prev,
                                  draftModels: prev.draftModels.map((m) =>
                                    m.id === model.id
                                      ? { ...m, description: val }
                                      : m,
                                  ),
                                }));
                              }}
                              placeholder="На что заменить (напр. льняной диван, дубовый паркет)..."
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#78716c] leading-relaxed">
                      Загрузите черновой 3D-рендер или эскиз и нажмите «Сканировать рендер», чтобы расписать замену каждой черновой модели.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                    Общий стиль и атмосфера
                  </label>
                  <textarea
                    value={app.renderStylePrompt}
                    onChange={(e) =>
                      setApp((prev) => ({
                        ...prev,
                        renderStylePrompt: e.target.value,
                      }))
                    }
                    rows={2}
                    placeholder="Например: скандинавский минимализм, мягкий дневной свет, фотореализм..."
                    className="w-full px-3 py-2 text-xs bg-[#f5f4ef]/60 border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27] resize-none"
                  />
                </div>
              </div>
            )}
            {/* Optional Reference Image(s) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                  Референсы {app.mode === 'texture' ? 'материала' : 'предмета'} (до 10)
                </label>
                {app.refMediaList.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({ ...prev, refMediaList: [] }))
                    }
                    className="text-[11px] text-[#78716c] hover:text-[#c25e38] flex items-center gap-1"
                  >
                    <X size={11} />
                    Сбросить
                  </button>
                )}
              </div>
              <button
                ref={refDropRef}
                type="button"
                onClick={handleSelectRef}
                className={`w-full rounded-sm border border-dashed transition-colors p-2.5 text-left flex items-center gap-2.5 ${
                  isRefHovered
                    ? 'border-[#c25e38] bg-[#c25e38]/5'
                    : 'border-[#d6d3c9] hover:border-[#2b2a27] bg-[#f5f4ef]/40'
                }`}
              >
                <span className="text-xs text-[#78716c]">
                  {app.refMediaList.length > 0
                    ? `+ Добавить ещё (выбрано ${app.refMediaList.length}/10)`
                    : '+ Выбрать или перетащить референсы'}
                </span>
              </button>
              {app.refMediaList.length > 0 && (
                <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1">
                  {app.refMediaList.map((rm) => {
                    const url = resolvedUrls[rm.mediaId];
                    return (
                      <div
                        key={rm.mediaId}
                        className="relative group shrink-0 w-10 h-10 rounded-sm overflow-hidden border border-[#e5e3da]"
                      >
                        {url ? (
                          <img
                            src={url}
                            alt={rm.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#ebe9e1] animate-pulse" />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setApp((prev) => ({
                              ...prev,
                              refMediaList: prev.refMediaList.filter(
                                (r) => r.mediaId !== rm.mediaId,
                              ),
                            }))
                          }
                          className="absolute top-0 right-0 w-4 h-4 bg-black/70 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center"
                          title="Убрать"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {/* Custom Prompt */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c]">
                  Дополнительное описание
                </label>
                <button
                  type="button"
                  disabled={!app.baseMedia}
                  onClick={() => {
                    setIsDrawingShape((v) => !v);
                    setIsSelectingRegion(false);
                    setIsDrawingRuler(false);
                    setCompareMode('original');
                  }}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded-sm border transition-colors flex items-center gap-1 disabled:opacity-40 ${
                    isDrawingShape
                      ? 'bg-[#0284c7] text-white border-[#0284c7]'
                      : 'bg-white text-[#2b2a27] border-[#d6d3c9] hover:border-[#2b2a27]'
                  }`}
                  title="Нарисовать фигуру на фото для указания размеров заменяемого предмета"
                >
                  {shapeToolType === 'ellipse' ? <Circle size={11} /> : <Square size={11} />}
                  {isDrawingShape ? 'Нарисуйте на фото...' : 'Рисование фигурами'}
                </button>
              </div>
              <textarea
                value={app.customPrompt}
                onChange={(e) =>
                  setApp((prev) => ({ ...prev, customPrompt: e.target.value }))
                }
                rows={2}
                placeholder={
                  app.mode === 'texture'
                    ? 'Например: тёмный орех с матовым лаком...'
                    : 'Например: минималистичный льняной диван бежевого цвета...'
                }
                className="w-full px-3 py-2 text-xs bg-[#f5f4ef]/60 border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#2b2a27] resize-none"
              />
              {(isDrawingShape || app.objectShape) && (
                <div className="mt-2 p-2.5 rounded-sm bg-[#f5f4ef]/80 border border-[#d6d3c9] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShapeToolType('rect');
                          if (app.objectShape) {
                            setApp((prev) =>
                              prev.objectShape
                                ? { ...prev, objectShape: { ...prev.objectShape, type: 'rect' } }
                                : prev,
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[11px] rounded-sm border flex items-center gap-1 transition-colors ${
                          (app.objectShape?.type ?? shapeToolType) === 'rect'
                            ? 'bg-[#0284c7] text-white border-[#0284c7]'
                            : 'bg-white text-[#2b2a27] border-[#d6d3c9]'
                        }`}
                      >
                        <Square size={11} />
                        Прямоугольник
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShapeToolType('ellipse');
                          if (app.objectShape) {
                            setApp((prev) =>
                              prev.objectShape
                                ? { ...prev, objectShape: { ...prev.objectShape, type: 'ellipse' } }
                                : prev,
                            );
                          }
                        }}
                        className={`px-2 py-1 text-[11px] rounded-sm border flex items-center gap-1 transition-colors ${
                          (app.objectShape?.type ?? shapeToolType) === 'ellipse'
                            ? 'bg-[#0284c7] text-white border-[#0284c7]'
                            : 'bg-white text-[#2b2a27] border-[#d6d3c9]'
                        }`}
                      >
                        <Circle size={11} />
                        Эллипс
                      </button>
                    </div>
                    {app.objectShape && (
                      <button
                        type="button"
                        onClick={() => {
                          setApp((prev) => ({ ...prev, objectShape: null }));
                          setIsDrawingShape(false);
                        }}
                        className="text-[11px] text-[#78716c] hover:text-[#c25e38] flex items-center gap-0.5"
                        title="Удалить фигуру"
                      >
                        <X size={12} />
                        Сбросить
                      </button>
                    )}
                  </div>
                  {app.objectShape ? (
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <span className="block text-[10px] text-[#78716c] mb-0.5">Ширина</span>
                        <input
                          type="text"
                          value={app.objectShape.widthValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setApp((prev) =>
                              prev.objectShape
                                ? { ...prev, objectShape: { ...prev.objectShape, widthValue: val } }
                                : prev,
                            );
                          }}
                          placeholder="напр. 220 см"
                          className="w-full px-2 py-1 text-xs bg-white border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#0284c7]"
                        />
                      </div>
                      <div>
                        <span className="block text-[10px] text-[#78716c] mb-0.5">Высота</span>
                        <input
                          type="text"
                          value={app.objectShape.heightValue}
                          onChange={(e) => {
                            const val = e.target.value;
                            setApp((prev) =>
                              prev.objectShape
                                ? { ...prev, objectShape: { ...prev.objectShape, heightValue: val } }
                                : prev,
                            );
                          }}
                          placeholder="напр. 90 см"
                          className="w-full px-2 py-1 text-xs bg-white border border-[#d6d3c9] rounded-sm focus:outline-none focus:border-[#0284c7]"
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#78716c]">
                      Выделите фигурой место заменяемого предмета на фото.
                    </p>
                  )}
                </div>
              )}
            </div>
            {/* Aspect Ratio */}
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                Пропорции кадра
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {ASPECT_RATIOS.map((ratio) => (
                  <button
                    key={ratio.value}
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({ ...prev, aspectRatio: ratio.value }))
                    }
                    className={`px-2 py-1.5 text-xs rounded-sm border transition-colors ${
                      app.aspectRatio === ratio.value
                        ? 'bg-[#2b2a27] text-white border-[#2b2a27]'
                        : 'bg-white text-[#2b2a27] border-[#e5e3da] hover:border-[#2b2a27]'
                    }`}
                  >
                    {ratio.label}
                  </button>
                ))}
              </div>
            </div>
            {/* Extra Scene Options */}
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                Дополнительно
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setApp((prev) => ({ ...prev, addPeople: !prev.addPeople }))
                  }
                  className={`px-2.5 py-2 text-xs rounded-sm border transition-colors flex items-center justify-between gap-1 ${
                    app.addPeople
                      ? 'border-[#c25e38] bg-[#c25e38]/10 text-[#2b2a27] font-medium'
                      : 'border-[#e5e3da] bg-white text-[#2b2a27] hover:border-[#2b2a27]'
                  }`}
                >
                  <span className="truncate min-w-0">Добавить людей</span>
                  {app.addPeople && (
                    <Check size={12} className="text-[#c25e38] shrink-0" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setApp((prev) => ({
                      ...prev,
                      addWindowView: !prev.addWindowView,
                    }))
                  }
                  className={`px-2.5 py-2 text-xs rounded-sm border transition-colors flex items-center justify-between gap-1 ${
                    app.addWindowView
                      ? 'border-[#c25e38] bg-[#c25e38]/10 text-[#2b2a27] font-medium'
                      : 'border-[#e5e3da] bg-white text-[#2b2a27] hover:border-[#2b2a27]'
                  }`}
                >
                  <span className="truncate min-w-0">Фон за окном</span>
                  {app.addWindowView && (
                    <Check size={12} className="text-[#c25e38] shrink-0" />
                  )}
                </button>
              </div>
            </div>
            {/* Generation Count */}
            <div>
              <label className="block text-[10px] uppercase tracking-[0.14em] font-semibold text-[#78716c] mb-1.5">
                Количество вариантов
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {([1, 2, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() =>
                      setApp((prev) => ({ ...prev, generationCount: cnt }))
                    }
                    className={`px-2 py-1.5 text-xs rounded-sm border transition-colors ${
                      app.generationCount === cnt
                        ? 'bg-[#2b2a27] text-white border-[#2b2a27]'
                        : 'bg-white text-[#2b2a27] border-[#e5e3da] hover:border-[#2b2a27]'
                    }`}
                  >
                    {cnt} {cnt === 1 ? 'вариант' : 'варианта'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* Sticky Primary CTA */}
          <div className="sticky bottom-0 p-4 bg-white border-t border-[#e5e3da] space-y-2">
            <button
              type="button"
              onClick={handleCleanArtifacts}
              disabled={isGenerating || (!activeResult && !app.baseMedia)}
              className="w-full py-2 px-3 bg-[#f5f4ef] hover:bg-[#ebe9e1] disabled:opacity-50 text-[#2b2a27] border border-[#d6d3c9] text-xs font-medium rounded-sm transition-colors flex items-center justify-center gap-1.5"
              title="Очистить текущий результат (или исходное фото) от артефактов и искажений"
            >
              <Wand2 size={14} className="text-[#c25e38]" />
              Убрать артефакты и дефекты ({app.generationCount}x)
            </button>
            <button
              type="button"
              onClick={handleEnhanceTexturesAndLight}
              disabled={isGenerating || !app.baseMedia}
              className="w-full py-2 px-3 bg-[#f5f4ef] hover:bg-[#ebe9e1] disabled:opacity-50 text-[#2b2a27] border border-[#d6d3c9] text-xs font-medium rounded-sm transition-colors flex items-center justify-center gap-1.5"
            >
              <Sun size={14} className="text-[#c25e38]" />
              Улучшить текстуры и свет ({app.generationCount}x)
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !app.baseMedia}
              className="w-full py-2.5 px-4 bg-[#c25e38] hover:bg-[#a94e2c] disabled:bg-[#d6d3c9] text-white text-xs font-semibold uppercase tracking-[0.1em] rounded-sm transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles size={15} />
              {isGenerating
                ? `Генерация (${app.generationCount}x)...`
                : app.mode === 'texture'
                ? `Применить текстуру (${app.generationCount}x)`
                : app.mode === 'object'
                ? `Заменить предмет (${app.generationCount}x)`
                : app.mode === 'lighting'
                ? `Изменить свет (${app.generationCount}x)`
                : app.mode === 'zone'
                ? `Изменить зону (${app.generationCount}x)`
                : `Сделать рендер (${app.generationCount}x)`}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
export default App;
