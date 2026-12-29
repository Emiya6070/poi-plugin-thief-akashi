'use strict';

const path = require('node:path');
const CHANNEL = 'poi-plugin-thief-akashi:display';
const MIN_WIDTH = 280;
const MIN_HEIGHT = 90;

function popupSize(settings) {
  const size = settings.readPopupSize();
  if (Number.isInteger(size?.width) && size.width >= MIN_WIDTH &&
      Number.isInteger(size.height) && size.height >= MIN_HEIGHT) {
    return { width: size.width, height: size.height };
  }
  return { width: 440, height: 160 };
}

function createPopup(runtime, settings, BrowserWindow) {
  let popup = null;
  let tick = null;
  let unsubscribeRuntime = null;
  let unsubscribeSettings = null;
  let resizeTimer = null;
  let size;
  const flushSize = () => {
    if (!resizeTimer) return;
    clearTimeout(resizeTimer);
    resizeTimer = null;
    settings.savePopupSize(size);
  };
  const send = () => {
    if (popup && !popup.isDestroyed()) {
      popup.webContents.send(CHANNEL, { state: runtime.read(), settings: settings.read() });
    }
  };
  const cleanup = () => {
    flushSize();
    clearInterval(tick);
    unsubscribeRuntime?.();
    unsubscribeSettings?.();
    tick = unsubscribeRuntime = unsubscribeSettings = null;
    popup = null;
  };
  return {
    open() {
      if (popup) {
        if (popup.isMinimized()) popup.restore();
        popup.show();
        popup.focus();
        return;
      }
      size = popupSize(settings);
      popup = new BrowserWindow({
        title: '明石小偷', ...size, minWidth: MIN_WIDTH, minHeight: MIN_HEIGHT,
        show: false, autoHideMenuBar: true, backgroundColor: '#20262d',
        webPreferences: {
          preload: path.join(__dirname, 'popup-preload.js'),
          nodeIntegration: false, contextIsolation: true, sandbox: false,
        },
      });
      popup.setMenu(null);
      // Windows can round odd dimensions up when centering a new window at high DPI.
      popup.setSize(size.width, size.height);
      popup.on('resize', () => {
        if (!popup || popup.isDestroyed()) return;
        const { width, height } = popup.getNormalBounds();
        if (width === size.width && height === size.height) return;
        size = { width, height };
        // poi writes its entire config synchronously. Save once after dragging.
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(flushSize, 250);
      });
      popup.webContents.on('did-finish-load', send);
      popup.once('ready-to-show', () => { popup?.show(); });
      popup.on('closed', cleanup);
      unsubscribeRuntime = runtime.subscribe(send);
      unsubscribeSettings = settings.subscribe(send);
      tick = setInterval(send, 1000);
      popup.loadFile(path.join(__dirname, 'popup.html')).catch(error => {
        console.error('[明石小偷] 窗口加载失败', error);
        popup?.close();
      });
    },
    close() {
      flushSize();
      popup?.close();
    },
  };
}

module.exports = { createPopup, CHANNEL };
