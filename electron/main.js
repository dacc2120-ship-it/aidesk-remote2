const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
let robot;

try {
  // robotjs is required for mouse/keyboard control
  robot = require('robotjs');
} catch (e) {
  console.warn("RobotJS not found. Input simulation will not work. (Did you run electron-rebuild?)");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Check if we are running in development or production (EXE)
  const isDev = !app.isPackaged;

  if (isDev) {
    // In Dev: Load from Vite Dev Server
    const startUrl = process.env.ELECTRON_START_URL || 'http://localhost:5173';
    win.loadURL(startUrl).catch((err) => {
        console.log("React server not ready yet. Retrying...");
        setTimeout(() => win.loadURL(startUrl), 1000);
    });
    // Open DevTools in dev mode
    // win.webContents.openDevTools();
  } else {
    // In Production (EXE): Load from local build file
    // 'build' is the outDir from vite.config.ts
    // We navigate up from 'electron/' folder to root, then into 'build/'
    win.loadFile(path.join(__dirname, '../build/index.html'));
  }
}

// Helper to map Browser DOM keys to RobotJS keys
function mapWebKeyToRobotKey(key) {
    if (!key) return null;
    const k = key.toLowerCase();
    
    // Map Special Keys
    const map = {
        'arrowup': 'up',
        'arrowdown': 'down',
        'arrowleft': 'left',
        'arrowright': 'right',
        'enter': 'enter',
        'escape': 'escape',
        'backspace': 'backspace',
        'delete': 'delete',
        'tab': 'tab',
        ' ': 'space',
        'meta': 'command',
        'alt': 'alt',
        'control': 'control',
        'shift': 'shift',
        'capslock': 'capslock'
    };

    if (map[k]) return map[k];
    
    // Simple characters (a-z, 0-9)
    if (k.length === 1) return k;
    
    return null;
}

app.whenReady().then(() => {
  createWindow();

  // --- IPC HANDLERS FOR REMOTE CONTROL ---
  
  ipcMain.on('move-mouse', (event, { x, y }) => {
    if (robot) {
        try {
            const screen = robot.getScreenSize();
            // Ensure coordinates are safe
            const safeX = Math.max(0, Math.min(x * screen.width, screen.width));
            const safeY = Math.max(0, Math.min(y * screen.height, screen.height));
            robot.moveMouse(safeX, safeY);
        } catch (e) { console.error("Mouse move error", e); }
    }
  });

  ipcMain.on('click-mouse', (event, { button }) => {
    if (robot) {
        try {
            // robotjs uses "left", "right", "middle"
            robot.mouseClick(button || "left");
        } catch (e) { console.error("Mouse click error", e); }
    }
  });

  ipcMain.on('type-key', (event, { key }) => {
    if (robot) {
        try {
            const robotKey = mapWebKeyToRobotKey(key);
            if (robotKey) {
                robot.keyTap(robotKey);
            }
        } catch (err) {
            console.error("Failed to type key:", key, err);
        }
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});