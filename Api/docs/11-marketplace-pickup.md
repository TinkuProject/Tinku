# Retiro de pedidos y constancia del producto

## Flujo actual

Las solicitudes de stock de un negocio al almacén (`pending → approved → sent → received`) son distintas de las compras del marketplace. Aceptar la solicitud habilita la vinculación comercial; recibir los productos incorpora inventario. Una compra con retiro en almacén exige inventario disponible y lo reserva al cobrar al comprador.

Al crear un pedido se notifica al comprador y vendedor. Si el retiro es en almacén, también se notifica a su propietario y el enlace abre `/warehouses`. En App, **Almacenes → Entregas a compradores** permite gestionar esos pedidos con independencia de las solicitudes de stock.

Ventas abre la bandeja de Pedidos con filtros aplicados antes de paginar y detalle
independiente. La App consulta `POST /marketplace/orders/preview-pickup` sin entregar
el pedido y pide una confirmación explícita. Consulta y validación aceptan
`expected_order_id`: si no corresponde al código, devuelven `409` sin completar
ninguna entrega. La confirmación vuelve a verificar responsable, coincidencia,
estado y vencimiento bajo el bloqueo transaccional existente. La clave nunca se
devuelve al operador. Ver [navegación y contrato](../../docs/mobile-sales.md).

En tienda, el vendedor pasa el pedido pagado a preparación y luego a **Listo para retirar**. En almacén, el propietario puede marcarlo listo desde pagado, preparación o transporte. El vendedor de una compra con almacén no puede sustituir al encargado en ese paso. Administración conserva su ruta de estados operativos.

Al marcar listo se fija el vencimiento, se conserva el código existente (o se genera si falta) y se notifica al comprador. **Mis compras** muestra el código y QR tanto para tienda como para almacén mientras el pedido esté listo y vigente. El encargado dispone de **Validar retiro con QR o código**. Validar exige el código del comprador y los permisos de entrega; liquida vendedor, cargo logístico y reservas de inventario una sola vez. Marcar listo no liquida la venta.

## Foto opcional

Quien entrega puede adjuntar una foto al marcar listo o agregarla mientras el pedido esté listo, vigente y todavía sin foto. Es opcional en ambos tipos de retiro. Se permite una imagen; puede cambiarse la selección antes de confirmar. Después de guardarla, no puede sustituirse ni quitarse a través del flujo de aplicación. No se admiten fotos nuevas tras entregar, cancelar o vencer el retiro.

App prepara la imagen con `UploadPreparation`, usando el contexto `marketplace_order_evidence` de `contracts/media/policy.json`. API vuelve a detectar los bytes, rechaza documentos y videos y aplica el límite de imágenes de 5 MiB y 8000 px de entrada. Orienta y guarda WebP de hasta 1600 px, sin conservar EXIF. El original permitido por los clientes sigue siendo de hasta 20 MiB antes de comprimir.

La foto se guarda como objeto privado en `marketplace-order/<orderId>/`. El pedido conserva URL interna, SHA-256 del WebP almacenado, usuario que la registró y fecha del servidor. La migración `0036_marketplace_order_condition.sql` agrega estos campos y protege su integridad e inmutabilidad con un trigger. Los pedidos históricos conservan campos nulos; no se reconstruye evidencia pasada.

Comprador, vendedor, propietario del almacén y administración la reciben mediante sus consultas autorizadas de pedidos. Las respuestas sustituyen la URL interna por un enlace firmado de 15 minutos. Al actualizar la lista se obtiene otro enlace. El código secreto de retiro se mantiene exclusivo del comprador. Los adjuntos genéricos de `/storage` no administran esta constancia.

La imagen documenta lo registrado por quien entrega; no implica una aceptación firmada del comprador ni determina por sí sola la responsabilidad por un daño.

## API y reintentos

Las rutas existentes aceptan JSON sin imagen o `multipart/form-data` con un campo `data` que contiene JSON y un único archivo `files`:

| Ruta PATCH | Campo `data` | Responsable |
|---|---|---|
| `/marketplace/orders/warehouse/:id/ready` | `{}` | Propietario del almacén del pedido. |
| `/marketplace/orders/sales/:id/status` | `{"status":"ready_for_pickup"}` | Propietario del negocio; retiro en tienda. |
| `/marketplace/admin/orders/:id/status` | `{"status":"ready_for_pickup"}` | Admin/master. |

La imagen no se acepta en transiciones a preparación o transporte. No se reciben URLs, fechas ni autores de evidencia del cliente. Los permisos y el estado se validan antes de procesar o subir el archivo.

Un bloqueo sobre el pedido serializa la operación. Foto, metadatos, estado y notificación se confirman en una transacción PostgreSQL. Si falla el procesamiento, almacenamiento o escritura, el pedido mantiene su estado anterior; si hubo subida, se intenta eliminar el objeto. La limpieza fallida se registra para intervención operativa. Storage y PostgreSQL no comparten una transacción distribuida.

Repetir la confirmación de un pedido listo no extiende su plazo ni duplica la notificación. La misma imagen normalizada es idempotente; una distinta se rechaza cuando ya existe constancia. Si una respuesta se pierde después de confirmar, actualizar la lista permite comprobar el estado persistido.

## Despliegue y verificación

La entrega de API incluye la migración 0036 y el despliegue normal de Actions la aplica antes de iniciar la nueva API. Las aplicaciones anteriores pueden seguir marcando pedidos listos sin foto. Los controles nuevos requieren publicar la App actualizada. No ejecutar `db:init` sobre una base con datos.

`npm --prefix Api run test:database` crea una base PostGIS local descartable y prueba las rutas, permisos, avisos, evidencia privada, formatos inválidos, fallos de storage/base, concurrencia, reintentos, vencimiento, inmutabilidad y liquidación de ambos retiros. Firebase se simula; Sharp procesa imágenes reales. Las pruebas Flutter comprueban solicitudes JSON/multipart, renovación de sesión, modelos, confirmación, errores, QR y controles de entrega; la compresión nativa se simula. La cámara y los permisos del dispositivo, el storage real y el proxy del VPS requieren una comprobación en esos entornos.
