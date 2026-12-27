"use client";

/** El detalle queda solo en el log del servidor. */
export default function ErrorBodega({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="page"><div className="dp">
      <div className="page-head"><div><h1>Algo salió mal</h1><p className="sub">No se cambió nada. Inténtalo otra vez.</p></div></div>
      <button type="button" className="btn pri" onClick={reset}>Reintentar</button>
    </div></div>
  );
}
