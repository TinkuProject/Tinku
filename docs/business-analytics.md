# Estadísticas por negocio

## Acceso

App ofrece **Estadísticas** en cada tarjeta de Mis negocios y Mis servicios.
El panel Web ofrece el mismo acceso en Gestión de Negocios. Inicio conserva el
resumen general del titular; estas pantallas consultan un negocio por vez.
Solo su titular con rol socio, o administración/máster, puede consultar el
reporte. API comprueba la titularidad en cada solicitud y responde sin caché.
Cambiar de cuenta descarta el reporte anterior en ambos clientes.

## Períodos y presentación

Los períodos son 7, 30 y 90 días calendario UTC, incluido hoy. El día actual es
parcial. Se muestran cantidades, diferencia absoluta y variación porcentual
respecto de los mismos días inmediatamente anteriores. Si el valor anterior es
cero, no se calcula porcentaje; se muestra la diferencia sin base porcentual.
API hace los cálculos y completa con ceros los días sin actividad.

Cada cliente muestra tarjetas, selector de métrica y gráfico diario. App permite
desplazar el gráfico horizontalmente y expone cada valor a lectores de pantalla.
Web incluye una tabla desplegable con los mismos datos del gráfico. Hay estados
de carga, error con reintento, ausencia de actividad y actualización manual.

## Qué significa cada contador

- **Tarjetas vistas:** exposiciones de tarjetas de Explorar instrumentadas en App.
- **Exposición con impulso:** exposiciones del carrusel con un impulso válido.
- **Aperturas de ficha:** aperturas del detalle del negocio desde las versiones
  nuevas de App; incluye invitados sin sesión.
- **Aperturas de productos:** aperturas del detalle de publicaciones de Marketplace
  desde las versiones nuevas de App.
- **Aperturas sin origen:** aperturas registradas por versiones anteriores mediante
  el endpoint legado, antes o después de esta actualización. No se puede reconstruir
  si correspondían a una ficha o a un producto.
- **Aperturas totales:** suma histórica diaria de aperturas clasificadas y sin origen.
  Es el mismo contador acumulado que alimenta Vistas en las tarjetas de Mis negocios.
- **WhatsApp, indicaciones, sitio web y acceso a Marketplace:** clics en los accesos
  correspondientes de la ficha instrumentada en App.
- **Pedidos entregados:** pedidos distintos creados en el período que ahora figuran
  entregados y tienen al menos un artículo de ese negocio. No se cuenta el pedido
  una vez por artículo. No equivale a entregas realizadas durante ese período.

Son interacciones, no personas únicas. Reabrir una ficha genera otra interacción.
Las acciones del titular autenticado no cuentan; si navega como invitado no se
puede identificarlo como titular. La medición es de mejor esfuerzo: fallas de red,
cierre de App o versiones antiguas pueden producir cobertura parcial. Los clics
no prueban contactos, llegadas ni compras, y los pedidos no se atribuyen a campañas.
Los períodos anteriores pueden cambiar al entregarse pedidos que estaban pendientes.

Web permite consultar el reporte; no genera exposiciones por abrir una tarjeta
administrativa ni vistas por consultar este reporte.

## API y mantenimiento

`GET /businesses/:id/analytics?days=30` requiere sesión con rol `partner`, `admin`
o `master`. `days` solo acepta los períodos declarados; otros valores producen
400. Un negocio ajeno devuelve 403; uno inexistente devuelve 404.

La respuesta contiene:

| Campo | Contenido |
|---|---|
| `business` | Identificador y nombre del negocio autorizado. |
| `period` | `days`, `timezone`, `start`, `end`, `previous_start`, `previous_end` y `breakdown_since`. |
| `totals` | Cantidad por métrica en el período seleccionado. |
| `previous_totals` | Cantidades del período anterior. |
| `comparison` | `difference` y `percent` por métrica; porcentaje nulo cuando la base es cero. |
| `daily` | Un objeto por día, ordenado ascendente, con `day` y las mismas métricas. |

`contracts/analytics/policy.json` centraliza períodos, acciones, etiquetas y la
aclaración común. Su generador emite constantes TypeScript, Dart y JavaScript;
el generador raíz lo incluye. Los adaptadores REST y los componentes se mantienen
en las carpetas de cada plataforma. La API conserva controlador, validación,
servicio de autorización/cálculo y DAO de consultas.

`POST /explore/engagement` admite también `detail_open` y `product_open`. Cada
apertura usa un UUID y un reintento inmediato ante fallas transitorias. El servidor
deduplica mediante el registro de eventos y actualiza los agregados de acciones y
los contadores históricos dentro de la misma transacción. La navegación no espera
el resultado de las métricas. El endpoint legado de vistas sigue disponible para
clientes instalados anteriores y sus eventos quedan sin origen.

La migración **0044_business_analytics.sql** amplía las acciones permitidas y
persiste la fecha desde la que se puede separar el origen. No reclasifica ni
elimina historial. El día inicial del desglose puede ser parcial; solo las versiones
nuevas envían el origen. Actions aplica la migración al desplegar API. Publicar API
antes de utilizar los clientes nuevos; un timeout SSH deja pendiente ese despliegue.
La migración **0045_business_analytics_order_index.sql** agrega el índice de
artículos por negocio/pedido que utiliza el reporte. El panel y los gráficos Web
se cargan al abrir Estadísticas para reducir el costo inicial de la gestión.
