# Reglas de negocio vigentes de Tinku

Esta guía describe el comportamiento implementado en API y PostgreSQL. App y
Web presentan esas operaciones; el servidor decide permisos, cargos y estados.
Las propuestas de marketing y suscripciones no sustituyen estas reglas hasta
que se implementen expresamente.

Los importes de esta guía son **valores iniciales de referencia del repositorio**.
Cada entorno guarda su configuración en la base: el importe efectivo es el de
`system_config` o el catálogo utilizado por la cotización. Una revisión de la
base local no confirma los valores del VPS ni qué versión tiene desplegada.

## 1. Respuestas rápidas

| Pregunta | Regla actual |
|---|---|
| ¿El primer negocio de un socio es gratuito? | **No.** Se cobra desde la primera creación; no hay una excepción por cantidad de negocios. |
| ¿Cuánto cuesta crear un negocio? | `business_create_cost`, inicialmente **25 Tinkus**, por cada creación de socio. |
| ¿Una suscripción evita ese cargo? | **No.** La creación no consulta el plan ni una franquicia de negocios gratuitos. |
| ¿Admin y máster pagan al crear negocios? | **No.** Los flujos administrativos de creación no ejecutan el cargo. |
| ¿Todo lo que hace un administrador es gratuito? | **No.** Crear almacenes cobra, y sus compras/reservas personales mantienen los cargos correspondientes. |
| ¿Crear un producto es lo mismo que publicarlo para vender? | **No.** La ficha de catálogo no tiene el cargo de publicación; una publicación de Marketplace sí tiene sus propias reglas. |
| ¿Un permiso o etiqueta convierte a alguien en administrador? | **No.** Los permisos habilitan rutas, pero varios servicios e interfaces también comprueban el rol. |
| ¿Ya existe un perfil de registrador con acceso graduable por acción? | **Sí.** `registrar` tiene capacidades de captación por cuenta y acceso a fichas asignadas; admin gestiona su equipo y máster todos. |

## 2. Roles, acceso y titularidad actual

- **Invitado:** consulta el contenido público habilitado. Comprar, reservar y
  operar una cuenta requiere iniciar sesión.
- **Usuario:** funciones personales, compras y reservas admitidas por el flujo.
- **Socio (`partner`):** gestión comercial propia y solicitudes correspondientes.
- **Registrador (`registrar`):** captura fichas asignadas sin adquirir titularidad
  comercial ni acceso administrativo/financiero sobre terceros.
- **Administrador (`admin`):** funciones administrativas habilitadas, además de
  las comprobaciones particulares de cada servicio.
- **Máster (`master`):** administración y gestión de autorización. En Web,
  Usuarios y Gestión Tinku están reservados a este rol.

El registro público crea una cuenta de usuario. El cambio a socio y la compra de
una suscripción son operaciones distintas. Ser socio no equivale a tener un plan
activo; contratar un plan tampoco implementa por sí solo los nuevos límites de
la propuesta comercial.

Actualmente el negocio referencia a su dueño mediante `owner_id`. No existe
todavía el nuevo modelo de cuenta comercial, titular con varios establecimientos
y colaboradores invitados. Se mantiene pendiente de definición.

## 3. Creación de negocios y servicios

Negocios y servicios utilizan la entidad `businesses`, diferenciada por
`business_type`; la regla de creación con cargo del socio se aplica a ambos.

| Quién y operación | Cargo | Dueño y estado inicial |
|---|---|---|
| Socio, `POST /businesses`, primer registro o posteriores | `business_create_cost` por registro | El socio; `pending`, `validated=false`. |
| Admin/máster, `POST /businesses` | Sin cargo de creación | La cuenta administrativa que crea; `active`, `validated=true`. |
| Admin/máster, `POST /businesses/system` | Sin cargo de creación | Sin dueño (`owner_id=null`); `active`, `validated=true`. |
| Registrador, canal `/business-registrations` | Sin débito al registrador | Guarda una ficha separada. Al aprobarla, administración crea el negocio activo/validado sin dueño. |

En el alta del socio, `create_business_with_charge` obtiene el costo de la
configuración, inserta el negocio pendiente y descuenta el saldo dentro de la
misma operación transaccional. No cuenta negocios previos ni busca una excepción
para el primero. Si falta configuración, wallet o saldo suficiente, la operación
falla y no conserva un negocio creado por esa transacción.

El cargo ocurre **al crear**, antes de la aprobación administrativa. Aprobar no
vuelve a cobrar la creación. El rechazo cambia el registro a `suspended` y
`validated=false`; ese flujo no devuelve automáticamente el cargo de alta.
Inactivar un negocio tampoco constituye un reembolso.

### Consulta, edición, baja y reclamación

- El catálogo público de negocios exige `active` y `validated=true`.
- El socio mantiene el flujo de solicitudes de actualización para negocios propios;
  la edición administrativa directa utiliza sus rutas y comprobaciones específicas.
- La baja lógica marca `inactive`; no elimina físicamente las relaciones ni
  equivale a cancelar o reembolsar sus operaciones comerciales anteriores.
- El servicio de baja de negocios exige ser dueño directo incluso si la ruta
  permite roles administrativos. No asumir que el rol admin permite borrar
  cualquier negocio ajeno por ese endpoint.
- El listado de reclamables incluye negocios activos sin dueño. Reclamar requiere
  solicitud, documentación y revisión; no crea una ficha nueva. Ese flujo no ejecuta
  el cargo de creación de negocio. Una reclamación aprobada asigna la titularidad
  y resuelve las reclamaciones competidoras.

### Duplicados

Se rechaza crear otro negocio con el mismo nombre y dirección normalizados
cuando ya existe uno no inactivo. La normalización recorta extremos, unifica
espacios y compara en minúsculas. La comprobación no se limita a un dueño.
Un mismo nombre en otra dirección no queda prohibido por esa regla. Los
duplicados históricos se conservan para revisión, no se borran automáticamente.

## 4. Creación con imágenes y reintentos

Los flujos conectados a `createEntityWithMedia` reúnen creación, cargos,
adjuntos y detalles en una transacción. Una imagen enviada que no puede
validarse, procesarse o guardarse provoca el fallo de esa creación y el rollback
de sus cambios en base. La limpieza de archivos externos se intenta al fallar;
Storage no participa en la transacción de PostgreSQL.

No adjuntar imágenes es válido en las entidades que no las exigen. Enviar una
imagen inválida no debe interpretarse como una creación sin imagen.

Los clientes conservan `Idempotency-Key` para reintentar el mismo envío. La misma
clave y contenido recuperan la respuesta guardada; cambiar el contenido con esa
clave se rechaza. La deduplicación por nombre/dirección es una protección distinta.
Un fallo de red después de un commit puede dejar una operación efectivamente
creada: primero debe recuperarse su resultado, no enviarse como otra creación.

La [política de adjuntos](../contracts/README.md#adjuntos) centraliza tamaños,
cantidades, formatos y preparación por contexto.

## 5. Matriz de cargos operativos

Los cargos de esta tabla son **Tinkus del wallet**, salvo donde se indique otra
cosa. Las exenciones administrativas no son exenciones de compras personales.

| Operación | Socio | Admin/máster | Parámetro o cálculo de referencia |
|---|---|---|---|
| Crear negocio o servicio | Cobra desde el primero | Sin cargo | `business_create_cost`: 25 por creación. |
| Crear almacén | Cobra | **Cobra también** | Usa el mismo `business_create_cost`: 25. |
| Crear evento | Cobra | Sin cargo | `event_create_cost`: 15 por creación. |
| Crear promoción/descuento | Cobra | Sin cargo | Días calendario inclusivos × `discount_create_cost`: 10 por día. |
| Crear impulso | Cobra | Sin cargo | Días calendario inclusivos × `boost_create_cost`: 20 por día. |
| Crear ficha de producto de catálogo | Sin cargo específico de publicación | Igual | No equivale a publicar en Marketplace. |
| Crear/ampliar publicación de Marketplace | Cargo calculado y diferencias adicionales | Cargo efectivo 0, conservando cálculo e historial | Fórmula de publicación de la sección 6. |
| Comprar en Marketplace o reservar evento con precio | Cargo según compra/reserva | No se vuelve gratuito por el rol | Precio, cantidad y modalidad de la operación. |

Los días de promociones e impulsos se calculan incluyendo las fechas de inicio
y fin; no por bloques de 24 horas ni por días de apertura del local. Un período
que abarca siete fechas cuesta siete días de la tarifa configurada.

Extender un impulso cobra únicamente los días que exceden los ya pagados para
un socio. Acortar o cancelar no genera una devolución automática. Su entidad y
fecha de inicio no se cambian mediante la actualización.

La actualización actual de descuentos no recalcula ni cobra una diferencia por
ampliar fechas. No presentar esa operación como si tuviera el mismo ajuste de
cobro que los impulsos; es un punto pendiente de revisión comercial/técnica.

### Configurar cero no implementa una gratuidad general

El catálogo de configuración admite cero para varios costos, pero
`perform_tinku_spend` rechaza importes menores o iguales a cero. La creación de
negocios lo llama sin saltar el cargo cuando el valor es cero. Por tanto, cambiar
`business_create_cost` a `0` **no implementa de forma válida el primer negocio
gratuito**: puede hacer fallar las altas que pasan por ese RPC. Una gratuidad
requiere una regla explícita y compatible con todos los flujos afectados.

## 6. Productos, publicaciones y ventas

El producto es la ficha de catálogo. La publicación define su oferta comercial,
precio y stock publicado. Las operaciones vigentes de Marketplace utilizan
Tinkus; tener un precio informativo de producto en dinero no habilita un pago
externo de Marketplace.

El costo de publicación se calcula como:

```text
ceil(base + stock_publicado × costo_por_unidad
          + precio_unitario_tinkus × stock_publicado × factor_precio)
```

Referencias: base `5`, costo por unidad `1`, factor de precio `0,02`. Publicar
10 unidades a 50 Tinkus de precio base da un costo calculado de 25 Tinkus.
En una actualización del socio se cobra la diferencia positiva entre el costo
nuevo y lo ya cobrado; una reducción no produce una devolución automática.
Administración conserva el cálculo y el historial, con cargo efectivo cero.

El precio unitario público se redondea hacia arriba después de aplicar
`marketplace_service_fee_rate` (referencia `0,10`). Un precio base de 50 se
muestra como 55 Tinkus. El cargo de publicación y este incremento del precio
son conceptos distintos.

La compra comprueba dueño, publicación, stock, saldo y modalidad de retiro. No
permite comprar el producto propio. Cada intento conserva su identidad para
evitar pedidos y débitos duplicados. El vendedor no recibe el precio base al
crear el pedido: se mantiene en custodia hasta completar la entrega.

## 7. Almacenes, retiro y constancia

- El alta de almacén exige que el dueño sea la misma cuenta a la que se cobra.
  Inicia pendiente y no validado, también para un administrador.
- Las relaciones comerciales, solicitudes de stock, aceptación, envío y recepción
  son pasos distintos. Configurar retiro por almacén requiere cumplir los controles
  de aprobación, relación e inventario del flujo.
- En retiro por almacén se suma un cargo logístico por cantidad y tamaño: referencias
  pequeño `1`, mediano `2`, grande `3` Tinkus por unidad. El importe se conserva en
  la operación y se acredita al almacén al completar la entrega correspondiente.
- En tienda y almacén, marcar listo habilita el retiro con código/QR y plazo vigente.
  El código pertenece al comprador; los responsables validan su entrega.
- La foto previa al retiro es **opcional en ambas modalidades**. Si se guarda, es
  privada, registra autor/fecha/huella y no se reemplaza como otra foto del pedido.
- La liquidación al vendedor y la recompensa logística se ejecutan una sola vez
  al completar la entrega.
- Antes de entregar, las cancelaciones o rechazos admitidos por el estado devuelven
  al comprador el total debitado y liberan las reservas correspondientes. Después
  de entregar no se aplica automáticamente el mismo flujo de cancelación.
- El plazo de retiro se calcula al quedar listo; referencia `7` días mediante
  `marketplace_pickup_expiration_days`. El mantenimiento cancela y reembolsa los
  pedidos no recogidos cuando corresponde.

Ver [retiro y constancia](../Api/docs/11-marketplace-pickup.md) y
los [flujos móviles de ventas y logística](mobile-sales.md). La App consulta el
código sin entregar, muestra el pedido y exige confirmar; al actuar sobre un pedido
concreto, API comprueba que la clave corresponda a ese pedido. Los estados y cargos
se conservan al reorganizar las bandejas.

Ver también
[economía, custodia y devoluciones](../Api/docs/03-economy.md).

## 8. Eventos y reservas

El socio paga la creación del evento y el alta requiere revisión; administración
lo crea activo sin ese cargo. Las fechas deben ser válidas y respetar la duración
mínima y los controles de pasado/capacidad de la API.

Crear el evento y reservar una entrada son operaciones distintas. Una reserva
gratuita no debita Tinkus; una reserva con precio verifica saldo y cobra según
cantidad. Los tickets/QR tienen vigencia por evento y día y no se reutilizan
después de validar su ingreso.

Cancelar una reserva se resuelve por el flujo de devolución, preservando historial
y anulando tickets. Las devoluciones de reservas pagadas requieren poder revertir
el crédito al organizador; si no alcanza su saldo o falta la trazabilidad histórica,
se requiere revisión. No se debe prometer una devolución incondicional por cambiar
un estado desde el cliente.

## 9. Pagos, cambio a socio y suscripciones

Dinero externo, paquetes de Tinkus, cambio a socio, suscripción y gastos del
wallet son operaciones distintas. API cotiza importe, moneda, destino y beneficios
y conserva las condiciones aceptadas para que un cambio de catálogo no reescriba
una compra ya capturada.

En el flujo vigente de pago para cambio a socio, el precio en dinero proviene del
paquete activo `partner_upgrade`. `upgrade_to_partner` se utiliza en la cotización
como cantidad de Tinkus a acreditar al aprobar; no debe confundirse con un débito
adicional del wallet, aunque el catálogo de configuración lo etiquete como costo.
La aprobación cambia a socio a una cuenta de usuario y aplica los beneficios
capturados. No crea un negocio ni paga automáticamente su alta posterior.

Para una suscripción:

- El catálogo actual define precio, moneda, meses de duración e `included_tinku`.
- El pago confirmado/aprobado activa o programa la vigencia. Subir comprobante o
  ver una confirmación visual no acredita beneficios por sí solo.
- Los Tinkus incluidos se acreditan al aprobar la compra según sus condiciones;
  no hay un mecanismo general de créditos promocionales mensuales por ciclo.
- Una renovación comienza después del último período activo o programado; si no
  existe uno, comienza al aprobarse. No se superponen los períodos activos.
- Comprar otro plan sigue esa programación; no implica sustitución inmediata ni
  prorrateo automático. Una vigencia sin fin requiere revisión para renovarse.
- La suscripción vigente se selecciona por estado y fechas; un período futuro no
  reemplaza anticipadamente al actual.
- La cancelación administrativa actual cambia a `cancelled` inmediatamente. No
  implementa la propuesta de detener solo la siguiente renovación manteniendo
  todos los beneficios hasta el cierre del período pagado.
- No hay cobro recurrente automático implícito, límites de negocios/productos por
  plan ni destacados/asesorías incluidos con consumo de cupos por ciclo.
- Una suscripción no elimina los cargos operativos de la sección 5.

Los pagos manuales se revisan con comprobante y controles de banco/referencia.
Los pagos gateway se confirman mediante el proveedor y su webhook; no se aprueban
como si fueran una transferencia manual. Los reintentos deben recuperar el pago
existente y conservar su identidad.

Ver [contratos y operaciones financieras](../Api/docs/10-finance-foundation.md).

## 10. Cashout y saldos

El saldo no puede quedar negativo. Los cargos y acreditaciones dejan movimientos
financieros; los clientes no actualizan el saldo directamente.

**Cashout no está habilitado para el lanzamiento.** La App no ofrece solicitar ni
aprobar retiros y el recorrido del monedero no los anuncia. La API responde `503`
al crear o aprobar solicitudes, incluso desde APK anteriores. No se crean
solicitudes ni se descuentan Tinkus por esas operaciones. El bloqueo está en
`CashoutRequestsService`, sin opción de activación por variables de entorno.

Se conservan modelos, paquetes, pantallas sin acceso y RPC como base técnica,
además de la consulta histórica y el rechazo administrativo de solicitudes previas
por API (rechazar no descuenta saldo). No se borran solicitudes ni movimientos.
Antes de habilitarlo se debe integrar el desembolso externo, su confirmación y la
compensación por fallos; no existe pago bancario automático.

El circuito técnico preparado usa paquetes configurados, comprueba saldo y evita
otra solicitud pendiente simultánea. Su RPC de aprobación descontaría el saldo,
pero esa aprobación permanece bloqueada desde API.
Las equivalencias dependen de cada paquete; no inferir una conversión universal de
Tinkus a bolivianos a partir de un único precio o retiro.

## 11. Visibilidad, estadísticas y privacidad

Las estrellas y la cantidad de reseñas visibles participan del orden de Explorar.
Las reseñas del dueño actual no cuentan en su reputación pública. Impulsar aporta
exposición adicional, sin modificar la calificación ni garantizar una posición,
cantidad de contactos o ventas.

Las estadísticas individuales están disponibles en App y Web para el dueño y
administración, con períodos de 7/30/90 días, comparación y serie diaria UTC.
Son interacciones, no personas únicas. Las aperturas nuevas separan ficha y
producto e incluyen invitados; las anteriores permanecen sin origen. Se excluye
actividad propia cuando el dueño está identificado por su sesión. Un clic no
prueba un contacto efectivo, una llegada ni una venta.

Ver [reputación](business-visibility.md), [estadísticas](business-analytics.md) y
[exploración y recordatorios](discovery-and-engagement.md).

## 12. Permisos y registradores

La [guía de registradores](registrar-permissions.md) describe capacidades, pantallas,
estados y controles implementados. Admin crea y gestiona registradores de su equipo;
solo máster crea admin/máster y configura autorización global. La API aplica esos
límites al crear cuentas, editar roles/estados o dar de baja, además de la interfaz.

Se mantienen las seis políticas HTTP generales. Para usuarios no registradores,
los permisos del rol se combinan con etiquetas que agregan facultades. Quitar una
etiqueta no revoca lo heredado. Autorización global exige el rol máster real.

Para registradores se usa una lista limitada por cuenta: crear, leer asignadas,
editar asignadas, enviar y adjuntar evidencia. Leer asignadas es la capacidad base.
Las etiquetas y concesiones generales de rol no les habilitan administración,
propiedad comercial ni finanzas. Las capacidades opcionales se gestionan desde
el equipo; cambiar acceso invalida sesiones anteriores del registrador.

La ficha de captación separa creador, responsable asignado y dueño del negocio.
Guardar o enviar no publica. La aprobación crea la ficha pública sin dueño y sin
cobrar al registrador. Una revisión posterior modifica el negocio solo al aprobarse;
si cambió la publicación por otro canal, se bloquea la sustitución hasta resolverlo.
El primer negocio gratuito general para socios sigue pendiente.

Los documentos privados son opcionales y no equivalen por sí solos a un módulo
formal de consentimiento. Las fotografías de presentación se destinan a publicación;
no deben utilizarse para documentos privados. La documentación privada solo se abre
con autorización de la ficha y un enlace temporal. Los cambios dejan auditoría.

## 13. Propuestas pendientes y decisiones abiertas

No forman parte de las reglas implementadas:

- Primer negocio gratuito, cupo gratuito de diez productos y matriz Inicial/Pro/Plus
  de los PDF. La posibilidad de explorar como invitado sí existe.
- Nuevo titular/cuenta comercial y colaboradores invitados: siguen en revisión.
- Consentimiento formal de publicación por ficha,
  activación/vigencia comprobada y seguimiento comercial a 7/30/60 días.
- Cupos periódicos de destacados o asesorías, descuentos tecnológicos, agenda,
  cotizaciones y seguimiento integrado de entrega de beneficios.
- Reportes de 180 días por plan y restricciones de métricas según suscripción.
- Separación de créditos promocionales y saldo comprado, reglas de campañas y
  premios por referidos. Los PDF no incluyen esos Tinkus en su oferta base inicial.
- Reducción de capacidad al vencer, selección/archivo de excedentes sin borrarlos,
  exportación asociada a esa reducción y cancelación al fin del período pagado.
- Enlaces/QR públicos a fichas, atribución de campañas y retención D7/D30.
- Facturación fiscal y conexión bancaria automática, pendientes de especificaciones.

Antes de adoptar la gratuidad del primer negocio hay que definir qué significa
«primero»: por cuenta, por creación histórica, por registro activo, si incluye
servicios o reclamaciones y qué sucede al dar de baja un registro. La exención
debe resolverse en servidor y ser segura ante altas concurrentes; no basta ocultar
un precio en App/Web o configurar el costo en cero.

## 14. Fuentes y mantenimiento

Las reglas de esta guía se contrastan con:

- [Creación y estados de negocios](../Api/src/services/businesses.service.ts) y
  [funciones SQL base](../Api/database/02-functions.sql), especialmente
  `create_business_with_charge` y `perform_tinku_spend`.
- [Configuración admitida](../Api/src/constants/system-config.constants.ts) y sus
  valores de cada base. No confundir el valor inicial con una tarifa fija universal.
- [Creación atómica](../Api/src/services/entity-creation.service.ts) y
  [guardas de duplicados](../Api/database/migrations/0032_atomic_entity_creation.sql).
- [Marketplace](../Api/src/dao/marketplace.dao.ts), sus servicios y migraciones de
  publicación, custodia, cancelación y retiro.
- [Renovación y beneficios financieros](../Api/database/migrations/0038_complete_existing_flows.sql),
  [suscripciones](../Api/src/services/user-subscriptions.service.ts) y las guías
  enlazadas en cada sección.
- [Permisos](../Api/src/constants/permissions.constants.ts), middleware de
  autenticación/autorización y comprobaciones particulares de cada servicio.

Modificar un cargo, exención, capacidad, permiso o transición requiere actualizar
esta guía y la documentación específica del flujo en la misma entrega. Si cambia
SQL, crear una migración nueva; no editar una ya aplicada. La revisión documental
y la lectura de configuración no sustituyen pruebas funcionales de una regla nueva.
