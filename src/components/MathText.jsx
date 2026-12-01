import katex from 'katex';

/**
 * MathText - Renders text with LaTeX math support using KaTeX
 * Supports: $$...$$, \[...\], $...$, \(...\), \begin{...}...\end{...}
 * Handles multiline environments and unclosed delimiters safely
 */
export default function MathText({ text }) {
  if (!text) return <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]" />;

  // Normalize single-dollar multiline environments (e.g., $\begin{cases}...\end{cases}$) to $$...$$
  const multilineEnvRegex = /\$\s*(\\begin\{(?:cases|pmatrix|bmatrix|vmatrix|matrix|align\*?|array|gather|aligned|multiline|split)\}[\s\S]+?\\end\{(?:cases|pmatrix|bmatrix|vmatrix|matrix|align\*?|array|gather|aligned|multiline|split)\})\s*\$/g;
  let normalizedText = text.replace(multilineEnvRegex, '$$$1$$');

  // Display math: $$...$$ or \[...\]
  const displayMathRegex = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g;
  // Bare LaTeX environments (no delimiters) - treat as display math
  const bareEnvRegex = /(\\begin\{(?:cases|pmatrix|bmatrix|vmatrix|matrix|align\*?|array|gather|aligned|multiline|split|equation\*?|flalign\*?|alignat\*?)\}[\s\S]+?\\end\{(?:cases|pmatrix|bmatrix|vmatrix|matrix|align\*?|array|gather|aligned|multiline|split|equation\*?|flalign\*?|alignat\*?)\})/g;
  // Inline math: $...$ or \(...\) - but not $$...$$ or single $ in text
  // Allow single newlines inside ONLY if no blank line (\n\n) and contains LaTeX syntax
  const inlineMathRegex = /\$([^\s$][^$\n]*?(?:\n[^$\n]*?)*?)\$|\\\(([\s\S]+?)\\\)/g;

  function renderMathSegments(str, isDisplay = false) {
    const regex = isDisplay ? displayMathRegex : inlineMathRegex;
    const segments = [];
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(str)) !== null) {
      // Add plain text before match
      if (match.index > lastIndex) {
        segments.push({ type: 'text', content: str.slice(lastIndex, match.index) });
      }
      // Add math expression
      const expr = (match[1] || match[2] || '').trim();
      if (expr) {
        segments.push({ type: 'math', content: expr, displayMode: isDisplay });
      }
      lastIndex = regex.lastIndex;
    }

    // Add remaining plain text
    if (lastIndex < str.length) {
      segments.push({ type: 'text', content: str.slice(lastIndex) });
    }

    return segments.length > 0 ? segments : [{ type: 'text', content: str }];
  }

  // First pass: split by display math (including bare environments)
  let displaySegments = renderMathSegments(normalizedText, true);
  
  // Second pass: handle bare environments in text segments
  displaySegments = displaySegments.flatMap((seg) => {
    if (seg.type === 'math') return seg;
    // Split by bare environments
    const bareSegments = [];
    let lastIdx = 0;
    let bareMatch;
    // Reset regex lastIndex
    bareEnvRegex.lastIndex = 0;
    while ((bareMatch = bareEnvRegex.exec(seg.content)) !== null) {
      if (bareMatch.index > lastIdx) {
        bareSegments.push({ type: 'text', content: seg.content.slice(lastIdx, bareMatch.index) });
      }
      const expr = bareMatch[1].trim();
      if (expr) {
        bareSegments.push({ type: 'math', content: expr, displayMode: true });
      }
      lastIdx = bareEnvRegex.lastIndex;
    }
    if (lastIdx < seg.content.length) {
      bareSegments.push({ type: 'text', content: seg.content.slice(lastIdx) });
    }
    return bareSegments.length > 1 ? bareSegments : seg;
  });

  // Third pass: for each non-math segment, split by inline math
  const allSegments = displaySegments.flatMap((seg) => {
    if (seg.type === 'math') return seg;
    return renderMathSegments(seg.content, false);
  });

  // Render segments
  return (
    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
      {allSegments.map((seg, idx) => {
        if (seg.type === 'math') {
          try {
            const html = katex.renderToString(seg.content, {
              displayMode: seg.displayMode,
              throwOnError: false,
              strict: false,
              trust: true,
            });
            return (
              <span
                key={`math-${idx}`}
                className={seg.displayMode ? 'block' : 'inline'}
                dangerouslySetInnerHTML={{ __html: html }}
              />
            );
          } catch {
            return <code key={`math-err-${idx}`} className="text-red-400">[Math error: {seg.content}]</code>;
          }
        }
        // Plain text: preserve line breaks and handle **bold**
        return (
          <span key={`text-${idx}`}>
            {seg.content.split(/\*\*([^*]+)\*\*/).map((part, i) =>
              i % 2 === 1 ? <strong key={`bold-${idx}-${i}`}>{part}</strong> : part
            )}
          </span>
        );
      })}
    </span>
  );
}