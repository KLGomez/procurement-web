// Keep session cookies and OAuth callbacks on the public portal origin.
export async function onRequest({ request, env }) {
  const source = new URL(request.url);
  if (!env.API_ORIGIN) {
    return Response.json(
      { detail: "Estamos configurando el acceso al tablero. Volvé a intentarlo más tarde." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const target = new URL(env.API_ORIGIN);
  if (target.protocol !== "https:") return new Response(null, { status: 503 });
  target.pathname = source.pathname;
  target.search = source.search;
  return fetch(new Request(target.toString(), request), { redirect: "manual" });
}
