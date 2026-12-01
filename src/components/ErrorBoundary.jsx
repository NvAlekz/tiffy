import React, { useState, useEffect } from 'react';
import { Bug, RefreshCw, Copy, X, Terminal } from 'lucide-react';
import { cn } from '../lib/utils';
import { debugLog } from '../utils/debugLog';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ error, errorInfo });
    
    debugLog.error('React ErrorBoundary caught error', {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });
    
    // Also log to main process if available
    if (window.tiffy?.copyText) {
      window.tiffy.copyText(`React Error: ${error.message}\n${error.stack}\n${errorInfo.componentStack}`);
    }
  }

  handleReset = () => {
    // Clear all storage and reload
    if (typeof window !== 'undefined') {
      try {
        Object.keys(localStorage).forEach(key => {
          if (key.startsWith('tiffy:')) localStorage.removeItem(key);
        });
      } catch {}
    }
    window.location.reload();
  };

  handleCopyError = async () => {
    const { error, errorInfo } = this.state;
    const text = `Error: ${error?.message}\n\nStack:\n${error?.stack}\n\nComponent Stack:\n${errorInfo?.componentStack}`;
    try {
      await navigator.clipboard.writeText(text);
      debugLog.info('Error copied to clipboard');
    } catch {
      debugLog.error('Failed to copy error');
    }
  };

  render() {
    const { error, errorInfo } = this.state;
    
    if (!error) return this.props.children;

    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur">
        <div className="w-full max-w-3xl rounded-2xl border-2 border-rose-500/50 bg-rose-950/95 p-6 shadow-2xl shadow-black/80">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-xl bg-rose-500/20 text-rose-400">
                <Bug size={24} />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-rose-200">Error de Aplicación</h2>
                <p className="text-sm text-rose-500/80 mt-1">La app se encontró con un error irrecuperable</p>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-black/50 border border-rose-500/20 p-4 max-h-[40vh] overflow-auto">
            <p className="text-xs font-mono text-rose-300 whitespace-pre-wrap break-all">
              {error?.message ?? 'Error desconocido'}
            </p>
            {error?.stack && (
              <details className="mt-3 group">
                <summary className="text-xs text-rose-500/70 cursor-pointer flex items-center gap-1 select-none">
                  <Terminal size={10} className="transition-transform group-open:rotate-90" />
                  Stack trace (clic para expandir)
                </summary>
                <pre className="mt-2 text-[9px] font-mono text-rose-400/80 whitespace-pre-wrap break-all">{error.stack}</pre>
              </details>
            )}
            {errorInfo?.componentStack && (
              <details className="mt-3 group">
                <summary className="text-xs text-rose-500/70 cursor-pointer flex items-center gap-1 select-none">
                  <Terminal size={10} className="transition-transform group-open:rotate-90" />
                  Component stack (clic para expandir)
                </summary>
                <pre className="mt-2 text-[9px] font-mono text-rose-400/60 whitespace-pre-wrap break-all">{errorInfo.componentStack}</pre>
              </details>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-200 font-medium text-sm transition hover:bg-rose-500/30 hover:border-rose-500/50"
            >
              <RefreshCw size={16} />
              Resetear Storage & Recargar
            </button>
            <button
              type="button"
              onClick={this.handleCopyError}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/50 border border-slate-600/50 text-slate-300 font-medium text-sm transition hover:bg-slate-700/50 hover:border-slate-500"
            >
              <Copy size={16} />
              Copiar Error
            </button>
          </div>

          <p className="mt-3 text-center text-[10px] text-slate-500">
            Si el error persiste, abre una issue en GitHub con el error copiado.
          </p>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;