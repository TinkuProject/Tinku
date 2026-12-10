# Recorridos interactivos

Tinku incluye un centro de recorridos disponible en cualquier momento. La App ofrece 12 guías y Web 10; los pasos visibles dependen de la plataforma y del rol. Las burbujas resaltan controles de las pantallas existentes y permiten salir, continuar, volver al paso anterior y repetir desde el inicio.

## Acceso y alcance

En App se accede desde **Menú → Recorridos de Tinku**, **Ayuda** y **Ver guía** en los módulos conectados. En Web los recorridos se habilitan únicamente en las páginas del panel después de iniciar sesión: hay una entrada permanente, un acceso en el menú y **Ver guía** dentro de cada sección. La landing y las demás páginas públicas no muestran los recorridos, incluso con una sesión abierta. El centro prioriza las guías de la sección desde la que se abrió.

Inicio ofrece una introducción una vez por cuenta/rol y plataforma. En App, los invitados tienen un ámbito propio por instalación; en Web se requiere una sesión. Visitar la landing no consume la invitación del panel. **Ahora no** o abandonar Inicio no completa el recorrido ni repite la invitación. La introducción sigue disponible en el centro.

| App | Web |
|---|---|
| Primeros pasos, Explorar, transporte y participación en eventos. | Primeros pasos en el panel según el rol de la sesión. |
| Organización de eventos, negocios, compras/retiros, publicaciones/ventas y almacenes. | Negocios, eventos, transporte y turismo según los accesos existentes. |
| Monedero, cuenta/notificaciones y administración. | Cuenta, revisiones/actualizaciones, categorías/configuración; usuarios y economía para máster. |

Las búsquedas resaltadas admiten interacción; confirmar con el teclado puede avanzar al siguiente paso. Los demás controles resaltados se bloquean durante la explicación. El motor navega entre pantallas de consulta. Las compras, reservas, pagos, cargas de archivos, aprobaciones, cambios de stock y validaciones de entrega requieren sus operaciones normales fuera de la guía. Completar un recorrido significa haber terminado la explicación.

Los negocios y almacenes conservan las restricciones de titularidad y los permisos de API. Si falta un control por datos, estado o permisos, el motor espera y luego presenta una explicación sobre la cabecera. Si la pantalla no puede abrirse, pausa el recorrido. Cambiar de cuenta o navegar fuera del recorrido también lo pausa.

Las burbujas admiten texto ampliado y mantienen sus botones fuera del área de texto desplazable. El texto, las superficies claras y los controles del recorrido tienen colores explícitos para conservar el contraste; la invitación de Web no hereda el texto claro del modo oscuro del navegador. En App anuncian el recorrido al lector de pantalla y los pasos informativos excluyen del árbol accesible las acciones de fondo. Web mantiene foco visible, cierre por teclado y respeta la preferencia de movimiento reducido.

## Arquitectura

`contracts/guides/catalog.json` es la fuente del catálogo: identificadores, versiones, textos, plataformas, roles de presentación y pasos. Cada paso nombra una pantalla y un objetivo semántico. Los identificadores no ejecutan código ni expresan rutas externas. `contracts/guides/generate.cjs` valida y genera `App/lib/models/guides_catalog.dart` y `Web/src/generated/guides-catalog.js`.

En Flutter, `GuideController` coordina las pantallas, anclas, ShowCaseView y avance. `GuideTarget` relaciona el objetivo semántico con su widget y mantiene separadas la clave del elemento renderizado y la del motor. Si una recarga desmonta temporalmente el objetivo, el controlador espera su nueva instancia y restaura la burbuja sin reiniciar la pantalla. `GuideHost` registra el motor y sincroniza la identidad. El centro está en `views/support/guides_page.dart`. `guideRoutes` mantiene las rutas locales. La navegación conserva las pantallas previas y retira únicamente las pantallas abiertas por el recorrido al salir o terminar, evitando acumularlas al repetirlo.

En Web, `useGuidedTour` coordina Driver.js, Next.js y la cancelación de pasos pendientes. `GuidesProvider` ofrece el centro, la invitación y los accesos, y se monta dentro de `ProtectedRoute` solo para páginas con `Component.auth`. Salir a una página pública o cerrar sesión desmonta el motor; el paso ya guardado queda disponible para continuar al regresar al panel. `config/guides.js` traduce pantallas a rutas autorizadas y objetivos a atributos `data-guide`. Driver.js se importa al iniciar una guía en el navegador y sus estilos se incluyen en `_app.jsx`. Los textos se escapan antes de pasarlos al HTML de la burbuja.

Web bloquea el inicio de un recorrido que cambiaría de sección si hay un formulario editado o un diálogo de formulario abierto. Una búsqueda de consulta no se considera un borrador. Los eventos de edición marcan el formulario y un reset elimina esa marca; cerrar/desmontar el formulario también la descarta. Los roles del catálogo sirven para presentar contenido. La autorización de las operaciones y los datos sigue perteneciendo a la API.

## Progreso local

`GuideProgressService` usa SharedPreferences en Flutter; `guideProgressService.js` usa localStorage en Web. Las claves separan plataforma, cuenta/rol, identificador y versión de guía. Guardan únicamente estado e identificador del paso; no contienen tokens, contraseñas, formularios ni claves/QR de pedidos. Los estados son `not_started`, `in_progress` y `completed`.

Se guarda el paso antes de mostrarlo. Cerrar conserva `in_progress`; **Finalizar** en el último paso marca `completed`. Si el paso guardado ya no existe, comienza desde el inicio. Una versión nueva dispone de progreso propio. Las preferencias corruptas se ignoran y, si el almacenamiento falla, se usa memoria durante la sesión.

El progreso no se sincroniza entre dispositivos. Borrar los datos de la aplicación o del navegador puede eliminarlo. Esta implementación no requiere endpoints, migraciones ni variables de entorno adicionales.

## Mantenimiento

1. Actualizar la variante de App o Web en `catalog.json`, conservando identificadores estables. Incrementar la versión si se necesita un recorrido independiente del progreso anterior.
2. Conectar el objetivo mediante `GuideTarget` en Flutter o `data-guide` en Web. Mantener rutas y selectores en el adaptador local.
3. Limitar los pasos interactivos a búsquedas de consulta; evitar habilitar controles que guarden o cobren.
4. Ejecutar `npm run contracts:generate` y `npm run contracts:check` desde la raíz. No editar ni formatear las salidas generadas a mano.
5. Verificar roles, invitados, datos vacíos, cierre/reanudación, navegación, texto ampliado y ausencia de escrituras comerciales. Actualizar documentación junto con los cambios funcionales.

## Verificación

`App/test/guides_test.dart` cubre catálogo, ámbitos de progreso, invitación única, preferencias corruptas, salida/reanudación/finalización, bloqueo de un botón real, controles accesibles y exclusión de acciones de fondo, recuperación del resaltado al recargar resultados, burbujas a 320 px con texto al 200 % y navegación de todos los recorridos por rol sobre pantallas de prueba. `Web/tests/guides.test.cjs` cubre roles, rutas permitidas, persistencia, invitación, protección de formularios y escape de textos. La revisión visual complementa las pruebas; los tests de widgets no ejercitan Google Maps, cámara ni pagos nativos reales.
