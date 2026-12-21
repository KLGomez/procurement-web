// Keep session cookies and OAuth callbacks on the public portal origin.
function parseHttpsUrl(value) {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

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
  // Una apertura real del portal puede despertar el catálogo en paralelo si está configurado.
  // No enviar cookies, cabeceras ni parámetros del usuario al catálogo.
  if (request.method === "GET" && source.pathname === "/api/auth/session") {
    const health = parseHttpsUrl(env.QUOTES_HEALTH_URL);
    if (health && typeof waitUntil === "function") {
      waitUntil(fetch(health, { redirect: "error" })
        .then(response => response.body?.cancel())
        .catch(() => {}));
    }
  }
  target.pathname = source.pathname;
  target.search = source.search;
  try {
    return await fetch(new Request(target.toString(), request), { redirect: "manual" });
  } catch {
    return Response.json(
      { detail: "El servicio de compras no respondió a tiempo. Volvé a intentar en un momento." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
