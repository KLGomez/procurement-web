// Keep session cookies and OAuth callbacks on the public portal origin.
export async function onRequest({ request, env, waitUntil }) {
  const source = new URL(request.url);
  if (!env.API_ORIGIN) {
    return Response.json(
      { detail: "Estamos configurando el acceso al tablero. Volvé a intentarlo más tarde." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const target = new URL(env.API_ORIGIN);
  if (target.protocol !== "https:") return new Response(null, { status: 503 });
  // Una apertura real del portal inicia ambos servicios en paralelo.
  // No enviar cookies, cabeceras ni parámetros del usuario al catálogo.
  if (request.method === "GET" && source.pathname === "/api/auth/session") {
    const health = env.QUOTES_HEALTH_URL || "https://procurement-quotes.onrender.com/health";
    waitUntil(fetch(health, { redirect: "error" })
      .then(response => response.body?.cancel())
      .catch(() => {}));
  }
  target.pathname = source.pathname;
  target.search = source.search;
  return fetch(new Request(target.toString(), request), { redirect: "manual" });
}
