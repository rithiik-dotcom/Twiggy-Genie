export default function Loading() {
  return (
    <main className="min-h-0 flex-1 overflow-hidden" role="status" aria-label="Loading restaurants">
      <div className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
        <div className="skeleton h-10 w-72" />
        <div className="skeleton mt-4 h-12" />
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="skeleton h-72 rounded-2xl" />
          ))}
        </div>
      </div>
    </main>
  );
}
