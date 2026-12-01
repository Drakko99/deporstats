# DeporStats 0.5.0

Código completo y editable de la web: React + TypeScript + Vite, backend TypeScript, modelo de cuotas, pruebas y configuración de alojamiento. Incluye el diseño de cristal, campo de fondo, reflejos en los bordes, colores neón, recomendaciones y comparativas Modelo / Casa.

La demostración usa partidos, históricos y precios sintéticos. No necesita una clave. El modo Real consulta OddsPapi y utiliza seis modelos incluidos, entrenados con resultados reales. Desde Modelo puedes actualizar todos los históricos con un botón. No se realizan apuestas desde la aplicación.

**Empieza por [la guía de instalación y despliegue](docs/DESPLIEGUE.md)**. Explica Windows, GitHub, Vercel, Blob, Cloudflare, el subdominio y las alternativas gratuitas.

## Probar en Windows

Instala Node.js 22 (la última revisión de esa rama) y abre PowerShell en esta carpeta:

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev
```

Abre http://localhost:3000. Para parar, Ctrl+C. En desarrollo local sin secretos, las funciones de edición están disponibles; el servidor escucha solo en 127.0.0.1. `npm run dev` no es el comando de producción.

## Alojamiento

- **Vercel:** frontend estático + `api/index.ts` como función Node + Blob privado para modelos y cachés. `vercel.json` contiene la configuración. No requiere un servidor contratado aparte.
- **Servidor Node con disco persistente:** `npm run build` y `npm start`. Usa `data/`, o la ruta `DATA_DIR`. El proveedor debe conservar esa carpeta entre reinicios.
- Las rutas de interfaz usan `#/...`, de modo que no requieren reescrituras SPA. Las de API sí usan la regla incluida en `vercel.json`.

## Consulta pública y edición protegida

`ACCESS_MODE=public` es el valor predeterminado: cualquiera puede consultar la web. Solo se pide la contraseña de administración para importar históricos, entrenar y modificar equivalencias de equipos. En producción, omitir las credenciales deshabilita la edición; no la deja abierta.

`APP_PASSWORD` necesita al menos 16 caracteres y `SESSION_SECRET` al menos 32; usa dos valores aleatorios distintos. Se guardan únicamente en el servidor. La cookie de sesión es HttpOnly, SameSite=Strict, Secure con HTTPS y dura 12 horas. Cambiar cualquiera de esos secretos revoca las sesiones existentes. Es un acceso compartido de administración, no un sistema de cuentas por usuario.

`ACCESS_MODE=private` permite proteger también la consulta si alguna vez lo necesitas. La web incluye `noindex, nofollow` en el HTML y las cabeceras de producción. Esto afecta a buscadores que lo respeten, no impide visitar ni compartir la URL.

`ODDSPAPI_API_KEY` es solo del servidor. Nunca uses un prefijo `VITE_` para esa clave ni para los otros secretos. `.env` está excluido de Git. La aplicación utiliza **OddsPapi**, no el proveedor diferente llamado The Odds API.

## Datos y cálculo

1. Para actualizar desde una versión anterior, detén el servidor, descomprime esta versión en una carpeta nueva y copia tu `.env`. Si quieres conservar modelos personalizados o equivalencias, copia también `data/`. Al crear una instalación nueva puedes partir de `.env.example`.
2. Configura `ODDSPAPI_API_KEY` en `.env`, ejecuta `npm ci` y `npm run dev`. Selecciona **Real → Partidos**. La columna **Modelo** usa los modelos incluidos para calcular los encuentros, incluso cuando falta el precio de Winamax. En **Ajustes → Torneos** puedes activar las seis competiciones si el navegador conserva filtros anteriores.
3. En **Modelo → Históricos automáticos**, pulsa **Descargar y entrenar todas**. Mantén la pestaña abierta hasta ver el resumen de las seis competiciones. Cada petición descarga la temporada en curso y las tres anteriores, entrena, evalúa y guarda los resultados. El calendario vuelve a calcular sus cuotas al terminar. En local se guardan en `data/`, y en Vercel se usa Blob privado con acceso de edición.
4. Las cinco ligas nacionales usan los CSV públicos de [Football-Data](https://www.football-data.co.uk/data.php). Champions usa [resultados de UEFA](https://match.uefa.com/v5/matches?competitionId=1&seasonYear=2027&limit=500&offset=0), incluidos los clasificatorios, con el marcador de los 90 minutos. Ninguna de estas descargas utiliza créditos de OddsPapi. La importación manual queda disponible para tus propios CSV/JSON.
5. La lista consulta siete días de calendario y obtiene los precios compatibles de Winamax por grupos de hasta cinco torneos, sin abrir cada partido. El catálogo se conserva 24 horas, el calendario y los lotes cinco minutos y la consulta individual dos minutos. La disponibilidad de cada mercado cambia durante el día.
6. En el detalle, las selecciones se organizan por familia y se pueden buscar en conjunto. El modelo cubre mercados derivados de los goles a tiempo completo. Un guion en **Casa** indica que falta un precio activo compatible. Si un equipo carece de historial reconocible, el detalle puede mostrar sus cuotas de la casa y explicar por qué falta el cálculo propio.

**Recomendadas**: probabilidad estimada de ganar ≥75 % y VE ≥+1 %. **Destacadas**: mayor VE entre las selecciones restantes. Ambas necesitan los controles anteriores y precios recientes. No significan que el resultado sea seguro. Los umbrales son criterios configurables del producto.

Más detalle en [MODELO.md](docs/MODELO.md), con fórmulas, fuentes y limitaciones, y en [INTERFAZ.md](docs/INTERFAZ.md), con los archivos que puedes editar para personalizarla.

## Estructura editable

| Ruta | Función |
| --- | --- |
| `src/pages/` | Panel, Partidos, detalle, Modelo y Ajustes; cada página con su carpeta |
| `src/components/` | Comparativas, destacados, filas, campo y acceso de edición |
| `src/styles.css` | Colores, cristal, luces y transiciones |
| `src/components/MarketBlocks.tsx`, `shared/market-catalog.ts` | Bloques, buscador global y límites de líneas |
| `server/expanded-markets.ts`, `shared/market-math.ts` | Mercados y devoluciones/medias liquidaciones asiáticas |
| `shared/comparisons.ts` | Recomendaciones, diferencias y fecha de hoy |
| `server/model.ts`, `markets.ts`, `evaluation.ts` | Modelo, mercados coherentes y evaluación cronológica |
| `server/history-sync.ts`, `server/reference/models.json` | Descarga de históricos y seis modelos iniciales |
| `server/providers/oddspapi.ts` | Conexión a OddsPapi v4 desde el servidor |
| `server/auth.ts` | Sesiones y permisos de consulta/edición |
| `server/blob-store.ts` | Persistencia privada en Vercel |
| `server/file-store.ts` | Persistencia en disco local/servidor Node |
| `api/index.ts`, `vercel.json` | Entrada y despliegue en Vercel |
| `tests/` | Comprobaciones matemáticas, datos, recomendaciones, acceso y almacenamiento |

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | Desarrollo local con recarga de cambios |
| `npm run check` | Comprobación de tipos TypeScript |
| `npm test` | Pruebas automatizadas |
| `npm run build` | Compila frontend y servidor Node |
| `npm start` | Ejecuta el servidor Node compilado |
| `npm run build:vercel` | Compila el frontend; Vercel compila la función de API |
| `npm run train -- historial.csv spain:laliga` | Entrena localmente y guarda en `data/`; no sube el modelo a Vercel |

La copia descargable es independiente de la publicación de demostración de ChatGPT. No contiene sus credenciales, identificadores de alojamiento ni datos privados. Para añadir anuncios o afiliación, revisar uso comercial y límites del proveedor de alojamiento y de datos.
