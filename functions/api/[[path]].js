// Keep session cookies and OAuth callbacks on the public portal origin.
export async function onRequest({ request, env }) {
  const source = new URL(request.url);
  const target = new URL(env.API_ORIGIN);
  if (target.protocol !== "https:") return new Response(null, { status: 503 });
  target.pathname = source.pathname;
  target.search = source.search;
  return fetch(new Request(target.toString(), request), { redirect: "manual" });
}
