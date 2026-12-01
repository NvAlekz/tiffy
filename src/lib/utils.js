export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}

export function formatClock(timestamp) {
  if (!timestamp) return '';
  const date = new Date(Number(timestamp));
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDayLabel(timestamp) {
  if (!timestamp) return '';
  const date = new Date(Number(timestamp));
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (isSameDay(date, today)) return 'Hoy';
  if (isSameDay(date, yesterday)) return 'Ayer';

  return date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
}

export function isSameDay(a, b) {
  const da = new Date(Number(a));
  const db = new Date(Number(b));
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function generateRoomCode() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function isValidRoomCode(code) {
  if (!code || typeof code !== 'string') return false;
  return /^[a-z0-9_-]{2,40}$/i.test(code);
}

export function normalizeRoomCode(code) {
  return String(code ?? '').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/gi, '').slice(0, 40);
}

export function aliasColor(alias) {
  if (!alias) return '#35dfb2';
  let hash = 0;
  for (let i = 0; i < alias.length; i += 1) {
    hash = alias.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hues = [142, 160, 180, 200, 220, 240, 260, 280, 300, 320, 340, 20];
  const hue = hues[Math.abs(hash) % hues.length];
  return `hsl(${hue}, 75%, 60%)`;
}

function normalizeVersion(v) {
  return String(v || '').replace(/^v/i, '').trim();
}

export function semverCompare(a, b) {
  const na = normalizeVersion(a).split('.').map(Number);
  const nb = normalizeVersion(b).split('.').map(Number);
  for (let i = 0; i < Math.max(na.length, nb.length); i += 1) {
    const va = na[i] || 0;
    const vb = nb[i] || 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(',');
  const mime = parts[0].match(/:(.*?);/)?.[1] || 'image/webp';
  const byteString = atob(parts[1]);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i += 1) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new Blob([ab], { type: mime });
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}