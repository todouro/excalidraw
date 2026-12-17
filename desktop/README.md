# Excalidraw Offline for Windows

This desktop edition packages the Excalidraw app into a local Electron shell. The app is served from a loopback-only local server and outbound HTTP(S) requests are blocked by the desktop shell.

## Build

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --dir excalidraw-app build:app:offline
npm install --prefix desktop
npm run --prefix desktop dist:win
```

The Windows installer and portable executable are written to `desktop/dist/`.

## Offline behaviour

- Drawings, app preferences, and libraries stay in local browser storage.
- Import and export use local files.
- Collaboration, cloud sharing, Excalidraw+ export, AI integrations, and remote font providers are disabled in the offline build.
- External HTTP(S) requests are blocked by the desktop shell.
- The app does not require a browser window or an account.

The first build requires internet access to install dependencies. The resulting application itself runs locally.
