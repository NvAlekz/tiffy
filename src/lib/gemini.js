const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent';

export async function sendGeminiMessage(apiKey, { text, imageDataUrl, history = [] }) {
  if (!apiKey) {
    throw new Error('Falta la API key de Gemini. Configúrala en Ajustes.');
  }

  const parts = [];
  if (text && text.trim()) {
    parts.push({ text: text.trim() });
  }
  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const base64 = imageDataUrl.split(',')[1];
    const mime = imageDataUrl.split(',')[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
    parts.push({
      inline_data: {
        mime_type: mime,
        data: base64,
      },
    });
  }

  if (parts.length === 0) {
    throw new Error('No hay contenido para enviar.');
  }

  const contents = [
    ...history.map((msg) => ({
      role: msg.role,
      parts: msg.parts,
    })),
    { role: 'user', parts },
  ];

  const response = await fetch(`${GEMINI_API_URL}?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents,
      generationConfig: {
        temperature: 0.7,
        topK: 40,
        topP: 0.95,
        maxOutputTokens: 8192,
      },
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const candidate = data.candidates?.[0];
  if (!candidate?.content?.parts?.[0]?.text) {
    throw new Error('Respuesta vacía de Gemini.');
  }

  return {
    text: candidate.content.parts[0].text,
    usage: data.usageMetadata,
  };
}