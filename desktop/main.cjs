const { app, BrowserWindow, session } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

let server;
let localOrigin;

const getAppDirectory = () =>
  app.isPackaged
    ? path.join(process.resourcesPath, "app")
    : path.resolve(__dirname, "../excalidraw-app/build");

const startLocalServer = (root) =>
  new Promise((resolve, reject) => {
    server = http.createServer((request, response) => {
      let pathname;

      try {
        pathname = decodeURIComponent(
          new URL(request.url, "http://127.0.0.1").pathname,
        );
      } catch {
        response.writeHead(400).end("Bad request");
        return;
      }

      const requestedPath = path.resolve(root, "." + pathname);
      if (
        requestedPath !== root &&
        !requestedPath.startsWith(root + path.sep)
      ) {
        response.writeHead(403).end("Forbidden");
        return;
      }

      let filePath = requestedPath;
      try {
        if (fs.statSync(filePath).isDirectory()) {
          filePath = path.join(filePath, "index.html");
        }
      } catch {
        // Fall through to the SPA entry point for client-side routes.
      }

      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        filePath = path.join(root, "index.html");
      }

      const contentType =
        MIME_TYPES[path.extname(filePath).toLowerCase()] ||
        "application/octet-stream";

      response.writeHead(200, {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": path.basename(filePath) === "index.html"
          ? "no-cache"
          : "public, max-age=31536000, immutable",
      });

      fs.createReadStream(filePath)
        .on("error", () => {
          if (!response.headersSent) {
            response.writeHead(500);
          }
          response.end("Unable to read application asset");
        })
        .pipe(response);
    });

    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      localOrigin = `http://127.0.0.1:${address.port}`;
      resolve(localOrigin);
    });
  });

const createWindow = async () => {
  const root = getAppDirectory();
  if (!fs.existsSync(path.join(root, "index.html"))) {
    throw new Error(
      "The offline app build is missing. Build excalidraw-app before packaging the desktop app.",
    );
  }

  if (!localOrigin) {
    await startLocalServer(root);
  }

  // The desktop edition is deliberately network-isolated. Only its own
  // loopback origin is allowed; drawing data remains in local browser storage.
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*"] },
    (details, callback) => {
      callback({ cancel: !details.url.startsWith(localOrigin + "/") });
    },
  );

  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 620,
    show: false,
    title: "Excalidraw Offline",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.setMenuBarVisibility(false);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(localOrigin + "/")) {
      event.preventDefault();
    }
  });
  window.once("ready-to-show", () => window.show());
  await window.loadURL(localOrigin);
};

app.whenReady().then(createWindow).catch((error) => {
  console.error("Unable to start Excalidraw Offline:", error);
  app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow().catch((error) => {
      console.error("Unable to reopen Excalidraw Offline:", error);
      app.quit();
    });
  }
});

app.on("before-quit", () => {
  server?.close();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
