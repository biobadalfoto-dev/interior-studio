# Interior Studio / Студия Интерьера

A Windows desktop editor for AI-assisted editing of interior design photographs and architectural renders.

## Features

- Replace materials, textures and interior objects with text instructions and reference images.
- Explore lighting changes, targeted area edits, cleanup and image enhancement.
- Compare original and edited images; keep editing history and export results.
- Inspect and compose image layers.
- Choose a cloud Gemini provider or configure supported local AI components.

The interface is in Russian. The desktop application uses Electron, React, TypeScript and Vite. Optional local inference uses third-party runtimes and models; their downloads and licenses are separate from the application's code. The Gemini option requires a user-provided API key and may incur provider charges. Images are sent to Gemini when that provider is selected. Local model availability and GPU requirements depend on the selected model and hardware.

## Build from source (Windows x64)

Use a current Node.js release compatible with this project's Vite/Electron versions and npm. From the project directory:

```powershell
npm ci
npm run check
npm run build
npm start
```

To create a Windows NSIS installer:

```powershell
npm run package
```

The build configuration writes the installer to `release/InteriorStudio-Setup-1.2.0.exe`.

## Configuration

Open AI settings in the app and either provide your own Gemini API key or configure the local engine. Do not commit API keys, user settings, downloaded model weights, private interior images or generated customer data to source control. Model IDs and availability can change with the provider.

## Project layout

- `src/` — renderer UI, editing workflow and comparison views.
- `desktop/` — Electron main/preload processes, local storage, provider integration, and model installation helpers.
- `build/` — application icon assets.

## Licensing

The application source code is licensed under the MIT License (see [LICENSE](LICENSE)). Third-party packages, runtimes and model weights remain subject to their own licenses. See the upstream model and runtime pages before installing or redistributing them.
