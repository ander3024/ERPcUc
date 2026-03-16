import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(label ? `${label} copiado` : 'Copiado al portapapeles');
      setTimeout(() => setCopied(false), 2000);
    } catch { toast.error('No se pudo copiar'); }
  };
  return (
    <button onClick={copy} className="inline-flex items-center p-0.5 text-slate-500 hover:text-blue-400 transition-colors" title="Copiar">
      {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
    </button>
  );
}
