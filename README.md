# Tinku Monorepo

Los [enlaces públicos y QR](docs/public-links.md) permiten compartir fichas de
negocios/servicios, eventos, turismo y productos publicados, abrirlas en App o
consultarlas sin sesión en Web. La [guía de estados de espera](docs/loading-states.md)
describe la animación móvil compartida, el inventario por vista y el manejo Web.

Repositorio para la API Node.js, la aplicación Flutter para Android y la web pública (landing y panel) de Tinku.

## Reglas de negocio vigentes

La [guía de reglas de negocio](docs/business-rules.md) detalla cobros y exenciones
por rol, primer negocio, aprobación, imágenes/reintentos, productos y Marketplace,
almacenes/retiros, pagos, suscripciones, permisos y propuestas todavía pendientes.
Actualmente el socio paga la creación de negocios **desde el primero**, según
`business_create_cost` (valor inicial: 25 Tinkus). Admin/máster no pagan ese alta;
la creación de almacenes sí cobra incluso a esos roles. La propuesta de primer
negocio gratuito para socios aún no está implementada. El canal de captación del
registrador es independiente y no debita su wallet.

La [guía de registradores y permisos](docs/registrar-permissions.md) detalla la
jerarquía implementada: admin crea y gestiona registradores de su equipo; máster
administra todos los equipos y crea roles elevados. En App se accede desde
**Fichas de captación** y **Registradores**; en Web desde `/registros` y `/equipo`.
Las fichas pasan por borrador, envío y revisión; solo la aprobación publica el
negocio. La documentación adjunta es privada y la carga no otorga titularidad.

## Resumen de funcionalidades

Tinku reúne la exploración de negocios, servicios, eventos y lugares turísticos con un marketplace y una economía interna basada en Tinkus. Las funciones disponibles dependen de los permisos de cada usuario.

El [catálogo funcional completo en PDF](docs/Tinku-functional-catalog.pdf) describe cada área, los flujos, permisos, diferencias entre plataformas y límites vigentes. Incorpora además todas las operaciones HTTP inventariadas, los accesos con nombre de App y las páginas Web. El PDF es una edición del código analizado en la fecha indicada; los README y las guías se mantienen junto con los cambios del proyecto. Los proveedores externos requieren configuración en cada entorno.

| Área | Funcionalidad actual | Interfaz y acceso principal |
| --- | --- | --- |
| Cuentas y sesión | Registro, verificación de correo, contraseña o Google, recuperación/cambio de contraseña, cambio de correo, renovación y cierre de sesión. App permite Recordarme, mostrar contraseña y entrar como invitado. | App y acceso Web; API valida identidad y estado de cuenta. |
| Perfil | Datos personales, dirección, ubicación y foto; edición propia y gestión administrativa separadas. | App y perfil Web; operaciones administrativas en API/panel según rol. |
| Inicio por rol | Contenido público y cercano; resumen de ventas, publicaciones y almacenes del socio; pendientes administrativos. | App; Dashboard Web para socio, admin y máster. |
| Explorar y mapas | Búsqueda, tipo, categorías, negocios ordenados por valoración y cantidad de reseñas, cercanía, resultados paginados, marcadores y apertura de detalles. | App pública y API de consulta; acciones personales con sesión. |
| Negocios y servicios | Creación, ficha, categorías, contacto, dirección, multimedia, revisión, estados y gestión propia. | Socio/admin en App y panel Web según sección; consulta pública en App. |
| Reclamos y cambios | Reclamar negocios sin dueño con documentos privados, consultar historial y revisar solicitudes de titularidad o edición. | Socio en App; revisión App/Web y API administrativa. |
| Productos | Categoría, precio de referencia/Tinkus, stock, volumen logístico, multimedia, edición y estados. | Gestión en App y recursos del panel; API separa producto de publicación comercial. |
| Información de negocios | Horarios por día, redes/enlaces y certificaciones con licencia opcional y multimedia. | Fichas y formularios de contenido; mantenimiento autorizado por API. |
| Promociones e impulsos | Descuentos por porcentaje y período; boosts con vigencia y cargos para destacar contenido elegible. | Gestión de socio en App y visualización pública de contenido activo. |
| Eventos | Alta/edición, categorías, ubicación, fechas, capacidad, precio, revisión, cancelación/finalización y disponibilidad. | Consulta/organización en App; gestión administrativa Web/API. |
| Reservas y asistencia | Reserva gratuita o con Tinkus, generación de tickets por unidad y por día, calendario, QR vigente, escaneo y rechazo de duplicados. | Usuario/organizador en App; operaciones y reglas en API. |
| Turismo | Lugares con ubicación, categorías, imágenes, horarios e interacciones; búsqueda por intereses y `#etiquetas`, filtros y etiquetas tocables para descubrir destinos. | Exploración App; administración App/Web/API. |
| Transporte | Tipos de vehículo, líneas, puntos ordenados de ida/vuelta, edición/reordenamiento, varias líneas en mapa y relaciones cercanas a entidades. | Consulta pública App; administración Web/API. Sin seguimiento vehicular en vivo. |
| Marketplace | Buscar/filtrar productos; publicar stock y precio en Tinkus, estimar cargos, pausar/actualizar y consultar historial; comprar y seguir pedidos. | Catálogo público App; compras con sesión y gestión comercial de socios. |
| Preparación y retiro | Tienda y almacén: marcado de pedido listo, vigencia, código/QR exclusivo del comprador, consulta previa y confirmación de entrega, liquidación del vendedor y recompensa logística cuando corresponde. | Mis compras, Ventas → Pedidos y Almacenes → Entregas a compradores; control en API. |
| Constancia del producto | Foto opcional previa al retiro, privada, con fecha/autor/huella e inmutable después de guardarse. | Comprador y responsables autorizados de tienda/almacén/administración. |
| Cancelaciones | Cancelación/rechazo según estado, motivos, incidencias, vencimiento de retiros, devolución y liberación de stock/reservas. | App y operaciones administrativas API. |
| Almacenes e inventario | Alta y aprobación, vínculos comerciales, solicitudes de stock, envío y recepción, zonas/estantes, existencias, reservas e historial. | Socio propietario en App; revisión administrativa y API. |
| Monedero | Saldo, movimientos, actividad financiera agregada/paginada, paquetes Tinku, cargos, recompensas y devoluciones. | App y API; configuración/revisión económica en el panel autorizado. |
| Pagos | Cotización del servidor, condiciones comerciales capturadas, comprobantes privados, revisión manual y Stripe con webhook/idempotencia. | Checkout App; revisión Web; confirmación y beneficios en API. |
| Suscripciones y socio | Planes, duración/beneficios, suscripción vigente, compra, mantenimiento administrativo y solicitud de cambio a socio. | App, catálogos/revisión Web y API; sin cobro recurrente automático implícito. |
| Cashout (no habilitado) | Base técnica conservada para una integración futura. La API bloquea nuevas solicitudes y aprobaciones; conserva consulta y rechazo de solicitudes previas. | Sin accesos de retiro ni aprobación en App; pendiente de integración del desembolso. |
| Interacciones | Favoritos, lugares visitados, puntuaciones/comentarios, respuesta del responsable y moderación admitida por el servicio. | App y API; revisión según permisos. |
| Métricas y auditoría | [Estadísticas por negocio](docs/business-analytics.md) en App/Web: períodos de 7/30/90 días, comparación y gráfico diario de alcance, aperturas y acciones; Dashboard general, pendientes, economía, tendencias, calidad de datos y auditoría filtrable. | Socio sobre contenido propio y administración sobre su alcance autorizado. |
| Notificaciones | Listado, contador, lectura/borrado, navegación al contenido, tokens de dispositivo y cola/reintentos push mediante FCM. | App y API; requiere proveedor/permisos para push. |
| Administración y permisos | Usuarios, roles, permisos, etiquetas/asignaciones, categorías, planes, paquetes, puntos de recarga, configuración y revisión de contenido. | API por política RBAC; el panel Web reserva Usuarios y Gestión Tinku a máster. |
| Ayuda y documentos | FAQ con búsqueda/temas, contacto, Acerca de, versión mostrada y documento legal enlazado desde el registro. | App; la aceptación visual no constituye un registro legal versionado. |
| Recorridos interactivos | Introducción opcional y guías por módulos, con burbujas sobre controles concretos, ejemplos existentes, progreso local, pausa/reanudación y repetición. En App se explican también formularios, modalidades de retiro y QR vigente sin confirmar operaciones. | App (incluye invitados) y panel Web con sesión; contenido según rol/plataforma. |
| Plataforma y operación | Adjuntos por contexto, contratos compartidos, migraciones, mantenimiento, healthchecks y distribución del APK. | API, tooling y workflows del monorepo. |

La **App** concentra la experiencia de exploración, compra y operación de socios y almacenes. La **Web** ofrece la landing, la descarga del APK y el panel de gestión. La **API** centraliza datos, validaciones, permisos, cobros y transiciones de los flujos; cada cliente conserva su interfaz. Los detalles por plataforma se encuentran en [App](App/README.md), [Web](Web/README.md) y [API](Api/README.md).

Los [flujos móviles de ventas y logística](docs/mobile-sales.md) reúnen Pedidos y
Productos, bandejas por tarea, detalle de pedido, publicación en una sola pantalla
con resumen del cargo y almacenes separados en Recepciones, Envíos, Almacenes y
Ajustes. El negocio seleccionado se recuerda por cuenta; la entrega requiere
confirmación después de consultar el QR o clave.

En App, **Comenzar aventura** y **Explorar sin iniciar sesión** abren el inicio público. El menú ofrece **Inicio**, **Negocios** y **Marketplace** también a invitados. Se puede consultar el catálogo; comprar y gestionar pedidos requiere iniciar sesión.

La ubicación es opcional: Inicio realiza una sola consulta automática y recuerda si se rechaza. Durante la navegación no repite avisos; el botón **Activar** permite habilitarla después.

La [visibilidad de negocios](docs/business-visibility.md) considera las estrellas y la cantidad de reseñas visibles, con un punto de partida neutral para negocios nuevos. **Impulsar** mantiene la exposición adicional en destacados mediante Tinkus; las calificaciones y el orden de Explorar dependen de las reseñas.

El [descubrimiento de turismo por intereses](docs/tourism-discovery.md) conecta etiquetas de tarjetas y detalles con búsquedas y filtros, incluyendo `#etiquetas` y cantidades de destinos disponibles.

La [exploración y seguimiento de actividad](docs/discovery-and-engagement.md) incorpora horarios actuales de Bolivia, filtros de promociones y recomendaciones opcionales, transporte turístico con ida/vuelta, recordatorios configurables y métricas comerciales en App y Dashboard Web.

Los [flujos actuales de operación](docs/current-flow-maintenance.md) detallan la moderación de reseñas en App/Web, consulta de eventos finalizados, recuperación de pagos al reabrir App, controles de comprobantes y referencias bancarias, renovación sin superposición de períodos y sesión Web con refresh en cookie HttpOnly y acceso en memoria.

La barra inferior muestra **Inicio**, **Explorar** y **Marketplace** para invitados; agrega **Actividad** y **Cuenta** cuando hay una sesión iniciada.

La emisión de facturas fiscales y la integración fiscal con el banco están pendientes. También quedan fuera del alcance actual el desembolso bancario automático de cashout, la conciliación bancaria automática y el seguimiento de vehículos en vivo. Los [recorridos interactivos](docs/guided-tours.md) tienen catálogo compartido y progreso por dispositivo. El catálogo PDF es una edición anterior a la incorporación de estas guías; el alcance de pagos y suscripciones se desarrolla en la [guía financiera](Api/docs/10-finance-foundation.md).

## Componentes

- `Api/`: API persistente Node.js con PostgreSQL/PostGIS.
- `App/`: aplicación Flutter. El workflow compila y firma el APK Android de producción.
- `Web/`: landing y panel web desplegados juntos en Vercel. La URL estable de descarga es `/downloads/tinku-latest.apk` y redirige al release activo en el VPS.
- `contracts/`: contratos de datos financieros y de entrada de negocios, metadatos de campos y política de adjuntos. Genera las definiciones que consumen API, App y Web. Ver [uso y mantenimiento](contracts/README.md).
- `config/domains.json`: dominios productivos y rutas estables.
- `config/environments/production.env`: valores públicos de build no relacionados con dominios. No guardar secretos aquí.
- `deploy/`: empaquetado, validaciones y despliegue del backend.
- `.github/workflows/deploy.yml`: validación de PR y despliegue de producción desde `main`.

## Flujo

Cada pull request y cada push a `main` comprueba la sincronización de los contratos generados y selecciona las verificaciones de API, Web y Flutter según los archivos afectados. Los cambios en `contracts/`, `config/domains.json`, el `package.json` raíz o los workflows activan las tres verificaciones. En `main`, el despliegue de producción se activa cuando `TINKU_DEPLOY_ENABLED` vale `true` y se limita a los componentes afectados: `Api/` publica API, `App/` compila y publica APK, y `Web/` publica en Vercel. Un `workflow_dispatch` en `main` permite forzar el despliegue completo. La API aplica las migraciones y comprueba `/health/ready` antes de dar por bueno el cambio.

Para validar localmente, instala Node.js 22, Flutter 3.35.6 y las dependencias de cada componente. Los scripts raíz son `npm run check:api`, `npm run check:web` y `npm run check:app`.

La API dispone de un [seed de datos demo locales](Api/README-dev.md#datos-demo-para-probar-la-app-y-el-panel): `npm run seed:local -- --apply` desde `Api/`. Incluye cuentas por rol, saldo de prueba, negocios, productos, almacenes, pedidos, eventos con tickets y recorridos de transporte de ida/vuelta. Requiere PostgreSQL local y configuración de desarrollo; Actions no carga estos datos en producción.

## Mantenimiento de formularios y contratos

API conserva su estructura de rutas, controladores, servicios, DAOs y validaciones. App conserva sus controladores, servicios, vistas y widgets; Web utiliza páginas, hooks, servicios y componentes. Los clientes implementan los controles visuales de su plataforma y consumen las mismas operaciones de API.

La creación con archivos usa un protocolo común en API: JSON o multipart con `data`, `files`, `creation_details` e `Idempotency-Key`. El servidor controla validación, permisos, persistencia y cobros. La selección y compresión de imágenes se implementan con herramientas de Flutter y del navegador, respectivamente.

Los contratos se mantienen desde la raíz:

```bash
npm run contracts:generate
npm run contracts:check
```

Las restricciones y etiquetas de los campos conectados de negocios y las reglas de carga se generan desde una definición común. Los formularios conservan su distribución y sus controles actuales; agregar un campo nuevo todavía requiere conectar sus valores y ubicarlo en cada interfaz. El generador no produce layouts ni todos los modelos de respuesta o clientes REST.

La [guía de arquitectura y mantenimiento](Api/docs/01-architecture.md#formularios-y-mantenimiento-en-el-monorepo) explica dónde se define cada responsabilidad y cómo incorporar campos. La [guía financiera](Api/docs/10-finance-foundation.md) describe las operaciones y límites actuales. Las guías de [App](App/README.md), [Web](Web/README.md) y [API](Api/README.md) detallan cada componente.

Los cambios de comportamiento se documentan en la misma entrega que el código: se actualizan los ejemplos, contratos, configuración y límites vigentes. Git conserva el historial; los README y guías describen cómo funciona la versión actual y señalan explícitamente las capacidades pendientes.

## Puesta en marcha de producción

Antes de activar el despliegue, completa las variables y secretos que se enumeran en [la guía de despliegue](docs/migration/monorepo-deploy.md), configura Vercel con `Web/` como raíz del proyecto y prepara el VPS siguiendo los paths esperados por `deploy/server-deploy-api.sh`. Los únicos dominios productivos se configuran en `config/domains.json`.

Actions genera el APK firmado e identificado por commit y ejecución, valida firma, aplicación, versión y checksum, y publica el release en el VPS. El VPS cambia de forma atómica el release activo; Vercel mantiene una redirección fija y no se vuelve a desplegar al actualizar la app. Los binarios `.apk` y `.aab` se excluyen de Git.

Los dominios productivos se definen únicamente en `config/domains.json`. `config/environments/production.env` contiene valores públicos de build que no son dominios. Los `.env` y defines locales se ignoran en Git y se usan solo como overrides de desarrollo.

La promoción de web y APK ocurre después de comprobar la URL de staging. El despliegue de API realiza las migraciones antes de cambiar la release activa; si el healthcheck falla, restaura el código anterior. Restaurar código no revierte una migración de base de datos: prepara backups y revisa la compatibilidad de cada migración antes de habilitar producción.

Ver [el registro de repositorios de origen](docs/migration/original-repositories.md) para los repositorios y revisiones usados al crear esta copia.
