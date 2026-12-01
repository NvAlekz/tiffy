import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Camera,
  Check,
  Copy,
  Download,
  Key,
  Monitor,
  RotateCcw,
  Send,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { downloadImage } from '../lib/images';
import MathText from './MathText';
import { extractCleanMathPaste } from '../lib/cleanPaste';

const GEMINI_KEY_STORAGE = 'tiffy-gemini-key';
const GEMINI_MODEL = 'gemini-2.5-flash';
const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const NVIDIA_PRIORITY_1_REGEX = /qwen.*vl|gemma-3|pixtral|phi-4-multimodal|llama-4|internvl/i;
const NVIDIA_PRIORITY_2_REGEX = /omni|vision|multimodal|neva/i;
const NVIDIA_PRIORITY_3_REGEX = /paligemma/i;
const NVIDIA_PRIORITY_2_EXCLUDE_REGEX = /-safety|-guard/i;
const NVIDIA_TEXT_REGEX = /nemotron|glm|minimax|llama-3\.3|qwen/i;
const NVIDIA_EXCLUDE_REGEX = /embed|rerank|guard|tts|asr|whisper/i;
const GROQ_VISION_REGEX = /vision|llama-4|maverick|scout/i;
const GROQ_TEXT_REGEX = /llama-3\.3-70b|llama-3\.1-8b|qwen|gemma/i;
const GROQ_EXCLUDE_REGEX = /guard|whisper|tts|playai/i;
const AI_MAX_RETRIES = 2;
const AI_RETRY_DELAY_MS = 1500;
const SYSTEM_PROMPT =
  'Eres Tiffy IA, un asistente directo y preciso. Responde TODAS las preguntas o ejercicios visibles de forma completa y concisa, sin dejar ninguna sin contestar. Puedes usar sintaxis LaTeX estándar para fórmulas matemáticas: $...$ para inline, $$...$$ para display, \\(...\\) y \\[...\\] también funcionan. Se renderizarán con KaTeX. Responde en español.';

function nvidiaVisionPriority(id) {
  if (NVIDIA_PRIORITY_1_REGEX.test(id)) return 1;
  if (NVIDIA_PRIORITY_2_REGEX.test(id) && !NVIDIA_PRIORITY_2_EXCLUDE_REGEX.test(id)) return 2;
  if (NVIDIA_PRIORITY_3_REGEX.test(id)) return 3;
  return Number.POSITIVE_INFINITY;
}

function buildNvidiaCandidates(modelIds) {
  const uniqueIds = Array.from(new Set(modelIds.filter(Boolean)));
  const visionModels = uniqueIds
    .filter((id) => !NVIDIA_EXCLUDE_REGEX.test(id) && Number.isFinite(nvidiaVisionPriority(id)))
    .sort((a, b) => nvidiaVisionPriority(a) - nvidiaVisionPriority(b) || a.localeCompare(b))
    .map((id) => ({ id, supportsVision: true }));

  const textModels = uniqueIds
    .filter(
      (id) =>
        !Number.isFinite(nvidiaVisionPriority(id)) &&
        NVIDIA_TEXT_REGEX.test(id) &&
        !NVIDIA_EXCLUDE_REGEX.test(id),
    )
    .map((id) => ({ id, supportsVision: false }));

  return [...visionModels, ...textModels];
}

function buildGroqCandidates(modelIds) {
  const uniqueIds = Array.from(new Set(modelIds.filter(Boolean)));
  const visionModels = uniqueIds
    .filter((id) => GROQ_VISION_REGEX.test(id) && !GROQ_EXCLUDE_REGEX.test(id))
    .map((id) => ({ id, supportsVision: true }));

  const textModels = uniqueIds
    .filter(
      (id) =>
        !GROQ_VISION_REGEX.test(id) &&
        GROQ_TEXT_REGEX.test(id) &&
        !GROQ_EXCLUDE_REGEX.test(id),
    )
    .map((id) => ({ id, supportsVision: false }));

  return [...visionModels, ...textModels];
}

function parseDataUrl(dataUrl) {
  const [header, data] = dataUrl.split(',');
  const match = header.match(/:(.*?);/);
  return {
    mimeType: match ? match[1] : 'image/jpeg',
    data,
  };
}

/**
 * Build OpenAI-compatible messages attaching image_url only on the latest turn
 * so follow-up questions avoid re-sending older screenshots.
 */
function buildOpenAIMessages(historySlice, { supportsVision, hasLatestImage, textOnlyNote }) {
  return [
    { role: 'system', content: SYSTEM_PROMPT },
    ...historySlice.map((m, idx) => {
      const isLast = idx === historySlice.length - 1;
      if (supportsVision && isLast && m.role === 'user' && m.image) {
        return {
          role: 'user',
          content: [
            { type: 'text', text: m.text },
            { type: 'image_url', image_url: { url: m.image } },
          ],
        };
      }
      const textContent =
        !supportsVision && isLast && m.role === 'user' && hasLatestImage && textOnlyNote
          ? `${m.text}\n\n${textOnlyNote}`
          : m.text;
      return {
        role: m.role === 'model' ? 'assistant' : 'user',
        content: textContent,
      };
    }),
  ];
}

/**
 * Extract reply text from OpenAI-compatible choices, stripping <think> blocks
 * and falling back to reasoning_content when content is empty.
 */
function extractOpenAIReply(data) {
  const msg = data?.choices?.[0]?.message;
  const rawContent = typeof msg?.content === 'string' ? msg.content : '';
  const cleaned = rawContent.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const reasoning = typeof msg?.reasoning_content === 'string' ? msg.reasoning_content.trim() : '';
  return (
    cleaned ||
    reasoning ||
    rawContent.replace(/<\/?think>/gi, '').trim() ||
    'La IA no devolvió texto en la respuesta.'
  );
}

export default function AIChat({
  desktop,
  settings,
  updateSetting,
  geminiApiKey,
  onBack,
}) {
  const [storedKey, setStoredKey] = useState(
    () => localStorage.getItem(GEMINI_KEY_STORAGE)?.trim() || ''
  );
  const [keyDraft, setKeyDraft] = useState('');
  const [showKeyEditor, setShowKeyEditor] = useState(false);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [shareScreen, setShareScreen] = useState(true);
  const [sending, setSending] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [resolvedModel, setResolvedModel] = useState(null);
  const [modelCandidates, setModelCandidates] = useState([]);

  const [zoomImage, setZoomImage] = useState(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  const scrollRef = useRef(null);
  const groqModelsCacheRef = useRef({ key: '', candidates: null });
  const nvidiaModelsCacheRef = useRef({ key: '', candidates: null });

  const activeApiKey =
    storedKey ||
    geminiApiKey?.trim() ||
    settings?.geminiApiKey?.trim() ||
    import.meta.env.VITE_NVIDIA_API_KEY?.trim() ||
    import.meta.env.VITE_GROQ_API_KEY?.trim() ||
    import.meta.env.VITE_GEMINI_API_KEY?.trim() ||
    '';

  const isNvidia = activeApiKey.startsWith('nvapi-');
  const isGroq = !isNvidia && activeApiKey.startsWith('gsk_');
  const provider = !activeApiKey ? null : isNvidia ? 'NVIDIA' : isGroq ? 'Groq' : 'Gemini';

  async function doProxyFetch({ url, method = 'POST', headers, body }) {
    if (desktop?.proxyFetch) {
      return desktop.proxyFetch({ url, method, headers, body });
    }
    const upperMethod = String(method || 'POST').toUpperCase();
    const res = await fetch(url, {
      method: upperMethod,
      headers,
      ...(body !== undefined && body !== null && upperMethod !== 'GET' && upperMethod !== 'HEAD'
        ? { body }
        : {}),
    });
    return { ok: res.ok, status: res.status, text: await res.text() };
  }

  async function getNvidiaCandidates(apiKey) {
    if (
      nvidiaModelsCacheRef.current.key === apiKey &&
      Array.isArray(nvidiaModelsCacheRef.current.candidates)
    ) {
      return nvidiaModelsCacheRef.current.candidates;
    }

    const proxyRes = await doProxyFetch({
      url: NVIDIA_MODELS_URL,
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    let data = {};
    try {
      data = proxyRes?.text ? JSON.parse(proxyRes.text) : {};
    } catch {
      data = {};
    }
    if (!proxyRes.ok) {
      throw new Error(
        data?.error?.message ||
          data?.detail ||
          data?.title ||
          `Error HTTP ${proxyRes.status} al consultar modelos de NVIDIA NIM`,
      );
    }

    const liveIds = Array.isArray(data?.data) ? data.data.map((m) => m.id) : [];
    const candidates = buildNvidiaCandidates(liveIds);
    nvidiaModelsCacheRef.current = { key: apiKey, candidates };
    if (candidates[0]?.id) {
      setResolvedModel(candidates[0].id);
    }
    window.debugLog?.info?.('Modelos NVIDIA NIM resueltos', {
      totalLive: liveIds.length,
      candidates: candidates.map((c) => c.id),
    });
    return candidates;
  }

  async function getGroqCandidates(apiKey) {
    if (
      groqModelsCacheRef.current.key === apiKey &&
      Array.isArray(groqModelsCacheRef.current.candidates)
    ) {
      return groqModelsCacheRef.current.candidates;
    }

    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `Error HTTP ${res.status} al consultar modelos de Groq`);
    }

    const liveIds = Array.isArray(data?.data) ? data.data.map((m) => m.id) : [];
    const candidates = buildGroqCandidates(liveIds);
    groqModelsCacheRef.current = { key: apiKey, candidates };
    if (candidates[0]?.id) {
      setResolvedModel(candidates[0].id);
    }
    window.debugLog?.info?.('Modelos Groq resueltos', {
      totalLive: liveIds.length,
      candidates: candidates.map((c) => c.id),
    });
    return candidates;
  }

  useEffect(() => {
    if (!activeApiKey) {
      setResolvedModel(null);
      setModelCandidates([]);
      return undefined;
    }
    if (!isNvidia && !isGroq) {
      setResolvedModel(GEMINI_MODEL);
      setModelCandidates([]);
      return undefined;
    }

    let cancelled = false;
    setResolvedModel(null);
    const loader = isNvidia ? getNvidiaCandidates(activeApiKey) : getGroqCandidates(activeApiKey);
    loader
      .then((candidates) => {
        if (!cancelled) {
          setModelCandidates(candidates);
          if (candidates[0]?.id) setResolvedModel(candidates[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          window.debugLog?.warn?.(
            `No se pudieron precargar modelos de ${isNvidia ? 'NVIDIA' : 'Groq'}`,
            err?.message,
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeApiKey, isGroq, isNvidia]);

  function prioritizeSelectedModel(candidates) {
    if (!resolvedModel) return candidates;
    return [...candidates].sort((a, b) => {
      if (a.id === resolvedModel) return -1;
      if (b.id === resolvedModel) return 1;
      return 0;
    });
  }

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending]);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        if (zoomImage) {
          setZoomImage(null);
          setZoomScale(1);
          setPan({ x: 0, y: 0 });
        } else {
          onBack?.();
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomImage, onBack]);

  function handleSaveKey(e) {
    e.preventDefault();
    const clean = keyDraft.trim();
    if (!clean) return;
    groqModelsCacheRef.current = { key: '', candidates: null };
    nvidiaModelsCacheRef.current = { key: '', candidates: null };
    setResolvedModel(null);
    localStorage.setItem(GEMINI_KEY_STORAGE, clean);
    setStoredKey(clean);
    updateSetting?.('geminiApiKey', clean);
    setKeyDraft('');
    setShowKeyEditor(false);
    const savedProvider = clean.startsWith('nvapi-') ? 'NVIDIA' : clean.startsWith('gsk_') ? 'Groq' : 'Gemini';
    window.debugLog?.info?.(`API key guardada (${savedProvider})`);
  }

  async function sendToGemini({ promptText, forceCapture = false }) {
    if (sending) return;

    if (!activeApiKey) {
      setShowKeyEditor(true);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          role: 'error',
          text: 'Configura tu API Key de NVIDIA (nvapi-...), Groq (gsk_...) o Google AI Studio (AIza...) arriba antes de consultar a la IA.',
        },
      ]);
      return;
    }

    const textToSend =
      promptText?.trim() || 'Analiza lo que ves en mi pantalla y explícame lo más importante.';

    setSending(true);
    let capturedDataUrl = null;

    try {
      if ((shareScreen || forceCapture) && desktop?.captureScreen) {
        capturedDataUrl = await desktop.captureScreen();
      }

      const userMsg = {
        id: Date.now(),
        role: 'user',
        text: textToSend,
        image: capturedDataUrl,
        createdAt: Date.now(),
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInput('');

      const historySlice = nextHistory
        .filter((m) => m.role === 'user' || m.role === 'model')
        .slice(-8);

      let replyText = null;
      let modelUsed = null;

      if (isNvidia) {
        const candidates = await getNvidiaCandidates(activeApiKey);
        if (candidates.length === 0) {
          throw new Error('No hay modelos compatibles habilitados en tu cuenta de NVIDIA NIM.');
        }

        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeApiKey}`,
        };

        let lastError = null;

        for (const candidate of prioritizeSelectedModel(candidates)) {
          const nvidiaMessages = buildOpenAIMessages(historySlice, {
            supportsVision: candidate.supportsVision,
            hasLatestImage: Boolean(capturedDataUrl),
            textOnlyNote: `[Nota: El modelo activo de NVIDIA (${candidate.id}) es solo de texto; responde solo al texto e indica brevemente que la visión no está disponible en este modelo.]`,
          });

          const body = JSON.stringify({
            model: candidate.id,
            messages: nvidiaMessages,
            max_tokens: 8192,
          });

          let proxyRes;
          let data = {};
          for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt += 1) {
            // eslint-disable-next-line no-await-in-loop
            proxyRes = await doProxyFetch({ url: NVIDIA_CHAT_URL, method: 'POST', headers, body });
            try {
              data = proxyRes?.text ? JSON.parse(proxyRes.text) : {};
            } catch {
              data = {};
            }

            const errText = data?.error?.message || data?.detail || data?.title || '';
            const isHighDemand =
              proxyRes.status === 503 ||
              errText.toLowerCase().includes('high demand') ||
              errText.toLowerCase().includes('overloaded');

            if (isHighDemand && attempt < AI_MAX_RETRIES) {
              window.debugLog?.warn?.(`NVIDIA (${candidate.id}) alta demanda (intento ${attempt + 1}/${AI_MAX_RETRIES}), reintentando en ${AI_RETRY_DELAY_MS}ms…`);
              // eslint-disable-next-line no-await-in-loop
              await new Promise((resolve) => setTimeout(resolve, AI_RETRY_DELAY_MS));
              continue;
            }
            break;
          }

          if (!proxyRes.ok) {
            const errMsg =
              data?.error?.message ||
              data?.detail ||
              data?.title ||
              proxyRes?.text ||
              `Error HTTP ${proxyRes.status}`;
            lastError = new Error(errMsg);
            window.debugLog?.warn?.(
              `Modelo NVIDIA falló (${candidate.id}, HTTP ${proxyRes.status}): ${errMsg}. Probando siguiente candidato…`,
            );
            continue;
          }

          replyText = extractOpenAIReply(data);
          modelUsed = candidate.id;
          setResolvedModel(candidate.id);
          break;
        }

        if (replyText === null) {
          throw lastError || new Error('Ningún modelo de NVIDIA NIM disponible pudo responder.');
        }
      } else if (isGroq) {
        const candidates = await getGroqCandidates(activeApiKey);
        if (candidates.length === 0) {
          throw new Error('No hay modelos de chat o visión habilitados en tu cuenta de Groq.');
        }

        const url = 'https://api.groq.com/openai/v1/chat/completions';
        const headers = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${activeApiKey}`,
        };

        let lastError = null;

        for (const candidate of prioritizeSelectedModel(candidates)) {
          const groqMessages = buildOpenAIMessages(historySlice, {
            supportsVision: candidate.supportsVision,
            hasLatestImage: Boolean(capturedDataUrl),
            textOnlyNote:
              '[Nota: La visión de pantalla no está habilitada en el nivel gratuito para este modelo; responde solo al texto e indica brevemente esta limitación si es relevante.]',
          });

          const body = JSON.stringify({
            model: candidate.id,
            messages: groqMessages,
            max_tokens: 8192,
          });

          let res;
          let data;
          for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt += 1) {
            // eslint-disable-next-line no-await-in-loop
            res = await fetch(url, { method: 'POST', headers, body });
            // eslint-disable-next-line no-await-in-loop
            data = await res.json();

            const isHighDemand =
              res.status === 503 ||
              (data?.error?.message || '').toLowerCase().includes('high demand') ||
              (data?.error?.message || '').toLowerCase().includes('overloaded');

            if (isHighDemand && attempt < AI_MAX_RETRIES) {
              window.debugLog?.warn?.(`Groq (${candidate.id}) alta demanda (intento ${attempt + 1}/${AI_MAX_RETRIES}), reintentando en ${AI_RETRY_DELAY_MS}ms…`);
              // eslint-disable-next-line no-await-in-loop
              await new Promise((resolve) => setTimeout(resolve, AI_RETRY_DELAY_MS));
              continue;
            }
            break;
          }

          if (!res.ok) {
            const errMsg = data?.error?.message || `Error HTTP ${res.status}`;
            const isModelUnavailable =
              res.status === 400 ||
              res.status === 404 ||
              /does not exist|do not have access/i.test(errMsg);

            if (isModelUnavailable) {
              lastError = new Error(errMsg);
              window.debugLog?.warn?.(`Modelo Groq no disponible (${candidate.id}): ${errMsg}. Probando siguiente candidato…`);
              continue;
            }
            throw new Error(errMsg);
          }

          replyText = extractOpenAIReply(data);
          modelUsed = candidate.id;
          setResolvedModel(candidate.id);
          break;
        }

        if (replyText === null) {
          throw lastError || new Error('Ningún modelo habilitado en Groq pudo responder.');
        }
      } else {
        const contents = historySlice.map((m, idx) => {
          const isLast = idx === historySlice.length - 1;
          const parts = [{ text: m.text }];
          if (isLast && m.image) {
            const parsed = parseDataUrl(m.image);
            if (parsed.data) {
              parts.push({
                inline_data: {
                  mime_type: parsed.mimeType,
                  data: parsed.data,
                },
              });
            }
          }
          return {
            role: m.role === 'model' ? 'model' : 'user',
            parts,
          };
        });

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(activeApiKey)}`;
        const headers = { 'Content-Type': 'application/json' };
        const body = JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents,
        });

        let res;
        let data;
        for (let attempt = 0; attempt <= AI_MAX_RETRIES; attempt += 1) {
          // eslint-disable-next-line no-await-in-loop
          res = await fetch(url, { method: 'POST', headers, body });
          // eslint-disable-next-line no-await-in-loop
          data = await res.json();

          const isHighDemand =
            res.status === 503 ||
            (data?.error?.message || '').toLowerCase().includes('high demand') ||
            (data?.error?.message || '').toLowerCase().includes('overloaded');

          if (isHighDemand && attempt < AI_MAX_RETRIES) {
            window.debugLog?.warn?.(`Gemini alta demanda (intento ${attempt + 1}/${AI_MAX_RETRIES}), reintentando en ${AI_RETRY_DELAY_MS}ms…`);
            // eslint-disable-next-line no-await-in-loop
            await new Promise((resolve) => setTimeout(resolve, AI_RETRY_DELAY_MS));
            continue;
          }
          break;
        }

        if (!res.ok) {
          throw new Error(data?.error?.message || `Error HTTP ${res.status}`);
        }

        replyText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text)
            .filter(Boolean)
            .join('\n') || 'La IA no devolvió texto en la respuesta.';
        modelUsed = GEMINI_MODEL;
        setResolvedModel(GEMINI_MODEL);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'model',
          provider,
          modelUsed,
          text: replyText,
          createdAt: Date.now(),
        },
      ]);
    } catch (err) {
      window.debugLog?.error?.(`Error en ${provider || 'IA'}`, err);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          role: 'error',
          text: err?.message || `No se pudo conectar con ${provider || 'la IA'}.`,
          createdAt: Date.now(),
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim() && !shareScreen) return;
    sendToGemini({ promptText: input });
  }

  function handlePaste(event) {
    const clean = extractCleanMathPaste(event);
    if (clean !== null) {
      const inputEl = event.target;
      setInput(inputEl.value);
    }
  }

  function handleCopyText(id, text) {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  function openZoom(imgUrl) {
    setZoomImage(imgUrl);
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
  }

  function handleWheelZoom(e) {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    setZoomScale((prev) => {
      const next = Math.min(5, Math.max(1, Number((prev + delta).toFixed(2))));
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }

  return (
    <div
      className="flex flex-1 min-h-0 flex-col overflow-hidden text-[var(--tiffy-text)]"
      style={{ WebkitAppRegion: 'no-drag' }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-3 py-2">
        <button
          type="button"
          onClick={() => onBack?.()}
          className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11.5px] font-medium text-[var(--tiffy-textSoft)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tiffy-accent)]/40"
        >
          <ArrowLeft className="size-3.5" />
          <span>Volver</span>
        </button>

        <div className="flex items-center gap-1.5">
          {provider && (
            <span
              className={`max-w-[160px] truncate rounded border border-[var(--tiffy-line)] px-1.5 py-0.5 text-[10px] font-medium ${
                isNvidia
                  ? 'text-[var(--tiffy-textSoft)]'
                  : isGroq
                  ? 'text-[var(--tiffy-textSoft)]'
                  : 'text-[var(--tiffy-accent)]'
              }`}
              title={
                isNvidia
                  ? `Proveedor activo: NVIDIA (${resolvedModel || 'auto'})`
                  : isGroq
                  ? `Proveedor activo: Groq (${resolvedModel || 'auto'})`
                  : `Proveedor activo: Gemini (${GEMINI_MODEL})`
              }
            >
              {isNvidia
                ? resolvedModel
                  ? `NVIDIA · ${resolvedModel.split('/').pop()}`
                  : 'NVIDIA'
                : provider}
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowKeyEditor((v) => !v)}
            title="Configurar API Key (NVIDIA, Groq o Gemini)"
            className={`grid size-7 place-items-center rounded-lg transition-colors duration-150 ${
              activeApiKey
                ? 'text-[var(--tiffy-textMuted)] hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)]'
                : 'bg-amber-500/10 text-amber-400'
            }`}
          >
            <Key className="size-3.5" />
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Limpiar conversación IA"
              className="grid size-7 place-items-center rounded-lg text-[var(--tiffy-textMuted)] transition-colors duration-150 hover:bg-[var(--tiffy-surface)] hover:text-[var(--tiffy-text)]"
            >
              <Trash2 size={15} strokeWidth={1.5} />
            </button>
          )}

        </div>
      </div>

      {(!activeApiKey || showKeyEditor) && (
        <form
          onSubmit={handleSaveKey}
          className="space-y-2 border-b border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-3 py-2.5"
        >
          <p className="text-[11px] text-[var(--tiffy-textMuted)]">
            {activeApiKey
              ? 'Actualizar API Key (NVIDIA, Groq o Gemini):'
              : 'Pega tu API Key de NVIDIA NIM, Groq o Google AI Studio para activar la visión:'}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="nvapi-... (NVIDIA), gsk_... (Groq) o AIza... (Gemini)"
              className="flex-1 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-2.5 py-1.5 text-[11.5px] text-[var(--tiffy-text)] outline-none transition-colors duration-150 placeholder:text-[var(--tiffy-textMuted)] focus:border-[var(--tiffy-accent)]/45"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--tiffy-accent)] px-3 py-1.5 text-[11px] font-medium text-[var(--tiffy-accentText)] transition-colors duration-150 hover:bg-[var(--tiffy-accentHover)]"
            >
              Guardar
            </button>
          </div>
        </form>
      )}

      <div className="space-y-1.5 border-b border-[var(--tiffy-line)] px-3 py-2 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 select-none text-[var(--tiffy-textMuted)] transition hover:text-[var(--tiffy-text)]">
            <input
              type="checkbox"
              checked={shareScreen}
              onChange={(e) => setShareScreen(e.target.checked)}
              className="accent-[var(--tiffy-accent)]"
            />
            <Monitor className="size-3.5 text-[var(--tiffy-accent)]" />
            <span>Ver pantalla al enviar</span>
          </label>

          <button
            type="button"
            disabled={sending}
            onClick={() =>
              sendToGemini({
                promptText: input.trim() || 'Mira mi pantalla y dime qué ves o cómo ayudarme.',
                forceCapture: true,
              })
            }
            className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-[11px] font-medium text-[var(--tiffy-accent)] transition-colors duration-150 hover:bg-[var(--tiffy-accent)]/10 disabled:opacity-50"
          >
            <Camera className="size-3.5" />
            <span>Ver pantalla ahora</span>
          </button>
        </div>

        {provider && (
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-[var(--tiffy-textMuted)]">
            <span className="truncate">Modelo activo</span>
            {isNvidia || isGroq ? (
              <select
                value={resolvedModel || ''}
                onChange={(e) => setResolvedModel(e.target.value)}
                disabled={modelCandidates.length === 0 || sending}
                title="Selecciona el modelo que se probará primero"
                className="max-w-[235px] truncate rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-[var(--tiffy-text)] outline-none transition focus:border-[var(--tiffy-accent)]/50 disabled:cursor-wait disabled:opacity-60"
              >
                {modelCandidates.length === 0 ? (
                  <option value="">Resolviendo modelos...</option>
                ) : (
                  modelCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.id}
                    </option>
                  ))
                )}
              </select>
            ) : (
              <span
                title={GEMINI_MODEL}
                className="max-w-[235px] truncate rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[9.5px] text-[var(--tiffy-text)]"
              >
                {GEMINI_MODEL}
              </span>
            )}
          </div>
        )}
      </div>

      <div ref={scrollRef} className="tiffy-scroll flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center text-[var(--tiffy-textMuted)]">
            <div className="mb-3 grid size-6 place-items-center">
              <Bot size={18} strokeWidth={1.5} className="text-[var(--tiffy-textMuted)]" />
            </div>
            <p className="text-[13px] font-medium text-[var(--tiffy-text)]">
              Asistente con visión de pantalla
            </p>
            <p className="mt-1.5 max-w-[260px] text-[11.5px] leading-relaxed">
              Escribe una pregunta o pulsa <strong className="text-[var(--tiffy-accent)]">Ver pantalla ahora</strong>. Tiffy oculta su propia ventana de la captura.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isError = msg.role === 'error';
            const timeLabel = msg.createdAt
              ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';

            return (
              <div
                key={msg.id}
                className={`tiffy-settle flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex max-w-[82%] flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <span
                    className={`mb-1 px-1 text-[10px] font-semibold tracking-wide ${
                      isUser
                        ? 'text-[var(--tiffy-accent)]/90'
                        : isError
                        ? 'text-red-300'
                        : 'text-[var(--tiffy-textMuted)]'
                    }`}
                  >
                    {isUser
                      ? 'Tú'
                      : isError
                      ? 'Error'
                      : `Tiffy IA${msg.provider ? ` · ${msg.provider}` : ''}${msg.modelUsed ? ` (${msg.modelUsed})` : ''}`}
                  </span>

                  <div
                    className={`w-full rounded-[12px] border px-3 py-2 text-[13px] leading-[1.55] transition-colors duration-150 ${
                      isUser
                        ? 'border-[var(--tiffy-line)] bg-[var(--tiffy-surface)] text-[var(--tiffy-text)]'
                        : isError
                        ? 'border-rose-500/30 bg-rose-500/[0.08] text-rose-300'
                        : 'border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] text-[var(--tiffy-text)]'
                    }`}
                  >
                    {msg.image && (
                      <div
                        className="group relative mb-2 block w-full overflow-hidden rounded-[12px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)]"
                      >
                        <button type="button" onClick={() => openZoom(msg.image)} className="block w-full">
                          <img
                            src={msg.image}
                            alt="Captura enviada"
                            className="max-h-36 w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            downloadImage(msg.image).catch((err) => window.debugLog?.warn?.('No se pudo descargar la imagen', err));
                          }}
                          title="Descargar imagen"
                          aria-label="Descargar imagen"
                          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-md bg-[var(--tiffy-bg)]/90 text-[var(--tiffy-textSoft)] opacity-0 transition-opacity duration-150 hover:text-[var(--tiffy-text)] group-hover:opacity-100 focus-visible:opacity-100"
                        >
                          <Download className="size-3" />
                        </button>
                        <span className="absolute bottom-1.5 right-1.5 rounded px-1.5 py-0.5 text-[10px] tabular-nums text-[var(--tiffy-text)] bg-[var(--tiffy-bg)]/80">
                          Clic para zoom
                        </span>
                      </div>
                    )}

                    <MathText text={msg.text} />

                    <div
                      className={`mt-1.5 flex items-center justify-between gap-2 text-[9px] leading-none ${
                        isUser ? 'text-[var(--tiffy-accent)]/75' : 'text-[var(--tiffy-textMuted)]'
                      }`}
                    >
                      <span className="tabular-nums">{timeLabel}</span>
                      {msg.role === 'model' && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.id, msg.text)}
                          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[var(--tiffy-textMuted)] transition hover:bg-white/10 hover:text-[var(--tiffy-text)]"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="size-3 text-emerald-400" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="max-w-[84%] rounded-[12px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-3 py-2 text-[11.5px] text-[var(--tiffy-textMuted)]">
              Analizando pantalla con {provider || 'IA'} ({resolvedModel || (isNvidia || isGroq ? 'resolviendo modelo...' : GEMINI_MODEL)})...
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-[var(--tiffy-line)] bg-[var(--tiffy-bg)] px-3 pb-2.5 pt-2"
      >
        <div className="flex items-center gap-1 rounded-[10px] border border-[var(--tiffy-line)] bg-[var(--tiffy-bgSecondary)] px-1 py-1 transition-colors duration-150 focus-within:border-[var(--tiffy-accent)]/45">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={handlePaste}
            placeholder={
              shareScreen
                ? 'Pregunta algo sobre tu pantalla...'
                : 'Escribe un mensaje a la IA...'
            }
            className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-[13px] text-[var(--tiffy-text)] outline-none placeholder:text-[var(--tiffy-textMuted)]"
          />
          <button
            type="submit"
            disabled={sending}
            className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--tiffy-accent)] text-[var(--tiffy-accentText)] transition-colors duration-150 hover:bg-[var(--tiffy-accentHover)] disabled:pointer-events-none disabled:opacity-40"
          >
            <Send className="size-3.5" />
          </button>
        </div>
      </form>

      {zoomImage && (
        <div
          onClick={() => setZoomImage(null)}
          onWheel={handleWheelZoom}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/88 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mb-3 flex items-center gap-2 rounded-lg border border-[var(--tiffy-line)] bg-[var(--tiffy-bg)]/92 px-2 py-1 text-[11px] text-[var(--tiffy-text)]"
          >
            <button
              type="button"
              onClick={() => setZoomScale((s) => Math.max(1, Number((s - 0.5).toFixed(2))))}
              className="p-1 hover:text-[var(--tiffy-accent)]"
            >
              <ZoomOut className="size-4" />
            </button>
            <span className="min-w-[42px] text-center">{Math.round(zoomScale * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoomScale((s) => Math.min(5, Number((s + 0.5).toFixed(2))))}
              className="p-1 hover:text-[var(--tiffy-accent)]"
            >
              <ZoomIn className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomScale(1);
                setPan({ x: 0, y: 0 });
              }}
              className="p-1 hover:text-[var(--tiffy-accent)]"
            >
              <RotateCcw className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => downloadImage(zoomImage).catch((err) => window.debugLog?.warn?.('No se pudo descargar la imagen', err))}
              title="Descargar imagen"
              className="p-1 hover:text-[var(--tiffy-accent)]"
            >
              <Download className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="ml-1 p-1 text-red-400 hover:text-red-300"
            >
              <X className="size-4" />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => {
              if (zoomScale <= 1) return;
              setDragging(true);
              dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
            }}
            onMouseMove={(e) => {
              if (!dragging) return;
              setPan({
                x: e.clientX - dragStartRef.current.x,
                y: e.clientY - dragStartRef.current.y,
              });
            }}
            onMouseUp={() => setDragging(false)}
            onMouseLeave={() => setDragging(false)}
            className="max-h-[80vh] max-w-[90vw] overflow-hidden rounded-xl border border-white/15"
          >
            <img
              src={zoomImage}
              alt="Vista ampliada"
              draggable={false}
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomScale})`,
                transformOrigin: 'center center',
              }}
              className="max-h-[80vh] max-w-[90vw] select-none object-contain transition-transform duration-75"
            />
          </div>
        </div>
      )}
    </div>
  );
}
