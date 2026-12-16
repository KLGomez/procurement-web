# Portal de compras

Interfaz React de demostración. Requiere Node 22.12 o superior. Ejecutar `npm ci`, luego `npm run dev` y abrir http://127.0.0.1:5173. Vite reenvía /api a http://127.0.0.1:8000. Iniciar también [API](https://github.com/KLGomez/procurement-api) y [cotizaciones](https://github.com/KLGomez/procurement-quotes).

Con las cuentas locales, pedir 20 notebooks por hasta USD 17.000 en 10 días. Cambiar a aprobador, justificar la decisión y volver como comprador para emitir la orden simulada. El gasto esperado es USD 16.000.

## Alojamiento opcional

En Cloudflare Pages usar npm run build y directorio dist. Configurar API_ORIGIN con el origen HTTPS de la API. La función en functions/api mantiene un solo origen para la sesión y devuelve las redirecciones OAuth al navegador. Publicar únicamente dist en otro servidor requiere configurar un proxy equivalente. Nunca colocar secretos en variables VITE_.
