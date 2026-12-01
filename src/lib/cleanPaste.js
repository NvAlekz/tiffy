/**
 * Smart KaTeX Clipboard Extractor
 * Extracts clean LaTeX from clipboard HTML (ChatGPT, Gemini, etc.)
 * Falls back to plain text paste if no KaTeX annotations found
 */

export function extractCleanMathPaste(event) {
  const clipboardData = event.clipboardData;
  if (!clipboardData) return null;

  // Try to get HTML format first (contains KaTeX annotations from ChatGPT/Gemini)
  const html = clipboardData.getData('text/html');
  
  if (html && html.trim()) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, 'text/html');
      
      // Find all KaTeX elements
      const katexElements = doc.querySelectorAll('.katex, .katex-display');
      
      if (katexElements.length > 0) {
        let hasReplacements = false;
        
        katexElements.forEach((el) => {
          // Find the annotation with application/x-tex encoding
          const annotation = el.querySelector('annotation[encoding="application/x-tex"]');
          if (annotation && annotation.textContent) {
            const tex = annotation.textContent.trim();
            const isDisplay = el.classList.contains('katex-display');
            
            if (isDisplay) {
              // Replace display math with $$...$$
              el.replaceWith(document.createTextNode(`\n$$\n${tex}\n$$\n`));
            } else {
              // Replace inline math with $...$
              el.replaceWith(document.createTextNode(`$${tex}$`));
            }
            hasReplacements = true;
          }
        });
        
        if (hasReplacements) {
          // Get clean text content
          const cleanText = doc.body.textContent || '';
          
          // Prevent default paste
          event.preventDefault();
          
          // Insert at cursor position
          const target = event.target;
          if (target && typeof target.value === 'string') {
            const start = target.selectionStart;
            const end = target.selectionEnd;
            const before = target.value.slice(0, start);
            const after = target.value.slice(end);
            target.value = before + cleanText + after;
            // Move cursor to end of inserted text
            target.selectionStart = target.selectionEnd = start + cleanText.length;
            // Trigger input event for React
            target.dispatchEvent(new Event('input', { bubbles: true }));
          }
          
          return cleanText;
        }
      }
    } catch (err) {
      console.warn('[cleanPaste] Failed to parse clipboard HTML:', err);
    }
  }
  
  // Fallback: let browser handle plain text paste normally
  return null;
}