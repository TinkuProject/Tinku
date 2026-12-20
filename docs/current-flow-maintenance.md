# Flujos actuales: operación y mantenimiento

## Visibilidad y eventos

Cercanía exige negocios activos y validados; no devuelve eventos activos cuya fecha final ya pasó. Los impulsos públicos se muestran solo mientras su entidad siga siendo pública y su período esté vigente. Las estrellas ordenan el descubrimiento según la [regla de reputación](business-visibility.md); un impulso no modifica esa calificación.

`GET /explore/feed?type=event&category_id=...&include_past=true` incluye eventos activos vigentes y finalizados. La opción es explícita: el listado habitual conserva solo los vigentes. Los detalles y las imágenes de eventos finalizados permanecen consultables; reservar sigue sujeto a estado, fecha y disponibilidad en API. En App, «Mostrar eventos pasados» vuelve a consultar las páginas de la categoría y actualiza listado y mapa.

`GET /marketplace/businesses/:id/view-stats?days=30` utiliza los últimos 30 días calendario UTC, incluye hoy y completa con cero los días sin visitas. `days` admite enteros de 1 a 365. El total histórico conserva su significado y no se convierte en un total del período.

## Reseñas y moderación

- Cualquier usuario autenticado puede denunciar una reseña ajena desde la ficha. La denuncia exige un motivo de 10 a 500 caracteres y se registra una vez por usuario/reseña.
- Denunciar no oculta automáticamente ni altera las estrellas. Esto evita que una denuncia por sí sola manipule la visibilidad de un negocio.
- Admin y máster tienen la cola en App → Gestionar reseñas → Moderar y en Web → Revisiones → Reseñas.
- La cola reúne denuncias pendientes, estados históricos `reported` y reseñas ocultas; tiene paginación de 50 elementos por defecto, hasta 100 por solicitud.
- Publicar/restaurar u ocultar exige motivo. La decisión resuelve las denuncias abiertas y deja auditoría con actor, estado anterior y nuevo estado.
- El titular puede responder y denunciar; no obtiene permisos de moderador sobre opiniones de sus clientes.

Operaciones: `POST /reviews/:id/report` con `{reason}`; `GET /reviews/moderation?limit=50&offset=0`; `PATCH /reviews/:id/moderation` con `{status:"visible"|"hidden",reason}`. Las dos últimas requieren administración.

## Compras recuperables en App

Antes de enviar una compra de Tinkus, suscripción o cambio a socio, App guarda la identidad UUID y las condiciones capturadas en almacenamiento seguro por cuenta. En pagos manuales conserva además una copia del comprobante en el directorio privado de soporte; la copia se elimina al confirmar el resultado del intento.

Las pantallas de compra ofrecen «Retomar pago pendiente». Primero consultan `GET /payments/attempt/:key`, que solo recupera pagos de la cuenta autenticada. Si el servidor ya confirmó la creación, recuperan ese pago. Si no existe, reenvían con la identidad y condiciones originales. Las fallas de red conservan el intento; los estados cerrados permiten empezar otro. Las solicitudes nuevas incluyen la cuenta que inició el checkout y API rechaza un cambio de cuenta durante el envío.

Se mantiene un intento incierto por cuenta para impedir que otra pantalla inicie una compra distinta antes de resolverlo. Una compra nueva de otro tipo/oferta requiere recuperar el intento anterior. La recuperación de Stripe utiliza su entorno configurado; la aprobación y los beneficios continúan dependiendo del webhook, no del cierre de la hoja de pago.

## Comprobantes y conciliación manual

La API calcula SHA-256 del archivo procesado tanto en creación atómica como en cargas de comprobantes a pagos existentes. Un mismo archivo no puede respaldar dos pagos pendientes o aprobados. Un pago con comprobante registrado no admite reemplazarlo por otro durante una carga; se debe cancelar el pago y presentar una solicitud nueva.

Al aprobar un pago manual nuevo, Web solicita banco y referencia de la transferencia verificada. API normaliza ambos valores y la base impide reutilizar esa combinación en otro pago aprobado. La aprobación, la referencia y los beneficios se confirman en una transacción; los fallos no acreditan saldo ni dejan una aprobación parcial. El comprobante y la referencia del pago aprobado no se pueden cambiar en `payments`.

Los pagos históricos sin huella conservan compatibilidad y no reciben datos inventados. El control de archivo no identifica recortes o imágenes diferentes de una misma transferencia: el administrador debe comprobar banco, referencia, monto, moneda y destinatario contra el registro bancario. Esto es conciliación manual; no hay confirmación automática del banco ni emisión fiscal.

`PATCH /payment-requests/:id/approve` admite `bank_code`, `bank_reference` y `comment`. Banco y referencia son obligatorios cuando el pago manual tiene huella de comprobante. Los pagos gateway siguen exclusivamente el flujo del proveedor.

## Renovaciones de suscripciones existentes

Una compra aprobada conserva el tiempo pagado: el período nuevo comienza al terminar el último período activo o programado. Si no hay ninguno, comienza al aprobarse. El mismo criterio programa una compra de otro plan para después de la vigencia existente; no hay prorrateo ni sustitución inmediata del plan actual.

La base serializa las renovaciones por titular e impide insertar o editar períodos activos superpuestos. Los beneficios en Tinkus se entregan al aprobar la compra, como en el flujo anterior. La suscripción actual se selecciona por estado y fechas, por lo que un período futuro no reemplaza al vigente antes de tiempo. Las suscripciones sin fecha final requieren revisión administrativa para renovar. Cancelar sigue siendo una operación administrativa inmediata; no implica una devolución automática.

Estos cambios no incorporan aún cuotas por plan, colaboradores invitados ni cobro recurrente automático.

## Sesión Web

El login, la renovación y el logout pasan por `/api/backend/auth/...`, en el mismo origen que Web. La renovación se guarda en cookie `HttpOnly`, `SameSite=Lax` y `Secure` en producción; el endpoint exige origen coincidente y `X-Tinku-Web: 1`. No entrega el refresh token a JavaScript.

El access token se conserva solo en memoria. `localStorage` mantiene marcadores sin credenciales y los datos de presentación del usuario; las solicitudes autorizadas usan el token en memoria. Al recargar, la cookie permite obtener acceso nuevo. Login, renovación y logout coordinan el bloqueo entre pestañas; cambiar de cuenta invalida el acceso guardado en memoria en las otras pestañas. Las sesiones anteriores con tokens persistidos deben iniciar sesión nuevamente una vez.

Los archivos y las operaciones de negocio siguen yendo directamente a API: no pasan por las funciones de Vercel ni adquieren sus límites de tamaño. CSP restringe los scripts a recursos del propio origen y prohíbe handlers inline; el desarrollo permite `unsafe-eval` para las herramientas de Next.js. La renovación con JWT válido tiene un bucket de rate limit por cuenta; tokens inválidos conservan el límite anónimo por IP. El login conserva su límite por IP, que en Web corresponde a la salida del servidor que lo intermedia; revisar su capacidad operativa al ampliar el uso del panel.

## Migraciones y verificación

Ejecutar `npm run db:migrate` desde `Api/`. Actions aplica las migraciones antes de activar API. Esta entrega utiliza `0037` (reputación), `0038` (visibilidad, períodos y huella), `0039` (moderación) y `0040` (referencias bancarias). No editar migraciones aplicadas.

Las vistas de reputación se crean mediante migración después del esquema base, para que instalaciones nuevas puedan ejecutar también las migraciones anteriores que recorren tablas. El bootstrap de triggers excluye vistas. `test:database` descubre automáticamente las migraciones posteriores a `0030` y las aplica en una base local descartable, junto con las pruebas de integración. La base de desarrollo no se usa para insertar fixtures de esas pruebas.

Quedan fuera de esta entrega los nuevos planes comerciales por titular, colaboradores, enlaces de apertura de fichas desde otras aplicaciones, facturación fiscal y conexión bancaria automática. Requieren su implementación específica y, para banco/facturación, las especificaciones del proveedor.
