/** The UI is a separate Vue app. This page only points to the API documentation. */
export default function Home() {
  return (
    <main className="mx-auto max-w-2xl space-y-3 p-10">
      <h1 className="text-2xl font-semibold">Réservio API</h1>
      <p>Backend of the stay booking platform. The REST API lives under <code>/api</code>.</p>
      <p>See <code>docs/API.md</code> in the repository for endpoints, payloads and errors.</p>
    </main>
  );
}
