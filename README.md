# Portal de compras

Interfaz React 19 y Vite 7 (v0.6.0-alpha.1) para operar el flujo de solicitudes, comparación de cotizaciones, revisión humana, emisión de órdenes simuladas y auditoría del **Orquestador de compras**. Todos los datos, proveedores y órdenes son sintéticos: no hay ERP ni pagos reales.

## Requisitos y ejecución local

Requiere **Node 22.12 o superior**.

```powershell
npm ci
npm run dev
```

Abrí `http://127.0.0.1:5173`. `vite.config.js` fija el puerto estricto `5173` y reenvía `/api` a `http://127.0.0.1:8000`. Para recorrer el flujo completo iniciá también [procurement-api](https://github.com/KLGomez/procurement-api) (puerto `8000`) y [procurement-quotes](https://github.com/KLGomez/procurement-quotes) (puerto `8001`).

### Flujo funcional v0.6.0-alpha.1

1. Iniciar sesión en modo demo (`buyer` o `approver`) o con Google OIDC según lo informado por `GET /api/auth/session`.
2. Como **comprador**, enviar una solicitud (por ejemplo, `necesito 20 notebooks`, máximo `USD 17000`, plazo `10` días).
3. Revisar las ofertas devueltas por `POST /api/requests`, con el detalle de exclusiones (`supplier_not_approved`, `delivery_deadline`, `budget_exceeded`) y la recomendación.
4. Como **aprobador**, registrar una decisión (`APPROVED` o `REJECTED`) con motivo obligatorio.
5. Volver como **comprador** para emitir la orden simulada (idempotente) y consultar el gasto agregado por DuckDB (ejemplo esperado: `USD 16.000` con `Andes Hardware`).

> Nota sobre UI: el código de `src/main.jsx` incluye avisos de espera lenta tras 3 segundos (útil ante *cold start* en la nube) y cancela peticiones obsoletas con `AbortController`.

## Monedas dinámicas y cuentas homónimas en auditoría

- **Monedas dinámicas (`src/main.jsx`):** el formateador `money(cents, currency = 'USD')` usa `Intl.NumberFormat('es-AR', { style: 'currency', currency, currencyDisplay: 'code' })`. Las cotizaciones, órdenes emitidas y filas de gasto DuckDB usan la moneda enviada por la API (`q.currency`, `current.order.currency`, `x.currency`), evitando asumir siempre `USD` salvo como valor por defecto (por ejemplo en el presupuesto de la solicitud).
- **Distinción de cuentas homónimas (`src/audit.mjs`):** `accountLabel(role, id, name)` y `auditLabel(event, requestedBy)` muestran el rol legible y, cuando el ID coincide con `/^google:[0-9]{5,}$/`, agregan los últimos 4 dígitos (`· cuenta …XXXX`). Esto permite distinguir a dos usuarios Google con el mismo nombre tanto en eventos nuevos (que guardan `actor_role` y `actor_id`) como en eventos históricos (inferidos con `historicalRoles` y `requested_by`).

## Proxy same-origin en Cloudflare Pages y cabeceras HTTP

- **`functions/api/[[path]].js`:** mantiene cookies de sesión y callbacks OAuth bajo el mismo origen público del portal.
  - `API_ORIGIN` *(obligatoria en producción)*: origen `https://` de `procurement-api`. Si falta o no es HTTPS, responde `503`.
  - `QUOTES_HEALTH_URL` *(opcional, sin fallback hardcodeado)*: URL `https://` al `/health` de `procurement-quotes`. Solo al recibir `GET /api/auth/session` y si `waitUntil` está disponible, dispara un `fetch` en segundo plano con `{ redirect: "error" }` para despertar el catálogo **sin enviar cookies, cabeceras ni parámetros del usuario**. Si la variable no está definida, no realiza ninguna llamada externa.
  - Reenvío seguro: invoca `API_ORIGIN` con `{ redirect: "manual" }` para devolver redirecciones OAuth al navegador. Si la API falla o no responde, devuelve **`503` JSON** con `{ "detail": "..." }` y `Cache-Control: no-store`.
- **`public/_headers`:** agrega cabeceras de seguridad a todas las rutas estáticas:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

En Cloudflare Pages configurá el comando `npm run build` y el directorio de salida `dist`. Si publicás `dist` en otro servidor, configurá un proxy equivalente para `/api/*`. Nunca coloques secretos en variables `VITE_*`.

## Pruebas y build

`package.json` define `dev` y `build` (no tiene script `test`); las pruebas de Node Test Runner se ejecutan directamente:

```powershell
node --test tests/portal.test.mjs
npm run build
```

Cobertura en `tests/portal.test.mjs`:
- Distinción de cuentas homónimas en eventos nuevos e históricos.
- Despertar no bloqueante del catálogo en `GET /api/auth/session` sin transmitir credenciales.
- Ausencia de llamadas a un catálogo hardcodeado cuando falta `QUOTES_HEALTH_URL`.
- Respuesta `503` JSON con `Cache-Control: no-store` cuando `API_ORIGIN` falla.

## Licencia

Este proyecto se distribuye bajo la licencia [MIT](LICENSE).

## Operación de la alpha 1

Publicar primero la API y luego el portal. Mantener el catálogo v1 y los planes gratuitos. No hay tareas periódicas de activación.

El portal reutiliza una clave UUID por comprador y datos de formulario mientras no recibe confirmación. Tras un corte, repetir con los mismos datos en la misma pestaña, incluso después de recargar. Si se cerró la pestaña o se borró su almacenamiento, revisar el tablero antes de reenviar. Una solicitud confirmada permite otra compra idéntica.

Solo las lecturas admiten un segundo intento ante fallas de red o HTTP 502/503/504. El límite total es 90 segundos para lecturas y 105 para escrituras. Una cancelación del navegador no deshace una operación ya recibida. Usar HTTPS o localhost.
