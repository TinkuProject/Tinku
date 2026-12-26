# Tinku Web

Las [fichas públicas con enlace y QR](../docs/public-links.md) están en
`/p/[type]/[id]` y no exigen sesión. Incluyen previsualización social, imágenes,
descarga de QR y acceso a la App. `/.well-known/assetlinks.json` se genera desde
el contrato de enlaces para asociar el APK firmado con el dominio Web.
`Spinner` reutiliza `Loader`; la [guía de estados de espera](../docs/loading-states.md)
detalla los usos actuales y los indicadores aislados que conserva el panel.

El [módulo de registradores](../docs/registrar-permissions.md) incorpora `/registros`
para captación y revisión y `/equipo` para cuentas/capacidades. Admin gestiona su
equipo; máster todos y mantiene `/usuarios` para cuentas generales y roles elevados.
El registrador inicia en su bandeja y utiliza el formulario común de negocios.

La [guía de operación actual](../docs/current-flow-maintenance.md) describe moderación de reseñas, revisión de pagos con banco/referencia y sesión segura. El refresh token se conserva en cookie HttpOnly mediante una función del mismo origen; el access token vive en memoria. Los tokens antiguos en localStorage se retiran y requieren iniciar sesión nuevamente una vez. La configuración de API existente se mantiene y las cargas siguen directas a API.

El [catálogo funcional en PDF](../docs/Tinku-functional-catalog.pdf) detalla los módulos, las páginas del panel por rol y las diferencias con App/API en la fecha de su edición. Esta guía desarrolla la implementación y ejecución de Web.

Landing pública y panel administrativo de Tinku, construidos con Next.js Pages Router, React y Tailwind CSS. Web consume la API del monorepo; los permisos, cobros y escrituras de base se validan en el servidor.

## Recorridos interactivos

Los recorridos están disponibles únicamente en el panel tras iniciar sesión. La landing, el login y las demás páginas públicas no muestran invitaciones, botones flotantes ni el centro de recorridos, incluso si ya hay una sesión abierta. En el panel, el menú, la entrada **Recorridos de Tinku** y **Ver guía** de cada sección abren el centro. Hay una introducción opcional y 10 guías con variantes por rol; se pueden pausar, continuar tras recargar y repetir. El progreso usa localStorage separado por cuenta/rol y versión.

`GuidesProvider` y `useGuidedTour` integran Driver.js con Pages Router. Los textos provienen de `../contracts/guides/catalog.json`, y los controles se identifican con `data-guide`. Las búsquedas permiten interacción; las guías no envían operaciones comerciales ni administrativas. Ver [arquitectura y mantenimiento](../docs/guided-tours.md).

## Desarrollo

Requisitos: Node.js 22 y npm. Desde `Web/`:

```bash
npm ci
npm run dev
```

El servidor de desarrollo usa `http://localhost:3000` por defecto. Crear `.env.local`, excluido de Git, con la API local que corresponda:

```env
NEXT_PUBLIC_API_URL=http://localhost:3003
```

Las variables `NEXT_PUBLIC_*` se incorporan al cliente. Los secretos de API, Stripe y Firebase Admin pertenecen al servidor. La configuración productiva de dominios se mantiene en `../config/domains.json` y el workflow obtiene el origen de API mediante `../deploy/public-config.cjs`.

## Estructura

| Directorio | Responsabilidad |
|---|---|
| `src/pages/` | Rutas de la landing y del panel. |
| `src/components/` | Formularios, tarjetas, revisiones y controles visuales. |
| `src/hooks/` | Estado y orquestación de los flujos de interfaz. |
| `src/services/` | Operaciones HTTP, sesión y preparación de adjuntos. |
| `src/context/` | Estado compartido de usuario y sesión. |
| `src/generated/` | Definiciones generadas desde contratos del monorepo. |

## Formularios y archivos

`components/Business/FormBussines.jsx` define los campos visuales del negocio y `BusinessManager.jsx` coordina la pantalla. Su creación con archivos utiliza `hooks/useEntityCreation.js`:

1. Conserva una clave UUID por borrador y evita dos envíos simultáneos desde la misma instancia.
2. Prepara los adjuntos con `services/uploadPreparation.js`, usando las capacidades del navegador para comprimir imágenes.
3. Envía JSON o multipart con `data`, `files` y, cuando corresponde, `creation_details`.
4. API valida y coordina creación, archivos, datos relacionados y cargos. Un error se presenta al usuario; las reglas de unicidad y los permisos se resuelven en el servidor.

Consultar el protocolo y los límites en [creación con archivos de API](../Api/README.md#creación-con-archivos). Los valores de preparación y las restricciones de adjuntos provienen de `../contracts/media/policy.json`, mediante `src/generated/media-policy.js`. Las claves de borrador de este hook no se conservan después de recargar la página.

## Sesión y revisión de pagos

`services/apiClient.js` expone `apiFetch`, implementado por `sessionManager.js`. Este cliente incorpora el token, coordina su renovación, restringe el destino a la API configurada y conserva la sesión ante un fallo temporal de renovación. Los servicios financieros, CRUD y `useEntityCreation` utilizan esa vía para autenticar sus operaciones.

`usePaymentRequests` carga solicitudes y comprobantes; los componentes de `components/Review/` permiten revisarlas según los permisos. Las condiciones capturadas del pago y su estado financiero se presentan por separado del estado de revisión. Los enlaces privados a comprobantes vencen y se deben obtener de nuevo consultando media.

## Contratos y mantenimiento

`src/generated/finance-contract.js` proviene de `../contracts/finance/openapi.json`. Incluye enums financieros, lectura de condiciones comerciales y etiquetas de estado. Desde la raíz:

```bash
npm run contracts:generate
npm run contracts:check
```

`src/generated/business-contract.js` genera la normalización/validación de creación y edición, las opciones de tipo de negocio y los metadatos de campos desde `../contracts/business/openapi.json`. Los formularios actuales consumen esas restricciones y etiquetas, conservando HTML, clases CSS y distribución. La salida no incorpora Zod al bundle del formulario.

La disposición de los campos y los servicios REST completos siguen definidos en Web. Al agregar un campo, consultar la [guía de contratos](../contracts/README.md) y la [guía de arquitectura y mantenimiento](../Api/docs/01-architecture.md#formularios-y-mantenimiento-en-el-monorepo); documentar el comportamiento vigente en la misma entrega que el código. La [guía financiera](../Api/docs/10-finance-foundation.md) describe el alcance del contrato y las operaciones comunes.

## Comprobaciones y despliegue

Dashboard muestra alcance y acciones de los últimos 30 días: el socio consulta sus negocios y administración el agregado global. Perfil permite configurar los recordatorios de eventos, retiros y suscripciones. Ver [métricas, recordatorios y alcance por plataforma](../docs/discovery-and-engagement.md).

Gestión de Negocios ofrece **Estadísticas** por negocio autorizado: períodos de
7/30/90 días, comparación anterior, gráfico seleccionable y tabla diaria accesible.
Las etiquetas y períodos provienen de `contracts/analytics/policy.json`; cálculos
y permisos se resuelven en API. Ver [definiciones y cobertura](../docs/business-analytics.md).

El panel de lugares turísticos permite combinar estado, texto y etiqueta. Las etiquetas de tarjetas y detalles abren la lista filtrada; `#etiqueta` busca coincidencia completa, sin distinguir mayúsculas ni tildes. Ver [descubrimiento de turismo](../docs/tourism-discovery.md).

```bash
npm test
npm run lint
npm run build
```

`npm test` comprueba preparación de adjuntos, límites por contexto, compresión con un adaptador simulado y errores de archivos. Los casos comunes de negocios también se ejecutan contra el código generado de Web en la suite de API; ver [pruebas de contratos](../contracts/README.md#pruebas-de-regresión). ESLint y build comprueban código y compilación. Los flujos con API requieren además una base migrada y validación funcional. El despliegue utiliza Vercel con `Web/` como raíz y la promoción definida en el workflow. Ver [despliegue del monorepo](../docs/migration/monorepo-deploy.md).
