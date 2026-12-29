const transient = new Set([502, 503, 504]);

export async function api(path, {body, signal, key} = {}) {
  const read = body === undefined;
  const timeout = AbortSignal.timeout(read ? 90000 : 105000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const options = {
    method: read ? 'GET' : 'POST',
    credentials: 'same-origin',
    signal: combined,
    ...(!read && {
      headers: {'Content-Type':'application/json', ...(key && {'Idempotency-Key':key})},
      body: JSON.stringify(body),
    }),
  };
  const uncertain = key
    ? 'No se pudo confirmar la solicitud. Reintentá con los mismos datos en esta pestaña para recuperar el expediente.'
    : 'No se pudo confirmar la operación. Actualizá el tablero antes de repetirla.';
  const unavailable = 'El servicio tarda en responder. Volvé a intentar en un momento.';
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(path, options);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (!read || attempt || timeout.aborted) throw new Error(read ? unavailable : uncertain);
    }
    if (read && !attempt && (!response || transient.has(response.status))) {
      await response?.body?.cancel().catch(() => {});
      await new Promise(resolve => setTimeout(resolve, 800));
      continue;
    }
    const result = await response.json().catch(() => {
      if (signal?.aborted) throw signal.reason;
      throw new Error(read ? unavailable : uncertain);
    });
    if (!response.ok) {
      if (!read && response.status >= 500) throw new Error(uncertain);
      throw new Error(typeof result?.detail === 'string' ? result.detail : 'Revisá los datos e intentá de nuevo.');
    }
    return result;
  }
}

// Solo se persisten la huella y la clave de intentos sin confirmar en esta pestaña.
export async function createRequest(owner, body, storage) {
  const bytes = new TextEncoder().encode(JSON.stringify([owner, body]));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const slot = 'procurement:pending:' + Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
  let key;
  try {
    storage ??= window.sessionStorage;
    key = storage.getItem(slot) || crypto.randomUUID();
    storage.setItem(slot, key);
  } catch {
    throw new Error('Habilitá el almacenamiento de sesión para evitar solicitudes duplicadas. No se envió la solicitud.');
  }
  const record = await api('/api/requests', {body, key});
  if (storage.getItem(slot) === key) storage.removeItem(slot);
  return record;
}
