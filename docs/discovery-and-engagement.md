# Exploración, transporte, recordatorios y métricas

## Transporte y navegación

Turismo utiliza `EntityTransportController` y `TransportSection`, los mismos
componentes de las fichas de negocios y eventos. Muestra las líneas asociadas,
permite seleccionar varias y dibuja ida y vuelta con los puntos ordenados del
servidor. Cada línea conserva un color: ida intensa y vuelta tenue. La leyenda y
los marcadores de inicio/final identifican cada sentido. No es seguimiento de
vehículos ni un cálculo de combinaciones para un viaje.

El mapa de ubicación y el botón «Cómo llegar» del lugar turístico abren una ruta
en Google Maps sin exigir sesión. La carga de transporte tiene estado de error y
reintento; las selecciones descartan respuestas antiguas de recorridos.

## Horarios

API calcula el estado con `entity_opening_status`, usando `America/La_Paz` y el
reloj del servidor. Horarios registrados son horas locales de Bolivia; los demás
timestamps de la aplicación conservan la convención UTC existente.

Estados: `open`, `closes_soon` (30 minutos o menos), `closed`, `unknown` y
`unknown_today`. Un día sin intervalos no confirma cierre: se informa que falta
el horario de hoy. Cuando hay intervalos registrados para hoy, estar fuera de
ellos significa cerrado. Se fusionan intervalos contiguos/superpuestos para no
avisar un cierre entre dos franjas continuas. El próximo inicio considera siete
días de calendario adicionales. No se incorporan excepciones por feriados ni
intervalos que crucen medianoche: el validador vigente exige fin mayor que inicio.

`GET /explore/opening-status?entity_type=business|tourist_place&entity_id=...`
solo responde para entidades públicas. Devuelve `known`, `is_open` (puede ser
null), `state`, `closes_at`, `next_open_at`, `timezone` y `computed_at`.
Las fichas App actualizan el estado cada minuto. El estado de las tarjetas y los
filtros de Explorar corresponde al momento de su consulta; deslizar para
actualizar vuelve a consultarlos.

## Filtros y promociones

`GET /explore/feed` admite `open_now=true`, `has_promotion=true` y
`personalized=true`. La validación acepta explícitamente `true` o `false`.
Los filtros y conteos se aplican en SQL antes de paginar.

- «Abierto ahora»: negocios, servicios y lugares con apertura confirmada;
  horarios desconocidos no satisfacen el filtro.
- «Con promociones»: negocios/servicios públicos con descuento activo cuya
  fecha de inicio ya llegó y cuyo fin todavía no ocurrió. Los listados públicos
  de descuentos aplican el mismo criterio y excluyen negocios no públicos.
- La respuesta agrega `business_opening_status`, `tourist_opening_status` y
  `business_promotions`, mapas por ID, sin eliminar los campos existentes.
- App muestra condiciones resumidas y avisos de promociones próximas a vencer
  durante las últimas 24 horas. La ficha conserva el detalle de cada promoción.

Las promociones son las ofertas informativas existentes del negocio. No se
aplican porcentajes nuevos a precios de publicaciones ni al checkout del
marketplace. El acceso «Ver productos en Marketplace» de una ficha abre el
catálogo público filtrado por `business_id`, también durante la paginación.

## Por descubrir

La selección es opcional, exige sesión y responde con `Cache-Control: private,
no-store`. API toma el usuario del token, nunca de un ID enviado como filtro.
Negocios/servicios excluyen lo guardado/visitado y priorizan categorías de las
interacciones previas; dentro de esa prioridad conservan reputación, fecha e ID.
Turismo excluye lugares ya registrados en `user_visits` y puntúa coincidencias de
categoría y etiquetas activas con visitas anteriores. Sin historial, conserva el
orden público habitual. No agrega seguimiento de navegación ni proveedores de IA.

Se accede desde Inicio → Por descubrir o desde los filtros de Explorar para
negocios, servicios y lugares. Cambiar de cuenta reinicia el controlador y sus
resultados. Las categorías, texto e intereses pueden combinarse con la selección.

## Recordatorios

El mantenimiento de API revisa candidatos aproximadamente cada minuto. Usa la
cola push existente y sus reintentos; también crea el aviso en el historial.

- Eventos: reserva confirmada y evento activo que comienza dentro de 24 horas;
  avisa sobre el inicio del evento, no cada jornada de un evento de varios días.
- Retiro: pedido listo cuyo plazo vence dentro de dos horas.
- Suscripción: período activo que termina dentro de tres días, sin continuación
  activa programada que cubra ese vencimiento.

No se generan avisos de evento/retiro cuando faltan cinco minutos o menos.
Se exige cuenta activa/verificada. Un registro independiente del historial
impide duplicados por usuario, tipo, entidad y fecha objetivo, incluso al borrar
el aviso. Una reprogramación permite un aviso para la nueva fecha. Hay un límite
de cinco recordatorios por usuario en 24 horas, con prioridad de vencimiento.
La selección se serializa entre workers y el registro se confirma junto con la
notificación. Un corte de API puede hacer que se pierda una ventana de aviso;
no se prometen alarmas exactas ni entrega push si faltan permisos/conectividad.

Preferencias: `GET` y `PUT /notifications/preferences`, con
`event_reminders`, `pickup_reminders`, `subscription_reminders` (booleanos).
Están habilitadas por defecto. App las ofrece en Notificaciones → ajustes; Web
en Perfil. Desactivarlas evita avisos futuros de ese tipo; no modifica pagos,
pedidos ni avisos ya creados.

## Métricas comerciales

`POST /explore/engagement` recibe hasta 50 eventos por lote: `event_id` UUID,
`business_id`, `action` y `boost_id` cuando corresponde. Acciones: `impression`,
`boost_impression`, `detail_open`, `product_open`, `whatsapp`, `directions`, `website`, `marketplace`.
Se valida la entidad pública; usuarios autenticados no contabilizan sus propios
negocios. Un impulso debe pertenecer al negocio y estar activo al recibirlo.
Hay limitación de solicitudes y deduplicación por UUID durante siete días.

App cuenta exposición al observar al menos media tarjeta dentro de los límites
de los scrolls, en una ruta actual y con App activa, durante dos observaciones
separadas por al menos un segundo. Cuenta una vez por instancia de tarjeta.
Explorar registra exposición normal y el carrusel de destacados registra
exposición con impulso. Los clics corresponden a los accesos de la ficha.
El envío se agrupa en lotes con un reintento, sin impedir navegar si falla.
No es una medición antifraude, de personas únicas ni de visibilidad continua
exacta; datos offline pueden perderse y visitantes anónimos no se identifican.

`GET /home-dashboard` agrega `engagement`: acciones, aperturas históricas de
fichas en el período y pedidos creados en el período que ya figuran entregados.
Son los últimos 30 días calendario UTC, incluido hoy. Socios ven sus negocios;
admin/máster ven el agregado global. App y Dashboard Web muestran estos valores.
En App, las tareas comerciales, de almacenes o de aprobación aparecen antes de
las métricas. Si la respuesta no incluye `engagement`, ese bloque se omite en
lugar de presentar ceros como si fueran datos recibidos.
Exposición normal y con impulso se muestran por separado: no se atribuyen
ventas a campañas, ni los clics confirman mensajes enviados, llegada al destino
o compras. Las métricas nuevas comienzan con esta instrumentación; no se inventa
historial previo. Las aperturas de ficha conservan el contador anterior.

El resumen general etiqueta ese contador como **Aperturas de ficha y productos**,
porque incluye el historial combinado. Las [estadísticas por negocio](business-analytics.md)
se consultan desde Mis negocios en App y desde Gestión de Negocios en Web. Ofrecen
7/30/90 días, comparación y serie diaria; las versiones nuevas clasifican aperturas
de ficha (incluidos invitados) y de productos. Los clientes anteriores siguen
aportando aperturas sin origen. Períodos, acciones y etiquetas se comparten desde
`contracts/analytics/policy.json`.

## Operación

Las migraciones `0041`–`0045` agregan índices, función de horario, preferencias,
registro de recordatorios, agregados de métricas y separación del origen de aperturas. Actions las ejecuta antes de
activar API. No requieren nuevas credenciales ni proveedores. Firebase conserva
Storage y FCM. Publicar API antes de los clientes que usan los nuevos endpoints.
