import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Gamepad2,
  Search,
  Plus,
  Library,
  Heart,
  Clock3,
  Settings,
  Menu,
  X,
  Upload,
  Play,
  Maximize,
  Minimize,
  ExternalLink,
  RotateCcw,
  ArrowLeft,
  Trash2,
  Pencil,
  Star,
  Github,
  Link as LinkIcon,
  Gamepad,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Download,
  LogIn,
  LogOut,
  UserRound,
  Smartphone,
  Users,
  Globe,
} from "lucide-react";
import { newPadCode } from "./pad";
import { lookupMeta, cleanName } from "./meta";
import { fastBlob } from "./fastfetch";
import { setPlaying } from "./activity";
import {
  filesFromUpload,
  makePlayableDocument,
  isRomGame,
  isRomPath,
  coreFor,
  guessPlatform,
  EMU_CORES,
} from "./importer";
import GameSocial from "./Social";
import RankingPanel from "./Ranking";
import ProfilePanel from "./Profile";
import PadHost from "./PadHost";
import OnlineHost from "./OnlineHost";
import NewsBell from "./NewsBell";
import NotifyPrompt from "./NotifyPrompt";
import { publishNews } from "./news";
import RoomGuest from "./RoomGuest";
import Avatar from "./Avatar";
import PeoplePanel from "./People";
import PadController from "./PadController";
import { registerPlay } from "./social";
import { saveRemoteGame, deleteRemoteGame, downloadRemoteGame } from "./admin";
import { signIn, signUp, signOut, loadUser, onAuth, type AuthUser } from "./auth";
import AdminPanel from "./AdminPanel";
import { fetchRemoteGames, loadRemoteGameFiles, setRemoteMeta, setFavorite, remoteFileUrl } from "./remote";
import type { Game, GameFile, Visibility } from "./types";

type View =
  | "home"
  | "library"
  | "favorites"
  | "recent"
  | "detail"
  | "player"
  | "settings"
  | "ranking"
  | "profile"
  | "pad"
  | "people"
  | "room";
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
const blank = {
  name: "",
  description: "",
  category: "Indie",
  genre: "Ação",
  platform: "HTML5",
  isPublic: true,
  visibility: "public" as Visibility,
};
export default function App() {
  const [games, setGames] = useState<Game[]>([]);
  const padParam = useMemo(() => new URLSearchParams(location.search).get("comando") ?? "", []);
  const roomParam = useMemo(() => new URLSearchParams(location.search).get("sala") ?? "", []);
  const [view, setView] = useState<View>(roomParam ? "room" : padParam ? "pad" : "home");
  const [roomOn, setRoomOn] = useState(false);
  const [roomShow, setRoomShow] = useState(false);
  const tvMode = useMemo(() => new URLSearchParams(location.search).get("tv") === "1", []);
  const [padCode] = useState(newPadCode);
  const [padOn, setPadOn] = useState(tvMode);
  const [padShow, setPadShow] = useState(tvMode);
  useEffect(() => {
    document.body.classList.toggle("tv-mode", padOn);
    return () => document.body.classList.remove("tv-mode");
  }, [padOn]);
  const [selected, setSelected] = useState<Game | null>(null);
  const [profileName, setProfileName] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [genre, setGenre] = useState("Todos");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(blank);
  const [pendingFiles, setPendingFiles] = useState<GameFile[]>([]);
  const [cover, setCover] = useState("");
  const [metaMsg, setMetaMsg] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ text: string; pct: number } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [playUrl, setPlayUrl] = useState("");
  const [blobUrls, setBlobUrls] = useState<string[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sourceUrl, setSourceUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [liveHref, setLiveHref] = useState("");
  const [importMode, setImportMode] = useState<"files" | "url" | "github" | "live">("files");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [user, setUser] = useState<AuthUser>(null);
  const isAdmin = user?.role === "admin";
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [authName, setAuthName] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  async function refresh() {
    let online: Game[] = [];
    try {
      online = await fetchRemoteGames();
    } catch {
      setError("Não foi possível carregar os jogos online.");
    }
    setGames(online);
    return online;
  }
  useEffect(() => {
    if (view === "player" && selected) {
      setPlaying({
        uid: user?.id ?? null,
        user: user ? user.displayName || user.username : "Visitante",
        game: selected.id,
        name: selected.name,
        since: Date.now(),
      });
      return () => setPlaying(null);
    }
  }, [view, selected?.id, user?.id]);
  useEffect(() => {
    refresh().catch(() => setError("Não foi possível carregar os jogos online."));
  }, [user?.id]);
  useEffect(() => {
    if (!isAdmin && view === "settings") setView("home");
  }, [isAdmin, view]);
  useEffect(() => {
    const run = () => {
      loadUser()
        .then(setUser)
        .catch(() => setUser(null));
    };
    run();
    return onAuth(run);
  }, []);
  function openAuth() {
    setAuthName("");
    setAuthPass("");
    setAuthError("");
    setAuthMode("login");
    setAuthOpen(true);
  }
  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      if (authMode === "login") await signIn(authName, authPass);
      else await signUp(authName, authPass);
      setAuthOpen(false);
      setAuthPass("");
    } catch (e) {
      setAuthError(e instanceof Error ? e.message : "Não foi possível entrar.");
    } finally {
      setAuthBusy(false);
    }
  }
  useEffect(() => {
    setIsStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true,
    );
    const onInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      setNotice("GameHub instalado neste dispositivo.");
    };
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator && import.meta.env.PROD) {
      (() => {
        const had = !!navigator.serviceWorker.controller;
        navigator.serviceWorker.addEventListener("controllerchange", () => {
          if (had) location.reload();
        });
        return navigator.serviceWorker.register("/sw.js");
      })().catch(() => setError("Não foi possível ativar o modo de aplicação instalável."));
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  }
  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);
  useEffect(
    () => () => {
      if (playUrl) URL.revokeObjectURL(playUrl);
      blobUrls.forEach(URL.revokeObjectURL);
    },
    [playUrl, blobUrls],
  );

  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && searchInput.current) {
        e.preventDefault();
        searchInput.current.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  function search(value: string) {
    setQuery(value);
    if (value.trim() && !["library", "favorites", "recent"].includes(view)) setView("library");
  }
  const filtered = useMemo(() => {
    // Ignora maiúsculas e acentos ("acao" encontra "Ação").
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = norm(query.trim());
    let list = [...games];
    if (view === "favorites") list = list.filter(g => g.favorite);
    if (view === "recent")
      list = list.filter(g => g.lastPlayed).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
    if (q) list = list.filter(g => norm(g.name).includes(q) || norm(g.description || "").includes(q));
    if (genre !== "Todos") list = list.filter(g => g.genre === genre);
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "oldest") list.sort((a, b) => a.addedAt - b.addedAt);
    if (sort === "newest") list.sort((a, b) => b.addedAt - a.addedAt);
    return list;
  }, [games, view, query, genre, sort]);
  const lastGame = [...games]
    .filter(g => g.lastPlayed)
    .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))[0];
  const recent = [...games].sort((a, b) => b.addedAt - a.addedAt).slice(0, 4);
  const favorites = games.filter(g => g.favorite).slice(0, 4);

  function openAdd() {
    setForm(blank);
    setPendingFiles([]);
    setCover("");
    setEditing(false);
    setError("");
    setImportMode("files");
    setSourceUrl("");
    setGithubUrl("");
    setModal(true);
  }
  function openEdit(game: Game) {
    if (!isAdmin) return;
    setSelected(game);
    setForm({
      name: game.name,
      description: game.description,
      category: game.category,
      genre: game.genre,
      platform: game.platform,
      isPublic: game.isPublic !== false,
      visibility: game.visibility ?? (game.isPublic === false ? "private" : "public"),
    });
    setPendingFiles([]);
    setCover(game.cover || "");
    setEditing(true);
    setError("");
    setModal(true);
  }
  /** Procura nome oficial + capa (como o Emby) pelo nome do ficheiro. */
  async function autoMeta(files: GameFile[], platform: string, onlyEmpty: boolean) {
    const rom =
      files.find(f => /\.(cue|iso|chd|cso|pbp)$/i.test(f.path)) ??
      files.find(f => isRomPath(f.path)) ??
      files[0];
    if (!rom) return;
    setMetaMsg("A procurar nome e capa…");
    const m = await lookupMeta(rom.path, platform);
    if (!m) {
      setMetaMsg("Não encontrei capa. Escolhe a imagem manualmente.");
      setForm(f => (onlyEmpty && f.name ? f : { ...f, name: cleanName(rom.path) }));
      return;
    }
    setForm(f => (onlyEmpty && f.name ? f : { ...f, name: m.title }));
    setCover(c => (onlyEmpty && c ? c : m.cover));
    setMetaMsg("Nome e capa encontrados: " + m.title);
  }
  async function chooseFiles(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError("");
    try {
      const files = await filesFromUpload(list);
      setPendingFiles(files);
      if (isRomGame(files)) {
        const g = guessPlatform(files);
        const plat = g ?? (coreFor(form.platform) ? form.platform : "PSP");
        setForm(f => ({ ...f, platform: plat, visibility: "family" }));
        void autoMeta(files, plat, true);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao ler os ficheiros.");
    } finally {
      setBusy(false);
    }
  }
  /** Jogo que vive noutro site: guarda uma página que o abre dentro do GameHub. */
  function addLive(raw: string) {
    setError("");
    let u: URL;
    try {
      u = new URL(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : "https://" + raw.trim());
    } catch {
      return setError("Introduz um link válido.");
    }
    if (u.protocol !== "https:") return setError("O link tem de começar por https://");
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(u.hostname)}</title><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}a{position:fixed;right:8px;bottom:8px;z-index:9;padding:6px 10px;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;font:12px system-ui;text-decoration:none;opacity:.55}a:hover{opacity:1}</style></head><body><iframe credentialless src="${esc(u.href)}" allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope; clipboard-write; web-share" allowfullscreen></iframe><a href="${esc(u.href)}" target="_blank" rel="noopener">Não abre? Abrir em nova aba</a></body></html>`;
    setPendingFiles([
      { path: "index.html", blob: new Blob([html], { type: "text/html" }), type: "text/html" },
    ]);
    const nice = u.hostname.replace(/^www\./, "").split(".")[0];
    setForm(f => ({ ...f, name: f.name || nice.charAt(0).toUpperCase() + nice.slice(1), platform: "HTML5" }));
  }
  async function importRemote(url: string, github = false) {
    setBusy(true);
    setError("");
    try {
      let normalized = url.trim();
      if (github) {
        const match = normalized.match(/github\.com\/([^/]+)\/([^/#?]+)/i);
        if (!match) throw new Error("Introduz um URL válido de um repositório GitHub.");
        normalized = `https://codeload.github.com/${match[1]}/${match[2].replace(/\.git$/, "")}/zip/refs/heads/`;
        const meta = await fetch(
          `https://api.github.com/repos/${match[1]}/${match[2].replace(/\.git$/, "")}`,
        );
        if (!meta.ok) throw new Error("Não foi possível consultar o repositório. Confirma se é público.");
        const data = await meta.json();
        const zip = await fetch(normalized + data.default_branch);
        if (!zip.ok) throw new Error("Não foi possível descarregar o ZIP do repositório.");
        const blob = await zip.blob();
        const file = new File([blob], "github-game.zip", { type: "application/zip" });
        setPendingFiles(await filesFromUpload([file]));
        if (!form.name) setForm(f => ({ ...f, name: data.name || "" }));
      } else {
        const response = await fetch(normalized);
        if (!response.ok) throw new Error("Não foi possível obter o URL. O servidor pode bloquear CORS.");
        const blob = await response.blob();
        if (blob.type.includes("html") || /\\.html?($|\\?)/i.test(normalized)) {
          const name = normalized.split("/").pop()?.split("?")[0] || "index.html";
          setPendingFiles([
            { path: name.toLowerCase().endsWith(".html") ? name : "index.html", blob, type: "text/html" },
          ]);
        } else if (/\\.zip($|\\?)/i.test(normalized) || blob.type.includes("zip")) {
          setPendingFiles(await filesFromUpload([new File([blob], "remote.zip")]));
        } else throw new Error("O URL deve apontar para um ficheiro HTML ou ZIP.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao importar.");
    } finally {
      setBusy(false);
    }
  }
  async function saveGame() {
    setError("");
    if (!isAdmin) return setError("Só o administrador pode gerir jogos.");
    if (!form.name.trim()) return setError("Indica o nome do jogo.");
    if (!pendingFiles.length && !(editing && selected)) return setError("Adiciona os ficheiros do jogo.");
    setBusy(true);
    try {
      await saveRemoteGame({
        existing: editing ? selected : null,
        form: { ...form, name: form.name.trim() },
        files: pendingFiles,
        cover,
        onProgress: (text, pct) => setProgress({ text, pct }),
      });
      const fresh = await refresh();
      if (editing && selected) setSelected(fresh.find(g => g.id === selected.id) ?? null);
      setModal(false);
      setNotice(editing ? "Jogo atualizado." : "Jogo publicado.");
      // Jogo novo e público: avisa automaticamente quem ativou as notificações.
      if (!editing && form.visibility === "public")
        publishNews({
          kind: "jogo",
          title: `Novo jogo: ${form.name.trim()}`,
          body: form.description.trim() || "Já está disponível na biblioteca.",
          push: true,
        }).catch(() => {});
      setTimeout(() => setNotice(""), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar o jogo.");
    } finally {
      setBusy(false);
    }
  }
  const favBusy = useRef(new Set<string>());
  async function toggleFavorite(game: Game) {
    if (!user) {
      openAuth();
      setAuthError("Entra na tua conta para guardar favoritos.");
      return;
    }
    if (favBusy.current.has(game.id)) return; // cliques rápidos: espera o anterior acabar
    favBusy.current.add(game.id);
    const want = !game.favorite;
    // Resposta imediata no ecrã; o servidor confirma a seguir.
    setGames(gs => gs.map(g => (g.id === game.id ? { ...g, favorite: want } : g)));
    if (selected?.id === game.id) setSelected(sel => (sel ? { ...sel, favorite: want } : sel));
    try {
      await setFavorite(game.id, want);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar o favorito.");
    } finally {
      favBusy.current.delete(game.id);
    }
    const fresh = await refresh();
    if (selected?.id === game.id) setSelected(fresh.find(g => g.id === game.id) ?? selected);
  }
  async function deleteGame(game: Game) {
    if (!isAdmin) return;
    if (!confirm(`Eliminar "${game.name}"? Esta ação não pode ser desfeita.`)) return;
    setBusy(true);
    try {
      await deleteRemoteGame(game);
      setSelected(null);
      setView("library");
      await refresh();
      setNotice("Jogo eliminado.");
      setTimeout(() => setNotice(""), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível eliminar o jogo.");
    } finally {
      setBusy(false);
    }
  }
  async function downloadGame(game: Game) {
    setError("");
    try {
      await downloadRemoteGame(game);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível descarregar o jogo.");
    }
  }
  async function play(game: Game) {
    setBusy(true);
    setError("");
    try {
      if (playUrl) URL.revokeObjectURL(playUrl);
      blobUrls.forEach(URL.revokeObjectURL);
      const core = coreFor(game.platform);
      // Ficheiros grandes: descarrega em partes paralelas e guarda no aparelho (2.ª vez abre logo).
      let src = "";
      if (core && game.remote) {
        src = await remoteFileUrl(game);
        if (game.remote.filePath.startsWith("r2")) {
          let last = 0;
          const b = await fastBlob(src, game.id, game.remote.filePath, (d, t) => {
            const pct = Math.floor((d / t) * 100);
            if (pct >= last + 5) {
              last = pct;
              setNotice(`A descarregar o jogo… ${pct}%`);
            }
          });
          if (b) src = URL.createObjectURL(b);
        }
      }
      const result =
        core && game.remote
          ? {
              url:
                core === "ps2"
                  ? `/ps2.html?ext=${encodeURIComponent((game.remote.filePath || "").split(".").pop() || "iso")}&name=${encodeURIComponent(game.name)}&url=${encodeURIComponent(src)}`
                  : core.startsWith("msx")
                    ? `/msx.html?machine=${core === "msx" ? "MSX1" : "MSX2"}&ext=${encodeURIComponent((game.remote.filePath || "").split(".").pop() || "rom")}&name=${encodeURIComponent(game.name)}&url=${encodeURIComponent(src)}`
                    : `/emulator.html?core=${core}&name=${encodeURIComponent(game.name)}&url=${encodeURIComponent(src)}`,
              urls: src.startsWith("blob:") ? [src] : ([] as string[]),
            }
          : await makePlayableDocument(await loadRemoteGameFiles(game));
      setPlayUrl(result.url);
      setBlobUrls(result.urls);
      setSelected(game);
      setView("player");
      setRemoteMeta(game.id, { lastPlayed: Date.now(), playCount: game.playCount + 1 });
      registerPlay(game.id);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível iniciar o jogo.");
    } finally {
      setBusy(false);
    }
  }
  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) await frame.current?.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      setError("O navegador não permitiu o modo de ecrã inteiro.");
    }
  }
  useEffect(() => {
    setLiveHref("");
  }, [playUrl]);
  function goHome() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setSelected(null);
    setView("home");
  }
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (
        e.data?.gh === "live" &&
        e.source === frame.current?.contentWindow &&
        /^https?:\/\//i.test(String(e.data.href))
      )
        setLiveHref(String(e.data.href));
      if (e.data?.gh === "exit" && e.source === frame.current?.contentWindow) {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        setView("detail");
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  function backToLibrary() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setView("detail");
  }
  const title =
    view === "ranking"
      ? "Ranking"
      : view === "settings"
        ? "Administração"
        : view === "favorites"
          ? "Os meus favoritos"
          : view === "recent"
            ? "Jogados recentemente"
            : view === "library"
              ? "A minha biblioteca"
              : "Descobrir jogos";
  const navItems: { id: View; label: string; icon: typeof Gamepad2 }[] = [
    { id: "home", label: "Início", icon: Gamepad2 },
    { id: "library", label: "Biblioteca", icon: Library },
    { id: "favorites", label: "Favoritos", icon: Heart },
    { id: "recent", label: "Recentes", icon: Clock3 },
    { id: "ranking", label: "Ranking", icon: Star },
    { id: "people", label: "Pessoas", icon: Users },
  ];
  if (user) navItems.push({ id: "profile", label: "O meu perfil", icon: UserRound });
  navItems.push({ id: "pad", label: "Comando", icon: Smartphone });
  navItems.push({ id: "room", label: "Entrar numa sala", icon: Globe });
  if (isAdmin) navItems.push({ id: "settings", label: "Administração", icon: Settings });

  if (view === "room")
    return (
      <RoomGuest
        initialCode={roomParam}
        onExit={() => {
          history.replaceState(null, "", location.pathname);
          setView("home");
        }}
      />
    );

  if (view === "pad")
    return (
      <PadController
        initialCode={padParam}
        onShowTv={() => {
          setPadOn(true);
          setPadShow(true);
          setView("home");
        }}
        onExit={() => {
          history.replaceState(null, "", location.pathname);
          setView("home");
        }}
      />
    );

  if (view === "player" && selected)
    return (
      <main className="player-page">
        <header className="player-bar">
          <button className="icon-btn" onClick={backToLibrary} aria-label="Voltar" title="Voltar">
            <ArrowLeft />
          </button>
          <div className="player-title">
            <Gamepad2 size={19} />
            <strong>{selected.name}</strong>
            <span className="live-dot" /> <small>A jogar</small>
          </div>
          <div className="player-actions">
            <button
              className="icon-btn"
              onClick={() => {
                setPadOn(true);
                setPadShow(true);
              }}
              title="Usar o telemóvel como comando"
            >
              <Smartphone />
            </button>
            {coreFor(selected.platform) && (
              <button
                className="icon-btn"
                onClick={() => {
                  setRoomOn(true);
                  setRoomShow(true);
                }}
                title="Jogar online com um amigo"
              >
                <Globe />
              </button>
            )}
            <button
              className="icon-btn"
              onClick={() => frame.current?.contentWindow?.location.reload()}
              title="Reiniciar"
            >
              <RotateCcw />
            </button>
            {liveHref && (
              <button
                className="icon-btn"
                onClick={() => window.open(liveHref, "_blank", "noopener")}
                title="Não abre? Abrir num novo separador"
              >
                <ExternalLink />
              </button>
            )}
            <button className="primary-btn compact" onClick={toggleFullscreen}>
              {isFullscreen ? <Minimize /> : <Maximize />}
              <span>{isFullscreen ? "Sair do ecrã inteiro" : "Ecrã inteiro"}</span>
            </button>
          </div>
        </header>
        <section className="game-stage">
          <iframe
            ref={frame}
            title={`Jogar ${selected.name}`}
            src={playUrl}
            sandbox={
              coreFor(selected.platform)
                ? "allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-modals allow-downloads"
                : "allow-scripts allow-pointer-lock allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
            }
            allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope; picture-in-picture"
          />
        </section>
        {roomOn && (
          <OnlineHost code={padCode} frame={frame} show={roomShow} onHide={() => setRoomShow(false)} />
        )}
        {(padOn || roomOn) && (
          <PadHost
            code={padCode}
            frame={frame}
            show={padShow && padOn}
            onHide={() => setPadShow(false)}
            inGame
            emulator={!!coreFor(selected.platform)}
            onHome={goHome}
          />
        )}
        <footer className="player-footer">
          <span>
            <span className="live-dot" /> Jogo em execução
          </span>
          <span>Se o jogo não carregar, verifica os ficheiros e as dependências externas.</span>
        </footer>
      </main>
    );

  return (
    <div className="app-shell">
      {padOn && (
        <PadHost
          code={padCode}
          frame={frame}
          show={padShow}
          onHide={() => setPadShow(false)}
          inGame={false}
          onHome={goHome}
        />
      )}
      {!padOn && (
        <NotifyPrompt
          loggedIn={!!user}
          onNeedLogin={() => {
            openAuth();
            setAuthError("Entra na tua conta para receber notificações.");
          }}
        />
      )}
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Gamepad2 size={23} />
          </div>
          <span>
            Game<span>Hub</span>
          </span>
          <button className="mobile-close icon-btn" aria-label="Fechar menu" onClick={() => setMobileNav(false)}>
            <X />
          </button>
        </div>
        <div className="side-label">MENU PRINCIPAL</div>
        <nav>
          {navItems.map(n => (
            <button
              key={n.id}
              className={`nav-item ${view === n.id ? "active" : ""}`}
              onClick={() => {
                if (n.id === "profile" && user) setProfileName(user.username);
                setView(n.id);
                setSelected(null);
                setMobileNav(false);
              }}
            >
              <n.icon size={18} />
              {n.label}
              {n.id === "library" && <span className="nav-count">{games.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="nav-item"
            style={{ margin: "0 0 10px" }}
            onClick={() => window.dispatchEvent(new Event("gh-tour"))}
          >
            <Sparkles size={18} />
            Como funciona
          </button>
          <div className="profile">
            <Avatar name={user ? user.username : "G"} avatarKey={user?.avatarKey} />
            <div>
              <strong>{user ? user.displayName || user.username : "Visitante"}</strong>
              <small>{user ? (user.role === "admin" ? "Administrador" : "Utilizador") : "Sem sessão"}</small>
            </div>
            {user ? (
              <button
                className="icon-btn"
                title="Sair"
                aria-label="Sair"
                onClick={() => {
                  signOut();
                }}
              >
                <LogOut size={17} />
              </button>
            ) : (
              <button className="icon-btn" title="Entrar" aria-label="Entrar" onClick={openAuth}>
                <LogIn size={17} />
              </button>
            )}
          </div>
        </div>
      </aside>
      {mobileNav && <div className="scrim" onClick={() => setMobileNav(false)} />}
      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu icon-btn" aria-label="Abrir menu" onClick={() => setMobileNav(true)}>
            <Menu />
          </button>
          <div className="breadcrumbs">
            GameHub <span>/</span>{" "}
            {view === "detail" ? selected?.name : view === "player" ? "Jogador" : title}
          </div>
          <div className="top-actions">
            {installPrompt && !isStandalone && (
              <button className="install-btn" onClick={installApp}>
                <Download size={16} />
                <span>Instalar app</span>
              </button>
            )}
            <NewsBell
              loggedIn={!!user}
              onNeedLogin={() => {
                openAuth();
                setAuthError("Entra na tua conta para receber notificações.");
              }}
            />
            <label className={query ? "search-box search-expand open" : "search-box search-expand"}>
              <Search size={17} />
              <input
                ref={searchInput}
                placeholder="Pesquisar jogos…"
                aria-label="Pesquisar jogos"
                name="search"
                autoComplete="off"
                value={query}
                onChange={e => search(e.target.value)}
              />
              <kbd>⌘ K</kbd>
            </label>
            {isAdmin && (
              <button className="primary-btn" onClick={openAdd}>
                <Plus size={18} />
                Adicionar jogo
              </button>
            )}
          </div>
        </header>
        {view === "detail" && selected ? (
          <section className="content detail-content">
            <button className="back-link" onClick={() => setView("library")}>
              <ArrowLeft size={16} /> Voltar à biblioteca
            </button>
            <div className="detail-hero">
              <div className="detail-cover">
                {selected.cover ? (
                  <img src={selected.cover} alt={`Capa de ${selected.name}`} />
                ) : (
                  <div className="cover-placeholder large">
                    <Gamepad2 size={55} />
                  </div>
                )}
              </div>
              <div className="detail-info">
                <div className="eyebrow">
                  {selected.category} <span>•</span> {selected.genre}
                  {isAdmin && selected.visibility && selected.visibility !== "public" && (
                    <>
                      {" "}
                      <span>•</span> {selected.visibility === "family" ? "Família" : "Privado"}
                    </>
                  )}
                </div>
                <h1>{selected.name}</h1>
                <p>{selected.description || "Sem descrição disponível."}</p>
                <div className="game-meta">
                  <span>
                    <Gamepad size={15} />
                    {selected.platform}
                  </span>
                  <span>
                    <Clock3 size={15} />
                    {new Date(selected.addedAt).toLocaleDateString("pt-PT")}
                  </span>
                  <span>
                    <Play size={15} />
                    {selected.stats?.plays ?? selected.playCount} partidas
                  </span>
                  {selected.stats?.avg != null && (
                    <span>
                      <Star size={15} />
                      {selected.stats.avg.toFixed(1)} ({selected.stats.votes})
                    </span>
                  )}
                </div>
                <div className="detail-buttons">
                  <button className="primary-btn play-large" onClick={() => play(selected)} disabled={busy}>
                    <Play size={20} fill="currentColor" />
                    JOGAR AGORA
                  </button>
                  <button
                    className={`secondary-btn ${selected.favorite ? "is-fav" : ""}`}
                    onClick={() => toggleFavorite(selected)}
                  >
                    <Heart size={18} fill={selected.favorite ? "currentColor" : "none"} />
                  </button>
                  {isAdmin && (
                    <>
                      <button className="secondary-btn" title="Editar" onClick={() => openEdit(selected)}>
                        <Pencil size={18} />
                      </button>
                      <button
                        className="secondary-btn"
                        title="Descarregar jogo"
                        onClick={() => downloadGame(selected)}
                      >
                        <Download size={18} />
                      </button>
                      <button
                        className="secondary-btn danger"
                        title="Eliminar"
                        onClick={() => deleteGame(selected)}
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
            <div className="section-heading">
              <div>
                <h2>Informações</h2>
                <p>Detalhes do jogo.</p>
              </div>
            </div>
            <div className="info-panel">
              <div>
                <small>PLATAFORMA</small>
                <strong>{selected.platform}</strong>
              </div>
              <div>
                <small>CATEGORIA</small>
                <strong>{selected.category}</strong>
              </div>
              <div>
                <small>GÉNERO</small>
                <strong>{selected.genre}</strong>
              </div>
              <div>
                <small>ADICIONADO EM</small>
                <strong>{new Date(selected.addedAt).toLocaleDateString("pt-PT")}</strong>
              </div>
            </div>
            <GameSocial
              onOpenProfile={n => {
                setProfileName(n);
                setView("profile");
                setSelected(null);
              }}
              game={selected}
              user={user}
              onNeedLogin={() => {
                openAuth();
                setAuthError("Entra na tua conta para participar.");
              }}
              onChanged={() => {
                refresh().then(fresh => setSelected(s => (s ? (fresh.find(g => g.id === s.id) ?? s) : s)));
              }}
            />
          </section>
        ) : (
          <section className="content">
            {view === "home" && (
              <>
                <div className="welcome-banner">
                  <div className="welcome-copy">
                    <div className="eyebrow">
                      <span className="led" />
                      {lastGame ? "Continua onde ficaste" : "A tua coleção"}
                    </div>
                    <h1>Os teus jogos, no navegador</h1>
                    <p>
                      {lastGame
                        ? `Último jogo: ${lastGame.name}.`
                        : "Importa os teus jogos e joga logo aqui."}
                    </p>
                    {lastGame ? (
                      <button
                        className="primary-btn"
                        onClick={() => {
                          setSelected(lastGame);
                          setView("detail");
                        }}
                      >
                        <Play size={16} />
                        Continuar
                      </button>
                    ) : (
                      isAdmin && (
                        <button className="primary-btn" onClick={openAdd}>
                          <Plus size={16} />
                          Adicionar primeiro jogo
                        </button>
                      )
                    )}
                  </div>
                  {lastGame && lastGame.cover && (
                    <div className="banner-cover">
                      <img src={lastGame.cover} alt="" />
                    </div>
                  )}
                </div>
                <div className="stats-row">
                  <div className="stat-card">
                    <div className="stat-icon">
                      <Library />
                    </div>
                    <div>
                      <strong>{games.length}</strong>
                      <small>Jogos na biblioteca</small>
                    </div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">
                      <Heart />
                    </div>
                    <div>
                      <strong>{games.filter(g => g.favorite).length}</strong>
                      <small>Favoritos</small>
                    </div>
                  </div>
                  <div className="stat-card">
                    <div className="stat-icon">
                      <Play />
                    </div>
                    <div>
                      <strong>{games.reduce((n, g) => n + g.playCount, 0)}</strong>
                      <small>Partidas iniciadas</small>
                    </div>
                  </div>
                </div>
                {games.length === 0 ? (
                  <div className="empty-state">
                    <div className="empty-icon">
                      <Gamepad2 size={35} />
                    </div>
                    <h2>{isAdmin ? "A biblioteca começa aqui" : "Ainda não há jogos"}</h2>
                    <p>
                      {isAdmin
                        ? "Adiciona um jogo HTML ou um ZIP. Fica guardado no Supabase e aparece para toda a gente."
                        : "Volta mais tarde: ainda não foram publicados jogos."}
                    </p>
                    {isAdmin && (
                      <button className="primary-btn" onClick={openAdd}>
                        <Upload size={17} />
                        Importar um jogo
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <GameSection
                      title="Adicionados recentemente"
                      subtitle="Os últimos jogos que chegaram à tua coleção."
                      games={recent}
                      onOpen={g => {
                        setSelected(g);
                        setView("detail");
                      }}
                      onFavorite={toggleFavorite}
                    />
                    {favorites.length > 0 && (
                      <GameSection
                        title="Os teus favoritos"
                        subtitle="Os jogos que marcaste como especiais."
                        games={favorites}
                        onOpen={g => {
                          setSelected(g);
                          setView("detail");
                        }}
                        onFavorite={toggleFavorite}
                      />
                    )}
                    <GameSection
                      title="Toda a biblioteca"
                      subtitle="Continua a tua aventura."
                      games={filtered.slice(0, 8)}
                      onOpen={g => {
                        setSelected(g);
                        setView("detail");
                      }}
                      onFavorite={toggleFavorite}
                    />
                  </>
                )}
              </>
            )}
            {view === "profile" && profileName && (
              <ProfilePanel
                username={profileName}
                user={user}
                onNeedLogin={() => {
                  openAuth();
                  setAuthError("Entra na tua conta para participar.");
                }}
                onOpenProfile={n => {
                  setProfileName(n);
                  setView("profile");
                }}
                onOpenGame={id => {
                  const g = games.find(x => x.id === id);
                  if (g) {
                    setSelected(g);
                    setView("detail");
                  }
                }}
                onProfileChanged={() => {
                  loadUser().then(setUser);
                }}
              />
            )}
            {view === "people" && (
              <PeoplePanel
                user={user}
                onNeedLogin={() => {
                  openAuth();
                  setAuthError("Entra na tua conta para seguir.");
                }}
                onOpenProfile={n => {
                  setProfileName(n);
                  setView("profile");
                }}
              />
            )}
            {view === "ranking" && (
              <RankingPanel
                games={games}
                meId={user?.id}
                onOpenProfile={n => {
                  setProfileName(n);
                  setView("profile");
                }}
                onOpen={g => {
                  setSelected(g);
                  setView("detail");
                }}
              />
            )}
            {view === "settings" && (
              <AdminPanel
                games={games}
                user={user}
                onSignOut={() => {
                  signOut();
                }}
                onEdit={g => openEdit(g)}
                onChanged={async () => {
                  await refresh();
                }}
              />
            )}
            {view !== "home" &&
              view !== "settings" &&
              view !== "ranking" &&
              view !== "profile" &&
              view !== "people" && (
                <>
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">A tua coleção</div>
                      <h1>{title}</h1>
                      <p>
                        {filtered.length} {filtered.length === 1 ? "jogo encontrado" : "jogos encontrados"}
                      </p>
                    </div>
                    {isAdmin && (
                      <button className="primary-btn" onClick={openAdd}>
                        <Plus size={18} />
                        Adicionar jogo
                      </button>
                    )}
                  </div>
                  <div className="filter-row">
                    <label className="filter-select">
                      Género{" "}
                      <select aria-label="Género" value={genre} onChange={e => setGenre(e.target.value)}>
                        <option>Todos</option>
                        {[
                          "Ação",
                          "Aventura",
                          "Corrida",
                          "Puzzle",
                          "Estratégia",
                          "RPG",
                          "Simulação",
                          "Indie",
                          "Outro",
                        ].map(g => (
                          <option key={g}>{g}</option>
                        ))}
                      </select>
                    </label>
                    <label className="filter-select">
                      Ordenar por{" "}
                      <select aria-label="Ordenar" value={sort} onChange={e => setSort(e.target.value)}>
                        <option value="newest">Mais recentes</option>
                        <option value="oldest">Mais antigos</option>
                        <option value="name">Nome (A–Z)</option>
                      </select>
                    </label>
                  </div>
                  <div className="game-grid">
                    {filtered.map(g => (
                      <GameCard
                        key={g.id}
                        game={g}
                        onOpen={() => {
                          setSelected(g);
                          setView("detail");
                        }}
                        onFavorite={() => toggleFavorite(g)}
                      />
                    ))}
                  </div>
                  {filtered.length === 0 && (
                    <div className="empty-state compact-empty">
                      <div className="empty-icon">
                        <Search />
                      </div>
                      <h2>Nenhum jogo encontrado</h2>
                      <p>Experimenta alterar a pesquisa ou os filtros.</p>
                      <button
                        className="secondary-btn"
                        onClick={() => {
                          setQuery("");
                          setGenre("Todos");
                        }}
                      >
                        Limpar filtros
                      </button>
                    </div>
                  )}
                </>
              )}
          </section>
        )}
        {error && (
          <div className="toast error">
            <AlertCircle size={17} />
            {error}
            <button onClick={() => setError("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div className="toast success">
            <CheckCircle2 size={17} />
            {notice}
          </div>
        )}
      </main>
      {authOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setAuthOpen(false);
          }}
        >
          <div className="modal">
            <div className="modal-head">
              <div>
                <div className="eyebrow">{authMode === "login" ? "ÁREA DE MEMBROS" : "NOVA CONTA"}</div>
                <h2>{authMode === "login" ? "Entrar" : "Criar conta"}</h2>
              </div>
              <button className="icon-btn" onClick={() => setAuthOpen(false)} aria-label="Fechar">
                <X />
              </button>
            </div>
            <form onSubmit={submitAuth}>
              <div className="form-grid">
                <label className="full">
                  Utilizador
                  <input
                    value={authName}
                    onChange={e => setAuthName(e.target.value)}
                    autoComplete="username"
                    name="username"
                    spellCheck={false}
                    placeholder="o_teu_nome"
                  />
                </label>
                <label className="full">
                  Senha
                  <input
                    type="password"
                    name="password"
                    value={authPass}
                    onChange={e => setAuthPass(e.target.value)}
                    autoComplete={authMode === "login" ? "current-password" : "new-password"}
                    placeholder={authMode === "login" ? "••••••••" : "8+ com Aa, número e símbolo"}
                  />
                </label>
              </div>
              {authError && (
                <div className="form-error">
                  <AlertCircle size={15} />
                  {authError}
                </div>
              )}
              <div className="modal-footer">
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setAuthMode(authMode === "login" ? "signup" : "login");
                    setAuthError("");
                  }}
                >
                  {authMode === "login" ? "Criar conta" : "Já tenho conta"}
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={authBusy || !authName.trim() || !authPass}
                >
                  {authBusy ? "A aguardar…" : authMode === "login" ? "Entrar" : "Criar conta"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {modal && (
        <div
          className="modal-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setModal(false);
          }}
        >
          <div className="modal">
            <div className="modal-head">
              <div>
                <div className="eyebrow">{editing ? "PERSONALIZAR" : "EXPANDIR A COLEÇÃO"}</div>
                <h2>{editing ? "Editar jogo" : "Adicionar novo jogo"}</h2>
              </div>
              <button className="icon-btn" onClick={() => setModal(false)} aria-label="Fechar">
                <X />
              </button>
            </div>
            {!editing && (
              <div className="import-tabs">
                <button
                  className={importMode === "files" ? "selected" : ""}
                  onClick={() => setImportMode("files")}
                >
                  <Upload size={16} />
                  Ficheiros
                </button>
                <button
                  className={importMode === "url" ? "selected" : ""}
                  onClick={() => setImportMode("url")}
                >
                  <LinkIcon size={16} />
                  URL
                </button>
                <button
                  className={importMode === "github" ? "selected" : ""}
                  onClick={() => setImportMode("github")}
                >
                  <Github size={16} />
                  GitHub
                </button>
                <button
                  className={importMode === "live" ? "selected" : ""}
                  onClick={() => setImportMode("live")}
                >
                  <Globe size={16} />
                  Site online
                </button>
              </div>
            )}
            {(editing || importMode === "files") && (
              <div
                className="upload-zone"
                role="button"
                tabIndex={0}
                onClick={() => fileInput.current?.click()}
                onKeyDown={e => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    fileInput.current?.click();
                  }
                }}
              >
                <input
                  ref={fileInput}
                  type="file"
                  hidden
                  multiple
                  accept=".zip,.html,.htm,.js,.css,.json,.png,.jpg,.jpeg,.webp,.svg,.mp3,.ogg,.wasm,.iso,.cso,.chd,.pbp,.cue,.bin,.img,.md,.gen,.smd,.nes,.sfc,.smc,.z64,.n64,.v64,.gb,.gbc,.gba,.nds,.sms,.gg,.32x,.a26,.a78,.lnx,.ngp,.ngc,.pce,.vb,.ws,.wsc,.col,.j64,.jag,.rom,.mx1,.mx2,.dsk,.cas"
                  onChange={e => chooseFiles(e.target.files)}
                />
                <input
                  ref={folderInput}
                  type="file"
                  hidden
                  multiple
                  {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
                  onChange={e => chooseFiles(e.target.files)}
                />
                <div className="upload-icon">
                  <Upload size={24} />
                </div>
                <strong>
                  {busy
                    ? "A processar ficheiros…"
                    : pendingFiles.length
                      ? `${pendingFiles.length} ficheiros selecionados`
                      : editing
                        ? "Trocar o ficheiro do jogo: arrasta ou clica para selecionar"
                        : "Arrasta os ficheiros ou clica para selecionar"}
                </strong>
                <small>
                  {editing
                    ? "O ficheiro antigo é apagado e o novo fica guardado. Se não escolheres nada, mantém-se o atual."
                    : "ZIP com o jogo, HTML individual ou ROM ou imagem de disco (.iso, .nes, .gba…) · Máx. 300 MB (ISO: limite do teu plano Supabase)"}
                </small>
                <span>ZIP · HTML · Recursos do jogo</span>
                <button
                  type="button"
                  className="folder-pick"
                  onClick={e => {
                    e.stopPropagation();
                    folderInput.current?.click();
                  }}
                >
                  Ou selecionar uma pasta inteira
                </button>
              </div>
            )}
            {!editing && importMode === "url" && (
              <div className="remote-import">
                <label>URL do jogo (HTML ou ZIP)</label>
                <div className="inline-field">
                  <input
                    value={sourceUrl}
                    onChange={e => setSourceUrl(e.target.value)}
                    placeholder="https://exemplo.com/jogo.zip"
                  />
                  <button
                    className="secondary-btn"
                    disabled={busy || !sourceUrl.trim()}
                    onClick={() => importRemote(sourceUrl)}
                  >
                    Importar
                  </button>
                </div>
                <small>O servidor de origem tem de permitir pedidos CORS.</small>
              </div>
            )}
            {!editing && importMode === "live" && (
              <div className="remote-import">
                <label>Link de um jogo online</label>
                <div className="inline-field">
                  <input
                    value={liveUrl}
                    onChange={e => setLiveUrl(e.target.value)}
                    placeholder="https://pokebonk.com/?lang=pt"
                  />
                  <button
                    className="secondary-btn"
                    disabled={busy || !liveUrl.trim()}
                    onClick={() => addLive(liveUrl)}
                  >
                    Adicionar
                  </button>
                </div>
                <small>
                  {pendingFiles.length
                    ? "Link pronto. Confirma o nome e clica em guardar."
                    : "O jogo abre dentro do GameHub. Alguns sites não permitem. Nesse caso aparece o botão para abrir noutro separador."}
                </small>
              </div>
            )}
            {!editing && importMode === "github" && (
              <div className="remote-import">
                <label>Repositório público do GitHub</label>
                <div className="inline-field">
                  <input
                    value={githubUrl}
                    onChange={e => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/utilizador/jogo"
                  />
                  <button
                    className="secondary-btn"
                    disabled={busy || !githubUrl.trim()}
                    onClick={() => importRemote(githubUrl, true)}
                  >
                    Importar
                  </button>
                </div>
                <small>Importa a branch principal e procura um ficheiro HTML.</small>
              </div>
            )}
            <div className="form-grid">
              <label className="full">
                Nome do jogo
                <input
                  value={form.name}
                  onChange={e => setForm({ ...form, name: e.target.value })}
                  placeholder="Ex.: O meu jogo"
                />
                {coreFor(form.platform) && pendingFiles.length > 0 && (
                  <span style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => autoMeta(pendingFiles, form.platform, false)}
                    >
                      <Search size={14} />
                      Procurar nome e capa
                    </button>
                    <small>{metaMsg}</small>
                  </span>
                )}
              </label>
              <label className="full">
                Descrição
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={e => setForm({ ...form, description: e.target.value })}
                  placeholder="Descreve brevemente o teu jogo…"
                />
              </label>
              <label>
                Categoria
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                  {["Indie", "Aventura", "Arcade", "Projeto pessoal", "Outro"].map(v => (
                    <option>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Género
                <select value={form.genre} onChange={e => setForm({ ...form, genre: e.target.value })}>
                  {[
                    "Ação",
                    "Aventura",
                    "Corrida",
                    "Puzzle",
                    "Estratégia",
                    "RPG",
                    "Simulação",
                    "Indie",
                    "Outro",
                  ].map(v => (
                    <option>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Plataforma
                <select value={form.platform} onChange={e => setForm({ ...form, platform: e.target.value })}>
                  {["HTML5", "WebGL", "Three.js", "Phaser", "Outro", ...Object.keys(EMU_CORES)].map(v => (
                    <option>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Quem pode ver
                <select
                  value={form.visibility}
                  onChange={e => setForm({ ...form, visibility: e.target.value as Visibility })}
                >
                  <option value="public">Público (todos)</option>
                  <option value="family">Família (aprovados)</option>
                  <option value="private">Privado (só admin)</option>
                </select>
              </label>
              <label>
                Capa do jogo
                <div className="cover-picker">
                  <button type="button" className="secondary-btn" onClick={() => coverInput.current?.click()}>
                    <Upload size={15} />
                    Escolher imagem
                  </button>
                  <input
                    ref={coverInput}
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const reader = new FileReader();
                        reader.onload = () => setCover(String(reader.result));
                        reader.readAsDataURL(f);
                      }
                    }}
                  />
                  {cover && <img src={cover} alt="Pré-visualização da capa" />}
                </div>
              </label>
            </div>
            {error && (
              <div className="form-error">
                <AlertCircle size={15} />
                {error}
              </div>
            )}
            <div className="modal-footer">
              {busy && progress ? (
                <span className="up-progress">
                  <span>{progress.text}</span>
                  <i>
                    <b style={{ width: `${progress.pct}%` }} />
                  </i>
                </span>
              ) : (
                <span>
                  {editing && !pendingFiles.length
                    ? "Ficheiros atuais mantidos"
                    : `${pendingFiles.length} ficheiros`}{" "}
                  · Guardado no Supabase
                </span>
              )}
              <button className="primary-btn" disabled={busy} onClick={saveGame}>
                {busy ? "A guardar…" : editing ? "Guardar alterações" : "Adicionar à biblioteca"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function GameSection({
  title,
  subtitle,
  games,
  onOpen,
  onFavorite,
}: {
  title: string;
  subtitle: string;
  games: Game[];
  onOpen: (g: Game) => void;
  onFavorite: (g: Game) => void;
}) {
  if (!games.length) return null;
  return (
    <section className="game-section">
      <div className="section-heading">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="section-count">{games.length} jogos</span>
      </div>
      <div className="game-grid">
        {games.map(g => (
          <GameCard key={g.id} game={g} onOpen={() => onOpen(g)} onFavorite={() => onFavorite(g)} />
        ))}
      </div>
    </section>
  );
}
function GameCard({ game, onOpen, onFavorite }: { game: Game; onOpen: () => void; onFavorite: () => void }) {
  return (
    <article className="game-card">
      <button className="card-cover" onClick={onOpen}>
        {game.cover ? (
          <img src={game.cover} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className="cover-placeholder">
            <Gamepad2 size={35} />
            <span>GameHub</span>
          </div>
        )}
        <span className="card-play">
          <Play size={19} fill="currentColor" />
        </span>
        <span className="card-category">{game.category}</span>
      </button>
      <div className="card-info">
        <div className="card-title-row">
          <button className="card-title" onClick={onOpen}>
            {game.name}
          </button>
          <button className={`favorite-btn ${game.favorite ? "active" : ""}`} onClick={onFavorite}>
            <Heart size={17} fill={game.favorite ? "currentColor" : "none"} />
          </button>
        </div>
        <p>{game.description || "Sem descrição disponível."}</p>
        <div className="card-meta">
          <span>{game.genre}</span>
          <span>{game.platform}</span>
        </div>
      </div>
    </article>
  );
}
