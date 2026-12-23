const { app, BrowserWindow, nativeTheme } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const http = require('http');

const SERVER_PORT = process.env.PRISMFLOW_PORT || '3000';
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;

let mainWindow = null;
let serverProc = null;

function waitForServer(url, retries = 40) {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const ping = () => {
      attempts++;
      http
        .get(`${url}/api/capabilities`, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (attempts >= retries) {
            reject(new Error('Local transcoding backend failed to start'));
          } else {
            setTimeout(ping, 250);
          }
        });
    };
    ping();
  });
}

function startLocalMediaServer() {
  const isPackaged = app.isPackaged;
  const rootDir = isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
  const bundledFfmpegDir = path.join(rootDir, 'bin');

  const env = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: SERVER_PORT,
    PATH: `${bundledFfmpegDir}${path.delimiter}${process.env.PATH || ''}`,
  };

  // Start the bundled Node/Express FFmpeg server locally for 100% offline Windows GPU acceleration
  serverProc = spawn(process.execPath, [path.join(rootDir, 'server.ts')], {
    cwd: rootDir,
    env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
    stdio: 'ignore',
    windowsHide: true,
  });
}

async function createWindow() {
  nativeTheme.themeSource = 'dark';

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1024,
    minHeight: 680,
    title: 'PrismFlow',
    backgroundColor: '#0B0D11',
    icon: path.resolve(__dirname, '../public/pwa-512x512.png'),
    autoHideMenuBar: true,
    titleBarStyle: 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  try {
    await waitForServer(SERVER_URL);
    await mainWindow.loadURL(SERVER_URL);
  } catch {
    await mainWindow.loadFile(path.resolve(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  startLocalMediaServer();
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (serverProc && !serverProc.killed) {
    serverProc.kill();
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
