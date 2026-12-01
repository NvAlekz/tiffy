import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import 'katex/dist/katex.min.css';
import './styles.css';

const rootElement = document.getElementById('root');

try {
  const root = createRoot(rootElement);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>
  );
} catch (err) {
  console.error('[tiffy] Fatal render error:', err);
  if (rootElement) {
    rootElement.innerHTML = `
      <div class="tiffy-error" style="
        padding: 16px;
        color: #ff6b6b;
        background: rgba(255, 107, 107, 0.1);
        border: 1px solid rgba(255, 107, 107, 0.3);
        border-radius: 8px;
        font-family: monospace;
        font-size: 12px;
        white-space: pre-wrap;
        max-width: 100%;
        overflow: auto;
      ">
        ${err.stack || err.message || String(err)}
      </div>
    `;
  }
}