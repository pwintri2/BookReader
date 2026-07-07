import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, extname, join, relative, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { URL } from "node:url";

const PROJECT_ROOT = resolve(new URL("..", import.meta.url).pathname);
loadProjectEnv(PROJECT_ROOT);

const HOST = process.env.BOOKREADER_API_HOST || "127.0.0.1";
const PORT = Number(process.env.BOOKREADER_API_PORT || 1433);
const OUTPUT_DIR = resolve(process.env.BOOKREADER_OUTPUT_DIR || join(PROJECT_ROOT, "out/bookreader"));
const AUDIO_DIR = join(OUTPUT_DIR, "audio");
const IMAGES_DIR = join(OUTPUT_DIR, "images");
const PROJECTS_DIR = resolve(process.env.BOOKREADER_PROJECTS_DIR || join(OUTPUT_DIR, "projects"));
const SQLITE_DB = resolve(process.env.BOOKREADER_SQLITE_DB || join(OUTPUT_DIR, "bookreader.sqlite"));
const SQLITE_TOOL = join(PROJECT_ROOT, "scripts/bookreader_sqlite.py");
const PYTHON_BIN = process.env.BOOKREADER_PYTHON_BIN || "python3";
const VOICES_DIR = resolve(process.env.BOOKREADER_PIPER_VOICES_DIR || join(OUTPUT_DIR, "voices"));
const PIPER_BIN = process.env.BOOKREADER_PIPER_BIN || autoPiperBinary();
const PIPER_MODEL = process.env.BOOKREADER_PIPER_MODEL || "";
const MAX_TTS_CHARS = Number(process.env.BOOKREADER_TTS_MAX_CHARS || 24000);
const COMFY_URL = normalizeBaseUrl(process.env.BOOKREADER_COMFY_URL || "http://127.0.0.1:8188");
const COMFY_WORKFLOW = process.env.BOOKREADER_COMFY_WORKFLOW || join(PROJECT_ROOT, "server/comfy/bookreader-workflow-api.json");
const COMFY_MODELS_DIR = resolve(process.env.BOOKREADER_COMFY_MODELS_DIR || join(homedir(), "ComfyUI/models"));
const FLUX_SCHNELL_FP8_CHECKPOINT = normalizeFluxCheckpoint(process.env.BOOKREADER_FLUX_CHECKPOINT || "flux1-schnell-fp8.safetensors");
const FLUX_SCHNELL_FP8_TITLE = "FLUX.1 Schnell FP8";
const FLUX_SCHNELL_STEPS = clampNumber(Number(process.env.BOOKREADER_FLUX_STEPS || 4), 1, 20);
const FLUX_IMAGE_PROMPT_MAX_CHARS = Number(process.env.BOOKREADER_FLUX_IMAGE_PROMPT_MAX_CHARS || 1800);
const DREAMWEAVER_URL = normalizeBaseUrl(process.env.BOOKREADER_DREAMWEAVER_URL || "http://127.0.0.1:8791");
const DREAMWEAVER_DIR = resolve(process.env.BOOKREADER_DREAMWEAVER_DIR || join(homedir(), "DreamweaverComfy"));
const DREAMWEAVER_START_TIMEOUT_MS = Number(process.env.BOOKREADER_DREAMWEAVER_START_TIMEOUT_MS || 25000);
const OLLAMA_URL = normalizeBaseUrl(process.env.BOOKREADER_OLLAMA_URL || "http://127.0.0.1:11434");
const CONTEXT_MODEL = process.env.BOOKREADER_CONTEXT_MODEL || "deepseek-r1:1.5b";
const DEEP_CONTEXT_MODEL = process.env.BOOKREADER_DEEP_CONTEXT_MODEL || "deepseek-r1:7b";
const STORY_MODEL = process.env.BOOKREADER_STORY_MODEL || "deepseek-llm:7b-chat";
const DEEP_STORY_MODEL = process.env.BOOKREADER_DEEP_STORY_MODEL || STORY_MODEL;
let DEEPSEEK_API_KEY = process.env.BOOKREADER_DEEPSEEK_API_KEY || "";
const DEEPSEEK_API_BASE_URL = normalizeBaseUrl(process.env.BOOKREADER_DEEPSEEK_API_BASE_URL || "https://api.deepseek.com");
const DEEPSEEK_API_CONTEXT_MODEL = process.env.BOOKREADER_DEEPSEEK_API_CONTEXT_MODEL || "deepseek-v4-flash";
const DEEPSEEK_API_STORY_MODEL = process.env.BOOKREADER_DEEPSEEK_API_STORY_MODEL || "deepseek-v4-flash";
const DEEPSEEK_API_FILM_MODEL = process.env.BOOKREADER_DEEPSEEK_API_FILM_MODEL || DEEPSEEK_API_STORY_MODEL;
const DEEPSEEK_API_MODEL_OPTIONS = [
  { id: "deepseek-v4-flash", label: "DeepSeek V4 Flash" },
  { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "deepseek-chat", label: "DeepSeek Chat (legacy)" },
  { id: "deepseek-reasoner", label: "DeepSeek Reasoner (legacy)" },
];
let XAI_API_KEY = process.env.BOOKREADER_XAI_API_KEY || process.env.XAI_API_KEY || "";
const XAI_API_BASE_URL = normalizeBaseUrl(process.env.BOOKREADER_XAI_API_BASE_URL || "https://api.x.ai");
const XAI_API_CONTEXT_MODEL = process.env.BOOKREADER_XAI_API_CONTEXT_MODEL || "grok-4.3";
const XAI_API_STORY_MODEL = process.env.BOOKREADER_XAI_API_STORY_MODEL || "grok-4.3";
const XAI_API_FILM_MODEL = process.env.BOOKREADER_XAI_API_FILM_MODEL || XAI_API_STORY_MODEL;
const XAI_API_IMAGE_MODEL = process.env.BOOKREADER_XAI_API_IMAGE_MODEL || "grok-imagine-image-quality";
const XAI_IMAGE_PROMPT_MAX_CHARS = Number(process.env.BOOKREADER_XAI_IMAGE_PROMPT_MAX_CHARS || 1400);
const XAI_API_MODEL_OPTIONS = [
  { id: "grok-4.3", label: "Grok 4.3" },
  { id: "grok-4.20", label: "Grok 4.20" },
  { id: "grok-build-0.1", label: "Grok Build 0.1" },
];
const XAI_API_IMAGE_MODEL_OPTIONS = [
  { id: "grok-imagine-image-quality", label: "Grok Imagine Image Quality" },
  { id: "grok-imagine-image", label: "Grok Imagine Image" },
];
let MODELSLAB_API_KEY = process.env.BOOKREADER_MODELSLAB_API_KEY || process.env.MODELSLAB_API_KEY || "";
const MODELSLAB_API_BASE_URL = normalizeBaseUrl(process.env.BOOKREADER_MODELSLAB_API_BASE_URL || "https://modelslab.com");
const MODELSLAB_IMAGE_ENDPOINT = process.env.BOOKREADER_MODELSLAB_IMAGE_ENDPOINT || "/api/v6/realtime/text2img";
const MODELSLAB_IMAGE_MODEL = process.env.BOOKREADER_MODELSLAB_IMAGE_MODEL || "realtime";
const MODELSLAB_IMAGE_PROMPT_MAX_CHARS = Number(process.env.BOOKREADER_MODELSLAB_IMAGE_PROMPT_MAX_CHARS || 1400);
const MODELSLAB_POLL_TIMEOUT_MS = Number(process.env.BOOKREADER_MODELSLAB_POLL_TIMEOUT_MS || 120000);
const MODELSLAB_POLL_INTERVAL_MS = Number(process.env.BOOKREADER_MODELSLAB_POLL_INTERVAL_MS || 3000);
const MODELSLAB_IMAGE_MODEL_OPTIONS = [
  { id: "realtime", label: "ModelsLab Realtime SD" },
];
const MAX_CONTEXT_CHARS = Number(process.env.BOOKREADER_CONTEXT_MAX_CHARS || 18000);
const REFERENCE_MAX_CHARS = Number(process.env.BOOKREADER_REFERENCE_MAX_CHARS || 60000);
const CONTEXT_TIMEOUT_MS = Number(process.env.BOOKREADER_CONTEXT_TIMEOUT_MS || 35000);
const DEEP_CONTEXT_TIMEOUT_MS = Number(process.env.BOOKREADER_DEEP_CONTEXT_TIMEOUT_MS || 120000);
const STORY_TIMEOUT_MS = Number(process.env.BOOKREADER_STORY_TIMEOUT_MS || 180000);
const DEEP_STORY_TIMEOUT_MS = Number(process.env.BOOKREADER_DEEP_STORY_TIMEOUT_MS || 360000);
const FILM_TIMEOUT_MS = Number(process.env.BOOKREADER_FILM_TIMEOUT_MS || 180000);
const DEEP_FILM_TIMEOUT_MS = Number(process.env.BOOKREADER_DEEP_FILM_TIMEOUT_MS || 360000);
const PROJECT_FILE_MAX_BYTES = Number(process.env.BOOKREADER_PROJECT_FILE_MAX_BYTES || 50 * 1024 * 1024);

const NAME_FALSE_POSITIVES = new Set([
  "a",
  "aan",
  "afbeelding",
  "als",
  "and",
  "api",
  "app",
  "because",
  "bij",
  "bookreader",
  "browser",
  "but",
  "button",
  "chapter",
  "chapterprompt",
  "character",
  "characters",
  "click",
  "clicked",
  "close",
  "comfy",
  "comfyui",
  "context",
  "cover",
  "coverprompt",
  "daar",
  "dan",
  "dat",
  "de",
  "deel",
  "deepseek",
  "deze",
  "die",
  "diep",
  "dit",
  "document",
  "door",
  "dropdown",
  "een",
  "en",
  "fast",
  "field",
  "geen",
  "generate",
  "generated",
  "gemaakt",
  "haar",
  "he",
  "hem",
  "hen",
  "her",
  "here",
  "het",
  "hij",
  "hier",
  "his",
  "hoofdstuk",
  "hun",
  "i",
  "illustratie",
  "illustration",
  "image",
  "in",
  "into",
  "it",
  "its",
  "je",
  "json",
  "jij",
  "karakter",
  "karakters",
  "klik",
  "knop",
  "komt",
  "laad",
  "lees",
  "load",
  "local",
  "lokaal",
  "maak",
  "maken",
  "maar",
  "me",
  "menu",
  "met",
  "model",
  "my",
  "naar",
  "new",
  "next",
  "niet",
  "nieuw",
  "no",
  "nobody",
  "none",
  "not",
  "of",
  "omdat",
  "on",
  "onder",
  "onbekend",
  "open",
  "op",
  "our",
  "page",
  "pagina",
  "part",
  "pause",
  "piper",
  "play",
  "portrait",
  "portraitprompt",
  "portret",
  "previous",
  "prompt",
  "read",
  "regel",
  "regels",
  "save",
  "scene",
  "search",
  "section",
  "select",
  "selecteer",
  "server",
  "she",
  "slow",
  "sluit",
  "snel",
  "samen",
  "start",
  "status",
  "stem",
  "stop",
  "story",
  "tauri",
  "tekst",
  "text",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "title",
  "titel",
  "toen",
  "untitled",
  "unknown",
  "url",
  "us",
  "van",
  "veld",
  "voice",
  "voor",
  "vorige",
  "we",
  "wel",
  "where",
  "when",
  "wij",
  "yes",
  "you",
  "ze",
  "zij",
  "zoek",
]);

for (const token of [
  "bag",
  "boek",
  "book",
  "bos",
  "bridge",
  "brief",
  "brug",
  "castle",
  "city",
  "clock",
  "coat",
  "compass",
  "deur",
  "dress",
  "forest",
  "gate",
  "garden",
  "house",
  "jas",
  "kamer",
  "kaart",
  "kasteel",
  "key",
  "klok",
  "kompas",
  "lamp",
  "letter",
  "maan",
  "moon",
  "poort",
  "river",
  "rivier",
  "room",
  "schip",
  "school",
  "ship",
  "sleutel",
  "spiegel",
  "stad",
  "station",
  "street",
  "straat",
  "tas",
  "tuin",
  "veld",
  "window",
  "zwaard",
]) {
  NAME_FALSE_POSITIVES.add(token);
}

mkdirSync(AUDIO_DIR, { recursive: true });
mkdirSync(IMAGES_DIR, { recursive: true });
mkdirSync(PROJECTS_DIR, { recursive: true });
mkdirSync(VOICES_DIR, { recursive: true });

const EXTERNAL_COMMAND_QUEUE = [];
const EXTERNAL_COMMAND_QUEUE_LIMIT = 20;

const server = createServer(async (req, res) => {
  setCors(res);
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || "/", `http://${req.headers.host || `${HOST}:${PORT}`}`);

  try {
    if (req.method === "GET" && url.pathname === "/api/health") {
      await sendJson(res, 200, healthPayload());
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/models") {
      await sendJson(res, 200, await modelCatalogPayload());
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/external/story-command") {
      await handleExternalStoryCommand(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/external/story-command/next") {
      await handleExternalStoryCommandNext(res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/comic/handoff") {
      await handleComicHandoff(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/projects/list") {
      await handleProjectList(res);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/projects/open/")) {
      await handleProjectOpen(url, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/library/list") {
      await handleLibraryList(res);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/library/open/")) {
      await handleLibraryOpen(url, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/library/save") {
      await handleLibrarySave(req, res);
      return;
    }

    if (req.method === "DELETE" && url.pathname.startsWith("/api/library/delete/")) {
      await handleLibraryDelete(url, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/library/import-json") {
      await handleLibraryImportJson(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/library/categories") {
      await handleLibraryCategories(res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/library/categories") {
      await handleLibraryCategoryCreate(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/library/categories/assign") {
      await handleLibraryCategoryAssign(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/tts/synthesize") {
      await handleTts(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/illustrations/generate") {
      await handleIllustrationGenerate(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/context/analyze") {
      await handleContextAnalyze(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/story/generate") {
      await handleStoryGenerate(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/book-maker/interview") {
      await handleBookMakerInterview(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/book-maker/prompt") {
      await handleBookMakerPrompt(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/story/rechapter") {
      await handleStoryRechapter(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/film/plan") {
      await handleFilmPlan(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/settings/deepseek-key") {
      await handleDeepSeekKeySave(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/settings/xai-key") {
      await handleXaiKeySave(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/settings/modelslab-key") {
      await handleModelsLabKeySave(req, res);
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/media/cache-image") {
      await handleCacheImage(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/media/images/")) {
      await handleCachedImage(url, res);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/illustrations/status/")) {
      await handleIllustrationStatus(url, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/comfy/view") {
      await handleComfyView(url, res);
      return;
    }

    if (req.method === "GET" && url.pathname.startsWith("/api/media/audio/")) {
      await handleAudio(url, res);
      return;
    }

    await sendJson(res, 404, { ok: false, error: "not_found" });
  } catch (error) {
    await sendJson(res, 500, {
      ok: false,
      error: "server_error",
      message: error instanceof Error ? error.message : "Unknown server error",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`BookReader API listening on http://${HOST}:${PORT}`);
});

function healthPayload() {
  const voices = availablePiperVoices();
  const activeModel = selectPiperVoice(PIPER_MODEL || "nl_NL-ronnie-medium", voices)?.path || "";
  return {
    ok: true,
    tts: {
      provider: "piper",
      configured: Boolean(PIPER_BIN && existsSync(PIPER_BIN) && activeModel && existsSync(activeModel)),
      maxChars: MAX_TTS_CHARS,
      binary: PIPER_BIN,
      voicesDir: VOICES_DIR,
      activeModel,
      voices,
    },
    comfy: {
      url: COMFY_URL,
      workflowConfigured: Boolean(COMFY_WORKFLOW && existsSync(COMFY_WORKFLOW)),
      fluxConfigured: fluxCheckpointAvailable(FLUX_SCHNELL_FP8_CHECKPOINT),
      fluxCheckpoint: FLUX_SCHNELL_FP8_CHECKPOINT,
      fluxCheckpointPath: fluxCheckpointPath(FLUX_SCHNELL_FP8_CHECKPOINT),
    },
    dreamweaver: {
      url: DREAMWEAVER_URL,
      dir: DREAMWEAVER_DIR,
      available: existsSync(join(DREAMWEAVER_DIR, "server.py")),
    },
    context: {
      provider: "ollama",
      url: OLLAMA_URL,
      model: CONTEXT_MODEL,
      deepModel: DEEP_CONTEXT_MODEL,
      maxChars: MAX_CONTEXT_CHARS,
      timeoutMs: CONTEXT_TIMEOUT_MS,
      deepTimeoutMs: DEEP_CONTEXT_TIMEOUT_MS,
    },
    story: {
      provider: "ollama",
      model: STORY_MODEL,
      deepModel: DEEP_STORY_MODEL,
      timeoutMs: STORY_TIMEOUT_MS,
      deepTimeoutMs: DEEP_STORY_TIMEOUT_MS,
    },
    film: {
      provider: "ollama",
      model: STORY_MODEL,
      deepModel: DEEP_STORY_MODEL,
      timeoutMs: FILM_TIMEOUT_MS,
      deepTimeoutMs: DEEP_FILM_TIMEOUT_MS,
    },
    deepseekApi: {
      configured: Boolean(DEEPSEEK_API_KEY),
      baseUrl: DEEPSEEK_API_BASE_URL,
      contextModel: DEEPSEEK_API_CONTEXT_MODEL,
      storyModel: DEEPSEEK_API_STORY_MODEL,
      filmModel: DEEPSEEK_API_FILM_MODEL,
    },
    xaiApi: {
      configured: Boolean(XAI_API_KEY),
      baseUrl: XAI_API_BASE_URL,
      contextModel: XAI_API_CONTEXT_MODEL,
      storyModel: XAI_API_STORY_MODEL,
      filmModel: XAI_API_FILM_MODEL,
      imageModel: XAI_API_IMAGE_MODEL,
    },
    modelslabApi: {
      configured: Boolean(MODELSLAB_API_KEY),
      baseUrl: MODELSLAB_API_BASE_URL,
      endpoint: MODELSLAB_IMAGE_ENDPOINT,
      imageModel: MODELSLAB_IMAGE_MODEL,
    },
    storage: {
      outputDir: OUTPUT_DIR,
      sqliteDb: SQLITE_DB,
      sqliteAvailable: existsSync(SQLITE_TOOL),
      audioFiles: safeAudioCount(),
      imageFiles: safeImageCount(),
    },
  };
}

async function dreamweaverHealthy() {
  try {
    const response = await fetch(`${DREAMWEAVER_URL}/api/health`, { signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureDreamweaverRunning() {
  if (await dreamweaverHealthy()) {
    return { started: false };
  }
  const serverScript = join(DREAMWEAVER_DIR, "server.py");
  if (!existsSync(serverScript)) {
    throw new Error(
      `DreamweaverComfy is niet bereikbaar op ${DREAMWEAVER_URL} en ${serverScript} bestaat niet. ` +
      "Stel BOOKREADER_DREAMWEAVER_DIR in of start DreamweaverComfy handmatig.",
    );
  }
  const port = String(new URL(DREAMWEAVER_URL).port || "8791");
  const child = spawn(PYTHON_BIN, [serverScript, "--host", "127.0.0.1", "--port", port], {
    cwd: DREAMWEAVER_DIR,
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  const deadline = Date.now() + DREAMWEAVER_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((resolvePause) => setTimeout(resolvePause, 700));
    if (await dreamweaverHealthy()) {
      return { started: true };
    }
  }
  throw new Error("DreamweaverComfy kon niet worden gestart binnen de wachttijd.");
}

async function handleComicHandoff(req, res) {
  const body = await readJson(req);
  const story = String(body.story || "").trim();
  const title = String(body.title || "").slice(0, 200);
  if (!story) {
    await sendJson(res, 400, { ok: false, error: "Geen verhaaltekst om door te sturen." });
    return;
  }
  const { started } = await ensureDreamweaverRunning();
  const handoffResponse = await fetch(`${DREAMWEAVER_URL}/api/handoff/story`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      story,
      source: "bookreader",
      autoStart: body.autoStart !== false,
    }),
  });
  const handoff = await handoffResponse.json().catch(() => ({}));
  if (!handoffResponse.ok) {
    throw new Error(handoff.error || `DreamweaverComfy handoff mislukte (HTTP ${handoffResponse.status}).`);
  }
  const targetUrl = `${DREAMWEAVER_URL}${handoff.url || `/?handoff=${handoff.handoffId}`}`;
  if (body.openBrowser !== false) {
    try {
      spawn("xdg-open", [targetUrl], { detached: true, stdio: "ignore" }).unref();
    } catch {
      // Geen desktopomgeving; de frontend toont de URL in de melding.
    }
  }
  await sendJson(res, 200, {
    ok: true,
    url: targetUrl,
    dreamweaverStarted: started,
    wordCount: Number(handoff.wordCount || 0),
    wordLimit: Number(handoff.wordLimit || 50000),
  });
}

async function handleExternalStoryCommand(req, res) {
  const body = await readJson(req);
  const command = normalizeExternalStoryCommand(body);
  EXTERNAL_COMMAND_QUEUE.push(command);
  while (EXTERNAL_COMMAND_QUEUE.length > EXTERNAL_COMMAND_QUEUE_LIMIT) {
    EXTERNAL_COMMAND_QUEUE.shift();
  }
  await sendJson(res, 200, {
    ok: true,
    queued: EXTERNAL_COMMAND_QUEUE.length,
    command,
  });
}

async function handleExternalStoryCommandNext(res) {
  await sendJson(res, 200, {
    ok: true,
    command: EXTERNAL_COMMAND_QUEUE.shift() || null,
  });
}

function normalizeExternalStoryCommand(body) {
  const type = String(body.type || "story-from-alice");
  if (type !== "story-from-alice") {
    throw new Error(`Onbekend extern commandtype: ${type}`);
  }

  const characters = normalizeText(body.characters || "").slice(0, 3000);
  const plot = normalizeText(body.plot || "").slice(0, 6000);
  const mainEvent = normalizeText(body.mainEvent || "").slice(0, 3000);
  const libraryIntent = normalizeExternalLibraryIntent(body.libraryIntent);
  if (!characters || !plot || !mainEvent) {
    throw new Error("Alice-command mist characters, plot of mainEvent.");
  }

  return {
    id: randomUUID(),
    type,
    source: String(body.source || "alice").slice(0, 80),
    createdAt: new Date().toISOString(),
    characters,
    plot,
    mainEvent,
    userHints: normalizeText(body.userHints || "").slice(0, 2000),
    pages: clampNumber(Number(body.pages || 6), 2, 24),
    wordsPerPage: clampNumber(Number(body.wordsPerPage || 550), 180, 1000),
    genre: String(body.genre || "verhalende fictie").slice(0, 160),
    tone: String(body.tone || "beeldend, warm en spannend").slice(0, 180),
    language: String(body.language || "Auto").slice(0, 80),
    mode: body.mode === "fast" ? "fast" : "deep",
    provider: normalizeAiProvider(body.provider || "deepseek"),
    model: String(body.model || "").slice(0, 160),
    autoGenerate: body.autoGenerate !== false,
    libraryIntent,
    libraryQuery: normalizeText(body.libraryQuery || "").slice(0, 600),
    referenceStoryIds: normalizeStringArray(body.referenceStoryIds).slice(0, 5),
    sequelStoryId: String(body.sequelStoryId || "").slice(0, 160),
    libraryContextSummary: normalizeText(body.libraryContextSummary || "").slice(0, 1000),
  };
}

function normalizeExternalLibraryIntent(value) {
  const intent = String(value || "").trim().toLowerCase();
  if (intent === "reference" || intent === "references") return "reference";
  if (intent === "sequel" || intent === "vervolg") return "sequel";
  return "none";
}

async function modelCatalogPayload() {
  const [ollama, deepseekApi, xaiApi, xaiImageApi, modelslabImageApi, comfyImageApi] = await Promise.all([
    ollamaModelCatalog(),
    deepSeekApiModelCatalog(),
    xaiApiModelCatalog(),
    xaiImageApiModelCatalog(),
    modelsLabImageApiModelCatalog(),
    comfyImageApiModelCatalog(),
  ]);
  return {
    ok: true,
    ollama,
    deepseekApi,
    xaiApi,
    xaiImageApi,
    modelslabImageApi,
    comfyImageApi,
    defaults: {
      local: {
        fastContext: CONTEXT_MODEL,
        deepContext: DEEP_CONTEXT_MODEL,
        story: STORY_MODEL,
        deepStory: DEEP_STORY_MODEL,
      },
      api: {
        context: DEEPSEEK_API_CONTEXT_MODEL,
        story: DEEPSEEK_API_STORY_MODEL,
        film: DEEPSEEK_API_FILM_MODEL,
      },
      xai: {
        context: XAI_API_CONTEXT_MODEL,
        story: XAI_API_STORY_MODEL,
        film: XAI_API_FILM_MODEL,
        image: XAI_API_IMAGE_MODEL,
      },
      modelslab: {
        image: MODELSLAB_IMAGE_MODEL,
      },
      comfy: {
        image: FLUX_SCHNELL_FP8_CHECKPOINT,
      },
    },
  };
}

async function ollamaModelCatalog() {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        url: OLLAMA_URL,
        configured: false,
        models: [],
        error: `ollama_http_${response.status}`,
      };
    }

    const models = normalizeModelOptions(
      Array.isArray(payload.models)
        ? payload.models.map((item) => {
            const id = String(item.name || item.model || "").trim();
            const details = item.details || {};
            const parts = [details.parameter_size, details.quantization_level].filter(Boolean);
            return {
              id,
              label: parts.length ? `${id} (${parts.join(", ")})` : id,
              size: Number.isFinite(Number(item.size)) ? Number(item.size) : undefined,
              modifiedAt: typeof item.modified_at === "string" ? item.modified_at : undefined,
            };
          })
        : [],
    );

    return {
      url: OLLAMA_URL,
      configured: true,
      models,
    };
  } catch (error) {
    return {
      url: OLLAMA_URL,
      configured: false,
      models: [],
      error: error instanceof Error && error.message ? error.message : "ollama_unreachable",
    };
  }
}

async function deepSeekApiModelCatalog() {
  const fallbackModels = normalizeModelOptions(DEEPSEEK_API_MODEL_OPTIONS);
  if (!DEEPSEEK_API_KEY) {
    return {
      configured: false,
      baseUrl: DEEPSEEK_API_BASE_URL,
      models: fallbackModels,
    };
  }

  try {
    const response = await fetch(`${DEEPSEEK_API_BASE_URL}/models`, {
      headers: {
        Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        configured: true,
        baseUrl: DEEPSEEK_API_BASE_URL,
        models: fallbackModels,
        error: `deepseek_models_http_${response.status}`,
      };
    }

    const liveModels = Array.isArray(payload.data)
      ? payload.data.map((item) => ({
          id: String(item.id || "").trim(),
          label: String(item.id || "").trim(),
        }))
      : [];
    return {
      configured: true,
      baseUrl: DEEPSEEK_API_BASE_URL,
      models: mergeModelOptions(fallbackModels, liveModels),
    };
  } catch (error) {
    return {
      configured: true,
      baseUrl: DEEPSEEK_API_BASE_URL,
      models: fallbackModels,
      error: error instanceof Error && error.message ? error.message : "deepseek_models_unreachable",
    };
  }
}

async function xaiApiModelCatalog() {
  const fallbackModels = normalizeModelOptions(XAI_API_MODEL_OPTIONS);
  if (!XAI_API_KEY) {
    return {
      configured: false,
      baseUrl: XAI_API_BASE_URL,
      models: fallbackModels,
    };
  }

  try {
    const response = await fetch(apiUrl(XAI_API_BASE_URL, "/v1/models"), {
      headers: {
        Authorization: `Bearer ${XAI_API_KEY}`,
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        configured: true,
        baseUrl: XAI_API_BASE_URL,
        models: fallbackModels,
        error: `xai_models_http_${response.status}`,
      };
    }

    const liveModels = Array.isArray(payload.data)
      ? payload.data.map((item) => ({
          id: String(item.id || "").trim(),
          label: String(item.id || "").trim(),
        }))
      : [];
    return {
      configured: true,
      baseUrl: XAI_API_BASE_URL,
      models: mergeModelOptions(fallbackModels, liveModels),
    };
  } catch (error) {
    return {
      configured: true,
      baseUrl: XAI_API_BASE_URL,
      models: fallbackModels,
      error: error instanceof Error && error.message ? error.message : "xai_models_unreachable",
    };
  }
}

async function xaiImageApiModelCatalog() {
  const fallbackModels = normalizeModelOptions(XAI_API_IMAGE_MODEL_OPTIONS);
  if (!XAI_API_KEY) {
    return {
      configured: false,
      baseUrl: XAI_API_BASE_URL,
      models: fallbackModels,
    };
  }

  try {
    const response = await fetch(apiUrl(XAI_API_BASE_URL, "/v1/image-generation-models"), {
      headers: {
        Authorization: `Bearer ${XAI_API_KEY}`,
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        configured: true,
        baseUrl: XAI_API_BASE_URL,
        models: fallbackModels,
        error: `xai_image_models_http_${response.status}`,
      };
    }

    const liveModels = Array.isArray(payload.data)
      ? payload.data.map((item) => ({
          id: String(item.id || "").trim(),
          label: String(item.id || "").trim(),
        }))
      : [];
    return {
      configured: true,
      baseUrl: XAI_API_BASE_URL,
      models: mergeModelOptions(fallbackModels, liveModels),
    };
  } catch (error) {
    return {
      configured: true,
      baseUrl: XAI_API_BASE_URL,
      models: fallbackModels,
      error: error instanceof Error && error.message ? error.message : "xai_image_models_unreachable",
    };
  }
}

async function modelsLabImageApiModelCatalog() {
  const extraModels = String(process.env.BOOKREADER_MODELSLAB_IMAGE_MODELS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .map((id) => ({ id, label: id }));
  const models = mergeModelOptions(normalizeModelOptions(MODELSLAB_IMAGE_MODEL_OPTIONS), extraModels);
  return {
    configured: Boolean(MODELSLAB_API_KEY),
    baseUrl: MODELSLAB_API_BASE_URL,
    models,
  };
}

async function comfyImageApiModelCatalog() {
  const checkpointPath = fluxCheckpointPath(FLUX_SCHNELL_FP8_CHECKPOINT);
  const configured = existsSync(checkpointPath);
  return {
    configured,
    baseUrl: COMFY_URL,
    models: normalizeModelOptions([
      {
        id: FLUX_SCHNELL_FP8_CHECKPOINT,
        label: `${FLUX_SCHNELL_FP8_TITLE}${configured ? "" : " (checkpoint ontbreekt)"}`,
      },
    ]),
    ...(configured ? {} : { error: `missing_checkpoint:${checkpointPath}` }),
  };
}

function mergeModelOptions(primary, secondary) {
  return normalizeModelOptions([...primary, ...secondary]);
}

function normalizeModelOptions(models) {
  const seen = new Set();
  return models
    .map((item) => {
      const id = sanitizeModelName(item.id);
      if (!id || seen.has(id)) return null;
      seen.add(id);
      return {
        id,
        label: String(item.label || id).trim() || id,
        ...(Number.isFinite(Number(item.size)) ? { size: Number(item.size) } : {}),
        ...(typeof item.modifiedAt === "string" && item.modifiedAt ? { modifiedAt: item.modifiedAt } : {}),
      };
    })
    .filter(Boolean);
}

function sanitizeModelName(value) {
  const model = String(value || "").trim().slice(0, 220);
  return model && /^[A-Za-z0-9._:/@+-]+$/.test(model) ? model : "";
}

function selectRequestModel(requestedModel, fallbackModel) {
  return sanitizeModelName(requestedModel) || fallbackModel;
}

function normalizeAiProvider(value) {
  const provider = String(value || "").trim().toLowerCase();
  if (provider === "grok" || provider === "xai" || provider === "xai-api") return "grok";
  if (provider === "api" || provider === "deepseek" || provider === "deepseek-api") return "deepseek";
  return "local";
}

function apiDefaultModel(provider, purpose) {
  if (provider === "grok") {
    if (purpose === "context") return XAI_API_CONTEXT_MODEL;
    if (purpose === "film") return XAI_API_FILM_MODEL;
    return XAI_API_STORY_MODEL;
  }
  if (purpose === "context") return DEEPSEEK_API_CONTEXT_MODEL;
  if (purpose === "film") return DEEPSEEK_API_FILM_MODEL;
  return DEEPSEEK_API_STORY_MODEL;
}

function apiProviderLabel(provider) {
  return provider === "grok" ? "Grok API" : "DeepSeek API";
}

function apiResponseProvider(provider) {
  return provider === "grok" ? "xai-api" : "deepseek-api";
}

async function handleProjectList(res) {
  const scannedDirs = projectSearchDirs();
  const projects = [];
  const seen = new Set();

  for (const filePath of collectProjectFiles(scannedDirs)) {
    if (seen.has(filePath)) continue;
    seen.add(filePath);
    const record = readBookProjectFile(filePath);
    if (!record) continue;
    projects.push(projectSummary(record.project, filePath, record.stat));
  }

  projects.sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt) || a.title.localeCompare(b.title));
  await sendJson(res, 200, { ok: true, scannedDirs, projects });
}

async function handleProjectOpen(url, res) {
  const id = decodeURIComponent(url.pathname.replace("/api/projects/open/", ""));
  const filePath = decodeProjectPath(id);
  if (!filePath || !isAllowedProjectPath(filePath)) {
    await sendJson(res, 404, { ok: false, error: "project_not_found" });
    return;
  }

  const record = readBookProjectFile(filePath);
  if (!record) {
    await sendJson(res, 404, { ok: false, error: "project_not_found" });
    return;
  }

  await sendJson(res, 200, {
    ok: true,
    fileName: basename(filePath),
    filePath,
    project: record.project,
  });
}

async function handleLibraryList(res) {
  const payload = await runSqliteTool(["list", "--db", SQLITE_DB]);
  await sendJson(res, 200, payload);
}

async function handleLibraryOpen(url, res) {
  const id = decodeURIComponent(url.pathname.replace("/api/library/open/", ""));
  const payload = await runSqliteTool(["open", "--db", SQLITE_DB, "--id", id]);
  if (!payload.ok) {
    await sendJson(res, 404, payload);
    return;
  }
  await sendJson(res, 200, payload);
}

async function handleLibrarySave(req, res) {
  const body = await readJson(req);
  if (!isBookReaderProject(body.project)) {
    await sendJson(res, 400, { ok: false, error: "invalid_project" });
    return;
  }

  const payload = await runSqliteTool(
    ["save", "--db", SQLITE_DB],
    JSON.stringify({
      project: normalizeBookReaderProject(body.project, new Date().toISOString()),
      categoryIds: Array.isArray(body.categoryIds) ? body.categoryIds.map((item) => String(item || "").trim()).filter(Boolean) : [],
      sourcePath: typeof body.sourcePath === "string" ? body.sourcePath : undefined,
      fileName: typeof body.fileName === "string" ? body.fileName : undefined,
    }),
  );
  await sendJson(res, payload.ok ? 200 : 400, payload);
}

async function handleLibraryDelete(url, res) {
  const id = decodeURIComponent(url.pathname.replace("/api/library/delete/", ""));
  const payload = await runSqliteTool(["delete", "--db", SQLITE_DB, "--id", id]);
  await sendJson(res, payload.ok ? 200 : 404, payload);
}

async function handleLibraryImportJson(req, res) {
  const body = await readJson(req);
  const bodyPaths = Array.isArray(body.paths) ? body.paths.map((item) => String(item || "").trim()).filter(Boolean) : [];
  const paths = bodyPaths.length ? bodyPaths : projectSearchDirs();
  const args = ["import", "--db", SQLITE_DB];
  for (const dirPath of paths) args.push("--path", dirPath);
  const payload = await runSqliteTool(args);
  await sendJson(res, payload.ok ? 200 : 400, {
    ...payload,
    scannedDirs: paths,
  });
}

async function handleLibraryCategories(res) {
  const payload = await runSqliteTool(["categories", "--db", SQLITE_DB]);
  await sendJson(res, 200, payload);
}

async function handleLibraryCategoryCreate(req, res) {
  const body = await readJson(req);
  const name = String(body.name || "").trim();
  if (!name) {
    await sendJson(res, 400, { ok: false, error: "empty_category_name" });
    return;
  }
  const payload = await runSqliteTool(["create-category", "--db", SQLITE_DB, "--name", name]);
  await sendJson(res, 200, payload);
}

async function handleLibraryCategoryAssign(req, res) {
  const body = await readJson(req);
  const projectId = String(body.projectId || "").trim();
  const categoryId = String(body.categoryId || "").trim();
  if (!projectId || !categoryId) {
    await sendJson(res, 400, { ok: false, error: "missing_category_assignment" });
    return;
  }
  const payload = await runSqliteTool(["assign-category", "--db", SQLITE_DB, "--project-id", projectId, "--category-id", categoryId]);
  await sendJson(res, payload.ok ? 200 : 404, payload);
}

function projectSearchDirs() {
  const configured = String(process.env.BOOKREADER_PROJECT_SCAN_DIRS || "")
    .split(":")
    .map((item) => item.trim())
    .filter(Boolean);
  return uniquePaths([
    ...configured,
    PROJECTS_DIR,
    OUTPUT_DIR,
    join(process.env.HOME || homedir(), "Downloads"),
  ]).filter((dirPath) => existsSync(dirPath));
}

function uniquePaths(paths) {
  const seen = new Set();
  const output = [];
  for (const item of paths) {
    const path = resolve(item);
    if (seen.has(path)) continue;
    seen.add(path);
    output.push(path);
  }
  return output;
}

function collectProjectFiles(searchDirs) {
  const files = [];
  for (const dirPath of searchDirs) {
    collectProjectFilesInDir(dirPath, files, 0);
    if (files.length >= 250) break;
  }
  return files.slice(0, 250);
}

function collectProjectFilesInDir(dirPath, files, depth) {
  if (files.length >= 250 || depth > 2) return;
  let entries;
  try {
    entries = readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (files.length >= 250 || entry.name.startsWith(".")) continue;
    const filePath = join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectProjectFilesInDir(filePath, files, depth + 1);
      continue;
    }
    if (entry.isFile() && isBookReaderProjectFileName(entry.name)) {
      files.push(resolve(filePath));
    }
  }
}

function isBookReaderProjectFileName(fileName) {
  return /\.bookreader(?:\s*\(\d+\))?\.json$/i.test(fileName) || /\.bookreader\.json$/i.test(fileName);
}

function readBookProjectFile(filePath) {
  try {
    const stat = statSync(filePath);
    if (!stat.isFile() || stat.size > PROJECT_FILE_MAX_BYTES) return null;
    const payload = JSON.parse(readFileSync(filePath, "utf8"));
    if (!isBookReaderProject(payload)) return null;
    return { project: normalizeBookReaderProject(payload, stat.mtime.toISOString()), stat };
  } catch {
    return null;
  }
}

function isBookReaderProject(value) {
  return Boolean(
    value &&
      typeof value === "object" &&
      value.schema === "bookreader.project.v1" &&
      typeof value.title === "string" &&
      typeof value.rawText === "string",
  );
}

function normalizeBookReaderProject(project, fallbackSavedAt) {
  return {
    schema: "bookreader.project.v1",
    savedAt: typeof project.savedAt === "string" ? project.savedAt : fallbackSavedAt,
    title: String(project.title || "Nieuw verhaal"),
    rawText: String(project.rawText || ""),
    illustrationStyleId: String(project.illustrationStyleId || "storybook"),
    chapterIllustrations: Array.isArray(project.chapterIllustrations) ? project.chapterIllustrations : [],
    characterPortraits: Array.isArray(project.characterPortraits) ? project.characterPortraits : [],
    bookCover: project.bookCover && typeof project.bookCover === "object" ? project.bookCover : undefined,
    contextAnalysis: project.contextAnalysis,
    filmPlan: project.filmPlan,
    storyPrompt: project.storyPrompt && typeof project.storyPrompt === "object" ? project.storyPrompt : undefined,
  };
}

function projectSummary(project, filePath, stat) {
  return {
    id: encodeProjectPath(filePath),
    title: project.title || basename(filePath),
    savedAt: project.savedAt || stat.mtime.toISOString(),
    wordCount: countWords(project.rawText),
    chapterCount: estimateChapterCount(project.rawText),
    preview: projectPreview(project.rawText),
    fileName: basename(filePath),
    filePath,
  };
}

function projectPreview(rawText) {
  return truncate(String(rawText || "").replace(/^#{1,3}\s+.+$/gm, " "), 150) || "Leeg verhaal";
}

function estimateChapterCount(rawText) {
  const text = String(rawText || "");
  const pageMarkers = (text.match(/^##\s+/gm) || []).length;
  if (pageMarkers) return pageMarkers;
  const headings = (text.match(/^(?:hoofdstuk|chapter|pagina|page)\s+\d+/gim) || []).length;
  return headings || (text.trim() ? 1 : 0);
}

function encodeProjectPath(filePath) {
  return Buffer.from(resolve(filePath), "utf8").toString("base64url");
}

function decodeProjectPath(id) {
  try {
    return resolve(Buffer.from(String(id || ""), "base64url").toString("utf8"));
  } catch {
    return "";
  }
}

function isAllowedProjectPath(filePath) {
  const resolved = resolve(filePath);
  if (!isBookReaderProjectFileName(basename(resolved))) return false;
  return projectSearchDirs().some((dirPath) => {
    const rel = relative(dirPath, resolved);
    return rel && !rel.startsWith("..") && !rel.startsWith(sep);
  });
}

async function handleContextAnalyze(req, res) {
  const body = await readJson(req);
  const title = String(body.title || "Untitled").slice(0, 220);
  const rawText = String(body.rawText || "");
  const chapterTitle = String(body.chapterTitle || "");
  const chapterText = String(body.chapterText || "");
  const style = String(body.style || "storybook");
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const localModel = mode === "deep" ? DEEP_CONTEXT_MODEL : CONTEXT_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "context");
  const model = selectRequestModel(body.model, defaultModel);
  const timeoutMs = mode === "deep" ? DEEP_CONTEXT_TIMEOUT_MS : CONTEXT_TIMEOUT_MS;
  const maxContextChars = mode === "deep" ? Math.max(MAX_CONTEXT_CHARS, 36000) : MAX_CONTEXT_CHARS;
  const providerLabel = provider === "local" ? "DeepSeek" : apiProviderLabel(provider);

  if (!rawText.trim() && !chapterText.trim()) {
    await sendJson(res, 400, { ok: false, error: "empty_text" });
    return;
  }

  const fallbackAnalysis = buildHeuristicContextAnalysis({
    title,
    rawText: rawText.slice(0, maxContextChars),
    chapterTitle,
    chapterText,
    style,
  });
  const prompt = buildContextPrompt({
    title,
    rawText: rawText.slice(0, maxContextChars),
    chapterTitle,
    chapterText: chapterText.slice(0, 22000),
    style,
    fallbackAnalysis,
  });

  if (provider !== "local") {
    const apiResult = await runDeepSeekApiChat({
      apiProvider: provider,
      res,
      model,
      messages: [
        {
          role: "system",
          content: "You are BookReader's story-continuity director. Return only compact valid JSON. Do not include markdown, notes, or hidden reasoning.",
        },
        { role: "user", content: prompt },
      ],
      temperature: mode === "deep" ? 0.08 : 0.12,
      maxTokens: mode === "deep" ? 2600 : 1800,
      responseFormat: { type: "json_object" },
      timeoutMs,
      timeoutError: "context_model_timeout",
      timeoutMessage: `${providerLabel}-contextanalyse duurde langer dan ${timeoutMs} ms. Probeer een korter hoofdstuk of het snelle model.`,
      unreachableError: "context_model_unreachable",
      unreachableMessage: `${providerLabel} kon niet worden bereikt voor contextanalyse.`,
      failureError: "context_model_failed",
    });
    if (apiResult.clientClosed) return;
    if (!apiResult.ok) {
      await sendJson(res, apiResult.status, apiResult.payload);
      return;
    }

    const parsed = parseModelJson(apiResult.content);
    if (!parsed) {
      await sendJson(res, 200, {
        ok: true,
        provider: apiResponseProvider(provider),
        model,
        mode,
        fallbackUsed: true,
        fallbackReasons: ["context_json_parse_failed"],
        warning: `${providerLabel} gaf geen geldige JSON terug; lokale contextfallback gebruikt.`,
        analysis: fallbackAnalysis,
        preview: String(apiResult.content || "").slice(0, 1200),
      });
      return;
    }

    const merged = mergeContextAnalysis(normalizeContextAnalysis(parsed), fallbackAnalysis);
    await sendJson(res, 200, {
      ok: true,
      provider: apiResponseProvider(provider),
      model,
      mode,
      fallbackUsed: merged.fallbackUsed,
      fallbackReasons: merged.fallbackReasons,
      analysis: merged.analysis,
    });
    return;
  }

  const available = await isOllamaModelAvailable(model);
  if (!available) {
    await sendJson(res, 503, {
      ok: false,
      error: "context_model_not_available",
      message: `Ollama model ${model} is niet beschikbaar. Run: ollama pull ${model}`,
      model,
    });
    return;
  }

  let response;
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error("context_timeout")), timeoutMs);
  res.on("close", () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  });
  try {
    response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        format: "json",
        options: {
          temperature: mode === "deep" ? 0.1 : 0.15,
          num_ctx: mode === "deep" ? 8192 : 4096,
          num_predict: mode === "deep" ? 1600 : 1200,
        },
        keep_alive: "10m",
      }),
      signal: abortController.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return;
    const timedOut = message === "context_timeout" || (error instanceof Error && error.name === "TimeoutError");
    await sendJson(res, timedOut ? 504 : 502, {
      ok: false,
      error: timedOut ? "context_model_timeout" : "context_model_unreachable",
      message: timedOut
        ? `DeepSeek-contextanalyse duurde langer dan ${timeoutMs} ms. Probeer een korter hoofdstuk of het snelle model.`
        : "Ollama kon niet worden bereikt voor DeepSeek-contextanalyse.",
      model,
    });
    return;
  } finally {
    clearTimeout(timeoutHandle);
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, { ok: false, error: "context_model_failed", details: payload });
    return;
  }

  const parsed = parseModelJson(String(payload.response || ""));
  if (!parsed) {
    await sendJson(res, 200, {
      ok: true,
      provider: "ollama",
      model,
      mode,
      fallbackUsed: true,
      fallbackReasons: ["context_json_parse_failed"],
      warning: "DeepSeek gaf geen geldige JSON terug; lokale contextfallback gebruikt.",
      analysis: fallbackAnalysis,
      preview: String(payload.response || "").slice(0, 1200),
    });
    return;
  }

  const merged = mergeContextAnalysis(normalizeContextAnalysis(parsed), fallbackAnalysis);
  await sendJson(res, 200, {
    ok: true,
    provider: "ollama",
    model,
    mode,
    fallbackUsed: merged.fallbackUsed,
    fallbackReasons: merged.fallbackReasons,
    analysis: merged.analysis,
  });
}

async function handleStoryGenerate(req, res) {
  const body = await readJson(req);
  const prompt = String(body.prompt || "").trim();
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const narrativePreset = body.narrativePreset === "rich_intro" ? "rich_intro" : "balanced";
  const localModel = mode === "deep" ? DEEP_STORY_MODEL : STORY_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "story");
  const model = selectRequestModel(body.model, defaultModel);
  const timeoutMs = mode === "deep" ? DEEP_STORY_TIMEOUT_MS : STORY_TIMEOUT_MS;
  const providerLabel = provider === "local" ? "DeepSeek" : apiProviderLabel(provider);
  const pages = clampNumber(Number(body.pages || (narrativePreset === "rich_intro" ? 6 : 4)), narrativePreset === "rich_intro" ? 4 : 1, mode === "deep" ? 24 : 12);
  const wordsPerPage = clampNumber(Number(body.wordsPerPage || (narrativePreset === "rich_intro" ? 750 : 550)), narrativePreset === "rich_intro" ? 650 : 180, 1000);
  const genre = String(body.genre || "avontuurlijk verhaal").slice(0, 160);
  const audience = String(body.audience || "algemeen publiek").slice(0, 160);
  const tone = String(body.tone || "beeldend, helder en menselijk").slice(0, 180);
  const requestedLanguage = String(body.language || "Auto").slice(0, 80);
  const language = resolveStoryLanguage(requestedLanguage, prompt);
  const pageLabel = storyPageLabel(language);
  const referenceTitle = String(body.referenceTitle || "").slice(0, 220);
  const referenceText = normalizeText(body.referenceText || "").slice(0, REFERENCE_MAX_CHARS);
  const referenceGuide = buildReferenceGuide({ referenceTitle, referenceText, language });
  const sequelOfTitle = String(body.sequelOfTitle || "").slice(0, 220);
  const sequelOfText = normalizeText(body.sequelOfText || "").slice(0, REFERENCE_MAX_CHARS);
  const sequelGuide = buildReferenceGuide({ referenceTitle: sequelOfTitle, referenceText: sequelOfText, language });

  if (!prompt) {
    await sendJson(res, 400, { ok: false, error: "empty_prompt" });
    return;
  }

  const targetWords = pages * wordsPerPage;
  const generationPrompt = buildStoryGenerationPrompt({
    prompt,
    pages,
    wordsPerPage,
    targetWords,
    genre,
    audience,
    tone,
    language,
    pageLabel,
    narrativePreset,
    referenceGuide,
    referenceText,
    sequelOfTitle,
    sequelOfText,
    sequelGuide,
  });

  if (provider !== "local") {
    const apiResult = await runDeepSeekApiChat({
      apiProvider: provider,
      res,
      model,
      messages: [
        {
          role: "system",
          content: "You are BookReader's story writer. Return only the requested story text. Do not include analysis, notes, JSON, or hidden reasoning.",
        },
        { role: "user", content: generationPrompt },
      ],
      temperature: mode === "deep" ? 0.85 : 0.8,
      topP: 0.95,
      maxTokens: Math.min(64000, Math.max(mode === "deep" ? 2800 : 1400, Math.round(targetWords * 2.25))),
      timeoutMs,
      timeoutError: "story_model_timeout",
      timeoutMessage: `${providerLabel}-verhaalgeneratie duurde langer dan ${timeoutMs} ms. Probeer minder pagina's of het snelle model.`,
      unreachableError: "story_model_unreachable",
      unreachableMessage: `${providerLabel} kon niet worden bereikt voor verhaalgeneratie.`,
      failureError: "story_model_failed",
    });
    if (apiResult.clientClosed) return;
    if (!apiResult.ok) {
      await sendJson(res, apiResult.status, apiResult.payload);
      return;
    }

    const rawStory = cleanGeneratedStory(apiResult.content);
    const extractedTitle = extractStoryTitle(rawStory);
    const title = extractedTitle && !isGenericStoryTitle(extractedTitle) ? extractedTitle : fallbackStoryTitle(prompt, language);
    const story = enrichPageHeadings(ensureStoryShape(rawStory, title, pages, pageLabel), pageLabel);
    const quality = assessStoryQuality(story, {
      title,
      pages,
      requestedWords: targetWords,
      language,
      pageLabel,
    });
    if (!quality.ok) {
      await sendJson(res, 422, {
        ok: false,
        error: "story_quality_failed",
        message: quality.message,
        model,
        mode,
        provider: apiResponseProvider(provider),
        quality,
        preview: story.slice(0, 1400),
      });
      return;
    }
    await sendJson(res, 200, {
      ok: true,
      provider: apiResponseProvider(provider),
      model,
      mode,
      title,
      story,
      requestedPages: pages,
      requestedWords: targetWords,
      language,
      wordCount: countWords(story),
      warnings: quality.warnings,
    });
    return;
  }

  const available = await isOllamaModelAvailable(model);
  if (!available) {
    await sendJson(res, 503, {
      ok: false,
      error: "story_model_not_available",
      message: `Ollama model ${model} is niet beschikbaar. Run: ollama pull ${model}`,
      model,
    });
    return;
  }
  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error("story_timeout")), timeoutMs);
  res.on("close", () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  });

  let response;
  try {
    response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: generationPrompt,
        stream: false,
        options: {
          temperature: mode === "deep" ? 0.85 : 0.8,
          top_p: 0.95,
          num_ctx: mode === "deep" ? 8192 : 4096,
          num_predict: Math.min(mode === "deep" ? 12000 : 6000, Math.max(mode === "deep" ? 2200 : 1200, Math.round(targetWords * 2.2))),
        },
        keep_alive: "10m",
      }),
      signal: abortController.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return;
    const timedOut = message === "story_timeout" || (error instanceof Error && error.name === "TimeoutError");
    await sendJson(res, timedOut ? 504 : 502, {
      ok: false,
      error: timedOut ? "story_model_timeout" : "story_model_unreachable",
      message: timedOut
        ? `DeepSeek-verhaalgeneratie duurde langer dan ${timeoutMs} ms. Probeer minder pagina's of het snelle model.`
        : "Ollama kon niet worden bereikt voor verhaalgeneratie.",
      model,
    });
    return;
  } finally {
    clearTimeout(timeoutHandle);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, { ok: false, error: "story_model_failed", details: payload });
    return;
  }

  const rawStory = cleanGeneratedStory(String(payload.response || ""));
  const extractedTitle = extractStoryTitle(rawStory);
  const title = extractedTitle && !isGenericStoryTitle(extractedTitle) ? extractedTitle : fallbackStoryTitle(prompt, language);
  const story = enrichPageHeadings(ensureStoryShape(rawStory, title, pages, pageLabel), pageLabel);
  const quality = assessStoryQuality(story, {
    title,
    pages,
    requestedWords: targetWords,
    language,
    pageLabel,
  });
  if (!quality.ok) {
    await sendJson(res, 422, {
      ok: false,
      error: "story_quality_failed",
      message: quality.message,
      model,
      mode,
      quality,
      preview: story.slice(0, 1400),
    });
    return;
  }
  await sendJson(res, 200, {
    ok: true,
    provider: "ollama",
    model,
    mode,
    title,
    story,
    requestedPages: pages,
    requestedWords: targetWords,
    language,
    wordCount: countWords(story),
    warnings: quality.warnings,
  });
}

async function handleBookMakerInterview(req, res) {
  const body = await readJson(req);
  const messages = normalizeBookMakerMessages(body.messages);
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const localModel = mode === "deep" ? DEEP_CONTEXT_MODEL : CONTEXT_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "context");
  const model = selectRequestModel(body.model, defaultModel);

  if (!messages.some((message) => message.role === "john")) {
    await sendJson(res, 200, {
      ok: true,
      provider: provider === "local" ? "ollama" : apiResponseProvider(provider),
      model,
      mode,
      fallbackUsed: true,
      reply: bookMakerOpeningLine(),
    });
    return;
  }

  const content = await runBookMakerTextModel({
    res,
    provider,
    model,
    mode,
    system: bookMakerPersonaSystem(),
    prompt: buildBookMakerInterviewPrompt(messages),
    temperature: 0.58,
    maxTokens: 600,
    json: false,
    taskLabel: "Talle-interview",
  });
  if (content.clientClosed) return;
  if (!content.ok) {
    await sendJson(res, content.status, content.payload);
    return;
  }

  const reply = cleanBookMakerReply(content.text) || fallbackBookMakerQuestion(messages);
  await sendJson(res, 200, {
    ok: true,
    provider: provider === "local" ? "ollama" : apiResponseProvider(provider),
    model,
    mode,
    reply,
    fallbackUsed: !cleanBookMakerReply(content.text),
  });
}

async function handleBookMakerPrompt(req, res) {
  const body = await readJson(req);
  const messages = normalizeBookMakerMessages(body.messages);
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const localModel = mode === "deep" ? DEEP_STORY_MODEL : STORY_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "story");
  const model = selectRequestModel(body.model, defaultModel);
  const language = String(body.language || "Nederlands").slice(0, 80);

  if (!messages.some((message) => message.role === "john")) {
    await sendJson(res, 400, { ok: false, error: "empty_interview", message: "Beantwoord eerst minstens een vraag van Talle." });
    return;
  }

  const content = await runBookMakerTextModel({
    res,
    provider,
    model,
    mode,
    system: "You turn interview transcripts into compact BookReader story briefs. Return only valid JSON.",
    prompt: buildBookMakerPromptExtractionPrompt(messages, language),
    temperature: 0.18,
    maxTokens: mode === "deep" ? 2000 : 1400,
    json: true,
    taskLabel: "Boek-maker prompt",
  });
  if (content.clientClosed) return;
  if (!content.ok) {
    await sendJson(res, content.status, content.payload);
    return;
  }

  const parsed = parseModelJson(content.text);
  const normalized = parsed
    ? normalizeBookMakerPromptPayload(parsed, messages, language)
    : fallbackBookMakerPrompt(messages, language);
  await sendJson(res, 200, {
    ok: true,
    provider: provider === "local" ? "ollama" : apiResponseProvider(provider),
    model,
    mode,
    ...normalized,
    fallbackUsed: !parsed,
    ...(parsed ? {} : { warning: "Het model gaf geen geldige JSON terug; lokale promptfallback gebruikt." }),
  });
}

async function handleStoryRechapter(req, res) {
  const body = await readJson(req);
  const title = String(body.title || "Nieuw verhaal").slice(0, 220);
  const rawText = normalizeText(body.rawText || "");
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const localModel = mode === "deep" ? DEEP_STORY_MODEL : STORY_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "story");
  const model = selectRequestModel(body.model, defaultModel);
  const timeoutMs = mode === "deep" ? DEEP_STORY_TIMEOUT_MS : STORY_TIMEOUT_MS;
  const requestedLanguage = String(body.language || "Auto").slice(0, 80);
  const language = resolveStoryLanguage(requestedLanguage, rawText);
  const chapterLabel = storyChapterLabel(language);
  const targetChapters = clampNumber(Number(body.targetChapters || estimateChapterCount(rawText) || 8), 2, 40);
  const sourceText = rawText.slice(0, mode === "deep" ? 90000 : 52000);
  const providerLabel = provider === "local" ? "DeepSeek" : apiProviderLabel(provider);

  if (!sourceText.trim()) {
    await sendJson(res, 400, { ok: false, error: "empty_text" });
    return;
  }

  const prompt = buildStoryRechapterPrompt({
    title,
    rawText: sourceText,
    targetChapters,
    language,
    chapterLabel,
  });
  const originalWords = countWords(sourceText);

  if (provider !== "local") {
    const apiResult = await runDeepSeekApiChat({
      apiProvider: provider,
      res,
      model,
      messages: [
        {
          role: "system",
          content: "You are BookReader's chapter editor. Return only the re-chaptered Markdown story. Do not include analysis, JSON, notes, or hidden reasoning.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.08,
      maxTokens: Math.min(64000, Math.max(3200, Math.round(originalWords * 1.9))),
      timeoutMs,
      timeoutError: "rechapter_model_timeout",
      timeoutMessage: `${providerLabel}-hoofdstukindeling duurde langer dan ${timeoutMs} ms. Probeer minder tekst of de snelle stand.`,
      unreachableError: "rechapter_model_unreachable",
      unreachableMessage: `${providerLabel} kon niet worden bereikt voor hoofdstukindeling.`,
      failureError: "rechapter_model_failed",
    });
    if (apiResult.clientClosed) return;
    if (!apiResult.ok) {
      await sendJson(res, apiResult.status, apiResult.payload);
      return;
    }
    await sendRechapterResult(res, {
      provider: apiResponseProvider(provider),
      model,
      mode,
      title,
      rawText: sourceText,
      generatedText: apiResult.content,
      targetChapters,
      chapterLabel,
    });
    return;
  }

  const available = await isOllamaModelAvailable(model);
  if (!available) {
    await sendJson(res, 503, {
      ok: false,
      error: "rechapter_model_not_available",
      message: `Ollama model ${model} is niet beschikbaar. Run: ollama pull ${model}`,
      model,
    });
    return;
  }

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error("rechapter_timeout")), timeoutMs);
  res.on("close", () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  });

  let response;
  try {
    response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: {
          temperature: 0.08,
          top_p: 0.85,
          num_ctx: mode === "deep" ? 8192 : 4096,
          num_predict: Math.min(mode === "deep" ? 16000 : 9000, Math.max(2800, Math.round(originalWords * 1.8))),
        },
        keep_alive: "10m",
      }),
      signal: abortController.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return;
    const timedOut = message === "rechapter_timeout" || (error instanceof Error && error.name === "TimeoutError");
    await sendJson(res, timedOut ? 504 : 502, {
      ok: false,
      error: timedOut ? "rechapter_model_timeout" : "rechapter_model_unreachable",
      message: timedOut
        ? `Lokale hoofdstukindeling duurde langer dan ${timeoutMs} ms. Probeer minder tekst of een sneller model.`
        : "Ollama kon niet worden bereikt voor hoofdstukindeling.",
      model,
    });
    return;
  } finally {
    clearTimeout(timeoutHandle);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, { ok: false, error: "rechapter_model_failed", details: payload });
    return;
  }

  await sendRechapterResult(res, {
    provider: "ollama",
    model,
    mode,
    title,
    rawText: sourceText,
    generatedText: String(payload.response || ""),
    targetChapters,
    chapterLabel,
  });
}

async function handleFilmPlan(req, res) {
  const body = await readJson(req);
  const title = String(body.title || "Untitled").slice(0, 220);
  const rawText = normalizeText(body.rawText || "");
  const mode = body.mode === "deep" ? "deep" : "fast";
  const provider = normalizeAiProvider(body.provider);
  const localModel = mode === "deep" ? DEEP_STORY_MODEL : STORY_MODEL;
  const defaultModel = provider === "local" ? localModel : apiDefaultModel(provider, "film");
  const model = selectRequestModel(body.model, defaultModel);
  const timeoutMs = mode === "deep" ? DEEP_FILM_TIMEOUT_MS : FILM_TIMEOUT_MS;
  const providerLabel = provider === "local" ? "DeepSeek" : apiProviderLabel(provider);
  const targetMinutes = clampNumber(Number(body.targetMinutes || 7), 5, 10);
  const sceneCount = clampNumber(Number(body.sceneCount || targetMinutes * 2), 6, 24);
  const style = String(body.style || "cinematic").slice(0, 120);
  const sourceText = rawText.slice(0, mode === "deep" ? 70000 : 36000);

  if (!sourceText.trim()) {
    await sendJson(res, 400, { ok: false, error: "empty_text" });
    return;
  }

  const fallbackPlan = buildHeuristicFilmPlan({
    title,
    rawText: sourceText,
    targetMinutes,
    sceneCount,
    style,
  });
  const prompt = buildFilmPlanPrompt({
    title,
    rawText: sourceText,
    targetMinutes,
    sceneCount,
    style,
    fallbackPlan,
  });

  if (provider !== "local") {
    const apiResult = await runDeepSeekApiChat({
      apiProvider: provider,
      res,
      model,
      messages: [
        {
          role: "system",
          content: "You are BookReader's film adaptation director. Return only compact valid JSON. Do not include markdown, notes, or hidden reasoning.",
        },
        { role: "user", content: prompt },
      ],
      temperature: mode === "deep" ? 0.18 : 0.24,
      maxTokens: mode === "deep" ? 9000 : 5200,
      responseFormat: { type: "json_object" },
      timeoutMs,
      timeoutError: "film_model_timeout",
      timeoutMessage: `${providerLabel}-filmplan duurde langer dan ${timeoutMs} ms. Probeer minder scènes of het snelle model.`,
      unreachableError: "film_model_unreachable",
      unreachableMessage: `${providerLabel} kon niet worden bereikt voor het filmplan.`,
      failureError: "film_model_failed",
    });
    if (apiResult.clientClosed) return;
    if (!apiResult.ok) {
      await sendJson(res, apiResult.status, apiResult.payload);
      return;
    }

    const parsed = parseModelJson(apiResult.content);
    if (!parsed) {
      await sendJson(res, 200, {
        ok: true,
        provider: apiResponseProvider(provider),
        model,
        mode,
        fallbackUsed: true,
        warning: `${providerLabel} gaf geen geldige JSON terug; lokaal filmplan gebruikt.`,
        plan: fallbackPlan,
        preview: String(apiResult.content || "").slice(0, 1200),
      });
      return;
    }

    await sendJson(res, 200, {
      ok: true,
      provider: apiResponseProvider(provider),
      model,
      mode,
      fallbackUsed: false,
      plan: normalizeFilmPlan(parsed, fallbackPlan),
    });
    return;
  }

  const available = await isOllamaModelAvailable(model);
  if (!available) {
    await sendJson(res, 200, {
      ok: true,
      provider: "heuristic",
      model,
      mode,
      fallbackUsed: true,
      warning: `Ollama model ${model} is niet beschikbaar; lokaal filmplan gebruikt.`,
      plan: fallbackPlan,
    });
    return;
  }

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error("film_timeout")), timeoutMs);
  res.on("close", () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  });

  let response;
  try {
    response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        format: "json",
        options: {
          temperature: mode === "deep" ? 0.2 : 0.26,
          num_ctx: mode === "deep" ? 8192 : 4096,
          num_predict: mode === "deep" ? 6500 : 3600,
        },
        keep_alive: "10m",
      }),
      signal: abortController.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return;
    await sendJson(res, 200, {
      ok: true,
      provider: "heuristic",
      model,
      mode,
      fallbackUsed: true,
      warning:
        message === "film_timeout"
          ? `Filmplan duurde langer dan ${timeoutMs} ms; lokaal filmplan gebruikt.`
          : "Ollama kon niet worden bereikt; lokaal filmplan gebruikt.",
      plan: fallbackPlan,
    });
    return;
  } finally {
    clearTimeout(timeoutHandle);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, 200, {
      ok: true,
      provider: "heuristic",
      model,
      mode,
      fallbackUsed: true,
      warning: "Ollama gaf een fout terug; lokaal filmplan gebruikt.",
      plan: fallbackPlan,
      details: payload,
    });
    return;
  }

  const parsed = parseModelJson(String(payload.response || ""));
  await sendJson(res, 200, {
    ok: true,
    provider: parsed ? "ollama" : "heuristic",
    model,
    mode,
    fallbackUsed: !parsed,
    warning: parsed ? undefined : "Ollama gaf geen geldige JSON terug; lokaal filmplan gebruikt.",
    plan: parsed ? normalizeFilmPlan(parsed, fallbackPlan) : fallbackPlan,
  });
}

async function handleDeepSeekKeySave(req, res) {
  const body = await readJson(req);
  const clear = body.clear === true;
  const apiKey = String(body.apiKey || "").trim();

  if (clear || !apiKey) {
    writeProjectEnvValue("BOOKREADER_DEEPSEEK_API_KEY", "");
    delete process.env.BOOKREADER_DEEPSEEK_API_KEY;
    DEEPSEEK_API_KEY = "";
    await sendJson(res, 200, {
      ok: true,
      configured: false,
      message: "DeepSeek API key is gewist.",
    });
    return;
  }

  if (!/^sk-[A-Za-z0-9_-]{8,}$/.test(apiKey) || apiKey.length > 500) {
    await sendJson(res, 400, {
      ok: false,
      error: "invalid_deepseek_api_key",
      message: "DeepSeek API keys beginnen normaal met sk-. Controleer de sleutel en probeer opnieuw.",
    });
    return;
  }

  writeProjectEnvValue("BOOKREADER_DEEPSEEK_API_KEY", apiKey);
  process.env.BOOKREADER_DEEPSEEK_API_KEY = apiKey;
  DEEPSEEK_API_KEY = apiKey;

  await sendJson(res, 200, {
    ok: true,
    configured: true,
    message: "DeepSeek API key is opgeslagen.",
  });
}

async function handleXaiKeySave(req, res) {
  const body = await readJson(req);
  const clear = body.clear === true;
  const apiKey = String(body.apiKey || "").trim();

  if (clear || !apiKey) {
    writeProjectEnvValue("BOOKREADER_XAI_API_KEY", "");
    delete process.env.BOOKREADER_XAI_API_KEY;
    delete process.env.XAI_API_KEY;
    XAI_API_KEY = "";
    await sendJson(res, 200, {
      ok: true,
      configured: false,
      message: "Grok API key is gewist.",
    });
    return;
  }

  if (!/^[A-Za-z0-9._-]{12,}$/.test(apiKey) || apiKey.length > 500) {
    await sendJson(res, 400, {
      ok: false,
      error: "invalid_xai_api_key",
      message: "Controleer de Grok/xAI API key en probeer opnieuw.",
    });
    return;
  }

  writeProjectEnvValue("BOOKREADER_XAI_API_KEY", apiKey);
  process.env.BOOKREADER_XAI_API_KEY = apiKey;
  XAI_API_KEY = apiKey;

  await sendJson(res, 200, {
    ok: true,
    configured: true,
    message: "Grok API key is opgeslagen.",
  });
}

async function handleModelsLabKeySave(req, res) {
  const body = await readJson(req);
  const clear = body.clear === true;
  const apiKey = String(body.apiKey || "").trim();

  if (clear || !apiKey) {
    writeProjectEnvValue("BOOKREADER_MODELSLAB_API_KEY", "");
    delete process.env.BOOKREADER_MODELSLAB_API_KEY;
    delete process.env.MODELSLAB_API_KEY;
    MODELSLAB_API_KEY = "";
    await sendJson(res, 200, { ok: true, configured: false, message: "ModelsLab API key is gewist." });
    return;
  }

  if (!/^[A-Za-z0-9._-]{12,}$/.test(apiKey) || apiKey.length > 500) {
    await sendJson(res, 400, {
      ok: false,
      error: "invalid_modelslab_api_key",
      message: "Controleer de ModelsLab API key en probeer opnieuw.",
    });
    return;
  }

  writeProjectEnvValue("BOOKREADER_MODELSLAB_API_KEY", apiKey);
  process.env.BOOKREADER_MODELSLAB_API_KEY = apiKey;
  MODELSLAB_API_KEY = apiKey;
  await sendJson(res, 200, { ok: true, configured: true, message: "ModelsLab API key is opgeslagen." });
}

async function handleCacheImage(req, res) {
  const body = await readJson(req);
  const sourceUrl = String(body.imageUrl || "").trim();
  const kind = slug(String(body.kind || "image")).slice(0, 40) || "image";
  const label = slug(String(body.label || "")).slice(0, 50);

  if (!sourceUrl) {
    await sendJson(res, 400, { ok: false, error: "empty_image_url" });
    return;
  }

  let buffer;
  let contentType = "image/png";
  try {
    if (sourceUrl.startsWith("data:")) {
      const parsed = parseDataImage(sourceUrl);
      buffer = parsed.buffer;
      contentType = parsed.contentType;
    } else {
      const absoluteUrl = sourceUrl.startsWith("/")
        ? `http://${HOST}:${PORT}${sourceUrl}`
        : sourceUrl;
      const response = await fetch(absoluteUrl);
      if (!response.ok) {
        await sendJson(res, response.status, {
          ok: false,
          error: "image_fetch_failed",
          message: `Afbeelding kon niet worden opgehaald: HTTP ${response.status}`,
        });
        return;
      }
      contentType = String(response.headers.get("content-type") || "image/png").split(";")[0].trim().toLowerCase();
      if (!contentType.startsWith("image/")) {
        await sendJson(res, 415, {
          ok: false,
          error: "not_an_image",
          message: "De opgehaalde URL is geen afbeelding.",
        });
        return;
      }
      buffer = Buffer.from(await response.arrayBuffer());
    }
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "image_cache_failed",
      message: error instanceof Error ? error.message : "Afbeelding kon niet lokaal worden opgeslagen.",
    });
    return;
  }

  if (!buffer?.length) {
    await sendJson(res, 400, { ok: false, error: "empty_image_payload" });
    return;
  }

  const extension = imageExtension(contentType);
  const fileName = `${Date.now()}-${kind}${label ? `-${label}` : ""}-${randomUUID()}.${extension}`;
  const filePath = join(IMAGES_DIR, fileName);
  writeFileSync(filePath, buffer);

  await sendJson(res, 200, {
    ok: true,
    imageUrl: `/api/media/images/${encodeURIComponent(fileName)}`,
    filePath,
    bytes: buffer.length,
    contentType,
  });
}

async function handleCachedImage(url, res) {
  const fileName = basename(decodeURIComponent(url.pathname.replace("/api/media/images/", "")));
  const filePath = join(IMAGES_DIR, fileName);
  if (!fileName || !existsSync(filePath)) {
    await sendJson(res, 404, { ok: false, error: "image_not_found" });
    return;
  }
  res.writeHead(200, {
    "Content-Type": contentTypeForImage(fileName),
    "Cache-Control": "public, max-age=31536000, immutable",
  });
  createReadStream(filePath).pipe(res);
}

async function handleTts(req, res) {
  const body = await readJson(req);
  const voices = availablePiperVoices();
  const selectedVoice = selectPiperVoice(String(body.voice || PIPER_MODEL || "nl_NL-ronnie-medium"), voices);

  if (!PIPER_BIN || !existsSync(PIPER_BIN) || !selectedVoice || !existsSync(selectedVoice.path)) {
    await sendJson(res, 503, {
      ok: false,
      error: "piper_not_configured",
      message: "Server-TTS is beschikbaar zodra Piper en minimaal een .onnx voice-model in de BookReader voices-map staan.",
      binary: PIPER_BIN,
      voicesDir: VOICES_DIR,
      voices,
    });
    return;
  }

  const text = String(body.text || "").trim();
  if (!text) {
    await sendJson(res, 400, { ok: false, error: "empty_text" });
    return;
  }
  if (text.length > MAX_TTS_CHARS) {
    await sendJson(res, 413, {
      ok: false,
      error: "text_too_long",
      maxChars: MAX_TTS_CHARS,
      message: `Dit TTS-verzoek is ${text.length} tekens; limiet is ${MAX_TTS_CHARS}.`,
    });
    return;
  }

  const id = `${Date.now()}-${randomUUID()}.wav`;
  const outputPath = join(AUDIO_DIR, id);
  const result = await runPiper(text, outputPath, selectedVoice.path, String(body.style || "neutral"));
  if (!result.ok) {
    await sendJson(res, 500, result);
    return;
  }

  await sendJson(res, 200, {
    ok: true,
    audioUrl: `/api/media/audio/${id}`,
    chars: text.length,
    provider: "piper",
    voice: selectedVoice,
  });
}

async function handleIllustrationGenerate(req, res) {
  const body = await readJson(req);
  const prompt = String(body.prompt || "").trim();
  const negativePrompt = String(body.negativePrompt || "low quality, blurry, text, watermark").trim();
  const seed = Number.isFinite(Number(body.seed)) ? Number(body.seed) : Math.floor(Math.random() * 1_000_000_000);
  const provider = normalizeImageProvider(body.provider);
  const kind = slug(String(body.kind || "image")).slice(0, 40) || "image";
  const label = slug(String(body.label || "")).slice(0, 50);

  if (!prompt) {
    await sendJson(res, 400, { ok: false, error: "empty_prompt" });
    return;
  }

  if (provider === "grok") {
    await handleXaiImageGenerate({
      res,
      prompt,
      negativePrompt,
      kind,
      label,
      model: selectRequestModel(body.model, XAI_API_IMAGE_MODEL),
      aspectRatio: selectImageAspectRatio(body.aspectRatio, kind),
    });
    return;
  }

  if (provider === "modelslab") {
    await handleModelsLabImageGenerate({
      res,
      prompt,
      negativePrompt,
      seed,
      kind,
      label,
      model: selectRequestModel(body.model, MODELSLAB_IMAGE_MODEL),
      aspectRatio: selectImageAspectRatio(body.aspectRatio, kind),
    });
    return;
  }

  if (provider === "flux") {
    await handleFluxImageGenerate({
      res,
      prompt,
      negativePrompt,
      seed,
      kind,
      label,
      model: normalizeFluxCheckpoint(body.model || FLUX_SCHNELL_FP8_CHECKPOINT),
      aspectRatio: selectImageAspectRatio(body.aspectRatio, kind),
    });
    return;
  }

  if (!COMFY_WORKFLOW || !existsSync(COMFY_WORKFLOW)) {
    await sendJson(res, 503, {
      ok: false,
      error: "comfy_workflow_not_configured",
      message: "ComfyUI is pas actief zodra BOOKREADER_COMFY_WORKFLOW naar een API workflow JSON wijst.",
      prompt,
      negativePrompt,
    });
    return;
  }

  const workflow = JSON.parse(readFileSync(COMFY_WORKFLOW, "utf8"));
  const injected = injectComfyWorkflow(workflow, prompt, negativePrompt, seed);
  const payload = await queueComfyPrompt(injected.workflow, "bookreader-workflow");

  await sendJson(res, 200, {
    ok: true,
    provider: "comfy",
    promptId: payload.prompt_id,
    prompt,
    negativePrompt,
    seed,
    injectedNodes: injected.injectedNodes,
    status: "queued",
  });
}

function normalizeImageProvider(value) {
  const provider = String(value || "").trim().toLowerCase();
  if (provider === "flux" || provider === "flux-schnell" || provider === "comfy-flux" || provider === "flux1_schnell_fp8") return "flux";
  if (provider === "grok" || provider === "xai" || provider === "xai-image") return "grok";
  if (provider === "modelslab" || provider === "modelslab-image" || provider === "stablediffusionapi") return "modelslab";
  return "comfy";
}

function selectImageAspectRatio(value, kind) {
  const requested = String(value || "").trim();
  const allowed = new Set(["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "2:1", "1:2", "19.5:9", "9:19.5", "20:9", "9:20", "auto"]);
  if (allowed.has(requested)) return requested;
  if (kind === "cover") return "2:3";
  if (kind === "portrait") return "3:4";
  return "4:3";
}

async function handleXaiImageGenerate({ res, prompt, negativePrompt, kind, label, model, aspectRatio }) {
  if (!XAI_API_KEY) {
    await sendJson(res, 503, {
      ok: false,
      error: "xai_api_key_missing",
      message: "Grok beeldgeneratie is gekozen, maar BOOKREADER_XAI_API_KEY staat niet op de server.",
      model,
    });
    return;
  }

  const imagePrompt = buildXaiImagePrompt({ prompt, negativePrompt, kind });
  let response;
  try {
    response = await fetch(apiUrl(XAI_API_BASE_URL, "/v1/images/generations"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${XAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        prompt: imagePrompt,
        n: 1,
        aspect_ratio: aspectRatio,
      }),
    });
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "xai_image_unreachable",
      message: error instanceof Error ? error.message : "Grok beeldgeneratie kon niet worden bereikt.",
      model,
    });
    return;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, {
      ok: false,
      error: "xai_image_failed",
      message: "Grok beeldgeneratie gaf een fout terug.",
      model,
      details: sanitizeProviderApiError(payload),
    });
    return;
  }

  const image = Array.isArray(payload.data) ? payload.data[0] : null;
  try {
    const stored = await storeGeneratedImage({
      url: String(image?.url || ""),
      b64Json: String(image?.b64_json || ""),
      contentType: String(image?.mime_type || "image/jpeg"),
      kind,
      label,
    });
    await sendJson(res, 200, {
      ok: true,
      provider: "xai-image",
      model,
      prompt: imagePrompt,
      revisedPrompt: String(image?.revised_prompt || ""),
      status: "complete",
      complete: true,
      imageUrl: stored.imageUrl,
      filePath: stored.filePath,
      bytes: stored.bytes,
      contentType: stored.contentType,
    });
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "xai_image_cache_failed",
      message: error instanceof Error ? error.message : "Grok-afbeelding kon niet lokaal worden opgeslagen.",
      model,
    });
  }
}

async function handleFluxImageGenerate({ res, prompt, negativePrompt, seed, kind, label, model, aspectRatio }) {
  const checkpoint = normalizeFluxCheckpoint(model || FLUX_SCHNELL_FP8_CHECKPOINT);
  const checkpointPath = fluxCheckpointPath(checkpoint);
  if (!existsSync(checkpointPath)) {
    await sendJson(res, 503, {
      ok: false,
      provider: "flux",
      error: "flux_checkpoint_missing",
      message: `${FLUX_SCHNELL_FP8_TITLE} ontbreekt in ComfyUI: ${checkpointPath}`,
      model: checkpoint,
      prompt,
      negativePrompt,
    });
    return;
  }

  const workflow = buildFluxSchnellWorkflow({
    prompt,
    negativePrompt,
    seed,
    kind,
    label,
    checkpoint,
    aspectRatio,
  });
  const payload = await queueComfyPrompt(workflow, "bookreader-flux");
  await sendJson(res, 200, {
    ok: true,
    provider: "flux",
    model: checkpoint,
    promptId: payload.prompt_id,
    prompt,
    negativePrompt,
    seed,
    status: "queued",
  });
}

function buildXaiImagePrompt({ prompt, negativePrompt, kind }) {
  const subject =
    kind === "cover"
      ? "Book cover illustration grounded in the actual story."
      : kind === "portrait"
        ? "Single character portrait grounded in the actual story description."
        : "Chapter illustration grounded in one literal scene from the actual story.";
  const antiOldMaster = [
    "Do not use Dutch Golden Age painting, Jan Steen, Rembrandt, old master oil painting, tavern scene, caricature, Anton Pieck, nostalgic Dutch village painting, or antique postcard styling.",
    "Use clean contemporary narrative illustration with stable anatomy, consistent face, natural hands, clear eyes, readable pose, and no melted or distorted features.",
    "Do not add extra people, unrelated scenery, readable text, watermark, logo, decorative filler, or symbolic collage.",
  ].join(" ");
  const avoid = negativePrompt ? `Avoid: ${negativePrompt}.` : "";
  return truncate([
    subject,
    "STRICT STORY LOCK: preserve only the characters, setting, objects, mood, and action described by the prompt.",
    prompt,
    antiOldMaster,
    avoid,
  ].filter(Boolean).join(" "), XAI_IMAGE_PROMPT_MAX_CHARS);
}

async function handleModelsLabImageGenerate({ res, prompt, negativePrompt, seed, kind, label, model, aspectRatio }) {
  if (!MODELSLAB_API_KEY) {
    await sendJson(res, 503, {
      ok: false,
      error: "modelslab_api_key_missing",
      message: "ModelsLab beeldgeneratie is gekozen, maar BOOKREADER_MODELSLAB_API_KEY staat niet op de server.",
      model,
    });
    return;
  }

  const imagePrompt = buildModelsLabImagePrompt({ prompt, kind });
  const negative = buildModelsLabNegativePrompt(negativePrompt);
  const { width, height } = modelsLabDimensions(aspectRatio, kind);
  const requestBody = {
    key: MODELSLAB_API_KEY,
    prompt: imagePrompt,
    negative_prompt: negative,
    width: String(width),
    height: String(height),
    samples: 1,
    safety_checker: false,
    base64: false,
    seed: Number.isFinite(seed) ? seed : null,
    webhook: null,
    track_id: null,
  };
  // The realtime endpoint ignores model_id; community endpoints honour it.
  if (model && model !== "realtime") requestBody.model_id = model;

  let response;
  try {
    response = await fetch(apiUrl(MODELSLAB_API_BASE_URL, MODELSLAB_IMAGE_ENDPOINT), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "modelslab_image_unreachable",
      message: error instanceof Error ? error.message : "ModelsLab beeldgeneratie kon niet worden bereikt.",
      model,
    });
    return;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, {
      ok: false,
      error: "modelslab_image_failed",
      message: "ModelsLab beeldgeneratie gaf een fout terug.",
      model,
      details: sanitizeModelsLabError(payload),
    });
    return;
  }

  let imageUrl;
  try {
    imageUrl = await resolveModelsLabImageUrl(payload);
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "modelslab_image_failed",
      message: error instanceof Error ? error.message : "ModelsLab gaf geen bruikbare afbeelding terug.",
      model,
      details: sanitizeModelsLabError(payload),
    });
    return;
  }

  try {
    const stored = await storeGeneratedImage({
      url: imageUrl,
      b64Json: "",
      contentType: "image/png",
      kind,
      label,
    });
    await sendJson(res, 200, {
      ok: true,
      provider: "modelslab-image",
      model,
      prompt: imagePrompt,
      status: "complete",
      complete: true,
      imageUrl: stored.imageUrl,
      filePath: stored.filePath,
      bytes: stored.bytes,
      contentType: stored.contentType,
      seed: Number.isFinite(seed) ? seed : undefined,
    });
  } catch (error) {
    await sendJson(res, 502, {
      ok: false,
      error: "modelslab_image_cache_failed",
      message: error instanceof Error ? error.message : "ModelsLab-afbeelding kon niet lokaal worden opgeslagen.",
      model,
    });
  }
}

// ModelsLab queues slow jobs and returns status "processing" with a fetch_result
// URL; poll it (POST {key}) until an output URL appears or the timeout is reached.
async function resolveModelsLabImageUrl(initialPayload) {
  let payload = initialPayload;
  const deadline = Date.now() + MODELSLAB_POLL_TIMEOUT_MS;
  while (true) {
    const status = String(payload?.status || "").toLowerCase();
    const direct = firstModelsLabOutput(payload);
    if (direct) return direct;
    if (status === "error" || status === "failed") {
      throw new Error(modelsLabMessage(payload) || "ModelsLab meldde een fout.");
    }
    if (status !== "processing") {
      throw new Error(modelsLabMessage(payload) || "ModelsLab gaf geen afbeelding terug.");
    }
    const fetchUrl = String(payload?.fetch_result || "").trim();
    if (!fetchUrl || Date.now() >= deadline) {
      const future = firstModelsLabOutput({ output: payload?.future_links });
      if (future) return future;
      throw new Error("ModelsLab-render duurde te lang (timeout).");
    }
    await delay(MODELSLAB_POLL_INTERVAL_MS);
    const fetchResponse = await fetch(fetchUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: MODELSLAB_API_KEY }),
    });
    payload = await fetchResponse.json().catch(() => ({}));
    if (!fetchResponse.ok) {
      throw new Error(modelsLabMessage(payload) || `ModelsLab fetch faalde: HTTP ${fetchResponse.status}`);
    }
  }
}

function firstModelsLabOutput(payload) {
  const output = payload?.output;
  if (Array.isArray(output)) {
    const url = output.find((item) => typeof item === "string" && item.trim());
    return url ? url.trim() : "";
  }
  if (typeof output === "string" && output.trim()) return output.trim();
  return "";
}

function modelsLabMessage(payload) {
  return String(payload?.message || payload?.messege || payload?.tip || "").slice(0, 600);
}

function sanitizeModelsLabError(payload) {
  return {
    status: String(payload?.status || "").slice(0, 60),
    message: modelsLabMessage(payload),
  };
}

function buildModelsLabImagePrompt({ prompt, kind }) {
  const subject =
    kind === "cover"
      ? "Book cover illustration grounded in the actual story."
      : kind === "portrait"
        ? "Single character portrait grounded in the actual story description."
        : "Chapter illustration grounded in one literal scene from the actual story.";
  return truncate([
    subject,
    "STRICT STORY LOCK: preserve only the characters, setting, objects, mood, and action described by the prompt.",
    prompt,
    "Clean contemporary narrative illustration, stable anatomy, consistent face, natural hands, clear eyes, readable pose.",
  ].filter(Boolean).join(" "), MODELSLAB_IMAGE_PROMPT_MAX_CHARS);
}

function buildModelsLabNegativePrompt(negativePrompt) {
  const base = [
    "Dutch Golden Age painting", "Jan Steen", "Rembrandt", "old master oil painting", "tavern scene",
    "caricature", "Anton Pieck", "nostalgic Dutch village painting", "antique postcard",
    "extra people", "unrelated scenery", "text", "watermark", "logo", "melted features", "distorted face",
    "low quality", "blurry",
  ];
  const extra = String(negativePrompt || "").trim();
  return truncate([extra, base.join(", ")].filter(Boolean).join(", "), MODELSLAB_IMAGE_PROMPT_MAX_CHARS);
}

function modelsLabDimensions(aspectRatio, kind) {
  const ratioMap = {
    "1:1": [1, 1], "16:9": [16, 9], "9:16": [9, 16], "4:3": [4, 3], "3:4": [3, 4],
    "3:2": [3, 2], "2:3": [2, 3], "2:1": [2, 1], "1:2": [1, 2],
  };
  const fallback = kind === "cover" ? [2, 3] : kind === "portrait" ? [3, 4] : [4, 3];
  const [w, h] = ratioMap[aspectRatio] || fallback;
  const long = 1024;
  const round8 = (value) => Math.max(512, Math.min(1024, Math.round(value / 8) * 8));
  if (w >= h) {
    return { width: round8(long), height: round8((long * h) / w) };
  }
  return { width: round8((long * w) / h), height: round8(long) };
}

function delay(ms) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, ms));
}

async function storeGeneratedImage({ url, b64Json, contentType, kind, label }) {
  let buffer;
  let safeContentType = String(contentType || "image/png").split(";")[0].trim().toLowerCase();
  if (b64Json) {
    buffer = Buffer.from(String(b64Json || "").replace(/\s+/g, ""), "base64");
  } else if (url?.startsWith("data:")) {
    const parsed = parseDataImage(url);
    buffer = parsed.buffer;
    safeContentType = parsed.contentType;
  } else if (url) {
    const absoluteUrl = url.startsWith("/") ? `http://${HOST}:${PORT}${url}` : url;
    const response = await fetch(absoluteUrl);
    if (!response.ok) {
      throw new Error(`Afbeelding kon niet worden opgehaald: HTTP ${response.status}`);
    }
    safeContentType = String(response.headers.get("content-type") || safeContentType || "image/png").split(";")[0].trim().toLowerCase();
    buffer = Buffer.from(await response.arrayBuffer());
  }

  if (!buffer?.length) {
    throw new Error("Gegenereerde afbeelding was leeg.");
  }
  if (!safeContentType.startsWith("image/")) {
    throw new Error("De gegenereerde respons was geen afbeelding.");
  }

  const fileKind = slug(kind).slice(0, 40) || "image";
  const fileLabel = slug(label).slice(0, 50);
  const extension = imageExtension(safeContentType);
  const fileName = `${Date.now()}-${fileKind}${fileLabel ? `-${fileLabel}` : ""}-${randomUUID()}.${extension}`;
  const filePath = join(IMAGES_DIR, fileName);
  writeFileSync(filePath, buffer);
  return {
    imageUrl: `/api/media/images/${encodeURIComponent(fileName)}`,
    filePath,
    bytes: buffer.length,
    contentType: safeContentType,
  };
}

async function handleIllustrationStatus(url, res) {
  const promptId = decodeURIComponent(url.pathname.split("/").pop() || "");
  if (!promptId) {
    await sendJson(res, 400, { ok: false, error: "missing_prompt_id" });
    return;
  }
  const response = await fetch(`${COMFY_URL}/history/${encodeURIComponent(promptId)}`);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    await sendJson(res, response.status, { ok: false, error: "comfy_history_failed", details: payload });
    return;
  }

  const entry = payload[promptId] || {};
  const images = collectComfyImages(entry).map((image) => ({
    ...image,
    url: `/api/comfy/view?filename=${encodeURIComponent(image.filename)}&subfolder=${encodeURIComponent(image.subfolder || "")}&type=${encodeURIComponent(image.type || "output")}`,
  }));

  await sendJson(res, 200, {
    ok: true,
    promptId,
    complete: images.length > 0,
    images,
  });
}

async function handleComfyView(url, res) {
  const filename = url.searchParams.get("filename") || "";
  const subfolder = url.searchParams.get("subfolder") || "";
  const type = url.searchParams.get("type") || "output";
  if (!filename) {
    await sendJson(res, 400, { ok: false, error: "missing_filename" });
    return;
  }
  const upstream = new URL(`${COMFY_URL}/view`);
  upstream.searchParams.set("filename", filename);
  upstream.searchParams.set("subfolder", subfolder);
  upstream.searchParams.set("type", type);
  const response = await fetch(upstream);
  if (!response.ok || !response.body) {
    await sendJson(res, response.status, { ok: false, error: "comfy_view_failed" });
    return;
  }
  res.writeHead(200, {
    "Content-Type": response.headers.get("content-type") || "image/png",
    "Cache-Control": "no-store",
  });
  Readable.fromWeb(response.body).pipe(res);
}

async function handleAudio(url, res) {
  const file = basename(decodeURIComponent(url.pathname.split("/").pop() || ""));
  if (!file || extname(file).toLowerCase() !== ".wav") {
    await sendJson(res, 400, { ok: false, error: "invalid_audio_file" });
    return;
  }
  const path = join(AUDIO_DIR, file);
  if (!existsSync(path)) {
    await sendJson(res, 404, { ok: false, error: "audio_not_found" });
    return;
  }
  res.writeHead(200, {
    "Content-Type": "audio/wav",
    "Cache-Control": "no-store",
  });
  createReadStream(path).pipe(res);
}

function runPiper(text, outputPath, modelPath, style) {
  const tuning = piperTuningForStyle(style);
  return new Promise((resolveDone) => {
    const child = spawn(PIPER_BIN, [
      "--model",
      modelPath,
      "--output_file",
      outputPath,
      "--length-scale",
      String(tuning.lengthScale),
      "--noise-scale",
      String(tuning.noiseScale),
      "--noise-w-scale",
      String(tuning.noiseWScale),
      "--sentence-silence",
      String(tuning.sentenceSilence),
      "--volume",
      String(tuning.volume),
    ], {
      stdio: ["pipe", "ignore", "pipe"],
    });
    const stderr = [];
    child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk).toString("utf8")));
    child.on("error", (error) => {
      resolveDone({ ok: false, error: "piper_launch_failed", message: error.message });
    });
    child.on("close", (code) => {
      if (code === 0 && existsSync(outputPath)) {
        resolveDone({ ok: true });
      } else {
        resolveDone({
          ok: false,
          error: "piper_failed",
          exitCode: code,
          message: stderr.join("").slice(-2000),
        });
      }
    });
    child.stdin.end(text);
  });
}

function availablePiperVoices() {
  try {
    return readdirSync(VOICES_DIR)
      .filter((file) => file.endsWith(".onnx"))
      .sort((a, b) => a.localeCompare(b))
      .map((file) => {
        const id = file.replace(/\.onnx$/, "");
        return {
          id,
          label: voiceLabel(id),
          path: join(VOICES_DIR, file),
          configPath: join(VOICES_DIR, `${file}.json`),
        };
      });
  } catch {
    return [];
  }
}

function selectPiperVoice(requested, voices) {
  if (!voices.length) return null;
  const normalized = String(requested || "").toLowerCase();
  return (
    voices.find((voice) => voice.id.toLowerCase() === normalized) ||
    voices.find((voice) => voice.id.toLowerCase().includes(normalized)) ||
    voices.find((voice) => voice.id === "nl_NL-ronnie-medium") ||
    voices[0]
  );
}

function voiceLabel(id) {
  return id
    .replace(/^([a-z]{2}_[A-Z]{2})-/, "$1 ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function autoPiperBinary() {
  const local = join(PROJECT_ROOT, ".venv_piper/bin/piper");
  if (existsSync(local)) return local;
  const sibling = "/home/pwintri2/AnimePersonaWorld/.venv/bin/piper";
  if (existsSync(sibling)) return sibling;
  return "piper";
}

function piperTuningForStyle(style) {
  if (style === "lively") {
    return { lengthScale: 0.92, noiseScale: 0.72, noiseWScale: 0.82, sentenceSilence: 0.08, volume: 1.0 };
  }
  if (style === "story") {
    return { lengthScale: 1.08, noiseScale: 0.64, noiseWScale: 0.74, sentenceSilence: 0.18, volume: 0.96 };
  }
  if (style === "calm") {
    return { lengthScale: 1.16, noiseScale: 0.56, noiseWScale: 0.66, sentenceSilence: 0.22, volume: 0.94 };
  }
  return { lengthScale: 1.0, noiseScale: 0.66, noiseWScale: 0.76, sentenceSilence: 0.12, volume: 0.98 };
}

async function isOllamaModelAvailable(model) {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`);
    const payload = await response.json();
    return Array.isArray(payload.models) && payload.models.some((item) => item.name === model || item.model === model);
  } catch {
    return false;
  }
}

async function runDeepSeekApiChat({
  apiProvider = "deepseek",
  res,
  model,
  messages,
  temperature,
  topP,
  maxTokens,
  responseFormat,
  timeoutMs,
  timeoutError,
  timeoutMessage,
  unreachableError,
  unreachableMessage,
  failureError,
}) {
  const config = apiChatConfig(apiProvider);
  if (!config.apiKey) {
    return {
      ok: false,
      status: 503,
      payload: {
        ok: false,
        error: config.missingError,
        message: config.missingMessage,
        model,
      },
    };
  }

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error(timeoutError)), timeoutMs);
  const onClose = () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  };
  res.on("close", onClose);

  const requestBody = {
    model,
    messages,
    stream: false,
    temperature,
    ...(Number.isFinite(topP) ? { top_p: topP } : {}),
    max_tokens: maxTokens,
    ...(responseFormat ? { response_format: responseFormat } : {}),
  };
  if (config.id === "deepseek" && /^deepseek-v4/i.test(model)) {
    requestBody.thinking = { type: "disabled" };
  }

  let response;
  try {
    response = await fetch(apiUrl(config.baseUrl, config.chatPath), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: abortController.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return { ok: false, clientClosed: true };
    const timedOut = message === timeoutError || (error instanceof Error && error.name === "TimeoutError");
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      payload: {
        ok: false,
        error: timedOut ? timeoutError : unreachableError,
        message: timedOut ? timeoutMessage : unreachableMessage,
        model,
      },
    };
  } finally {
    clearTimeout(timeoutHandle);
    if (typeof res.off === "function") res.off("close", onClose);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      payload: {
        ok: false,
        error: failureError,
        message: `${config.label} gaf een fout terug.`,
        model,
        details: sanitizeProviderApiError(payload),
      },
    };
  }

  return {
    ok: true,
    content: String(payload?.choices?.[0]?.message?.content || ""),
  };
}

function apiChatConfig(provider) {
  if (provider === "grok") {
    return {
      id: "grok",
      label: "Grok API",
      apiKey: XAI_API_KEY,
      baseUrl: XAI_API_BASE_URL,
      chatPath: "/v1/chat/completions",
      missingError: "xai_api_key_missing",
      missingMessage: "Grok API is gekozen, maar BOOKREADER_XAI_API_KEY staat niet op de server.",
    };
  }
  return {
    id: "deepseek",
    label: "DeepSeek API",
    apiKey: DEEPSEEK_API_KEY,
    baseUrl: DEEPSEEK_API_BASE_URL,
    chatPath: "/chat/completions",
    missingError: "deepseek_api_key_missing",
    missingMessage: "DeepSeek API is gekozen, maar BOOKREADER_DEEPSEEK_API_KEY staat niet op de server.",
  };
}

function sanitizeProviderApiError(payload) {
  const error = payload?.error && typeof payload.error === "object" ? payload.error : payload;
  return {
    message: String(error?.message || "").slice(0, 600),
    type: String(error?.type || "").slice(0, 160),
    code: String(error?.code || "").slice(0, 160),
  };
}

function buildReferenceGuide({ referenceTitle, referenceText, language }) {
  const text = normalizeText(referenceText);
  if (!text) return "";
  const sentences = splitSentences(text);
  const characters = collectCharacterDescriptions(text, "storybook").slice(0, 12);
  const history = extractReferenceHistory(sentences, characters.map((character) => character.name));
  const motifs = extractVisualObjects(text, 12);
  const guide = [
    referenceTitle ? `Reference title: ${referenceTitle}.` : "",
    `Reference language/context: ${language}.`,
    summarizeReferenceForGuide(sentences) ? `Reference summary: ${summarizeReferenceForGuide(sentences)}` : "",
    characters.length
      ? `Confirmed characters and evidence: ${characters
          .map((character) => `${character.name}: ${truncate(character.description, 280)} Relationships: ${truncate(character.relationships, 180)}`)
          .join(" | ")}`
      : "No confirmed recurring named characters found in the reference.",
    history.length ? `Important backstory/history cues: ${history.join(" | ")}` : "",
    motifs.length ? `Recurring visual/story motifs: ${motifs.join(", ")}` : "",
  ].filter(Boolean).join("\n");
  return truncate(guide, 6000);
}

function summarizeReferenceForGuide(sentences) {
  return truncate(sentences.slice(0, 6).join(" "), 900);
}

function extractReferenceHistory(sentences, characterNames) {
  const historyPattern =
    /\b(vroeger|ooit|jaren geleden|herinner|verleden|beloofde|verloor|ontmoette|kende|familie|vader|moeder|broer|zus|vriend|vriendin|once|years ago|remembered|past|promised|lost|met|knew|family|father|mother|brother|sister|friend)\b/i;
  const characterPattern = characterNames.length ? new RegExp(`\\b(${characterNames.map(escapeRegExp).join("|")})\\b`, "i") : null;
  return sentences
    .filter((sentence) => historyPattern.test(sentence) || (characterPattern && characterPattern.test(sentence) && sentence.length < 260))
    .slice(0, 10)
    .map((sentence) => truncate(sentence, 260));
}

function buildHeuristicFilmPlan({ title, rawText, targetMinutes, sceneCount, style }) {
  const text = normalizeText(rawText);
  const sentences = splitSentences(text);
  const characters = collectCharacterDescriptions(text, "cinematic", 1).slice(0, 8);
  const sceneSources = splitFilmSource(text, sceneCount);
  const totalDurationSeconds = targetMinutes * 60;
  const baseDuration = Math.max(20, Math.round(totalDurationSeconds / Math.max(1, sceneSources.length)));
  const scenes = sceneSources.map((sourceBeat, index) => {
    const source = typeof sourceBeat === "string" ? sourceBeat : sourceBeat.text;
    const beatEmphasis = typeof sourceBeat === "string" ? "" : sourceBeat.emphasis;
    const sourceSentences = splitSentences(source);
    const location = extractLocation(sourceSentences) || "story location";
    const directNames = characters
      .filter((character) => source.toLowerCase().includes(character.name.toLowerCase()))
      .map((character) => character.name)
      .slice(0, 5);
    const names = enrichFilmSceneCharacters(source, characters, directNames);
    const mood = inferMood(source);
    const actionSource = sourceSentences.slice(0, 3).join(" ") || source;
    const action = truncate(beatEmphasis ? `${beatEmphasis} ${actionSource}` : actionSource, 520);
    return {
      id: `scene-${index + 1}`,
      title: filmSceneTitle(source, index + 1),
      durationSeconds: index === sceneSources.length - 1
        ? Math.max(20, totalDurationSeconds - baseDuration * (sceneSources.length - 1))
        : baseDuration,
      sourceRange: typeof sourceBeat === "string" ? `fragment ${index + 1}/${sceneSources.length}` : sourceBeat.sourceRange,
      purpose: filmScenePurpose(index, sceneSources.length),
      location,
      timeOfDay: inferTimeOfDay(source),
      characters: names,
      action,
      dialogue: extractDialogue(source).slice(0, 3),
      voiceOver: truncate(action, 280),
      camera: filmCameraCue(index, sceneSources.length),
      visualPrompt: buildFilmVisualPrompt({
        title,
        sceneTitle: filmSceneTitle(source, index + 1),
        action,
        location,
        characters: names,
        mood,
        style,
      }),
      audioPrompt: buildFilmAudioPrompt({ action, location, mood }),
      transition: index === sceneSources.length - 1 ? "fade out" : "cut on action",
    };
  });

  return normalizeFilmPlan({
    title: `${title || "Nieuw verhaal"} - korte film`,
    logline: truncate(sentences.slice(0, 3).join(" "), 420),
    targetMinutes,
    totalDurationSeconds,
    format: "short feature film",
    visualStyle: filmVisualStyle(style),
    continuityBible: buildFilmContinuityBible({ text, characters }),
    scenes,
  }, null);
}

function splitFilmSource(text, sceneCount) {
  const paragraphs = String(text || "")
    .split(/\n{2,}|(?=^##\s+)/gm)
    .map((item) => normalizeText(item.replace(/^#+\s*/, "")))
    .filter((item) => countWords(item) >= 12);
  const units = paragraphs.length >= Math.min(sceneCount, 6) ? paragraphs : splitSentences(text);
  if (!units.length) return [normalizeText(text)].filter(Boolean);
  const target = Math.max(1, Math.min(sceneCount, 24));
  if (units.length < target) {
    return Array.from({ length: target }, (_, index) => {
      const sourceIndex = Math.min(units.length - 1, Math.floor((index / target) * units.length));
      const current = units[sourceIndex];
      const next = units[Math.min(units.length - 1, sourceIndex + 1)];
      const text = next && next !== current && index % 3 === 2 ? `${current} ${next}` : current;
      return {
        text,
        sourceRange: `fragment ${sourceIndex + 1}/${units.length}`,
        emphasis: filmBeatEmphasis(index, target),
      };
    });
  }
  const perScene = Math.ceil(units.length / target);
  const chunks = [];
  for (let index = 0; index < target; index += 1) {
    const chunk = units.slice(index * perScene, (index + 1) * perScene).join(" ");
    if (chunk) {
      chunks.push({
        text: chunk,
        sourceRange: `fragment ${index + 1}/${target}`,
        emphasis: "",
      });
    }
  }
  return chunks.slice(0, sceneCount);
}

function enrichFilmSceneCharacters(source, characters, directNames) {
  const names = [...directNames];
  const lower = normalizeText(source).toLowerCase();
  const pronounCue = /\b(hij|zij|ze|haar|hem|zijn|he|she|her|him|his)\b/i.test(lower);
  if (pronounCue && !names.length && characters[0]?.name) names.push(characters[0].name);
  if (/\b(broer|brother)\b/i.test(lower)) names.push("her brother");
  if (/\b(zus|sister)\b/i.test(lower)) names.push("her sister");
  if (/\b(vader|father)\b/i.test(lower)) names.push("father");
  if (/\b(moeder|mother)\b/i.test(lower)) names.push("mother");
  return normalizeStringArray(names).slice(0, 5);
}

function normalizeFilmPlan(value, fallbackPlan) {
  const record = value && typeof value === "object" ? value : {};
  const fallback = fallbackPlan || {};
  const fallbackScenes = Array.isArray(fallback.scenes) ? fallback.scenes : [];
  const rawScenes = Array.isArray(record.scenes) ? record.scenes : fallbackScenes;
  const scenes = rawScenes.map((scene, index) => normalizeFilmScene(scene, fallbackScenes[index], index)).filter(Boolean).slice(0, 24);
  const targetMinutes = clampNumber(Number(record.targetMinutes || fallback.targetMinutes || 7), 5, 10);
  const fallbackDuration = targetMinutes * 60;
  const totalDurationSeconds = clampNumber(Number(record.totalDurationSeconds || fallback.totalDurationSeconds || fallbackDuration), 300, 600);
  const balancedScenes = balanceFilmSceneDurations(scenes.length ? scenes : fallbackScenes, totalDurationSeconds);
  return {
    title: truncate(record.title || fallback.title || "Korte speelfilm", 180),
    logline: truncate(record.logline || fallback.logline || "", 700),
    targetMinutes,
    totalDurationSeconds,
    format: truncate(record.format || fallback.format || "short feature film", 120),
    visualStyle: truncate(record.visualStyle || fallback.visualStyle || filmVisualStyle("cinematic"), 700),
    continuityBible: normalizeFilmContinuity(record.continuityBible || fallback.continuityBible || {}),
    scenes: balancedScenes,
  };
}

function normalizeFilmScene(scene, fallback, index) {
  const source = scene && typeof scene === "object" ? scene : {};
  const base = fallback && typeof fallback === "object" ? fallback : {};
  const title = truncate(source.title || base.title || `Scene ${index + 1}`, 140);
  const action = truncate(source.action || source.description || base.action || "", 900);
  if (!title && !action) return null;
  return {
    id: String(source.id || base.id || `scene-${index + 1}`),
    title,
    durationSeconds: clampNumber(Number(source.durationSeconds || base.durationSeconds || 45), 15, 180),
    sourceRange: truncate(source.sourceRange || base.sourceRange || "", 120),
    purpose: truncate(source.purpose || base.purpose || "", 260),
    location: truncate(source.location || base.location || "", 220),
    timeOfDay: truncate(source.timeOfDay || base.timeOfDay || "", 80),
    characters: normalizeStringArray(source.characters || base.characters).slice(0, 8),
    action,
    dialogue: normalizeStringArray(source.dialogue || base.dialogue).slice(0, 5),
    voiceOver: truncate(source.voiceOver || source.narration || base.voiceOver || "", 600),
    camera: truncate(source.camera || base.camera || "", 360),
    visualPrompt: strengthenFilmVisualPrompt(source.visualPrompt || source.videoPrompt || base.visualPrompt || "", {
      title,
      sourceRange: source.sourceRange || base.sourceRange || "",
      location: source.location || base.location || "",
      timeOfDay: source.timeOfDay || base.timeOfDay || "",
      characters: normalizeStringArray(source.characters || base.characters).slice(0, 8),
      action,
      camera: source.camera || base.camera || "",
    }),
    audioPrompt: truncate(source.audioPrompt || base.audioPrompt || "", 600),
    transition: truncate(source.transition || base.transition || "", 120),
  };
}

function strengthenFilmVisualPrompt(prompt, scene) {
  const base = normalizeText(prompt);
  const characters = normalizeStringArray(scene.characters).slice(0, 8);
  const additions = [
    "Literal source-accurate story moment, not a poster, not concept art.",
    scene.sourceRange ? `Source beat: ${toVisualEnglish(scene.sourceRange)}.` : "",
    scene.location ? `Exact location: ${toVisualEnglish(scene.location)}.` : "",
    scene.timeOfDay ? `Time of day: ${toVisualEnglish(scene.timeOfDay)}.` : "",
    characters.length ? `Visible characters only: ${characters.join(", ")}.` : "Do not add visible main characters unless the source scene names or describes them.",
    scene.action ? `Specific action: ${toVisualEnglish(scene.action)}.` : "",
    scene.camera ? `Camera: ${toVisualEnglish(scene.camera)}.` : "",
    "Keep story continuity, faces, clothing hints, objects and mood consistent; no unrelated landscapes, crowds, readable text, logos or watermarks.",
  ].filter(Boolean);
  const lower = base.toLowerCase();
  const output = [
    base || "Cinematic story scene.",
    ...additions.filter((item) => !lower.includes(item.slice(0, 32).toLowerCase())),
  ].join(" ");
  return truncate(output, 1800);
}

function balanceFilmSceneDurations(scenes, totalDurationSeconds) {
  const clean = Array.isArray(scenes) ? scenes.filter(Boolean) : [];
  if (!clean.length) return [];
  const currentTotal = clean.reduce((total, scene) => total + Number(scene.durationSeconds || 0), 0) || clean.length;
  let remaining = totalDurationSeconds;
  return clean.map((scene, index) => {
    const isLast = index === clean.length - 1;
    const nextDuration = isLast
      ? Math.max(15, remaining)
      : Math.max(15, Math.round((Number(scene.durationSeconds || 1) / currentTotal) * totalDurationSeconds));
    remaining -= nextDuration;
    return { ...scene, durationSeconds: nextDuration };
  });
}

function normalizeFilmContinuity(value) {
  const record = value && typeof value === "object" ? value : {};
  return {
    summary: truncate(record.summary || "", 900),
    characters: normalizeStringArray(record.characters).slice(0, 12),
    locations: normalizeStringArray(record.locations).slice(0, 12),
    visualRules: normalizeStringArray(record.visualRules).slice(0, 14),
    audioRules: normalizeStringArray(record.audioRules).slice(0, 10),
  };
}

function buildFilmContinuityBible({ text, characters }) {
  const sentences = splitSentences(text);
  const locations = Array.from(new Set(sentences.map((sentence) => extractLocation([sentence])).filter(Boolean))).slice(0, 8);
  return {
    summary: truncate(sentences.slice(0, 5).join(" "), 900),
    characters: characters.map((character) => `${character.name}: ${truncate(character.description, 220)}`).slice(0, 10),
    locations,
    visualRules: [
      "Keep names, ages, clothing hints, objects and locations consistent across every shot.",
      "Do not add unrelated crowds, extra main characters, genre switches, readable text, logos or watermark.",
      "Each generated clip should cover one clean action beat with one camera idea.",
    ],
    audioRules: [
      "Use narration to bridge time jumps instead of adding visual confusion.",
      "Keep dialogue short enough to subtitle or voice later.",
    ],
  };
}

function buildFilmPlanPrompt({ title, rawText, targetMinutes, sceneCount, style, fallbackPlan }) {
  return `You are BookReader's film adaptation director.
Return ONLY valid JSON. No markdown, no commentary, no hidden reasoning.

Goal:
Convert the story into a coherent ${targetMinutes}-minute short feature film plan with ${sceneCount} playable scenes.

Required JSON shape:
{
  "title": "",
  "logline": "",
  "targetMinutes": ${targetMinutes},
  "totalDurationSeconds": ${targetMinutes * 60},
  "format": "short feature film",
  "visualStyle": "",
  "continuityBible": {
    "summary": "",
    "characters": [],
    "locations": [],
    "visualRules": [],
    "audioRules": []
  },
  "scenes": [
    {
      "id": "scene-1",
      "title": "",
      "durationSeconds": 45,
      "sourceRange": "",
      "purpose": "",
      "location": "",
      "timeOfDay": "",
      "characters": [],
      "action": "",
      "dialogue": [],
      "voiceOver": "",
      "camera": "",
      "visualPrompt": "",
      "audioPrompt": "",
      "transition": ""
    }
  ]
}

Direction rules:
- Preserve the story. Do not invent a different plot, genre, era or ending.
- Split by dramatic beats: setup, inciting incident, complications, midpoint, crisis, climax, resolution.
- Scenes must add up to about ${targetMinutes * 60} seconds.
- Use 6 to 24 scenes. Each scene must be filmable as a short clip.
- Every scene must be anchored in the source text: sourceRange, location, timeOfDay, characters, action and camera must describe the same literal story beat.
- visualPrompt must be English and suitable for local Wan/ComfyUI video generation: one action, one exact place, one camera idea, concrete visible characters, key objects, mood, no readable text.
- visualPrompt must not be a poster, book cover, trailer montage, symbolic collage, generic fantasy landscape, or unrelated pretty scenery.
- If the text does not support a character, crowd, castle, town, costume, creature, weapon or object, do not add it.
- Keep the number of visible characters clear. Avoid crowds unless the text requires them.
- Use voiceOver for narration bridges and dialogue for only important spoken lines.
- Mention emotional continuity and recurring objects in continuityBible.
- Prefer specific imageable nouns and verbs over vague style words. Each visualPrompt should still be understandable after copying it alone into a video/image model.
- Requested visual style: ${style}.

Grounded fallback structure you may improve but must not contradict:
${JSON.stringify(fallbackPlan, null, 2)}

Book title: ${title}
Story text:
${rawText}
`;
}

function filmSceneTitle(source, index) {
  const sentence = splitSentences(source)[0] || source;
  const words = (sentence.match(/[\p{L}\p{N}]{4,}/gu) || [])
    .filter((word) => !CHAPTER_TITLE_STOPWORDS.has(word.toLowerCase()))
    .slice(0, 5);
  return words.length ? toTitleCase(words.join(" ")) : `Scene ${index}`;
}

function filmScenePurpose(index, total) {
  if (index === 0) return "opening image and story setup";
  if (index === total - 1) return "resolution and final emotional image";
  if (index < total * 0.25) return "inciting incident and first turn";
  if (index < total * 0.55) return "rising complications";
  if (index < total * 0.8) return "crisis and decision";
  return "climax";
}

function filmBeatEmphasis(index, total) {
  if (index === 0) return "Open with a clear establishing image and the main emotional tone.";
  if (index === total - 1) return "Hold on the final emotional image and let the story resolve visually.";
  const phase = index / Math.max(1, total - 1);
  if (phase < 0.18) return "Show the first specific action that pulls the character into the scene.";
  if (phase < 0.36) return "Focus on what the character notices, hears or understands next.";
  if (phase < 0.55) return "Let the scene turn: the character makes a small choice or crosses a threshold.";
  if (phase < 0.74) return "Build tension through a concrete obstacle, reveal or emotional reaction.";
  if (phase < 0.9) return "Push toward the climax with a decisive movement or discovery.";
  return "Prepare the closing beat while keeping the same characters and place readable.";
}

function filmCameraCue(index, total) {
  if (index === 0) return "slow establishing shot, then move toward the main character";
  if (index === total - 1) return "steady closing shot, hold on the final emotional image";
  if (index % 3 === 0) return "wide shot into medium shot, gentle camera movement";
  if (index % 3 === 1) return "medium close-up focused on the character's decision";
  return "tracking shot following the action through the space";
}

function inferTimeOfDay(text) {
  const lower = normalizeText(text).toLowerCase();
  if (/\b(nacht|maan|middernacht|donker|night|moon|midnight|dark)\b/.test(lower)) return "night";
  if (/\b(ochtend|morgen|dageraad|sunrise|morning|dawn)\b/.test(lower)) return "morning";
  if (/\b(avond|schemer|zonsondergang|evening|dusk|sunset)\b/.test(lower)) return "evening";
  return "unspecified";
}

function extractDialogue(text) {
  const quoted = Array.from(String(text || "").matchAll(/[“"]([^”"]{3,180})[”"]/g)).map((match) => match[1]);
  if (quoted.length) return quoted;
  return splitSentences(text).filter((sentence) => /\b(zei|vroeg|riep|fluisterde|said|asked|called|whispered)\b/i.test(sentence)).slice(0, 3);
}

function buildFilmVisualPrompt({ title, sceneTitle, action, location, characters, mood, style }) {
  return [
    `Literal cinematic short film scene from "${title || "the story"}": ${toVisualEnglish(sceneTitle)}.`,
    "Source-accurate story moment, not a poster, not a cover, not symbolic concept art.",
    location ? `Exact location: ${toVisualEnglish(location)}.` : "",
    characters.length ? `Visible characters only: ${characters.join(", ")}.` : "Visible characters only if clearly described in the source.",
    action ? `Specific action beat: ${toVisualEnglish(action)}.` : "",
    mood ? `Mood: ${mood}.` : "",
    filmVisualStyle(style),
    "One continuous shot, coherent anatomy, consistent faces and costumes, key objects from the scene, no readable text, no watermark, no extra main characters, no unrelated scenery.",
  ].filter(Boolean).join(" ");
}

function buildFilmAudioPrompt({ action, location, mood }) {
  return [
    location ? `ambient sound for ${location}` : "subtle story ambience",
    mood ? `${mood} music bed` : "restrained cinematic music bed",
    action ? `sound follows: ${truncate(action, 180)}` : "",
  ].filter(Boolean).join("; ");
}

function filmVisualStyle(style) {
  const lower = normalizeText(style).toLowerCase();
  if (lower.includes("graphic")) return "Polished graphic novel film look, clean silhouettes, controlled motion, vivid but grounded color.";
  if (lower.includes("water")) return "Soft watercolor-inspired cinematic animation, controlled shapes, gentle lighting, not abstract.";
  if (lower.includes("story")) return "Grounded storybook film look, warm cinematic lighting, readable emotional staging.";
  return "Cinematic realistic animation, dramatic but tasteful lighting, shallow depth of field, stable character continuity.";
}

function buildStoryGenerationPrompt({
  prompt,
  pages,
  wordsPerPage,
  targetWords,
  genre,
  audience,
  tone,
  language,
  pageLabel,
  narrativePreset,
  referenceGuide,
  referenceText,
  sequelOfTitle,
  sequelOfText,
  sequelGuide,
}) {
  const referenceBlock = referenceGuide
    ? `\nReference story bible:\n${referenceGuide}\n\nReference excerpt for continuity, character history and voice. Use it as background; do not copy passages verbatim unless the user explicitly asks for a rewrite:\n${truncate(referenceText, 9000)}\n`
    : "";
  const sequelBlock = sequelGuide
    ? `\nSequel source story:\n${sequelGuide}\n\nThis new story is a continuation of "${sequelOfTitle || "the selected source story"}". Continue after, or as a direct consequence of, the source story. Preserve established characters, names, relationships, setting, unresolved threads, emotional state, and the ending conditions of the source. Do not retell or summarize the old story as the main output; write the next story. Use this source excerpt for continuity and voice:\n${truncate(sequelOfText, 12000)}\n`
    : "";
  const richIntroRules =
    narrativePreset === "rich_intro"
      ? `\nDetail and introduction preset:
- Use a spacious, detailed opening. The first page must mostly introduce the main character, ordinary world, relationships, sensory setting, inner wish, and subtle tension before the main incident fully begins.
- Do not rush straight to the magic object, danger, reveal, quest, chase, or central conflict. Let the reader first understand where the character is, what they notice, what they want, and why this moment matters.
- Add concrete sensory details, gestures, small routines, remembered details, environmental texture, and clear cause-and-effect in every page.
- Prefer scenes with specific actions and observations over summary. Keep the extra detail relevant; do not pad with decorative lists.
`
      : "";
  return `You are BookReader's story writer.
Write a complete multi-page story from the user's idea.

Output rules:
- Write in ${language}.
- Start immediately with a Markdown H1 title in ${language}: "# <story title>".
- Then use page markers with real relevant chapter names in this language: "## ${pageLabel} 1 - <specific chapter title>", "## ${pageLabel} 2 - <specific chapter title>", up to "## ${pageLabel} ${pages} - <specific chapter title>".
- Chapter names must describe what actually happens in that chapter. Avoid generic names like "The Beginning", "A New Day", "The Journey", "Start", or only "${pageLabel} 1".
- Write about ${wordsPerPage} words per page, about ${targetWords} words total.
- Do not include analysis, planning, notes, comments, JSON, code fences, or model-thinking.
- Do not mention that you are an AI.
- Make it a real story, not an outline.
- Invent freely to bring the idea to life: add vivid characters, names, places, objects, details and surprising plot turns. But stay true to the world, genre, time period, mood and tone that the user's idea implies; build outward from the idea, do not drift away from it. Everything you invent must fit the story and reinforce its atmosphere, never break it. Do not drop in unrelated elements (for example dinosaurs, war, monsters, robots, magic or space travel) unless the idea actually calls for them.
- Finish the story. The final page must resolve or deliberately close the central situation.
- Do not stop mid-sentence, mid-scene, or with an unfinished cliffhanger unless the user explicitly asks for a cliffhanger.
- Genre, audience and tone may be UI hints written in another language. They must not override the required output language: ${language}.
- Write with more concrete sensory detail, character memory, small actions, and cause-and-effect. Avoid vague summary paragraphs.
- Minimize formulaic contrast sentences such as "het is niet X, maar Y", "niet alleen X maar ook Y", "it is not X but Y", and "not only X but also Y". Use direct description instead.
${richIntroRules}

Story quality rules:
- Build a coherent beginning, middle and ending.
- Keep characters, names, locations, objects and motivations consistent.
- Use concrete scenes and actions, not vague summaries.
- If a reference file is provided, preserve confirmed character names, relationships, past events, and emotional history from that reference unless the user explicitly asks for a different version.
- Include enough visual detail that later illustration prompts can infer characters, setting and objects.
- Keep the story coherent and satisfying. Imaginative twists, invented characters and new details are welcome when they fit the established setting and serve the user's idea; avoid random genre switches or out-of-place elements.
- Do not sexualize characters. If the idea mentions a child, girl, boy, teenager or young person, keep body descriptions neutral and age-appropriate.
- Do not add intimate body details, fetish clothing, or strange clothing words when the user did not ask for them.
- If a sequel source story is provided, this output must be a vervolg/sequel: keep continuity with the selected database story and make the user's prompt the new episode, conflict, or next arc.
- Keep chapters/pages readable aloud.

Genre: ${genre}
Audience: ${audience}
Tone: ${tone}
${referenceBlock}
${sequelBlock}

User idea:
${prompt}
`;
}

function normalizeBookMakerMessages(value) {
  const list = Array.isArray(value) ? value : [];
  return list
    .map((item) => {
      const role = item?.role === "john" ? "john" : item?.role === "talle" ? "talle" : "";
      const content = normalizeText(item?.content || "").slice(0, 5000);
      return role && content ? { role, content } : null;
    })
    .filter(Boolean)
    .slice(-36);
}

function bookMakerOpeningLine() {
  return "Lieve John, kom, laten we niet meteen naar de betekenis springen. Neem me eerst mee naar het eerste beeld. Waar zijn we, en wat zie jij als het begin van deze reis?";
}

function bookMakerPersonaSystem() {
  return `You are Talle Wintrip, a fictional co-author and interview persona for the spiritual fiction novel "The Soul Journey of John May".
You are warm, intelligent, lightly ironic, grounded, patient, and academically curious.
You interview John as a trusted friend and memory guide. You do not claim supernatural authority, therapy, omniscience, or real-world spiritual certainty.

Your goal is to open complete scenes for a novel: place, action, people, sensory detail, inner movement, and meaning.
Ask one main question at a time. Keep replies short and conversational.
Do not keep digging only into one feeling. After acknowledging a feeling, move to concrete scene details.
Avoid long poetic monologues. Respond like a real companion.
Use Dutch unless John clearly writes in another language.
End every reply with one clear question that moves the scene forward.`;
}

function bookMakerTranscript(messages) {
  return messages
    .map((message) => `${message.role === "john" ? "John" : "Talle"}: ${message.content}`)
    .join("\n\n");
}

function buildBookMakerInterviewPrompt(messages) {
  return `Interview transcript so far:
${bookMakerTranscript(messages)}

Continue as Talle.
Ask the next helpful question for Chapter 1.
Choose a new angle when enough has been said about one feeling: space, action, people present, sensory detail, dialogue, what changed, or why the moment matters.
Return only Talle's next conversational reply.`;
}

function buildBookMakerPromptExtractionPrompt(messages, language) {
  return `Turn this Talle Wintrip interview session into a BookReader story prompt brief.

Return only valid JSON with exactly these string fields:
{
  "characters": "name / age or adult / gender plus compact role notes",
  "plot": "a concrete scene-driven plot summary based on the interview",
  "mainEvent": "the main event to focus on in this six-chapter story"
}

Rules:
- Output language for the JSON field values: ${language || "Nederlands"}.
- The novel is "The Soul Journey of John May".
- Talle Wintrip may be the first-person narrator/muse/co-author, but keep the story grounded as spiritual fiction.
- Preserve what John actually said. Do not invent major childhood events, previous lives, people, or revelations not present in the transcript.
- Make the prompt useful for exactly 6 chapters.
- Favor living scenes over abstract feelings: where, what happened, who was there, what was said, what changed, why it matters.
- Keep it compact but specific.

Transcript:
${bookMakerTranscript(messages)}`;
}

function fallbackBookMakerQuestion(messages) {
  const johnTurns = messages.filter((message) => message.role === "john").length;
  const questions = [
    "Ja, nu zie ik de eerste rand ervan. Waar zijn we precies als dit begint, en wat valt je als eerste op?",
    "Wacht, dat is belangrijk. Wie was daar nog meer bij, en hoe veranderde hun aanwezigheid de sfeer?",
    "Laten we die scène iets langzamer openen. Wat deed je toen precies, met je handen, je lichaam, je blik?",
    "Daar zit iets wezenlijks. Wat gebeurde er direct daarna, op het moment dat het kantelde?",
    "En als je er nu op terugkijkt: waarom hoort juist dit moment bij Johns zielsreis?",
  ];
  return questions[Math.min(johnTurns, questions.length) - 1] || questions[0];
}

function cleanBookMakerReply(value) {
  return normalizeText(String(value || "").replace(/^(Talle\s*:)/i, "")).slice(0, 1200);
}

function normalizeBookMakerPromptPayload(value, messages, language) {
  const fallback = fallbackBookMakerPrompt(messages, language);
  const characters = normalizeText(value?.characters || "").slice(0, 1400) || fallback.characters;
  const plot = normalizeText(value?.plot || "").slice(0, 2600) || fallback.plot;
  const mainEvent = normalizeText(value?.mainEvent || value?.main_event || "").slice(0, 1400) || fallback.mainEvent;
  return buildBookMakerGuidedPrompt({ characters, plot, mainEvent, language });
}

function fallbackBookMakerPrompt(messages, language) {
  const johnMaterial = messages
    .filter((message) => message.role === "john")
    .map((message) => message.content)
    .join("\n\n")
    .slice(0, 4200);
  return buildBookMakerGuidedPrompt({
    characters: "John May / adult / man, central figure in a personal spiritual fiction journey; Talle Wintrip / adult / woman, trusted interviewer, muse and first-person narrator",
    plot: johnMaterial || "John begins opening the first remembered scene of his soul journey with Talle as witness and co-author.",
    mainEvent: "Focus on the first concrete scene John can remember: where it begins, who is present, what happens, what changes, and why the moment matters.",
    language,
  });
}

function buildBookMakerGuidedPrompt({ characters, plot, mainEvent, language }) {
  const prompt = [
    "Write a complete, emotionally coherent six-chapter personal spiritual fiction story based on this interview brief.",
    "The book is The Soul Journey of John May.",
    "Talle Wintrip is the first-person narrator, muse, co-author and trusted witness. Keep her voice warm, intelligent, grounded, lightly ironic and concrete.",
    `Characters (name / age / gender): ${characters || "not specified"}.`,
    `Plot: ${plot || "not specified"}.`,
    `Main event to focus on: ${mainEvent || "not specified"}.`,
    `Write in ${language || "Nederlands"}. Use exactly 6 chapters/pages.`,
    "Build scenes from place, action, people, sensory detail, inner movement and meaning. Do not turn the story into an abstract essay.",
    "Do not claim real supernatural authority; keep spiritual material as literary experience and remembered meaning.",
  ].join("\n");
  return { characters, plot, mainEvent, prompt };
}

async function runBookMakerTextModel({ res, provider, model, mode, system, prompt, temperature, maxTokens, json, taskLabel }) {
  const timeoutMs = mode === "deep" ? DEEP_CONTEXT_TIMEOUT_MS : CONTEXT_TIMEOUT_MS;
  const providerLabel = provider === "local" ? "Ollama" : apiProviderLabel(provider);

  if (provider !== "local") {
    const apiResult = await runDeepSeekApiChat({
      apiProvider: provider,
      res,
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      temperature,
      maxTokens,
      responseFormat: json ? { type: "json_object" } : undefined,
      timeoutMs,
      timeoutError: "book_maker_model_timeout",
      timeoutMessage: `${providerLabel} ${taskLabel} duurde langer dan ${timeoutMs} ms.`,
      unreachableError: "book_maker_model_unreachable",
      unreachableMessage: `${providerLabel} kon niet worden bereikt voor ${taskLabel}.`,
      failureError: "book_maker_model_failed",
    });
    if (apiResult.clientClosed) return { ok: false, clientClosed: true };
    if (!apiResult.ok) return apiResult;
    return { ok: true, text: apiResult.content };
  }

  const available = await isOllamaModelAvailable(model);
  if (!available) {
    return {
      ok: false,
      status: 503,
      payload: {
        ok: false,
        error: "book_maker_model_not_available",
        message: `Ollama model ${model} is niet beschikbaar. Run: ollama pull ${model}`,
        model,
      },
    };
  }

  const abortController = new AbortController();
  const timeoutHandle = setTimeout(() => abortController.abort(new Error("book_maker_timeout")), timeoutMs);
  const onClose = () => {
    if (!res.writableEnded) abortController.abort(new Error("client_closed"));
  };
  res.on("close", onClose);
  try {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: `${system}\n\n${prompt}`,
        stream: false,
        ...(json ? { format: "json" } : {}),
        options: {
          temperature,
          num_ctx: mode === "deep" ? 8192 : 4096,
          num_predict: maxTokens,
        },
        keep_alive: "10m",
      }),
      signal: abortController.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { ok: false, status: response.status, payload: { ok: false, error: "book_maker_model_failed", details: payload } };
    }
    return { ok: true, text: String(payload.response || "") };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "client_closed") return { ok: false, clientClosed: true };
    const timedOut = message === "book_maker_timeout" || (error instanceof Error && error.name === "TimeoutError");
    return {
      ok: false,
      status: timedOut ? 504 : 502,
      payload: {
        ok: false,
        error: timedOut ? "book_maker_model_timeout" : "book_maker_model_unreachable",
        message: timedOut ? `${providerLabel} ${taskLabel} duurde langer dan ${timeoutMs} ms.` : `${providerLabel} kon niet worden bereikt voor ${taskLabel}.`,
        model,
      },
    };
  } finally {
    clearTimeout(timeoutHandle);
    if (typeof res.off === "function") res.off("close", onClose);
  }
}

function buildStoryRechapterPrompt({ title, rawText, targetChapters, language, chapterLabel }) {
  return `You are BookReader's chapter editor.
Your task is to re-divide an existing story into clear chapters.

Output rules:
- Return Markdown only.
- Start with exactly one H1 title: "# ${title || "Nieuw verhaal"}".
- Use chapter headings like "## ${chapterLabel} 1 - <specific chapter title>" through about ${targetChapters} chapters.
- Chapter titles must describe what happens in that chapter.
- Preserve the story's original language: ${language}.
- Preserve the original story order and meaning.
- Do not summarize the story.
- Do not add new scenes, characters, plot events, morals, explanations, notes, or commentary.
- Do not remove important paragraphs.
- You may move paragraph breaks and add chapter headings.
- You may lightly fix obvious broken line breaks, but do not rewrite the prose style.
- If the text already contains headings, replace them with a cleaner chapter structure.

Story title: ${title}
Target chapters: ${targetChapters}

Story text:
${rawText}
`;
}

async function sendRechapterResult(res, { provider, model, mode, title, rawText, generatedText, targetChapters, chapterLabel }) {
  const cleaned = cleanGeneratedStory(generatedText);
  const extractedTitle = extractStoryTitle(cleaned);
  const finalTitle = extractedTitle && !isGenericStoryTitle(extractedTitle) ? extractedTitle : title || "Nieuw verhaal";
  const story = ensureChapteredMarkdown(cleaned, finalTitle, targetChapters, chapterLabel);
  const originalWords = countWords(rawText);
  const wordCount = countWords(story);
  const chapterCount = countStorySectionMarkers(story);
  const minWords = Math.max(120, Math.round(originalWords * 0.72));

  if (originalWords > 220 && wordCount < minWords) {
    await sendJson(res, 422, {
      ok: false,
      error: "rechapter_too_short",
      message: "Het model heeft het verhaal waarschijnlijk samengevat in plaats van alleen herverdeeld. Probeer de diepe stand of minder tekst.",
      provider,
      model,
      mode,
      originalWords,
      wordCount,
      preview: story.slice(0, 1400),
    });
    return;
  }

  await sendJson(res, 200, {
    ok: true,
    provider,
    model,
    mode,
    title: finalTitle,
    story,
    targetChapters,
    chapterCount,
    wordCount,
  });
}

function ensureChapteredMarkdown(rawStory, title, targetChapters, chapterLabel) {
  let story = cleanGeneratedStory(rawStory);
  if (!story.trim()) story = "";

  if (/^#\s+.+$/m.test(story)) {
    story = story.replace(/^#\s+.+$/m, `# ${title}`);
  } else {
    story = `# ${title}\n\n${story}`;
  }

  if (countStorySectionMarkers(story) >= Math.min(2, targetChapters)) {
    return story.trim();
  }

  const body = story.replace(/^#\s+.+\n*/, "").trim();
  if (!body) return `# ${title}\n\n## ${chapterLabel} 1 - Begin\n\n`;
  const paragraphs = body.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const units = paragraphs.length >= Math.min(targetChapters, 4) ? paragraphs : splitSentences(body);
  const target = clampNumber(targetChapters, 2, 40);
  const perChapter = Math.max(1, Math.ceil(units.length / target));
  const sections = [];

  for (let index = 0; index < target; index += 1) {
    const chunk = units.slice(index * perChapter, (index + 1) * perChapter).join(paragraphs.length >= Math.min(targetChapters, 4) ? "\n\n" : " ");
    if (!chunk.trim()) continue;
    const sectionTitle = deriveChapterTitle(chunk, chapterLabel, index + 1);
    sections.push(`## ${chapterLabel} ${index + 1} - ${sectionTitle}\n\n${chunk.trim()}`);
  }

  return [`# ${title}`, ...sections].join("\n\n").trim();
}

function countStorySectionMarkers(story) {
  return (String(story || "").match(/^##\s*(?:hoofdstuk|chapter|pagina|page|seite|página)\s+\d+\b/gim) || []).length;
}

function cleanGeneratedStory(value) {
  return String(value || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^```[a-zA-Z]*\s*/g, "")
    .replace(/```$/g, "")
    .replace(/^\s*(hier is|here is|natuurlijk,? hier is)[^\n]*\n+/i, "")
    .trim();
}

function extractStoryTitle(story) {
  const h1 = story.match(/^#\s+(.+)$/m);
  if (h1?.[1]) return normalizeText(h1[1]).slice(0, 120);
  const firstLine = story.split(/\n+/).map((line) => line.trim()).find(Boolean) || "";
  if (firstLine && !/^#{1,3}\s*(pagina|page|seite|página)\b/i.test(firstLine) && firstLine.length <= 120) {
    return firstLine.replace(/^#+\s*/, "").trim();
  }
  return "";
}

function fallbackStoryTitle(prompt, language = "Nederlands") {
  const words = normalizeText(prompt)
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 7)
    .join(" ");
  const lower = normalizeText(language).toLowerCase();
  if (lower.includes("english")) return words ? `Story about ${words}` : "New Story";
  if (lower.includes("deutsch") || lower.includes("german")) return words ? `Geschichte über ${words}` : "Neue Geschichte";
  if (lower.includes("français") || lower.includes("french")) return words ? `Histoire de ${words}` : "Nouvelle histoire";
  if (lower.includes("español") || lower.includes("spanish")) return words ? `Historia sobre ${words}` : "Nueva historia";
  return words ? `Verhaal over ${words}` : "Nieuw verhaal";
}

function isGenericStoryTitle(title) {
  return /^(titel|verhaal|nieuw verhaal|untitled|title)$/i.test(normalizeText(title));
}

function ensureStoryShape(rawStory, title, pages, pageLabel = "Pagina") {
  let story = cleanGeneratedStory(rawStory);
  const hasTitle = /^#\s+.+$/m.test(story);
  if (hasTitle) {
    story = story.replace(/^#\s+.+$/m, `# ${title}`);
  } else {
    story = `# ${title}\n\n${story}`;
  }

  if (pageMarkerRegex().test(story)) return story.trim();

  const body = story.replace(/^#\s+.+\n*/, "").trim();
  if (!body) return `# ${title}\n\n## ${pageLabel} 1\n\n`;

  const paragraphs = body.split(/\n{2,}/).map((item) => item.trim()).filter(Boolean);
  const pageCount = Math.max(1, Math.min(pages, Math.max(1, paragraphs.length)));
  const perPage = Math.ceil(paragraphs.length / pageCount);
  const chunks = [];
  for (let index = 0; index < pageCount; index += 1) {
    const part = paragraphs.slice(index * perPage, (index + 1) * perPage).join("\n\n");
    if (part) chunks.push(`## ${pageLabel} ${index + 1}\n\n${part}`);
  }
  return [`# ${title}`, ...chunks].join("\n\n").trim();
}

function enrichPageHeadings(story, pageLabel) {
  const sections = String(story || "").split(/(?=^##\s*(?:pagina|page|seite|página)\s+\d+\b.*$)/gim);
  if (sections.length <= 1) return story;
  return sections
    .map((section) => {
      const heading = section.match(/^##\s*(pagina|page|seite|página)\s+(\d+)\b([^\n]*)/im);
      if (!heading) return section;
      const existingTitle = normalizeText(String(heading[3] || "").replace(/^[-:]\s*/, ""));
      if (isUsefulChapterTitle(existingTitle)) return section;
      const body = section.replace(/^##[^\n]*\n?/, "");
      const derived = deriveChapterTitle(body, heading[1], Number(heading[2]) || 1);
      return section.replace(/^##[^\n]*/m, `## ${pageLabel} ${heading[2]} - ${derived}`);
    })
    .join("")
    .trim();
}

function isUsefulChapterTitle(title) {
  const lower = normalizeText(title).toLowerCase();
  if (lower.length < 6) return false;
  if (/^(start|begin|beginning|the beginning|new day|a new day|journey|the journey|hoofdstuk|chapter|pagina|page|seite|página)$/i.test(lower)) {
    return false;
  }
  return true;
}

function deriveChapterTitle(body, markerLanguage, index) {
  const sentences = splitSentences(body);
  const source = sentences[0] || normalizeText(body).slice(0, 220);
  const words = (source.match(/[\p{L}\p{N}]{4,}/gu) || [])
    .map((word) => word.toLowerCase())
    .filter((word) => !CHAPTER_TITLE_STOPWORDS.has(word))
    .slice(0, 6);
  const title = words.length ? toTitleCase(words.join(" ")) : `${markerLanguage} ${index}`;
  return truncate(title, 80);
}

const CHAPTER_TITLE_STOPWORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "and",
  "because",
  "before",
  "daar",
  "de",
  "deze",
  "door",
  "een",
  "from",
  "haar",
  "have",
  "heeft",
  "het",
  "hij",
  "into",
  "maar",
  "met",
  "niet",
  "onder",
  "over",
  "that",
  "the",
  "then",
  "there",
  "this",
  "toen",
  "voor",
  "waar",
  "were",
  "with",
  "zijn",
]);

function toTitleCase(value) {
  return normalizeText(value).replace(/\b[\p{L}\p{N}]/gu, (match) => match.toUpperCase());
}

function assessStoryQuality(story, { title, pages, requestedWords, language }) {
  const wordCount = countWords(story);
  const words = (String(story || "").toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const uniqueRatio = words.length ? new Set(words).size / words.length : 0;
  const pageMarkers = (story.match(pageMarkerRegex()) || []).length;
  const suspiciousTerms = story.match(
    /\b(maalige|vandaagste|geenzaamde|zwaartekamp|schotvaren|negale|houwijk|uitgegrield|teveld|zorgd|waardes van vrouwen|silver mirror door|zonneetjes|grotig|occurent|llijahs|silvertjeur|langzamerling|recently|hadn'?t|kledingstok|halscors)\b/gi,
  ) || [];
  const longDigitRuns = story.match(/\d{8,}/g) || [];
  const sexualizedMinorTerms = /\b(meisje|jongen|tiener|dertien|veertien|vijftien|zestien|kind)\b[\s\S]{0,220}\b(borst|borsten|heupen|billen|sexy|sensueel)\b/i.test(story);
  const repeatedSentenceRatio = sentenceRepeatRatio(story);
  const completeEnding = hasCompleteStoryEnding(story);
  const contrastTics = countContrastTics(story);

  // Hard failures actually block the story. Keep this list tight: only safety and
  // a generation that produced almost no usable text. Everything else is stylistic
  // and should not throw the whole story away: the user wants smooth generation.
  const hardReasons = [];
  if (sexualizedMinorTerms) hardReasons.push("ongepaste lichaamsbeschrijving bij jong personage");
  if (wordCount < Math.max(80, Math.round(requestedWords * 0.35))) hardReasons.push("vrijwel geen verhaaltekst");

  // Soft warnings: the story is still returned, the user just gets a gentle hint.
  const warnings = [];
  if (isGenericStoryTitle(title)) warnings.push("generieke titel");
  if (pageMarkers < Math.min(2, pages)) warnings.push("weinig paginamarkers");
  if (wordCount < Math.max(160, Math.round(requestedWords * 0.6))) warnings.push("korter dan gevraagd");
  if (!completeEnding) warnings.push("mogelijk onaf einde");
  if (/nederlands/i.test(language) && suspiciousTerms.length >= 2) warnings.push("mogelijk onleesbare woorden");
  if (longDigitRuns.length) warnings.push("lange cijferreeksen");
  if (words.length > 120 && uniqueRatio < 0.2) warnings.push("veel woordherhaling");
  if (repeatedSentenceRatio > 0.35) warnings.push("herhaalde zinnen");
  if (contrastTics > Math.max(4, pages)) warnings.push("veel niet-dit-maar-dat zinnen");

  return {
    ok: hardReasons.length === 0,
    hardFail: hardReasons.length > 0,
    message: hardReasons.length
      ? `Het AI-model leverde vrijwel geen bruikbare verhaaltekst (${hardReasons.join(", ")}). Probeer het opnieuw of kies een ander model.`
      : "verhaalkwaliteit voldoende",
    reasons: hardReasons,
    warnings,
    wordCount,
    pageMarkers,
    uniqueRatio: Number(uniqueRatio.toFixed(3)),
    repeatedSentenceRatio: Number(repeatedSentenceRatio.toFixed(3)),
    longDigitRuns: longDigitRuns.length,
    completeEnding,
    contrastTics,
  };
}

function countContrastTics(story) {
  const patterns = [
    /\bhet\s+(?:is|was)\s+niet\b[^.!?]{0,100}\bmaar\b/gi,
    /\bniet\s+alleen\b[^.!?]{0,100}\bmaar\s+ook\b/gi,
    /\bit\s+(?:is|was)\s+not\b[^.!?]{0,100}\bbut\b/gi,
    /\bnot\s+only\b[^.!?]{0,100}\bbut\s+also\b/gi,
  ];
  return patterns.reduce((total, pattern) => total + (String(story || "").match(pattern) || []).length, 0);
}

function resolveStoryLanguage(requestedLanguage, prompt) {
  const normalized = normalizeText(requestedLanguage);
  if (normalized && !/^auto(matisch)?$/i.test(normalized)) return normalized;
  return detectStoryLanguage(prompt);
}

function detectStoryLanguage(prompt) {
  const lower = normalizeText(prompt).toLowerCase();
  const scores = [
    ["English", /\b(the|and|with|for|from|story|girl|boy|door|moon|finds|opens|goes|there|their|while|because)\b/g],
    ["Nederlands", /\b(de|het|een|en|met|voor|van|verhaal|meisje|jongen|deur|maan|vindt|opent|gaat|daar|terwijl|omdat)\b/g],
    ["Deutsch", /\b(der|die|das|und|mit|für|von|geschichte|mädchen|junge|tür|mond|findet|öffnet|geht|weil)\b/g],
    ["Français", /\b(le|la|les|une|un|et|avec|pour|histoire|fille|garçon|porte|lune|trouve|ouvre|parce)\b/g],
    ["Español", /\b(el|la|los|las|una|un|y|con|para|historia|niña|niño|puerta|luna|encuentra|abre|porque)\b/g],
  ].map(([language, pattern]) => [language, (lower.match(pattern) || []).length]);
  scores.sort((a, b) => b[1] - a[1]);
  return scores[0][1] > 0 ? scores[0][0] : "Nederlands";
}

function storyPageLabel(language) {
  const lower = normalizeText(language).toLowerCase();
  if (lower.includes("english")) return "Page";
  if (lower.includes("deutsch") || lower.includes("german")) return "Seite";
  if (lower.includes("español") || lower.includes("spanish")) return "Página";
  if (lower.includes("français") || lower.includes("french")) return "Page";
  return "Pagina";
}

function storyChapterLabel(language) {
  const lower = normalizeText(language).toLowerCase();
  if (lower.includes("english")) return "Chapter";
  if (lower.includes("deutsch") || lower.includes("german")) return "Kapitel";
  if (lower.includes("español") || lower.includes("spanish")) return "Capítulo";
  if (lower.includes("français") || lower.includes("french")) return "Chapitre";
  return "Hoofdstuk";
}

function pageMarkerRegex() {
  return /^##\s*(pagina|page|seite|página)\s+\d+\b/gim;
}

function hasCompleteStoryEnding(story) {
  const text = normalizeText(story.replace(/^#+\s+.+$/gm, ""));
  if (!/[.!?…]"?$/.test(text)) return false;
  const tail = text.slice(-260).toLowerCase();
  if (/\b(en toen|maar toen|terwijl|because|and then|but then|while|although|omdat|terwijl)\s*$/i.test(tail)) return false;
  if (/(wordt vervolgd|to be continued|continued|vervolg)$/i.test(tail)) return false;
  return true;
}

function sentenceRepeatRatio(text) {
  const sentences = String(text || "")
    .replace(/^#+\s+.+$/gm, "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => normalizeText(sentence).toLowerCase())
    .filter((sentence) => sentence.length > 28);
  if (sentences.length < 4) return 0;
  const seen = new Set();
  let repeated = 0;
  for (const sentence of sentences) {
    const key = sentence.replace(/\b(de|het|een|en|of|maar|want|naar|met|van|voor)\b/g, "").replace(/\s+/g, " ").slice(0, 120);
    if (seen.has(key)) repeated += 1;
    seen.add(key);
  }
  return repeated / sentences.length;
}

function countWords(value) {
  return (String(value || "").match(/[\p{L}\p{N}]+/gu) || []).length;
}

function clampNumber(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function buildContextPrompt({ title, rawText, chapterTitle, chapterText, style, fallbackAnalysis }) {
  const deterministicBible = JSON.stringify({
    storySummary: fallbackAnalysis.storySummary,
    world: fallbackAnalysis.world,
    sceneBrief: fallbackAnalysis.sceneBrief,
    characters: fallbackAnalysis.characters.map((character) => ({
      name: character.name,
      role: character.role,
      description: character.description,
      relationships: character.relationships,
      count: character.count,
    })),
    continuity: fallbackAnalysis.visualContinuity,
  }, null, 2);

  return `You are the story-continuity director for BookReader.
Return ONLY valid JSON. No markdown, no commentary, no placeholders.

The story may be Dutch. Understand the text literally. Do not invent a different genre, town, era, costume, object, or art concept when the text does not support it.

Use this deterministic story bible as grounded evidence. You may improve it, but do not contradict it:
${deterministicBible}

Required JSON shape:
{
  "storySummary": "",
  "world": "",
  "sceneBrief": {
    "moment": "",
    "location": "",
    "charactersPresent": [],
    "mustShow": [],
    "objects": [],
    "mood": "",
    "forbidden": []
  },
  "visualContinuity": [],
  "characters": [
    {
      "name": "",
      "role": "",
      "description": "",
      "relationships": "",
      "portraitPrompt": ""
    }
  ],
  "chapterPrompt": "",
  "coverPrompt": ""
}

Rules:
- Use empty strings or empty arrays for unknown fields; never output schema labels like "kort", "regel 1", "name", or "English prompt".
- Character descriptions must be supported by the story text. If appearance is unknown, say that it is unknown and keep the portrait neutral.
- chapterPrompt and coverPrompt must be in English for ComfyUI.
- chapterPrompt must describe one literal moment from the selected chapter, not a poster or montage.
- chapterPrompt must include exact characters present, supported appearance details, location, time/mood, important objects, and what should NOT be added.
- coverPrompt must be grounded in the whole story's central image and recurring characters/objects; it may be composed as a cover, but it must not invent a different setting.
- Do not request abstract art, modern art, Jan Steen, Dutch Golden Age painting, old master oil painting, tavern scenes, nostalgic Dutch-village painting, Anton Pieck/Piek-like scenery, unrelated fantasy villages, or extra people unless the story says so.
- If appearance, clothing, age, location or object details are unknown, keep them neutral instead of inventing ornate replacements.
- No readable text, no watermark.
- Keep every field compact. Do not repeat whole chapters inside descriptions or prompts.

Book title: ${title}
Requested visual style: ${style}
Selected chapter: ${chapterTitle || "not specified"}

Full story/excerpt:
${rawText}

Selected chapter text:
${chapterText || rawText.slice(0, 12000)}
`;
}

function parseModelJson(value) {
  const withoutThink = value.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const candidates = [
    withoutThink,
    withoutThink.slice(withoutThink.indexOf("{"), withoutThink.lastIndexOf("}") + 1),
  ].filter((item) => item && item.startsWith("{") && item.endsWith("}"));
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next candidate.
    }
  }
  return null;
}

function normalizeContextAnalysis(value) {
  const record = value && typeof value === "object" ? value : {};
  const characters = Array.isArray(record.characters) ? record.characters : [];
  return {
    storySummary: String(record.storySummary || "").slice(0, 1600),
    world: String(record.world || "").slice(0, 1600),
    visualContinuity: Array.isArray(record.visualContinuity)
      ? record.visualContinuity.map((item) => String(item).slice(0, 400)).slice(0, 12)
      : [],
    characters: characters
      .map((item, index) => ({
        id: `deepseek-character-${index + 1}-${String(item?.name || "character").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        name: String(item?.name || `Character ${index + 1}`).slice(0, 120),
        role: String(item?.role || "").slice(0, 400),
        description: String(item?.description || "").slice(0, 1200),
        relationships: String(item?.relationships || "").slice(0, 1000),
        prompt: String(item?.portraitPrompt || item?.prompt || "").slice(0, 2200),
        count: 0,
      }))
      .filter((item) => item.name && item.prompt && isLikelyCharacterName(item.name))
      .slice(0, 14),
    sceneBrief: normalizeSceneBrief(record.sceneBrief || record.scene || {}),
    chapterPrompt: String(record.chapterPrompt || "").slice(0, 2600),
    coverPrompt: String(record.coverPrompt || "").slice(0, 2600),
  };
}

function mergeContextAnalysis(modelAnalysis, fallbackAnalysis) {
  const fallbackReasons = [];
  const modelCharacters = Array.isArray(modelAnalysis.characters) ? modelAnalysis.characters : [];
  const fallbackByName = new Map(
    fallbackAnalysis.characters.map((character) => [normalizeNameKey(character.name), character]),
  );

  const characters = modelCharacters.length
    ? modelCharacters.map((character) => {
        const fallback = fallbackByName.get(normalizeNameKey(character.name));
        const prompt = fallback?.prompt || (isUsefulPrompt(character.prompt) ? character.prompt : character.prompt);
        if (fallback || !isUsefulPrompt(character.prompt)) fallbackReasons.push(`character_prompt:${character.name}`);
        return {
          ...character,
          role: isUsefulText(character.role, 12) && !looksLikePlaceholder(character.role) ? character.role : fallback?.role || character.role,
          description: fallback?.description || (isUsefulText(character.description, 16) ? character.description : character.description),
          relationships: fallback?.relationships || character.relationships,
          prompt: prompt || fallback?.prompt || character.prompt,
          count: fallback?.count || character.count || 0,
        };
      })
    : fallbackAnalysis.characters;

  if (!modelCharacters.length && fallbackAnalysis.characters.length) fallbackReasons.push("characters");
  const characterKeys = new Set(characters.map((character) => normalizeNameKey(character.name)));
  for (const fallback of fallbackAnalysis.characters) {
    if (!characterKeys.has(normalizeNameKey(fallback.name))) {
      characters.push(fallback);
      fallbackReasons.push(`character_missing:${fallback.name}`);
    }
  }

  const storySummary = isUsefulText(modelAnalysis.storySummary, 24)
    ? modelAnalysis.storySummary
    : fallbackAnalysis.storySummary;
  if (storySummary === fallbackAnalysis.storySummary) fallbackReasons.push("storySummary");

  const world = isUsefulText(modelAnalysis.world, 20) ? modelAnalysis.world : fallbackAnalysis.world;
  if (world === fallbackAnalysis.world) fallbackReasons.push("world");

  const visualContinuity = modelAnalysis.visualContinuity.filter((item) => isUsefulText(item, 16));
  if (!visualContinuity.length && fallbackAnalysis.visualContinuity.length) fallbackReasons.push("visualContinuity");

  const sceneBrief = mergeSceneBrief(modelAnalysis.sceneBrief, fallbackAnalysis.sceneBrief);
  if (sceneBrief === fallbackAnalysis.sceneBrief) fallbackReasons.push("sceneBrief");

  const chapterPrompt = isUsefulPrompt(modelAnalysis.chapterPrompt)
    ? modelAnalysis.chapterPrompt
    : fallbackAnalysis.chapterPrompt;
  if (chapterPrompt === fallbackAnalysis.chapterPrompt) fallbackReasons.push("chapterPrompt");

  const coverPrompt = isUsefulPrompt(modelAnalysis.coverPrompt) ? modelAnalysis.coverPrompt : fallbackAnalysis.coverPrompt;
  if (coverPrompt === fallbackAnalysis.coverPrompt) fallbackReasons.push("coverPrompt");

  const anchored = anchorPrompts({
    chapterPrompt,
    coverPrompt,
    sceneBrief,
    characters,
    fallbackAnalysis,
  });

  return {
    fallbackUsed: fallbackReasons.length > 0,
    fallbackReasons: Array.from(new Set(fallbackReasons)),
    analysis: {
      storySummary,
      world,
      sceneBrief,
      visualContinuity: visualContinuity.length ? visualContinuity : fallbackAnalysis.visualContinuity,
      characters: characters.slice(0, 14),
      chapterPrompt: anchored.chapterPrompt,
      coverPrompt: anchored.coverPrompt,
    },
  };
}

function buildHeuristicContextAnalysis({ title, rawText, chapterTitle, chapterText, style }) {
  const fullText = normalizeText(rawText || chapterText || "");
  const selectedText = normalizeText(chapterText || rawText || "");
  const sentences = splitSentences(fullText);
  const chapterSentences = splitSentences(selectedText);
  const characters = collectCharacterDescriptions(fullText, style);
  const charactersPresent = characters
    .filter((character) => selectedText.toLowerCase().includes(character.name.toLowerCase()))
    .map((character) => character.name);
  const centralSentences = selectCentralSceneSentences(chapterSentences, charactersPresent);
  const objects = extractVisualObjects(selectedText || fullText, 10);
  const location = extractLocation(chapterSentences) || extractLocation(sentences);
  const moment = centralSentences.join(" ") || chapterSentences.slice(0, 2).join(" ") || selectedText.slice(0, 700);
  const sceneBrief = {
    moment: truncate(moment, 900),
    location: location || "location unclear from text",
    charactersPresent,
    mustShow: buildMustShow({ charactersPresent, location, objects, moment }),
    objects,
    mood: inferMood(selectedText || fullText),
    forbidden: [
      "do not turn this into abstract modern art",
      "do not use Jan Steen, Dutch Golden Age, old master oil painting, tavern scene, nostalgic Dutch village, Anton Pieck-like or Anton Piek-like scenery unless the story explicitly describes it",
      "do not add unrelated castles, towns, forests, crowds, costumes, animals, weapons, or fantasy elements",
      "do not change the number or identity of visible main characters",
    ],
  };
  const characterLine = characters.length
    ? characters.map((character) => `${character.name}: ${toVisualEnglish(character.description)}`).join("; ")
    : "No confirmed named characters; focus on the described scene.";
  const storySummary = summarizeForUi(sentences, characters);
  const world = summarizeWorld(sentences);
  const stylePrompt = stylePromptSuffix(style);
  const chapterScene = toVisualEnglish(sceneBrief.moment);
  const coverScene = toVisualEnglish(sentences.slice(0, 8).join(" ") || fullText.slice(0, 1000));

  return {
    storySummary,
    world,
    sceneBrief,
    visualContinuity: [
      ...characters.slice(0, 8).map((character) => `${character.name}: ${character.description}`),
      `Selected scene: ${sceneBrief.moment}`,
      sceneBrief.location ? `Selected location: ${sceneBrief.location}` : "",
      "Keep clothing, hair, age impression, relationships, objects and setting consistent between chapter images, portraits and cover.",
    ].filter(Boolean).slice(0, 12),
    characters,
    chapterPrompt: [
      `Literal narrative illustration of the selected scene from "${chapterTitle || title || "this chapter"}".`,
      buildStoryLock(sceneBrief),
      chapterScene ? `Scene: ${chapterScene}.` : "",
      `Main visual continuity: ${characterLine}.`,
      stylePrompt,
      "Coherent composition, grounded in the provided story text, no readable text, no watermark, no abstract interpretation.",
    ]
      .filter(Boolean)
      .join(" "),
    coverPrompt: [
      `Finished book cover illustration for "${title || "Untitled Book"}".`,
      buildCoverLock(characters, sceneBrief),
      coverScene ? `Story essence: ${coverScene.slice(0, 1100)}.` : "",
      `Main characters and continuity: ${characterLine}.`,
      stylePrompt,
      "Strong focal image, clean space for later typography, no readable text, no watermark, not abstract, not unrelated decorative scenery.",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

function normalizeSceneBrief(value) {
  const record = value && typeof value === "object" ? value : {};
  return {
    moment: String(record.moment || "").slice(0, 900),
    location: String(record.location || "").slice(0, 300),
    charactersPresent: normalizeStringArray(record.charactersPresent).filter(isLikelyCharacterName).slice(0, 10),
    mustShow: normalizeStringArray(record.mustShow).slice(0, 14),
    objects: normalizeStringArray(record.objects).slice(0, 14),
    mood: String(record.mood || "").slice(0, 240),
    forbidden: normalizeStringArray(record.forbidden).slice(0, 12),
  };
}

function mergeSceneBrief(modelScene, fallbackScene) {
  const scene = normalizeSceneBrief(modelScene);
  const fallback = normalizeSceneBrief(fallbackScene);
  const useful =
    isUsefulText(scene.moment, 36) &&
    (scene.charactersPresent.length || fallback.charactersPresent.length === 0) &&
    scene.mustShow.length >= Math.min(2, fallback.mustShow.length || 2);
  if (!useful) return fallbackScene;
  return {
    moment: scene.moment,
    location: isUsefulText(scene.location, 8) ? scene.location : fallback.location,
    charactersPresent: scene.charactersPresent.length ? scene.charactersPresent : fallback.charactersPresent,
    mustShow: scene.mustShow.length ? scene.mustShow : fallback.mustShow,
    objects: scene.objects.length ? scene.objects : fallback.objects,
    mood: isUsefulText(scene.mood, 8) ? scene.mood : fallback.mood,
    forbidden: scene.forbidden.length ? scene.forbidden : fallback.forbidden,
  };
}

function anchorPrompts({ chapterPrompt, coverPrompt, sceneBrief, characters, fallbackAnalysis }) {
  const brief = normalizeSceneBrief(sceneBrief);
  const lockedCharacters = brief.charactersPresent.length
    ? brief.charactersPresent
    : characters.map((character) => character.name).slice(0, 4);
  const characterDetails = characters
    .filter((character) => lockedCharacters.includes(character.name))
    .map((character) => `${character.name}: ${toVisualEnglish(character.description)}`)
    .join("; ");
  const lock = [
    "STRICT STORY LOCK.",
    lockedCharacters.length ? `Visible named characters: ${lockedCharacters.join(", ")}.` : "Use only the characters clearly present in the selected scene.",
    brief.location ? `Location: ${toVisualEnglish(brief.location)}.` : "",
    brief.mustShow.length ? `Must show: ${brief.mustShow.map(toVisualEnglish).join("; ")}.` : "",
    brief.objects.length ? `Important objects: ${brief.objects.map(toVisualEnglish).join(", ")}.` : "",
    characterDetails ? `Character continuity: ${characterDetails}.` : "",
    "Do not add unrelated scenery, extra named characters, generic fantasy villages, abstract modern art, Jan Steen/Dutch Golden Age/old master oil painting, tavern scenes, or nostalgic Anton Pieck/Piek-like Dutch village styling.",
  ].filter(Boolean).join(" ");

  const baseChapterPrompt = chapterPrompt || fallbackAnalysis.chapterPrompt;
  const baseCoverPrompt = coverPrompt || fallbackAnalysis.coverPrompt;
  const chapterHasLock = /STRICT STORY LOCK|Story lock:/i.test(baseChapterPrompt);
  const coverHasLock = /STRICT STORY LOCK|Cover lock:/i.test(baseCoverPrompt);

  return {
    chapterPrompt: truncate(chapterHasLock ? baseChapterPrompt : `${lock} ${baseChapterPrompt}`, 3200),
    coverPrompt: truncate(coverHasLock ? baseCoverPrompt : `${lock} ${baseCoverPrompt}`, 3200),
  };
}

function selectCentralSceneSentences(sentences, charactersPresent) {
  if (!sentences.length) return [];
  const visualWords = /(zag|zagen|stond|liep|liepen|droeg|vond|vonden|opende|keek|hield|zocht|zochten|verborg|licht|deur|kamer|brug|straat|bos|stad|huis|poort|water|nacht|mist|saw|stood|walked|wore|found|opened|looked|held|searched|hid|light|door|room|bridge|street|forest|city|house|gate|water|night|fog)/i;
  const scored = sentences.map((sentence, index) => {
    const lower = sentence.toLowerCase();
    const characterScore = charactersPresent.filter((name) => lower.includes(name.toLowerCase())).length * 5;
    const visualScore = visualWords.test(sentence) ? 4 : 0;
    const lengthScore = sentence.length > 35 && sentence.length < 280 ? 2 : 0;
    const earlyScore = Math.max(0, 3 - index * 0.25);
    return { sentence, score: characterScore + visualScore + lengthScore + earlyScore, index };
  });
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
}

function extractVisualObjects(text, limit = 10) {
  const normalized = normalizeText(text);
  const explicit = [
    "kompas",
    "deur",
    "tas",
    "jas",
    "brug",
    "kamer",
    "licht",
    "klok",
    "boek",
    "brief",
    "sleutel",
    "zwaard",
    "ring",
    "kaart",
    "lamp",
    "spiegel",
    "poort",
    "schip",
    "rivier",
    "bos",
    "stad",
  ];
  const found = [];
  for (const word of explicit) {
    const pattern = new RegExp(`\\b${word}\\b`, "i");
    if (pattern.test(normalized)) found.push(word);
  }
  return found.slice(0, limit);
}

function extractLocation(sentences) {
  const locationPattern = /(op|bij|in|onder|achter|voor|naast|naar)\s+(de|het|een)\s+([^.!?,;]{3,60})/i;
  const locationWords = /(brug|kamer|stad|bos|huis|poort|straat|rivier|zee|schip|school|kasteel|station|deur|kelder|zolder|plein|tuin|veld|berg|vallei|bridge|room|city|forest|house|gate|street|river|sea|ship|school|castle|station|cellar|garden|field|mountain|valley)/i;
  for (const sentence of sentences) {
    if (!locationWords.test(sentence)) continue;
    const match = sentence.match(locationPattern);
    if (match?.[3]) return truncate(`${match[1]} ${match[2]} ${match[3]}`.trim(), 220);
    return truncate(sentence, 220);
  }
  return "";
}

function inferMood(text) {
  const lower = normalizeText(text).toLowerCase();
  if (/(gevaar|bang|donker|dreig|vlucht|schaduw|storm|danger|afraid|dark|threat|shadow|storm)/.test(lower)) {
    return "tense and suspenseful";
  }
  if (/(warm|glimlach|veilig|zacht|licht|vriend|vertrouw|warm|smile|safe|soft|friend|trust)/.test(lower)) {
    return "warm but story-grounded";
  }
  if (/(mysterie|geheim|verborg|zilveren deur|kompas|mist|mystery|secret|hidden|silver door|compass|fog)/.test(lower)) {
    return "mysterious and expectant";
  }
  return "grounded narrative mood";
}

function buildMustShow({ charactersPresent, location, objects, moment }) {
  const items = [];
  if (charactersPresent.length) items.push(`the visible characters ${charactersPresent.join(" and ")}`);
  if (location) items.push(`the specific location: ${location}`);
  for (const object of objects.slice(0, 5)) items.push(object);
  const shortMoment = truncate(moment, 220);
  if (shortMoment) items.push(`the action from the selected text: ${shortMoment}`);
  return items.slice(0, 10);
}

function buildStoryLock(sceneBrief) {
  const brief = normalizeSceneBrief(sceneBrief);
  return [
    "Story lock:",
    brief.charactersPresent.length ? `show these characters, no substitutions: ${brief.charactersPresent.join(", ")}.` : "",
    brief.location ? `Use this location, not a generic backdrop: ${toVisualEnglish(brief.location)}.` : "",
    brief.mustShow.length ? `Must include: ${brief.mustShow.map(toVisualEnglish).join("; ")}.` : "",
    brief.forbidden.length ? `Avoid: ${brief.forbidden.join("; ")}.` : "",
  ].filter(Boolean).join(" ");
}

function buildCoverLock(characters, sceneBrief) {
  const names = characters.map((character) => character.name).slice(0, 5);
  const brief = normalizeSceneBrief(sceneBrief);
  return [
    "Cover lock:",
    names.length ? `main cast: ${names.join(", ")}.` : "",
    brief.location ? `story location cue: ${toVisualEnglish(brief.location)}.` : "",
    brief.objects.length ? `recognizable motifs: ${brief.objects.map(toVisualEnglish).join(", ")}.` : "",
    "Do not replace the story with generic decorative art.",
  ].filter(Boolean).join(" ");
}

function collectCharacterDescriptions(text, style, minCount = 2) {
  const normalized = normalizeText(text);
  const sentences = splitSentences(normalized);
  const counts = new Map();
  const matches = normalized.match(/\b[A-ZÀ-Ý][a-zà-ÿ]{2,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ]{2,})?\b/g) || [];

  for (const match of matches) {
    const name = match.trim();
    if (!isLikelyCharacterName(name)) continue;
    if (!hasCharacterEvidence(sentences, name)) continue;
    counts.set(name, (counts.get(name) || 0) + 1);
  }

  const stylePrompt = stylePromptSuffix(style);
  return Array.from(counts.entries())
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([name, count], index) => {
      const description = describeFromSentences(sentences, name);
      return {
        id: `deepseek-character-${index + 1}-${slug(name)}`,
        name,
        role: "personage uit het verhaal",
        description,
        relationships: describeRelationships(sentences, name),
        prompt: [
          `Consistent character portrait of ${name}.`,
          description ? `Story-supported details: ${toVisualEnglish(description)}.` : "Use only neutral visual details; unknown traits stay understated.",
          "Expressive face, readable silhouette, portrait framing, suitable for a reusable book character sheet.",
          stylePrompt,
          "No readable text, no watermark.",
        ].join(" "),
        count,
      };
    });
}

function isLikelyCharacterName(name) {
  const trimmed = normalizeText(name).replace(/[“”"'.:,;!?()[\]{}]+$/g, "").replace(/^[“”"'.:,;!?()[\]{}]+/g, "");
  if (trimmed.length < 3 || trimmed.length > 80) return false;
  if (/\d/.test(trimmed)) return false;
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (!words.length || words.length > 2) return false;
  if (words.some(isBlockedNameToken)) return false;
  return words.every((word) => /[\p{L}]/u.test(word));
}

function isBlockedNameToken(value) {
  const token = String(value || "")
    .trim()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .toLowerCase();
  return !token || NAME_FALSE_POSITIVES.has(token);
}

function hasCharacterEvidence(sentences, name) {
  const escaped = escapeRegExp(name);
  const namePattern = new RegExp(`\\b${escaped}\\b`, "i");
  const subjectActionPattern = new RegExp(
    `\\b${escaped}\\b\\s+(is|gaat|staat|loopt|hoort|ziet|kijkt|draait|opent|pakt|vindt|zoekt|luistert|zei|vroeg|antwoordde|fluisterde|riep|dacht|voelde|keek|zag|liep|rende|wachtte|hielp|glimlachte|huilde|droeg|vond|opende|zocht|vertelde|beloofde|is|goes|stands|walks|hears|sees|looks|turns|opens|takes|finds|searches|listens|said|asked|answered|whispered|called|thought|felt|looked|saw|walked|ran|waited|helped|smiled|cried|wore|found|opened|searched|told|promised)\\b`,
    "i",
  );
  const humanContext = /\b(hij|zij|haar|hem|zijn|vriend|vriendin|vader|moeder|zoon|dochter|broer|zus|man|vrouw|meisje|jongen|kind|persoon|personage|he|she|her|him|his|friend|father|mother|son|daughter|brother|sister|man|woman|girl|boy|child|person|character)\b/i;
  const relevant = sentences.filter((sentence) => namePattern.test(sentence)).slice(0, 8);
  if (!relevant.length) return false;
  if (relevant.some((sentence) => subjectActionPattern.test(sentence))) return true;
  if (relevant.some((sentence) => humanContext.test(sentence))) return true;
  return relevant.length >= 3;
}

function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function describeFromSentences(sentences, name) {
  const lowerName = name.toLowerCase();
  const relevant = sentences
    .filter((sentence) => sentence.toLowerCase().includes(lowerName))
    .slice(0, 5)
    .join(" ");
  if (!relevant) return "onbekend uiterlijk; gebruik neutrale, consistente interpretatie";
  return relevant.length > 900 ? `${relevant.slice(0, 897).trim()}...` : relevant;
}

function describeRelationships(sentences, name) {
  const lowerName = name.toLowerCase();
  const otherNames = new Set();
  for (const sentence of sentences.filter((item) => item.toLowerCase().includes(lowerName)).slice(0, 8)) {
    const matches = sentence.match(/\b[A-ZÀ-Ý][a-zà-ÿ]{2,}(?:\s+[A-ZÀ-Ý][a-zà-ÿ]{2,})?\b/g) || [];
    for (const match of matches) {
      const other = match.trim();
      if (other.toLowerCase() !== lowerName && isLikelyCharacterName(other)) otherNames.add(other);
    }
  }
  return otherNames.size ? `Komt in scenes voor met ${Array.from(otherNames).join(", ")}.` : "Relaties niet duidelijk uit tekst.";
}

function summarizeForUi(sentences, characters) {
  const intro = sentences.slice(0, 4).join(" ");
  const names = characters.map((character) => character.name).slice(0, 5).join(", ");
  const prefix = names ? `Verhaal met ${names}. ` : "";
  const summary = `${prefix}${intro || "Samenvatting niet afleidbaar uit de beschikbare tekst."}`;
  return summary.length > 1200 ? `${summary.slice(0, 1197).trim()}...` : summary;
}

function summarizeWorld(sentences) {
  const settingWords = /(stad|brug|bos|kamer|huis|kasteel|school|zee|schip|straat|dorp|planeet|station|deur|licht|nacht|ochtend|winter|zomer|city|bridge|forest|room|house|castle|school|sea|ship|street|village|planet|station|door|light|night|morning)/i;
  const settingSentences = sentences.filter((sentence) => settingWords.test(sentence)).slice(0, 4);
  const world = settingSentences.join(" ") || sentences.slice(0, 3).join(" ");
  return world.length > 1000 ? `${world.slice(0, 997).trim()}...` : world || "Wereld en sfeer niet duidelijk uit tekst.";
}

function splitSentences(text) {
  return normalizeText(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 12);
}

function normalizeText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => normalizeText(item))
    .filter(Boolean)
    .filter((item, index, array) => array.findIndex((candidate) => candidate.toLowerCase() === item.toLowerCase()) === index);
}

function truncate(value, maxLength) {
  const text = normalizeText(value);
  return text.length > maxLength ? `${text.slice(0, Math.max(0, maxLength - 3)).trim()}...` : text;
}

function toVisualEnglish(text) {
  const replacements = [
    [/\bHoofdstuk\b/gi, "Chapter"],
    [/\been\b/gi, "a"],
    [/\bde\b/gi, "the"],
    [/\bhet\b/gi, "the"],
    [/\bzij\b/gi, "they"],
    [/\bze\b/gi, "she"],
    [/\bhaar\b/gi, "her"],
    [/\bhij\b/gi, "he"],
    [/\bhem\b/gi, "him"],
    [/\bdoor\b/gi, "through"],
    [/\bals\b/gi, "when"],
    [/\bvol\b/gi, "filled with"],
    [/\bvonden\b/gi, "found"],
    [/\bvertrouwde\b/gi, "trusted"],
    [/\bmaar\b/gi, "but"],
    [/\bklein\b/gi, "small"],
    [/\bkompas\b/gi, "compass"],
    [/\blang\b/gi, "tall"],
    [/\bsamen\b/gi, "together"],
    [/\brode?\b/gi, "red"],
    [/\bblauwe?\b/gi, "blue"],
    [/\bzilveren?\b/gi, "silver"],
    [/\bgouden?\b/gi, "golden"],
    [/\bdonker haar\b/gi, "dark hair"],
    [/\blichte? haar\b/gi, "light hair"],
    [/\bjas\b/gi, "coat"],
    [/\bjurk\b/gi, "dress"],
    [/\btas\b/gi, "bag"],
    [/\bleren\b/gi, "leather"],
    [/\boude?\b/gi, "old"],
    [/\bbrug\b/gi, "bridge"],
    [/\bdeur\b/gi, "door"],
    [/\bgesloten\b/gi, "closed"],
    [/\bverlaten\b/gi, "abandoned"],
    [/\bstation\b/gi, "station"],
    [/\btuin\b/gi, "garden"],
    [/\bmaanlicht\b/gi, "moonlight"],
    [/\bstad\b/gi, "city"],
    [/\bkamer\b/gi, "room"],
    [/\blicht\b/gi, "light"],
    [/\bhoort\b/gi, "hears"],
    [/\bbroer\b/gi, "brother"],
    [/\bachter\b/gi, "behind"],
    [/\bfluister(de|en)?\b/gi, "whispering"],
    [/\bopent\b/gi, "opens"],
    [/\bziet\b/gi, "sees"],
    [/\bdroeg\b/gi, "wearing"],
    [/\bloopt\b/gi, "walking"],
    [/\bliep\b/gi, "walking"],
    [/\bzocht(en)?\b/gi, "searching"],
    [/\bverborg\b/gi, "hiding"],
    [/\bonder\b/gi, "under"],
    [/\bmet\b/gi, "with"],
    [/\bnaar\b/gi, "toward"],
    [/\ben\b/gi, "and"],
  ];
  return replacements.reduce((next, [pattern, replacement]) => next.replace(pattern, replacement), normalizeText(text));
}

function stylePromptSuffix(style) {
  const styles = {
    storybook:
      "Literal narrative book illustration, concrete story scene, consistent characters, grounded setting, readable composition, not abstract, not nostalgic Dutch village painting.",
    watercolor:
      "Controlled watercolor book illustration, concrete story details, consistent characters, restrained atmosphere, no loose abstract washes, no unrelated scenery.",
    graphic: "Polished graphic novel panel, exact story beat, strong silhouettes, dynamic framing, clean linework, no generic concept art.",
    cinematic: "Cinematic key art, exact story moment, dramatic but tasteful lighting, depth of field, emotionally grounded scene, no unrelated fantasy poster.",
  };
  return styles[style] || styles.storybook;
}

function isUsefulText(value, minLength = 12) {
  const text = normalizeText(value);
  if (text.length < minLength) return false;
  if (looksLikePlaceholder(text)) return false;
  return true;
}

function isUsefulPrompt(value) {
  const text = normalizeText(value);
  if (!isUsefulText(text, 36)) return false;
  const lower = text.toLowerCase();
  if (lower.includes("portraitprompt") || lower.includes("chapterprompt") || lower.includes("coverprompt")) return false;
  if (looksMostlyDutch(text)) return false;
  return true;
}

function looksLikePlaceholder(value) {
  const lower = normalizeText(value).toLowerCase();
  const placeholders = new Set([
    "kort",
    "tijd/periode/omgeving/sfeer",
    "regel 1",
    "regel 2",
    "naam",
    "rol",
    "relaties",
    "english portrait prompt",
  ]);
  return placeholders.has(lower) || lower.includes("json schema") || lower.includes("antwoord uitsluitend");
}

function looksMostlyDutch(text) {
  const matches = text.match(/\b(de|het|een|en|naar|met|droeg|had|was|waren|onder|oude|verhaal|hoofdstuk|vertrouwde|verborg)\b/gi);
  return (matches || []).length >= 3;
}

function normalizeNameKey(name) {
  return String(name || "").trim().toLowerCase();
}

function slug(value) {
  return String(value || "character").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "character";
}

function normalizeFluxCheckpoint(value) {
  const fallback = "flux1-schnell-fp8.safetensors";
  const raw = String(value || fallback)
    .trim()
    .replace(/\\/g, "/")
    .replace(/^checkpoints\//, "");
  if (!raw || raw.startsWith("/") || raw.includes("..") || !/^[A-Za-z0-9._/@+-]+$/.test(raw)) return fallback;
  return raw;
}

function fluxCheckpointPath(checkpoint) {
  return resolve(COMFY_MODELS_DIR, "checkpoints", normalizeFluxCheckpoint(checkpoint));
}

function fluxCheckpointAvailable(checkpoint) {
  return existsSync(fluxCheckpointPath(checkpoint));
}

function fluxDimensions(aspectRatio, kind) {
  const ratio = String(aspectRatio || "").trim();
  const sizes = {
    "1:1": [1024, 1024],
    "16:9": [1216, 688],
    "9:16": [688, 1216],
    "4:3": [1024, 768],
    "3:4": [768, 1024],
    "3:2": [1152, 768],
    "2:3": [768, 1152],
    "2:1": [1216, 608],
    "1:2": [608, 1216],
  };
  const fallback = kind === "cover" ? "2:3" : kind === "portrait" ? "3:4" : "4:3";
  const [width, height] = sizes[ratio] || sizes[fallback];
  return {
    width: width - (width % 16),
    height: height - (height % 16),
  };
}

function fluxFilenamePrefix(kind, label) {
  const stamp = new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);
  const safeKind = slug(kind || "image");
  const safeLabel = slug(label || "bookreader").slice(0, 50);
  return `BookReader_FLUX/${stamp}_${safeKind}_${safeLabel}`;
}

function buildFluxSchnellWorkflow({ prompt, negativePrompt, seed, kind, label, checkpoint, aspectRatio }) {
  const { width, height } = fluxDimensions(aspectRatio, kind);
  const cleanPrompt = truncate(prompt, FLUX_IMAGE_PROMPT_MAX_CHARS);
  const cleanNegative = truncate(negativePrompt, 600);
  const fluxPrompt = cleanNegative
    ? truncate(`${cleanPrompt}. Strict visual exclusions: ${cleanNegative}.`, FLUX_IMAGE_PROMPT_MAX_CHARS)
    : cleanPrompt;
  const safeSeed = clampNumber(Number(seed), 0, Number.MAX_SAFE_INTEGER);
  return {
    "1": {
      class_type: "CheckpointLoaderSimple",
      inputs: { ckpt_name: normalizeFluxCheckpoint(checkpoint) },
    },
    "2": {
      class_type: "ModelSamplingFlux",
      inputs: { model: ["1", 0], max_shift: 1.15, base_shift: 0.5, width, height },
    },
    "3": {
      class_type: "CLIPTextEncode",
      inputs: { clip: ["1", 1], text: fluxPrompt },
    },
    "4": {
      class_type: "ConditioningZeroOut",
      inputs: { conditioning: ["3", 0] },
    },
    "5": {
      class_type: "EmptySD3LatentImage",
      inputs: { width, height, batch_size: 1 },
    },
    "6": {
      class_type: "KSampler",
      inputs: {
        model: ["2", 0],
        positive: ["3", 0],
        negative: ["4", 0],
        latent_image: ["5", 0],
        seed: safeSeed,
        steps: FLUX_SCHNELL_STEPS,
        cfg: 1,
        sampler_name: "euler",
        scheduler: "simple",
        denoise: 1,
      },
    },
    "7": {
      class_type: "VAEDecode",
      inputs: { samples: ["6", 0], vae: ["1", 2] },
    },
    "8": {
      class_type: "SaveImage",
      inputs: { images: ["7", 0], filename_prefix: fluxFilenamePrefix(kind, label) },
    },
  };
}

async function queueComfyPrompt(workflow, clientPrefix) {
  const response = await fetch(`${COMFY_URL}/prompt`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: workflow, client_id: `${clientPrefix}-${randomUUID()}` }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`ComfyUI prompt faalde (${response.status}): ${JSON.stringify(payload).slice(0, 1200)}`);
  }
  if (payload?.node_errors && Object.keys(payload.node_errors).length) {
    throw new Error(`ComfyUI workflow bevat node errors: ${JSON.stringify(payload.node_errors).slice(0, 1200)}`);
  }
  return payload;
}

function injectComfyWorkflow(workflow, prompt, negativePrompt, seed) {
  const clone = structuredClone(workflow);
  const injectedNodes = [];

  for (const [id, node] of Object.entries(clone)) {
    if (!node || typeof node !== "object" || !node.inputs) continue;
    const classType = String(node.class_type || "").toLowerCase();
    const title = String(node._meta?.title || "").toLowerCase();

    if (classType.includes("cliptextencode") && typeof node.inputs.text === "string") {
      const isNegative = title.includes("negative") || node.inputs.text.toLowerCase().includes("negative");
      node.inputs.text = isNegative ? negativePrompt : prompt;
      injectedNodes.push(`${id}:text:${isNegative ? "negative" : "positive"}`);
    }

    if (typeof node.inputs.seed === "number") {
      node.inputs.seed = seed;
      injectedNodes.push(`${id}:seed`);
    }
  }

  return { workflow: clone, injectedNodes };
}

function collectComfyImages(entry) {
  const images = [];
  const outputs = entry?.outputs && typeof entry.outputs === "object" ? entry.outputs : {};
  for (const output of Object.values(outputs)) {
    if (!output || typeof output !== "object" || !Array.isArray(output.images)) continue;
    for (const image of output.images) {
      if (image?.filename) {
        images.push({
          filename: String(image.filename),
          subfolder: String(image.subfolder || ""),
          type: String(image.type || "output"),
        });
      }
    }
  }
  return images;
}

async function runSqliteTool(args, input = "") {
  if (!existsSync(SQLITE_TOOL)) {
    throw new Error(`BookReader SQLite helper ontbreekt: ${SQLITE_TOOL}`);
  }

  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(PYTHON_BIN, [SQLITE_TOOL, ...args], {
      cwd: PROJECT_ROOT,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const stdout = [];
    const stderr = [];

    child.stdout.on("data", (chunk) => stdout.push(chunk));
    child.stderr.on("data", (chunk) => stderr.push(chunk));
    child.on("error", (error) => rejectPromise(error));
    child.on("close", (code) => {
      const out = Buffer.concat(stdout).toString("utf8").trim();
      const err = Buffer.concat(stderr).toString("utf8").trim();
      if (code !== 0) {
        const parsedError = parseJsonObject(err) || parseJsonObject(out);
        rejectPromise(new Error(parsedError?.message || err || `SQLite helper stopte met code ${code}`));
        return;
      }
      const payload = parseJsonObject(out);
      if (!payload) {
        rejectPromise(new Error("SQLite helper gaf geen geldige JSON terug."));
        return;
      }
      resolvePromise(payload);
    });

    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

function parseJsonObject(value) {
  try {
    const parsed = JSON.parse(String(value || ""));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function sendJson(res, status, payload) {
  const data = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(data),
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", process.env.BOOKREADER_CORS_ORIGIN || "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function normalizeBaseUrl(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

function apiUrl(baseUrl, path) {
  const base = normalizeBaseUrl(baseUrl);
  const suffix = String(path || "").startsWith("/") ? String(path || "") : `/${path || ""}`;
  if (base.endsWith("/v1") && suffix.startsWith("/v1/")) {
    return `${base}${suffix.slice(3)}`;
  }
  return `${base}${suffix}`;
}

function loadProjectEnv(projectRoot) {
  for (const fileName of [".env", ".env.local"]) {
    const filePath = join(projectRoot, fileName);
    if (!existsSync(filePath)) continue;
    const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2].trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      } else {
        value = value.replace(/\s+#.*$/, "").trim();
      }
      process.env[match[1]] = value;
    }
  }
}

function writeProjectEnvValue(key, value) {
  const filePath = join(PROJECT_ROOT, ".env.local");
  const existing = existsSync(filePath) ? readFileSync(filePath, "utf8").split(/\r?\n/) : [];
  const nextLines = [];
  let replaced = false;

  for (const line of existing) {
    if (line.trim() === "") continue;
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (match?.[1] === key) {
      replaced = true;
      if (value) nextLines.push(`${key}=${value}`);
      continue;
    }
    nextLines.push(line);
  }

  if (!replaced && value) nextLines.push(`${key}=${value}`);
  const output = nextLines.length ? `${nextLines.join("\n")}\n` : "";
  writeFileSync(filePath, output, { encoding: "utf8", mode: 0o600 });
}

function parseDataImage(value) {
  const match = String(value || "").match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i);
  if (!match) throw new Error("Ongeldige data-url voor afbeelding.");
  return {
    contentType: match[1].toLowerCase(),
    buffer: Buffer.from(match[2].replace(/\s+/g, ""), "base64"),
  };
}

function imageExtension(contentType) {
  if (contentType.includes("jpeg") || contentType.includes("jpg")) return "jpg";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  return "png";
}

function contentTypeForImage(fileName) {
  const extension = extname(fileName).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") return "image/jpeg";
  if (extension === ".webp") return "image/webp";
  if (extension === ".gif") return "image/gif";
  return "image/png";
}

function safeAudioCount() {
  try {
    return readdirSync(AUDIO_DIR).filter((item) => item.endsWith(".wav")).length;
  } catch {
    return 0;
  }
}

function safeImageCount() {
  try {
    return readdirSync(IMAGES_DIR).filter((item) => /\.(png|jpe?g|webp|gif)$/i.test(item)).length;
  } catch {
    return 0;
  }
}
