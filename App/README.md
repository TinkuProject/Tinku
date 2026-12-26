# Tinku App

Las fichas tienen [enlaces públicos y QR](../docs/public-links.md), con recepción
de enlaces en Android y apertura de los detalles existentes. Las esperas usan
el `AppLoader` existente, incluidas cargas pequeñas y actualización por arrastre;
ver [inventario y mantenimiento](../docs/loading-states.md).

El [módulo de registradores](../docs/registrar-permissions.md) ofrece fichas asignadas,
borradores, fotos, ubicación, horarios/redes, documentación privada y envío a revisión.
Admin gestiona su equipo y sus capacidades; máster todos y la administración general
de cuentas. Se accede desde Inicio/Cuenta o el menú lateral según el perfil.

La [guía de operación actual](../docs/current-flow-maintenance.md) explica la denuncia/moderación de reseñas, eventos finalizados por categoría y recuperación de compras después de cerrar App. Las pantallas de compra conservan un intento por cuenta en almacenamiento seguro y ofrecen retomarlo consultando primero el estado en API.

El [catálogo funcional en PDF](../docs/Tinku-functional-catalog.pdf) describe las funciones, flujos, roles y diferencias entre App, Web y API en la fecha de su edición. Esta guía desarrolla la implementación y ejecución de Flutter.

Los formularios, compras y servicios REST conservan la estructura interna de Flutter. Las operaciones de negocio y cobro se resuelven en API. Los documentos de reclamos utilizan enlaces privados y FCM se desregistra al cerrar sesión. Ver [despliegue de API y seguridad](../Api/docs/09-security-rollout.md).

Aplicacion movil de Tinku construida con Flutter. Consume la API de Tinku, usa autenticacion propia con JWT, Google Maps para mapas y ubicacion, y servicios nativos para camara, archivos, geolocalizacion y almacenamiento seguro.

Para probar con contenido y trazados locales, cargar `npm run seed:local -- --apply` desde `Api/` después de configurar `SEED_LOCAL_PASSWORD`. La [guía de datos demo](../Api/README-dev.md#datos-demo-para-probar-la-app-y-el-panel) detalla las cuentas socio/admin/comprador, pedidos, eventos, inventario y rutas disponibles. Desde un celular físico la App debe apuntar a la IP LAN y al puerto de la API local.

## Que Contiene

La app cubre estos modulos principales:

- Autenticacion: login, registro con verificacion por correo, recuperacion y cambio de password, Google Sign-In y sesion persistente opcional mediante Recordarme.
- Home y exploracion: negocios, servicios, eventos, lugares turisticos, categorias, boosts, favoritos y busqueda.
- Visibilidad: los negocios de Explorar y categorías respetan el orden de la API por valoración y cantidad de reseñas; Impulsar mantiene exposición adicional en destacados. Ver [reglas de reputación](../docs/business-visibility.md).
- Negocios: creacion, administracion, productos, promociones, certificaciones, horarios, redes sociales, transporte y multimedia.
- Eventos: listado publico, gestion propia, calendario, detalle, reservas/asistencia.
- Turismo: lugares turísticos, búsqueda por nombre/descripción/interés y `#etiqueta`, filtros con cantidad de destinos, etiquetas tocables en tarjetas/detalles, visitados y relaciones de transporte. Ver [descubrimiento por intereses](../docs/tourism-discovery.md).
- Exploración y seguimiento: filtros «Abierto ahora», «Con promociones» y «Por descubrir»; transporte turístico con los componentes comunes de ida/vuelta y navegación pública; recordatorios configurables en Notificaciones y métricas comerciales en Inicio de socio/admin. Mis negocios/servicios incluye [estadísticas individuales](../docs/business-analytics.md) con períodos de 7/30/90 días, comparación y gráfico diario. Ver [operación y límites](../docs/discovery-and-engagement.md).
- Wallet/economia: balance, transacciones, compra de monedas, solicitud para volverse socio, puntos de carga.
- Usuario: perfil, notificaciones con navegación directa, favoritos, ayuda y acerca de.
- Marketplace: compra con Tinkus, seguimiento, QR/clave de retiro, pago retenido hasta la entrega y cancelación/rechazo con devolución antes de completar el pedido.
- En **Almacenes → Pedidos para retirar**, el encargado marca listo y valida la entrega con QR/clave. Tanto tienda como almacén pueden adjuntar una foto opcional antes de entregar; comprador y responsables ven la constancia con fecha. Una foto guardada no se reemplaza. El código/QR aparece al comprador cuando el pedido está listo y vigente. Ver [flujo y permisos](../Api/docs/11-marketplace-pickup.md).
- Socio: publicaciones, pedidos recibidos, preparación y validación de entregas.
- Monedero: compra, suscripciones, historial y solicitudes de retiro de Tinkus.
- Administración: aprobaciones y revisión manual de solicitudes de retiro.

## Recorridos interactivos

**Recorridos de Tinku** está disponible en el menú y en Ayuda, también para invitados. **Ver guía** separa las guías propias de la sección de los demás recorridos. Inicio ofrece una introducción una sola vez; se puede ignorar y abrir después. Las 12 guías se filtran por rol y permiten salir, continuar y repetir, conservando progreso local por cuenta/rol y versión de App.

El catálogo se genera desde `../contracts/guides/catalog.json`. ShowCaseView resalta controles concretos: campos de formulario, fechas, imágenes, modalidades de retiro, seguimiento y QR vigente. Para las fichas de evento y producto se consultan registros existentes de la API; la preparación de compra usa el widget real con confirmación deshabilitada. Transporte puede seleccionar una línea existente y Almacenes revela la pestaña correspondiente, sin guardar cambios. Si falta un ejemplo, el texto explica la indisponibilidad en lugar de afirmar que el control se abrió. No requieren endpoints ni migraciones nuevos. Ver [arquitectura, pantallas y revisión local en Android](../docs/guided-tours.md).

## Monedero y validación de retiros

La tarjeta de saldo de `lib/views/wallet/balance.dart` tiene una altura mínima y crece con el texto y las etiquetas de nombre/rol. Respeta el tamaño de texto del sistema; el importe se ajusta al ancho disponible cuando es necesario.

Tienda y almacén comparten `MarketplaceSalesOrdersPage` para validar entregas por QR o clave. El diálogo `lib/widgets/marketplace/marketplace_pickup_code_dialog.dart` mantiene su controlador y foco hasta que se desmonta. Cancelar no envía solicitudes; una clave vacía no se puede confirmar. El flujo bloquea aperturas simultáneas y espera a que se retiren las pantallas de selección, escaneo o clave antes de continuar y recargar los pedidos. La API sigue resolviendo la validez de la clave y la entrega.

## Acceso público y navegación

Desde la bienvenida, **Comenzar aventura** abre el inicio sin exigir una cuenta. El login incluye el botón **Inicio** y la opción **Explorar sin iniciar sesión**. El menú lateral ofrece **Inicio**, **Negocios** y **Marketplace** a invitados y usuarios autenticados. Volver a Inicio limpia las pantallas anteriores; la navegación inferior permite alternar Inicio, Explorar y Marketplace.

Los invitados ven únicamente **Inicio**, **Explorar** y **Marketplace** en la navegación inferior. **Actividad** y **Cuenta** aparecen al iniciar sesión y se ocultan al cerrarla. Si una sección privada queda seleccionada sin sesión, se muestra el catálogo público de Marketplace.

El acceso **Negocios** abre Explorar filtrado por negocios. Los visitantes pueden consultar negocios activos y aprobados, sus detalles y productos, y las publicaciones públicas del marketplace. Comprar, consultar actividad personal, guardar favoritos y realizar otras acciones de cuenta requiere iniciar sesión. La API conserva la autenticación de escrituras y compras, y excluye el contenido pendiente o inactivo de las consultas públicas.

Inicio consulta automáticamente la activación de ubicación una sola vez por instalación. `lib/services/location_preferences.dart` guarda que la consulta ya se realizó, incluso si se rechaza o se cierra el aviso; esa preferencia no se borra al cerrar sesión. Volver a Inicio o regresar a la app solo comprueba el estado sin repetir avisos ni abrir ajustes. **Activar**, en la tarjeta de ubicación, permite solicitar el permiso o abrir los ajustes cuando sea necesario. Si el usuario abre los ajustes de GPS desde el aviso, la activación continúa al regresar. La autorización real siempre depende del permiso del sistema operativo; la preferencia no guarda coordenadas.

## Inicio de sesión y registro

Ambas pantallas comparten el diseño de `lib/widgets/auth/auth_design.dart`: fondo con ondas superiores discretas, marca Tinku, campos redondeados, acciones con degradado, acceso con Google y navegación a Inicio. Los colores de marca se toman de `AppColors` en `lib/ui/themes/colors.dart`, con azules para botones, enlaces y controles, y tonos suaves para el fondo. Los formularios se desplazan con el teclado y se adaptan a pantallas pequeñas y texto ampliado. La contraseña permanece oculta hasta que el usuario solicita verla; las acciones se bloquean durante el envío para evitar solicitudes simultáneas.

El login acepta email o nombre de usuario. **Recordarme** está activo por defecto para conservar el comportamiento anterior: access y refresh token se guardan en almacenamiento seguro. Al desactivarlo, se eliminan las credenciales guardadas y la sesión vive únicamente en memoria durante el proceso de la app. Renovar el token respeta esa elección; la verificación por correo también la conserva. Las contraseñas no se guardan. Recuperación de acceso y exploración sin iniciar sesión continúan disponibles.

El registro conserva la validación de usuario, email, contraseña y confirmación, y continúa con la verificación por correo. Antes del registro manual o con Google, el usuario debe marcar la aceptación. Los enlaces **Términos** y **Política de privacidad** abren el documento actual utilizado por Tinku; `lib/config/legal_links.dart` centraliza su dirección y también alimenta Acerca de. La casilla es un requisito de la interfaz; no agrega un registro legal versionado en API.

`lib/helpers/auth_navigation_helper.dart` comparte la aplicación de la sesión y el regreso al inicio para login y registro con Google. Un fallo al consultar notificaciones no bloquea una sesión válida. La API mantiene la autenticación y autorización existentes; este diseño no requiere migraciones.

## Ventas y logística

Para Ventas, publicaciones, pedidos y logística, ver [flujos móviles de ventas](../docs/mobile-sales.md).

## Retiros de Tinkus

Cashout no está habilitado para el lanzamiento: el monedero, el menú administrativo
y el recorrido demo no ofrecen solicitar ni aprobar retiros. Las pantallas y modelos
se conservan para la integración futura, sin acceso desde la navegación actual.
Las notificaciones antiguas de retiros llevan al monedero. La API también bloquea
creación y aprobación con `503`, incluso desde APK anteriores; conserva consulta
histórica y rechazo administrativo por API. Ver [reglas actuales](../docs/business-rules.md#10-cashout-y-saldos).

## Tecnologias

- Flutter / Dart.
- `provider` para estado y dependencias.
- `http` para llamadas REST a la API.
- `connectivity_plus` para detectar cambios de conectividad del dispositivo.
- `google_sign_in` para login con Google.
- `google_maps_flutter`, `geolocator` y `geocoding` para mapas/ubicacion.
- `image_picker`, `file_picker`, `flutter_image_compress` y `path_provider` para archivos e imagenes.
- `flutter_secure_storage` y `shared_preferences` para persistencia local.
- `cached_network_image`, `overlay_support`, `table_calendar`, `url_launcher`.
- `qr_flutter` para mostrar pases QR de asistencia a eventos.
- `flutter_stripe` para pagos con tarjeta mediante PaymentSheet.

## Estructura

```text
lib/
  config/        configuracion de endpoints y claves cliente
  core/          inicializacion, navegacion, enums, sesion y observers
  controllers/   estado y orquestacion por modulo
  domain/        validaciones de dominio compartidas
  extensions/    helpers sobre modelos
  helpers/       utilidades de media, roles, transporte, suscripciones
  mappers/       conversiones entre modelos de UI/dominio
  models/        modelos Dart usados por servicios y vistas
  providers/     providers globales de usuario/notificaciones
  services/      clientes REST y servicios externos
  ui/            temas, colores y enums de UI
  utils/         utilidades de fecha, mapas, dialogos, parsers, archivos
  views/         pantallas
  widgets/       componentes reutilizables
```

## Configuracion

La API se configura en `lib/config/config.dart`.

El valor de desarrollo predeterminado es:

```text
http://localhost:3003
```

La app lee sus variables cliente desde `dart-define`. En un dispositivo, `localhost` apunta al propio dispositivo; para desarrollo se debe usar una dirección alcanzable de la API (por ejemplo, `10.0.2.2:3003` en el emulador Android estándar). Para un override puntual se puede pasar una variable directa:

```bash
flutter run --dart-define=API_BASE_URL=http://localhost:3003
```

Para habilitar pagos con Stripe en la app, pasar tambien la publishable key:

```bash
flutter run --dart-define=API_BASE_URL=http://localhost:3003 --dart-define=STRIPE_PUBLISHABLE_KEY=pk_test_xxx
```

Para no escribir las variables en cada comando, crear un archivo local
`dart_defines.local.json` tomando como base `dart_defines.example.json`:

```json
{
  "API_BASE_URL": "http://localhost:3003",
  "SERVER_GOOGLE_CLIENT_ID": "google_web_client_id.apps.googleusercontent.com",
  "STRIPE_PUBLISHABLE_KEY": "pk_test_xxx"
}
```

Ese archivo esta ignorado por Git y debe contener tus valores reales. Luego ejecutar:

```bash
flutter run --dart-define-from-file=dart_defines.local.json
```

En Android emulador, si la API corre en la maquina host, cambiar `API_BASE_URL` dentro de `dart_defines.local.json` a:

```text
http://10.0.2.2:3000
```

Notas:

- Android release bloquea trafico HTTP mediante
  `android:usesCleartextTraffic="false"`. El manifest de debug lo habilita
  únicamente para probar una API local en emulador o dispositivo.
- `config.dart` solo lee variables. Google Sign-In server client ID y Stripe deben ir en `dart_defines.local.json`.
- Las claves nativas como Google Maps Android siguen en `AndroidManifest.xml`. Si se rotan, actualizar ahi y en las consolas correspondientes.
- `google-services.json` ya esta dentro de `android/app/`.
- Stripe usa `STRIPE_PUBLISHABLE_KEY` desde `--dart-define`; las claves secretas y webhook secret viven solo en la API.

## Seguridad

La seguridad efectiva se reparte entre la App, la API y la configuración de
los proveedores:

- **Transporte:** la compilación Android release sólo acepta HTTPS. HTTP queda
  disponible exclusivamente en debug para desarrollo local.
- **Sesión:** cuando Recordarme está activo, access y refresh tokens se guardan con `flutter_secure_storage`; si está desactivado, permanecen únicamente en memoria.
  La App comparte una sola renovación de token entre requests simultáneos y
  elimina la sesión local al confirmar credenciales inválidas, no ante un fallo
  temporal de red.
- **Autorización:** la App oculta acciones según sesión y rol para mejorar la
  experiencia, pero la API vuelve a validar rol, ownership, estado y permisos
  en cada operación protegida.
- **Identidad:** las cuentas locales requieren verificación de correo. Google
  Sign-In entrega un ID token que la API valida contra el client ID del
  servidor; no se confía sólo en el email enviado por el dispositivo.
- **Red:** el cliente central aplica timeouts, reintenta únicamente lecturas
  idempotentes ante fallos transitorios y no reintenta escrituras para evitar
  cargos u operaciones duplicadas. Las búsquedas reemplazan requests antiguos.
  Cuando el dispositivo queda sin Wi-Fi ni datos móviles, una pantalla global
  conserva la navegación actual, informa el problema y se retira al recuperar
  la conexión.
- **Secretos:** la App sólo incluye credenciales públicas de cliente, como la
  publishable key de Stripe. Secret keys, JWT secrets, SMTP, Firebase Admin y
  el webhook secret permanecen en el entorno de la API.
- **Pagos:** Stripe PaymentSheet usa la publishable key en el dispositivo; la
  acreditación se confirma en el servidor mediante webhook firmado.
- **Notificaciones:** FCM registra por usuario tokens de dispositivo revocables.
  El contenido recibido sólo navega a rutas conocidas por la App.
- **Permisos Android:** se solicitan cámara, imágenes, notificaciones y
  ubicación sólo para sus funciones visibles. No se solicita ubicación en
  segundo plano.
- **Datos locales:** no deben almacenarse contraseñas, secret keys ni datos de
  tarjeta. Los datos de tarjeta los captura Stripe, no Tinku.

Configuraciones que deben mantenerse fuera del repositorio:

- `dart_defines.local.json` con valores cliente del entorno.
- `.env` de la API con secretos y allowlist CORS.
- Keystore Android y su contraseña.
- Credenciales Firebase Admin.

La clave de Google Maps incluida en Android debe restringirse en Google Cloud
por nombre de paquete, huellas SHA autorizadas y API permitida. La seguridad de
release también depende de servir la API detrás de HTTPS válido y mantener las
dependencias actualizadas.

## Instalacion

Desde `App/`:

```bash
flutter pub get
```

Si hay problemas con caches:

```bash
flutter clean
flutter pub get
```

## Comandos

Ejecutar en dispositivo/emulador:

```bash
flutter run --dart-define-from-file=dart_defines.local.json
```

Ejecutar usando una API local:

```bash
flutter run --dart-define-from-file=dart_defines.local.json
```

Para eso, mantener todas las variables y cambiar solo `API_BASE_URL` dentro de `dart_defines.local.json`:

```json
{
  "API_BASE_URL": "http://10.0.2.2:3000",
  "SERVER_GOOGLE_CLIENT_ID": "google_web_client_id.apps.googleusercontent.com",
  "STRIPE_PUBLISHABLE_KEY": "pk_test_xxx"
}
```

Ejecutar con archivo local de variables:

```bash
flutter run --dart-define-from-file=dart_defines.local.json
```

Analizar:

```bash
flutter analyze
```

Tests:

```bash
flutter test
```

Build Android debug:

```bash
flutter build apk --debug --dart-define-from-file=dart_defines.local.json
```

Build Android release:

```bash
flutter build apk --release --dart-define-from-file=dart_defines.local.json
```

El build Android de desarrollo no requiere `android/key.properties`. Si ese archivo existe, el build release usa el keystore configurado allí; si no, el APK release local queda sin firma de producción. El workflow del monorepo genera `key.properties` temporalmente desde los secretos de GitHub y valida la firma antes de publicar.

Build web, si se usa el target Flutter web:

```bash
flutter build web
```

## Flujo De Arranque

1. `main.dart` crea las dependencias locales con `AppInitializer.create()` y muestra inmediatamente la aplicacion.
2. `MultiProvider` registra la instancia compartida de `AuthService`, `UserProvider` y notificaciones.
3. `AppInitializer.initializeDeferred()` inicia en segundo plano Firebase, permisos push, Stripe, locale completo y orientacion.
4. `UserProvider.loadSession()` restaura la sesion en paralelo sin borrar credenciales ante fallos temporales de red.
5. `AuthService` concentra la renovacion de tokens para que las consultas simultaneas compartan una sola rotacion.
6. `MaterialApp` define rutas principales y usa `MenuZoom` como wrapper de varias pantallas.

## Contrato Con La API

Los servicios en `lib/services/` usan rutas REST sin prefijo global, por ejemplo:

- `/auth`
- `/users`
- `/businesses`
- `/products`
- `/events`
- `/media`
- `/reviews`
- `/payment-requests`
- `/wallets`
- `/nearby`

La mayoria extiende `BaseService<T>`, que centraliza:

- `baseUrl`
- headers JSON
- token bearer via `AuthService.getValidAccessToken()`
- manejo basico de errores
- timeout de 15 segundos por intento para solicitudes normales y 90 segundos para cargas de archivos
- un reintento automatico para lecturas idempotentes ante errores transitorios
- cancelacion de solicitudes anteriores en flujos marcados como `latest`, como la busqueda del marketplace
- CRUD generico

Las escrituras (`POST`, `PUT`, `PATCH` y `DELETE`) no se reintentan automáticamente ante fallos de red. `AuthService.authenticatedRequest` permite renovar credenciales y repetir una petición tras un 401 explícito; las cargas reconstruyen el multipart y conservan su clave de creación.

Algunas rutas publicas usan llamadas sin token en servicios especificos.

## Formularios, archivos y contratos compartidos

- `BusinessFormController` compone los controladores de media, horarios, redes y transporte. En creación envía los adjuntos y datos relacionados admitidos a través de `BaseService.createDataWithFiles`.
- `CreationRequest` conserva una clave por borrador durante la vida del formulario. `UploadPreparation` prepara archivos con las herramientas de Flutter usando la política generada desde `contracts/media/policy.json`; API vuelve a validar su contenido y límites.
- `PurchaseCheckoutController` comparte el envío de comprobantes, consulta de condiciones, estado de envío y referencias de reintento entre monedas, suscripciones y alta de socio. Sus intentos no se recuperan después de cerrar o reiniciar la App.
- En Pedidos recibidos y Retiros del almacén, cancelar el ingreso de la clave solo cierra el diálogo y no solicita validar la entrega. Los campos de clave y motivo de rechazo usan el controlador interno de `TextField`, cuyo ciclo de vida incluye la animación de cierre del diálogo.
- `models/finance_contract.dart` se genera desde `contracts/finance/openapi.json`. Se modifica la fuente del contrato y se ejecuta `npm run contracts:generate` desde la raíz.
- `models/business_contract.dart` contiene el DTO de entrada, el enum de tipo de negocio y las validaciones/etiquetas generadas desde `contracts/business/openapi.json`. Los widgets de negocio y `BusinessFormController` los consumen; `BusinessModel` conserva la lectura compatible de respuestas y usa el DTO generado para serializar los campos de entrada.
- Los controles visuales permanecen en vistas/widgets, con su orden, temas y separación actuales. Agregar un campo nuevo requiere conectar su valor y su ubicación; el generador no construye layouts. Ver [contratos compartidos](../contracts/README.md).

Para cambios de campos y compatibilidad con clientes instalados, seguir la [guía de mantenimiento del monorepo](../Api/docs/01-architecture.md#formularios-y-mantenimiento-en-el-monorepo) y la [guía financiera](../Api/docs/10-finance-foundation.md).

## Rendimiento

Se optimizaron cargas que antes hacian llamadas por item:

- Exploracion general: imagenes por entidad via `/media/entities`.
- Extras de negocios: reviews via `/reviews/entities` y productos via `/products/businesses`.
- Productos propios y carrusel: imagenes de productos via `/media/entities`.
- Certificaciones: media de certificaciones via `/media/entities`.
- Certificaciones de varios negocios: `/certifications/businesses`.
- Favoritos y boosts: entidades por lote via `/businesses/batch`, `/events/batch` y `/tourist-places/batch`.
- Reseñas: perfiles publicos via `/users/batch` y avatars via `/media/entities`.
- Transporte asociado: rutas de varias lineas via `/transport-routes/lines`.
- Soporte para futuras listas/detalles agregados: `/opening-hours/entities`, `/entity-transport-relations/entities`, `/discounts/businesses` y `/social-links/businesses`.
- Asistencia a eventos: tickets via `/event-tickets`, emision QR via `/event-tickets/days/:ticketDayId/qr` y check-in via `/event-tickets/check-in`.

Pendientes recomendados si la app sigue lenta:

- Reemplazar `FutureBuilder` por categoria individual en listas largas por mapas precargados con `/categories/batch`.
- Agregar paginacion/filtros server-side en pantallas que hoy piden `getAll()`.
- Evaluar endpoints agregados para home/nearby si se necesita navegar sin pedir la entidad completa al tocar.

## Problemas Conocidos

- `flutter analyze` y `dart format` pueden quedarse colgados en algunos entornos Windows/OneDrive. Si ocurre, cerrar procesos `dart.exe` residuales y volver a intentar desde una terminal limpia.
- Hay claves cliente en archivos del repo. Las claves publicas de cliente pueden vivir en app, pero cualquier secreto de servidor debe quedarse fuera del repo.
- Algunas pantallas de detalle todavia combinan varias rutas por seccion; conviene evaluar endpoints agregados si siguen siendo lentas.

## Mantenimiento Al Cambiar La API

- Actualizar el servicio en `lib/services/`.
- Revisar controllers que consumen ese servicio.
- Confirmar que los nombres de query/body coincidan con Zod en la API.
- Regenerar los modelos cuando el cambio esté cubierto por un contrato compartido; para entidades sin generación, actualizar su modelo y formulario manualmente.
- Mantener opcionales o compatibles los campos nuevos mientras existan versiones instaladas que no los envíen.
- Actualizar esta guía o la guía funcional correspondiente cuando cambie su comportamiento, sin agregar una bitácora de cambios.
- Evitar loops de requests si existe endpoint batch.
- Correr `flutter analyze` y probar la pantalla afectada.
