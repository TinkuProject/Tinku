# Ventas y logística en la App

## Entradas y navegación

**Ventas** abre **Pedidos**. La pestaña **Productos** reúne el catálogo y sus
publicaciones, manteniendo separados el producto y su oferta en Marketplace.
El negocio elegido se conserva en el dispositivo por cuenta y se aplica tanto a
pedidos como a publicaciones. Si deja de pertenecer a la cuenta, vuelve a Todos.
La API filtra antes de paginar; no se ocultan coincidencias de otras páginas.

**Entregas del almacén** aparece si la cuenta es propietaria de algún almacén.
Su contador incluye pedidos pendientes de preparación o retiro vigente de sus
almacenes, independientemente del negocio seleccionado para las ventas propias.
Un socio sin almacenes no recibe este acceso solo por tener ese rol.

En Productos, **Catálogo** permite editar productos, publicar/actualizar su oferta
o enviar stock a un almacén con el negocio y producto preseleccionados.
**Publicaciones** permite revisar precio público, cantidad y estado, editar
precio/cantidad, pausar/reactivar o archivar. Los costos quedan en una acción
secundaria; archivar requiere confirmación y no elimina el producto.
El catálogo reutiliza `ListProductsPage` y `ProductController` con una presentación
compacta: conserva imágenes, categorías, orden, edición y eliminación, y añade
búsqueda y las acciones de publicar/enviar. La edición completa reutiliza
`ProductFormPage`; el acceso independiente a Productos sigue disponible.

## Bandeja de pedidos

| Sección | Tienda | Operador del almacén |
|---|---|---|
| Por atender | Pagados; preparación y retiro vigente en tienda. | Pagados, preparación, en camino y retiro vigente. |
| En curso | Estados abiertos sin una acción de preparación/entrega propia, por ejemplo espera del almacén. | Estados abiertos restantes, si existen. |
| Historial | Entregados, cancelados y retiros vencidos o sin plazo válido. | La misma regla. |

Las consultas conservan el alcance por dueño. Sin el nuevo parámetro `queue`,
la API mantiene el listado cronológico compatible con clientes anteriores.
Dentro de las bandejas se priorizan retiros próximos a vencer; la tarjeta destaca
los que vencen dentro de 24 horas. Un retiro vencido no se puede validar aunque
todavía esté pendiente la cancelación automática del servidor.

Cada tarjeta muestra miniatura (o marcador si no existe/carga), pedido, estado,
producto principal, unidades, modalidad y plazo cuando corresponde. Ofrece una
acción principal según el estado. Tocar la tarjeta abre el detalle completo.
La paginación conserva el desplazamiento del servidor y descarta respuestas de
filtros anteriores para que una respuesta lenta no sustituya el negocio actual.

## Detalle, constancia y entrega

El detalle consulta el pedido vigente en API y explica **qué sigue** y quién
debe actuar. Incluye comprador, productos, punto de retiro, seguimiento, importes,
liquidación y motivo de cancelación. El seguimiento representa los estados y
fechas disponibles; no inventa una fecha para cada transición.

La foto previa al retiro sigue siendo opcional en tienda y almacén. Puede
adjuntarse al marcar listo o, si todavía no existe, antes de validar un retiro
vigente. El detalle muestra una miniatura desplegable. La imagen guardada conserva
las reglas de privacidad e inmutabilidad existentes.

La acción principal queda al pie. Las acciones secundarias, como agregar una foto
o rechazar con motivo y devolución, quedan dentro del detalle. Las operaciones en
curso bloquean nuevos envíos. Los errores de carga permiten reintentar sin
confirmar una entrega.

El escáner general y el ingreso manual primero consultan el código, sin cambiar el
pedido. Muestran comprador, productos y lugar y solicitan **Confirmar entrega**.
Desde un pedido concreto se envía también su identificador esperado. Si el código
corresponde a otro, API responde `409` y no entrega ninguno. Al confirmar se
comprueban otra vez permisos, estado, coincidencia y plazo dentro de la transacción
que completa la entrega y liquida los importes. Cancelar la previsualización no
modifica el pedido. Las respuestas para operadores nunca incluyen la clave privada
del comprador.

## Publicar en una sola pantalla

`PublicationEditorPage` conserva un borrador en memoria mientras permanece abierta:

1. Seleccionar producto (se omite la selección si se entra desde un producto).
2. Definir cantidad y precio base entero en Tinkus, con errores junto al campo.
3. Revisar la cotización de API: precio público, incremento al comprador, costo de
   publicación, importe ya invertido y débito adicional. El botón muestra el cargo.

Antes de cotizar se busca una publicación abierta del producto, aunque no estuviera
en la página cargada, para actualizarla sin intentar crear otra. Las publicaciones
archivadas no se tratan como abiertas. Si falta configurar el retiro, se abre
**Almacenes → Ajustes** para ese negocio; al guardar se vuelve al editor con los
datos intactos. Volver a editar invalida la cotización mostrada.

El editor permite corregir y reintentar un error sin perder datos y evita confirmar
dos veces a la vez. El borrador no persiste tras cerrar la pantalla o la aplicación.
Los cargos, permisos, disponibilidad y excepciones administrativas siguen siendo
decisiones de API. No se devuelve automáticamente lo ya invertido por reducir stock
o precio, y no se introduce una nueva regla de cobro.

## Almacenes por tarea

- **Recepciones:** aceptar/rechazar solicitudes y confirmar recepción física.
- **Envíos:** solicitar envío de stock y marcarlo despachado tras la aprobación.
- **Almacenes:** inventario y ubicaciones; revisión administrativa según permisos.
- **Ajustes:** modalidades de retiro y almacenes asociados de cada negocio.

Recepciones y Envíos separan Pendientes e Historial. Se conserva una misma solicitud
con seguimiento entre aceptación, envío y recepción, sin fusionar sus operaciones.
La recepción mantiene las transiciones que permite la API actual; cambiar de
pestaña no adelanta un estado. Las entregas al comprador se gestionan desde el
acceso independiente **Entregas a compradores**, con el contador de pedidos.

La solicitud de stock conserva campos y errores si falla el envío y solo cierra al
confirmarse la respuesta de API. Los ajustes conservan la selección si falla el
guardado. Los controles de inventario y ubicaciones mantienen su autorización.

## API y mantenimiento

Cambios compatibles añadidos:

- `business_id` y `product_id` en las consultas de publicaciones.
- `business_id` y `queue=attention|in_progress|history` en pedidos de ventas;
  `queue` en pedidos del almacén.
- `GET /marketplace/orders/warehouse/summary`: propiedad real de almacenes y contador.
- `GET /marketplace/orders/work/:id`: detalle para dueño del negocio, dueño del
  almacén asociado o administración; no expone la clave de retiro.
- `POST /marketplace/orders/preview-pickup`: consulta autorizada sin mutación.
- `expected_order_id` opcional en consulta y confirmación del código; la App nueva
  lo envía al confirmar. Se conserva compatibilidad con APK anteriores.
- Miniatura opcional `product_image_url` en los ítems devueltos.

Consulta y confirmación del código comparten el límite de intentos fallidos; las
respuestas exitosas no consumen ese presupuesto. La previsualización no sustituye
la verificación transaccional al confirmar.

Los textos y objetivos de ayuda se mantienen en `contracts/guides/catalog.json`.
Las variantes móviles de Ventas y Almacenes tienen su versión actualizada. Los
componentes de las nuevas bandejas están en `widgets/marketplace/`, y las reglas de
trabajo siguen en API. Esta reorganización no requiere una migración nueva: desplegar
la API antes de distribuir el APK que utiliza sus nuevos endpoints.

El rediseño de formularios generales de negocios, eventos y captación queda fuera
de este cambio. Cashout permanece deshabilitado.
