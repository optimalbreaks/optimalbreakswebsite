export default function TrampasLoading() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-3">
      <h1
        className="text-3xl font-black leading-none sm:text-5xl"
        style={{ fontFamily: "'Unbounded', sans-serif" }}
      >
        Trampas
      </h1>
      <p
        className="max-w-2xl text-[13px] leading-relaxed"
        style={{ fontFamily: "'Courier Prime', monospace" }}
      >
        Cargando las cuentas marcadas: sus «+», sus escuchas y el catálogo publicado de cada nombre. La primera vez
        puede tardar unos segundos; no recargues mientras tanto.
      </p>
    </div>
  )
}
