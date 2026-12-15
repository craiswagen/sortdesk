import { Upload } from 'lucide-react';

interface GlobalDropOverlayProps {
  visible: boolean;
}

export function GlobalDropOverlay({ visible }: GlobalDropOverlayProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-8 pointer-events-none">
      <div className="w-full max-w-lg rounded-xl bg-white border-2 border-dashed border-blue-600 px-10 py-14 text-center shadow-lg">
        <div className="w-12 h-12 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mx-auto mb-4">
          <Upload className="w-5 h-5" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900 mb-1.5">
          Drop emails to add to workspace
        </h2>
        <p className="text-sm text-slate-600">
          Attachments from <span className="font-mono text-slate-800">.msg</span>,{' '}
          <span className="font-mono text-slate-800">.eml</span>, and{' '}
          <span className="font-mono text-slate-800">.zip</span> files will be sorted into matching
          company folders automatically.
        </p>
      </div>
    </div>
  );
}
