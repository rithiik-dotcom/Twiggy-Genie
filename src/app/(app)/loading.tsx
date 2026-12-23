export default function Loading() {
  return (
    <main className="min-h-0 flex-1 overflow-hidden" role="status" aria-label="Loading">
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-10">
        <div className="skeleton h-10 w-72" />
        <div className="skeleton h-6 w-96 max-w-full" />
        <div className="skeleton h-48 rounded-2xl" />
      </div>
    </main>
  );
}
