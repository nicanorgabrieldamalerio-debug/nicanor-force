// A centred panel over the dimmed battlefield. Scrolls when the screen is short.
export default function Overlay({ title, children, wide = false }) {
  return (
    <div className="absolute inset-0 overflow-y-auto bg-ink/75">
      <div className="flex min-h-full items-center justify-center p-4 short:p-2">
        <section className={`w-full border border-line bg-panel p-6 sm:p-8 short:p-4 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
          <h2 className="mb-6 text-4xl font-bold short:mb-3 short:text-3xl">{title}</h2>
          {children}
        </section>
      </div>
    </div>
  );
}
