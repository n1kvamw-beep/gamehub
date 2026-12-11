// GameHub para Windows: uma janela que abre o site online.
// Atualizações do site chegam sozinhas (não é preciso reinstalar).
const { app, BrowserWindow, shell, Menu } = require("electron");

const SITE = "https://gamehub-five-henna.vercel.app";

// O emulador de PS2 precisa de memória partilhada (SharedArrayBuffer).
app.commandLine.appendSwitch("enable-features", "SharedArrayBuffer");
// Deixa o som e o vídeo das salas arrancarem sem clique prévio.
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    backgroundColor: "#0b0d0f",
    title: "GameHub",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true },
  });

  win.loadURL(SITE);

  // Links para outros sites abrem no navegador, não dentro da app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(SITE)) return { action: "allow" };
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Sem internet: mostra uma mensagem simples em vez de ecrã branco.
  win.webContents.on("did-fail-load", (_e, code, _desc, _url, isMain) => {
    if (!isMain || code === -3) return;
    win.loadURL(
      "data:text/html;charset=utf-8," +
        encodeURIComponent(
          '<body style="background:#0b0d0f;color:#e8ece9;font-family:sans-serif;display:grid;place-items:center;height:100vh;margin:0;text-align:center">' +
            "<div><h2>Sem ligação</h2><p>Liga-te à internet e tenta de novo.</p>" +
            '<button onclick="location.href=\'' + SITE + '\'" style="padding:10px 20px;border:0;border-radius:8px;background:#2fc977;color:#0b0d0f;font-size:16px;cursor:pointer">Tentar de novo</button></div></body>',
        ),
    );
  });

  // F11 = ecrã inteiro, F5 = recarregar.
  win.webContents.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.key === "F5") { win.reload(); e.preventDefault(); }
  });
}

Menu.setApplicationMenu(null);
app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
