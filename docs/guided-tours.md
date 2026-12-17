# Recorridos interactivos

Tinku incluye un centro de recorridos disponible en cualquier momento. La App ofrece 12 guías y Web 10; los pasos visibles dependen de la plataforma y del rol. Las burbujas resaltan controles de las pantallas existentes y permiten salir, continuar, volver al paso anterior y repetir desde el inicio.

## Acceso y alcance

En App se accede desde **Menú → Recorridos de Tinku**, **Ayuda** y **Ver guía** en los módulos conectados. El centro separa **Guías de esta sección** de **Otros recorridos** mediante `platforms.app.entryScreens`: un paso incidental que visita Cuenta no convierte al recorrido de negocios en la recomendación principal de Cuenta. En Web los recorridos se habilitan únicamente en las páginas del panel después de iniciar sesión: hay una entrada permanente, un acceso en el menú y **Ver guía** dentro de cada sección. La landing y las demás páginas públicas no muestran los recorridos, incluso con una sesión abierta.

Inicio ofrece una introducción una vez por cuenta/rol y plataforma. En App, los invitados tienen un ámbito propio por instalación; en Web se requiere una sesión. Visitar la landing no consume la invitación del panel. **Ahora no** o abandonar Inicio no completa el recorrido ni repite la invitación. La introducción sigue disponible en el centro.

| App | Web |
|---|---|
| Primeros pasos, Explorar, transporte y participación en eventos. | Primeros pasos en el panel según el rol de la sesión. |
| Organización de eventos, negocios, compras/retiros, publicaciones/ventas y almacenes. | Negocios, eventos, transporte y turismo según los accesos existentes. |
| Monedero, cuenta/notificaciones y administración. | Cuenta, revisiones/actualizaciones, categorías/configuración; usuarios y economía para máster. |

Las búsquedas resaltadas admiten interacción; confirmar con el teclado puede avanzar al siguiente paso. Los demás controles resaltados se bloquean durante la explicación. El motor navega entre pantallas de consulta y formularios existentes, sin enviarlos. Las compras, reservas, pagos, cargas de archivos, aprobaciones, cambios de stock y validaciones de entrega requieren sus operaciones normales fuera de la guía. Completar un recorrido significa haber terminado la explicación.

Los negocios y almacenes conservan las restricciones de titularidad y los permisos de API. Si falta un control por datos, estado o permisos, el motor espera y muestra `unavailableBody` sobre el estado vacío o la cabecera. Este texto **sustituye** la instrucción que no puede mostrarse: no afirma que se haya abierto un QR, formulario o acción inexistente. Si la pantalla no puede abrirse, pausa el recorrido. Cambiar de cuenta o navegar fuera del recorrido también lo pausa.

## Secciones que explica la App

| Recorrido | Pantallas y controles |
| --- | --- |
| Primeros pasos | Inicio, buscadores de Explorar y Marketplace, Mis compras, identificación de cuenta y acceso a las guías. Es una introducción, no reemplaza las guías detalladas. |
| Explorar | Filtros por tipo/categoría, buscador, mapa y una ficha real de los resultados; el contador no sustituye a la ficha. |
| Transporte | Selector de líneas, mapa con una línea existente seleccionada y acceso a detalles. La selección solo cambia la visualización. |
| Participar en eventos | Listado, ficha existente con fechas, cupo, precio y asistencia, calendario y sus fichas. La entrada depende de la reserva y de su vigencia. |
| Organizar eventos | Listado propio, información, fechas, ubicación, imágenes y envío del formulario; sección Asistentes y botón de validación de un evento administrado. |
| Negocios | Listado, información básica, mapa, horarios, imágenes y Guardar del formulario; accesos de presencia comercial. |
| Comprar y retirar | Catálogo, filtros, ficha de producto existente, pantalla de cantidad/modalidades/total, seguimiento de un pedido y QR de un retiro listo y vigente. |
| Publicar y entregar | Publicaciones, acceso a publicar, botón de preparación de un pedido pendiente, foto opcional o constancia guardada y validación de la tienda. |
| Almacenes | Pestaña Solicitudes, inventario y pantalla **Pedidos para retirar del almacén**, con botón para marcar listo y constancia opcional del producto; distinta de las ventas de tienda. |
| Monedero | Tarjeta de saldo cargado, accesos, últimos movimientos y solicitud de retiro. |
| Cuenta | Tarjeta de identificación, botón de edición, presencia y catálogo según rol, y avisos existentes. |
| Administración | Resumen, sección administrativa y una solicitud de negocio pendiente, si existe. |

Las pantallas de ejemplo de evento y producto consultan registros de la API del entorno activo; no generan datos. Dentro de un recorrido se reutiliza el mismo ejemplo cuando se vuelve a su pantalla. La compra reutiliza el widget de preparación normal en modo de consulta: **Confirmar compra** permanece deshabilitado, incluso al retirar una burbuja. Las guías de formularios no rellenan ni envían campos. Al salir se retiran las rutas abiertas por la guía y se conservan las pantallas previas.

Las burbujas admiten texto ampliado y mantienen sus botones fuera del área de texto desplazable. El texto, las superficies claras y los controles del recorrido tienen colores explícitos para conservar el contraste; la invitación de Web no hereda el texto claro del modo oscuro del navegador. En App anuncian el recorrido al lector de pantalla y los pasos informativos excluyen del árbol accesible las acciones de fondo. Web mantiene foco visible, cierre por teclado y respeta la preferencia de movimiento reducido.

## Arquitectura

`contracts/guides/catalog.json` es la fuente del catálogo: identificadores, versiones, textos, plataformas, roles de presentación, pantallas de entrada y pasos. Cada paso nombra una pantalla y un objetivo semántico. Los identificadores no ejecutan código ni expresan rutas externas. La variante App puede definir `version` para renovar su progreso sin reiniciar las guías de Web; de lo contrario utiliza la versión general. `contracts/guides/generate.cjs` valida y genera `App/lib/models/guides_catalog.dart` y `Web/src/generated/guides-catalog.js`.

En Flutter, `GuideController` coordina las pantallas, anclas, ShowCaseView y avance. `GuideTarget` relaciona el objetivo semántico con su widget y mantiene separadas la clave del elemento renderizado y la del motor. Si una recarga desmonta temporalmente el objetivo, el controlador espera su nueva instancia y restaura la burbuja sin reiniciar la pantalla. `GuideHost` registra el motor y sincroniza la identidad. El centro está en `views/support/guides_page.dart`. `guideRoutes` mantiene las rutas locales. La navegación conserva las pantallas previas y retira únicamente las pantallas abiertas por el recorrido al salir o terminar, evitando acumularlas al repetirlo.

`GuideTarget.available` impide resaltar datos que todavía se están cargando. `GuidePreparation` permite revelar una pestaña de consulta o seleccionar una línea de transporte existente antes de buscar el objetivo; no debe guardar, cobrar, generar entradas ni validar códigos. `views/support/guide_examples.dart` resuelve eventos existentes y `MarketplaceGuideExample` resuelve productos y modalidades usando servicios normales. Sus ejemplos se guardan solo en memoria, separados por recorrido e identidad. `resolvedTargetId` permite verificar si se mostró el objetivo solicitado o una explicación de indisponibilidad.

En Web, `useGuidedTour` coordina Driver.js, Next.js y la cancelación de pasos pendientes. `GuidesProvider` ofrece el centro, la invitación y los accesos, y se monta dentro de `ProtectedRoute` solo para páginas con `Component.auth`. Salir a una página pública o cerrar sesión desmonta el motor; el paso ya guardado queda disponible para continuar al regresar al panel. `config/guides.js` traduce pantallas a rutas autorizadas y objetivos a atributos `data-guide`. Driver.js se importa al iniciar una guía en el navegador y sus estilos se incluyen en `_app.jsx`. Los textos se escapan antes de pasarlos al HTML de la burbuja.

Web bloquea el inicio de un recorrido que cambiaría de sección si hay un formulario editado o un diálogo de formulario abierto. Una búsqueda de consulta no se considera un borrador. Los eventos de edición marcan el formulario y un reset elimina esa marca; cerrar/desmontar el formulario también la descarta. Los roles del catálogo sirven para presentar contenido. La autorización de las operaciones y los datos sigue perteneciendo a la API.

## Progreso local

`GuideProgressService` usa SharedPreferences en Flutter; `guideProgressService.js` usa localStorage en Web. Las claves separan plataforma, cuenta/rol, identificador y versión de guía. Guardan únicamente estado e identificador del paso; no contienen tokens, contraseñas, formularios ni claves/QR de pedidos. Los estados son `not_started`, `in_progress` y `completed`.

Se guarda el paso antes de mostrarlo. Cerrar conserva `in_progress`; **Finalizar** en el último paso marca `completed`. Si el paso guardado ya no existe, comienza desde el inicio. Una versión nueva dispone de progreso propio. Las preferencias corruptas se ignoran y, si el almacenamiento falla, se usa memoria durante la sesión.

El progreso no se sincroniza entre dispositivos. Borrar los datos de la aplicación o del navegador puede eliminarlo. Esta implementación no requiere endpoints, migraciones ni variables de entorno adicionales.

## Mantenimiento

1. Actualizar la variante de App o Web en `catalog.json`, conservando identificadores estables. En App mantener `entryScreens` con las secciones propias del módulo y usar su versión de plataforma para renovar solo ese progreso.
2. Conectar el objetivo mediante `GuideTarget` en Flutter o `data-guide` en Web. Mantener rutas y selectores en el adaptador local.
3. Limitar los pasos interactivos a búsquedas de consulta; evitar habilitar controles que guarden o cobren.
4. Ejecutar `npm run contracts:generate` y `npm run contracts:check` desde la raíz. No editar ni formatear las salidas generadas a mano.
5. Verificar roles, invitados, datos vacíos, cierre/reanudación, navegación, texto ampliado y ausencia de escrituras comerciales. Actualizar documentación junto con los cambios funcionales.

## Verificación

`App/test/guides_test.dart` cubre catálogo, ámbitos de progreso, invitación única, preferencias corruptas, salida/reanudación/finalización, bloqueo de un botón real, controles accesibles y exclusión de acciones de fondo, recuperación del resaltado al recargar resultados, burbujas a 320 px con texto al 200 % y navegación del motor por rol sobre pantallas de prueba.

`guides_real_screens_test.dart` comprueba los controles reales de Cuenta en ambas disposiciones, las modalidades y total del widget de compra sin posibilidad de confirmar, catálogo vacío y seguimiento/QR de pedidos vigentes o vencidos. `guides_screen_regressions_test.dart` cubre el cierre de Inicio, descuentos y transporte con peticiones pendientes, filtros horizontales con texto ampliado y recomendaciones por módulo en el centro de ayuda. `Web/tests/guides.test.cjs` conserva la cobertura de roles, rutas, progreso y protección de formularios.

### Revisión en Android con la base local

`App/tool/review_guides_local.dart` es un ejecutor de revisión independiente de `lib/main.dart`. Utiliza los providers, rutas, widgets y servicios reales de la App. Recorre las guías de invitado, usuario, socio, administrador y máster, comprueba el objetivo resuelto, avanza/finaliza y ejercita volver, salir y continuar. Su progreso usa claves con prefijo `review.` para no marcar completadas las guías normales ni consumir la invitación. Guarda `guide-review.json` en el directorio privado de soporte de la app y emite eventos `GUIDE_QA` para sincronizar capturas con ADB.

El ejecutor rechaza compilaciones que no sean debug y APIs que no sean loopback en el puerto 3003. Su cliente bloquea escrituras comerciales; solo admite consultas, autenticación y contadores de vistas. No inicializa servicios de pago o push. No debe distribuirse como APK de producción.

Con API y PostgreSQL locales preparados y las cuentas demo disponibles:

```bash
adb reverse tcp:3003 tcp:3003
flutter run -d <dispositivo> --target tool/review_guides_local.dart --dart-define-from-file=<archivo-local-ignorado.json>
```

El archivo JSON local debe incluir `API_BASE_URL` con valor `http://127.0.0.1:3003`, `GUIDE_REVIEW_PASSWORD` con la contraseña demo y los defines cliente habituales. `GUIDE_REVIEW_ROLES` permite seleccionar roles separados por coma; `GUIDE_REVIEW_GUIDES` permite repetir solo módulos concretos por identificador. Las credenciales y el APK de revisión no se guardan en Git. Si el dispositivo ya tiene una app firmada de otra forma, no desinstalarla ni borrar sus datos automáticamente: usar una compilación de revisión firmada de forma compatible o un dispositivo de pruebas.

La API local debe ejecutarse con `DATABASE_URL` de loopback y `NODE_ENV=development`. Para una pasada intensiva de todos los roles puede aumentarse `RATE_LIMIT_MAX` **solo en el proceso local de revisión**; no cambiar la política productiva para adaptar una prueba. Un 429, un error de carga y una colección vacía deben distinguirse al revisar resultados. Los escenarios con reservas, retiros vigentes y almacenes se preparan fuera del ejecutor; los pedidos vencidos o cancelados no sirven para verificar un QR habilitado.

Los tests de widgets no ejercitan Google Maps o cámara reales. La pasada en Android comprueba las pantallas y mapas nativos; la cámara, pagos y validaciones de entrega no se ejecutan al recorrer una guía. Al terminar debe retirarse el ejecutor e instalarse el punto de entrada normal de la App.
