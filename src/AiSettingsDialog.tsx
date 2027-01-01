import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X, Eye, EyeOff, Sparkles } from 'lucide-react';
import { AiSettings, AiProvider, IMAGE_MODELS, ImageModel, LocalInstallProgress, LocalQuality, Resolution, Studio } from './studioApi';

type Props = { settings: AiSettings; onSaved: (settings: AiSettings) => void; onClose: () => void };

export function AiSettingsDialog({ settings, onSaved, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [provider, setProvider] = useState<AiProvider>(settings.provider);
  const [localQuality, setLocalQuality] = useState<LocalQuality>(settings.localQuality);
  const [model, setModel] = useState(settings.model);
  const [resolution, setResolution] = useState(settings.resolution);
  const [key, setKey] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState('');
  const [error, setError] = useState('');
  const [localReady, setLocalReady] = useState(settings.localReady);
  const [localVisionReady, setLocalVisionReady] = useState(settings.localVisionReady);
  const [localAdvancedReady, setLocalAdvancedReady] = useState(settings.localAdvancedReady);
  const [installing, setInstalling] = useState(false);
  const [localProgress, setLocalProgress] = useState<LocalInstallProgress>({ phase: 'Подготовка', downloaded: settings.localDownloaded, total: settings.localTotal });

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const unsubscribe = Studio.settings.onLocalInstallProgress(setLocalProgress);
    return () => { unsubscribe(); element?.close(); };
  }, []);

  async function save(removeKey = false) {
    setBusy(true);
    setError('');
    try {
      const next = await Studio.settings.save({ model, resolution, provider, localQuality, key: key.trim(), removeKey });
      onSaved(next);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить настройки.');
    } finally {
      setBusy(false);
    }
  }

  async function prepareLocal(advanced = false) {
    setInstalling(true);
    setError('');
    setLocalProgress({ phase: 'Подготовка', downloaded: advanced ? settings.localAdvancedDownloaded : settings.localDownloaded, total: advanced ? settings.localAdvancedTotal : settings.localTotal });
    try {
      const next = await Studio.settings.installLocal(advanced);
      setLocalReady(next.localReady);
      setLocalVisionReady(next.localVisionReady);
      setLocalAdvancedReady(next.localAdvancedReady);
      setLocalProgress({ phase: 'Локальный ИИ готов', downloaded: advanced ? next.localAdvancedDownloaded : next.localDownloaded, total: advanced ? next.localAdvancedTotal : next.localTotal });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось подготовить локальный ИИ.');
    } finally {
      setInstalling(false);
    }
  }

  async function checkConnection() {
    setChecking(true);
    setError('');
    setConnectionMessage('');
    try {
      const result = await Studio.settings.check({ key: key.trim(), model });
      setConnectionMessage(provider === 'local'
        ? 'API-ключ для сканирования принят Google. Локальная генерация работает отдельно.'
        : result.modelListed
        ? 'Ключ принят Google, модель найдена. Доступ к генерации изображений определяется платной квотой API-проекта.'
        : 'Ключ принят Google. Проверьте доступ к выбранной модели в разделе тарифов и лимитов.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось проверить соединение.');
    } finally {
      setChecking(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onCancel={(event) => { event.preventDefault(); if (!busy && !installing) onClose(); }}
      className="m-auto w-[min(94vw,470px)] max-h-[92vh] overflow-y-auto rounded-lg border border-[#d6d3c9] bg-white p-0 shadow-xl backdrop:bg-[#2b2a27]/45"
      aria-labelledby="ai-settings-title"
    >
      <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-[#e5e3da]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#c25e38]/10 text-[#c25e38]"><Sparkles size={20} /></span>
            <div>
              <h2 id="ai-settings-title" className="text-base font-semibold text-[#2b2a27]">Настройки ИИ</h2>
              <p className="text-xs text-[#78716c]">Выбор способа генерации</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={busy || installing} className="rounded p-1 text-[#78716c] hover:bg-[#f5f4ef]" aria-label="Закрыть настройки"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-5 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#2b2a27]">Модель и подключение</label>
            <div className="grid grid-cols-2 gap-2">
              {([{ value: 'local', title: 'Локально', description: 'FLUX.2 / FLUX 3 · без API' }, { value: 'gemini', title: 'Google Gemini', description: 'Nano Banana · платный API' }] as const).map((option) => (
                <button key={option.value} type="button" disabled={installing} onClick={() => { setProvider(option.value); setConnectionMessage(''); }} className={`rounded-md border p-3 text-left ${provider === option.value ? 'border-[#c25e38] bg-[#c25e38]/8' : 'border-[#d6d3c9] hover:border-[#c25e38]'}`} aria-pressed={provider === option.value}>
                  <span className="block text-sm font-semibold">{option.title}</span><span className="block mt-1 text-[11px] leading-relaxed text-[#78716c]">{option.description}</span>
                </button>
              ))}
            </div>
            {provider === 'local' && (
              <div className="mt-3 rounded-md border border-[#d6d3c9] bg-[#f5f4ef] p-3">
                <p className="text-xs font-semibold text-[#2b2a27]">{localReady && localVisionReady ? 'Генерация и распознавание готовы' : localReady ? 'Генерация готова, требуется распознавание' : 'Требуется подготовка моделей'}</p>
                <p className="my-1.5 text-xs leading-relaxed text-[#78716c]">Генерация, распознавание материалов и контуров работают на компьютере без API-ключа.</p>
                <label className="mt-3 block text-xs font-semibold text-[#2b2a27]">Качество локальной генерации</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {([{ value: 'advanced', title: 'FLUX 3 Image Klein', description: 'Максимум качества · до 1920 px · дольше', wide: true }, { value: 'quality', title: 'FLUX.2 — детально', description: 'До 1920 px, улучшенное сохранение интерьера', wide: false }, { value: 'fast', title: 'FLUX.2 — быстро', description: 'До 1024 px, черновые варианты', wide: false }] as const).map((option) => (
                    <button type="button" key={option.value} disabled={installing} aria-pressed={localQuality === option.value} onClick={() => setLocalQuality(option.value)} className={`rounded-sm border p-2 text-left ${option.wide ? 'col-span-2 ' : ''}${localQuality === option.value ? 'border-[#c25e38] bg-[#c25e38]/8' : 'border-[#d6d3c9] bg-white hover:border-[#c25e38]'}`}>
                      <span className="block text-xs font-semibold">{option.title}</span><span className="mt-1 block text-[11px] leading-relaxed text-[#78716c]">{option.description}</span>
                    </button>
                  ))}
                </div>
                {localQuality === 'advanced' && <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-[#78716c]">
                  <p>{localAdvancedReady ? 'Модель FLUX 3 установлена.' : 'Для FLUX 3 потребуется дополнительно 3,51 ГБ.'} Используется до 10 изображений за генерацию.</p>
                  <p>FLUX Kommunity License допускает коммерческое использование результатов при выполнении её условий, включая совокупную годовую выручку ниже $5 млн и проверку результатов перед передачей.</p>
                  <button type="button" onClick={() => void Studio.settings.openFlux3License().catch((err) => setError(String(err)))} className="flex items-center gap-1 font-medium text-[#a94e2c] hover:underline">Полные условия лицензии <ExternalLink size={11} /></button>
                  {localReady && localVisionReady && !localAdvancedReady && !installing && <button type="button" onClick={() => void prepareLocal(true)} className="rounded-sm bg-[#c25e38] px-3 py-2 text-xs font-semibold text-white">Загрузить FLUX 3 (3,51 ГБ)</button>}
                </div>}
                {(!localReady || !localVisionReady) && !installing && <button type="button" onClick={() => void prepareLocal()} className="rounded-sm bg-[#c25e38] px-3 py-2 text-xs font-semibold text-white">{localReady ? 'Подготовить распознавание' : 'Подготовить локальный ИИ (9,3 ГБ)'}</button>}
                {installing && <div><p className="text-xs font-medium">{localProgress.phase} · {localProgress.total ? Math.floor(localProgress.downloaded / localProgress.total * 100) : 0}%</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e5e3da]"><div className="h-full bg-[#c25e38]" style={{ width: `${localProgress.total ? localProgress.downloaded / localProgress.total * 100 : 0}%` }} /></div><button type="button" onClick={() => void Studio.settings.cancelLocalInstall()} className="mt-2 text-xs font-medium text-[#a94e2c] hover:underline">Остановить загрузку</button></div>}
              </div>
            )}
          </div>
          {provider === 'gemini' && <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#2b2a27]" htmlFor="gemini-key">API-ключ Gemini</label>
            <div className="flex items-center rounded-md border border-[#d6d3c9] bg-white focus-within:border-[#c25e38]">
              <input
                id="gemini-key"
                type={visible ? 'text' : 'password'}
                value={key}
                onChange={(event) => { setKey(event.target.value); setConnectionMessage(''); }}
                placeholder={settings.hasKey ? 'Ключ уже сохранён' : 'Вставьте API-ключ'}
                autoComplete="off"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm outline-none"
              />
              <button type="button" onClick={() => setVisible(!visible)} className="mx-1 rounded p-1.5 text-[#78716c] hover:bg-[#f5f4ef]" aria-label={visible ? 'Скрыть ключ' : 'Показать ключ'}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" onClick={() => void Studio.settings.openKeyPage().catch((err) => setError(String(err)))} className="flex items-center gap-1.5 text-xs font-medium text-[#a94e2c] hover:underline">Получить ключ <ExternalLink size={12} /></button>
              <button type="button" onClick={() => void Studio.settings.openBillingPage().catch((err) => setError(String(err)))} className="flex items-center gap-1.5 text-xs font-medium text-[#a94e2c] hover:underline">Подключить оплату <ExternalLink size={12} /></button>
              <button type="button" onClick={() => void Studio.settings.openRateLimitPage().catch((err) => setError(String(err)))} className="flex items-center gap-1.5 text-xs font-medium text-[#a94e2c] hover:underline">Тариф и лимиты <ExternalLink size={12} /></button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#78716c]">Генерация изображений Nano Banana через Gemini API доступна на платном тарифе. Анализ фотографий может использовать бесплатную квоту совместимых моделей. Ключ хранится в защищённом хранилище Windows.</p>
            <button type="button" onClick={() => void checkConnection()} disabled={busy || checking || (!key.trim() && !settings.hasKey)} className="mt-3 rounded-sm border border-[#d6d3c9] px-3 py-1.5 text-xs font-medium hover:border-[#c25e38] disabled:opacity-50">{checking ? 'Проверяю…' : 'Проверить подключение'}</button>
            {connectionMessage && <p role="status" className="mt-2 rounded-sm border border-green-200 bg-green-50 p-2 text-xs text-green-800">{connectionMessage}</p>}
            {settings.keyError && <p className="mt-2 text-xs text-[#a94e2c]">{settings.keyError}</p>}
          </div>}

          {provider === 'gemini' && <><div>
            <label className="block text-xs font-semibold mb-1.5 text-[#2b2a27]" htmlFor="model-select">Модель генерации</label>
            <select id="model-select" value={model} onChange={(event) => { const next = event.target.value as ImageModel; setModel(next); setConnectionMessage(''); if (next === 'gemini-3.1-flash-lite-image') setResolution('1K'); }} className="w-full rounded-md border border-[#d6d3c9] px-3 py-2.5 text-sm bg-white focus:outline-[#c25e38]">
              {IMAGE_MODELS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
            <p className="mt-1.5 text-[11px] text-[#78716c]">Разбиение на слои выполняется моделью Nano Banana 3.</p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#2b2a27]">Разрешение генерации</label>
            <div className="grid grid-cols-3 gap-2">
              {(['1K', '2K', '4K'] as const).map((value) => (
                <button type="button" key={value} onClick={() => setResolution(value)} disabled={model === 'gemini-3.1-flash-lite-image' && value !== '1K'} aria-pressed={value === resolution} className={`rounded-md border px-3 py-2 text-xs font-medium disabled:opacity-35 ${value === resolution ? 'border-[#c25e38] bg-[#c25e38]/10 text-[#a94e2c]' : 'border-[#d6d3c9] text-[#2b2a27] hover:border-[#c25e38]'}`}>{value}</button>
              ))}
            </div>
          </div></>}

          {provider === 'gemini' && settings.hasKey && !settings.encrypted && <p className="text-xs text-[#a94e2c]">Защищённое хранилище сейчас недоступно. Ключ действует до закрытия приложения.</p>}
          {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#e5e3da] px-5 py-3.5">
          <div>{provider === 'gemini' && settings.hasKey && <button type="button" onClick={() => void save(true)} disabled={busy} className="text-xs text-[#a94e2c] hover:underline">Удалить ключ</button>}</div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} disabled={busy || installing} className="rounded-md border border-[#d6d3c9] px-3 py-2 text-xs font-medium text-[#2b2a27] hover:bg-[#f5f4ef]">Отмена</button>
            <button type="submit" disabled={busy || installing || (provider === 'local' && (!localReady || (localQuality === 'advanced' && !localAdvancedReady)))} className="rounded-md bg-[#c25e38] px-4 py-2 text-xs font-semibold text-white hover:bg-[#a94e2c] disabled:opacity-50">{busy ? 'Сохранение…' : 'Сохранить'}</button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
