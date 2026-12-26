# Estados de espera

## App

La animación está centralizada en el **componente existente**
`App/lib/widgets/common/loaders/app_loader.dart`. No se incorpora otro componente
de carga. Los cambios de icono, duración, halo, opacidad o color se hacen allí.

| Situación | Uso |
| --- | --- |
| Carga inicial o bloqueo durante una operación | `AppLoader(message: 'Cargando...')` |
| Sección de una pantalla | `AppLoader(fullscreen: false, message: 'Cargando...')` |
| Botón, paginación, miniatura | `AppLoader(fullscreen: false, compact: true)` |
| Actualizar arrastrando una lista | `AppLoader.refreshable(onRefresh: cargar, child: lista)` |

`compact` conserva el icono y la animación, con tamaño ajustable y mensaje para
accesibilidad. Puede recibir `color`; en controles pequeños hereda el color de
icono del contexto para conservar contraste en botones. La animación respeta
movimiento reducido y `TickerMode`; los mensajes completos admiten desplazamiento
en espacios reducidos. Las páginas estáticas no muestran esperas artificiales.

`LoadingButton`, `SubmitButton`, `LoadingOverlay`, `AnimatedRefreshIcon` y
`NetworkImageWithLoader` reutilizan `AppLoader`. Se conservan sus interfaces y su
responsabilidad: botón, bloqueo o imagen; no mantienen una animación independiente.
El icono de actualizar espera la solicitud real. El arrastre usa la detección
de gestos de `RefreshIndicator.noSpinner` y dibuja la espera con `AppLoader`.
El callback de actualización debe devolver el Future de la carga.

Los únicos indicadores lineales conservados representan **progreso medible**:
capacidad de un evento y pasos del editor de publicación. No son esperas
indeterminadas. No se reemplazan mapas, interfaces de proveedores ni el inicio
nativo de Android por una animación Flutter.

La revisión incluye cargas iniciales, secciones, paginación, envíos y componentes
compartidos. Se añadieron indicadores donde solo había texto de espera, incluido
guardar perfil, accesos y preferencias, recuperar pagos y enviar a almacén.
Turismo distingue carga, error y ausencia de imágenes/etiquetas/horarios, ofrece
reintentos y mantiene utilizable la ficha ante un error de multimedia. La carga
inicial de categorías del formulario tiene estado de error y reintento. Monedero
y transacciones distinguen ausencia de sesión de carga; el saldo deja de mostrar
una espera indefinida ante un error.

## Web

La animación común está en `Web/src/components/Loader.jsx`, con modalidades de
overlay, contenido y compacto, mensaje accesible y respeto de movimiento reducido.
El `Spinner.jsx` existente ahora delega en `Loader`: ambos accesos cambian su
animación desde un único archivo. La restauración de sesión, los componentes
que ya usaban Loader/Spinner, las bandejas de registradores y los nuevos controles
de compartir utilizan esta implementación.

La Web todavía combina ese componente con mensajes de carga de tablas,
notificaciones `toast.loading` e iconos de acciones puntuales con `animate-spin`
(por ejemplo, Dashboard, gestión de eventos, revisiones y configuración). También
hay formularios y tablas que indican carga solo con texto. La revisión
no convierte todos esos formularios ni modifica su lógica. Para extender la
centralización Web se debe usar `Loader overlay={false}` o `compact`, conservar
los bloqueos propios de cada formulario y separar error/resultado vacío de carga.

## Alcance de la revisión

El inventario siguiente registra cada archivo de vista móvil y el componente
que presenta sus esperas, directamente o mediante sus widgets. Es una revisión
estática del código; una compilación o este inventario no sustituyen una prueba
visual de todas las pantallas en un teléfono.


### Inventario móvil (65 archivos de vista)

| Vista en App/lib/views | Presentación de espera |
| --- | --- |
| `auth/email_verification_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `auth/password_recovery_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `boost/all_boosts.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `boost/list_my_boosts.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/admin_business_claims_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/admin_pending_businesses_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/business_analytics_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/business_claim_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/business_detail.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/business_form.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/certifications/certification_form.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/certifications/list_my_certifications.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/discount/discount_form.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/discount/list_my_discounts.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/list_my_business.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/products/list_my_products.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `business/products/product_form.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `category/business_by_category.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/admin_pending_events_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/all_events.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/event_detail.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/event_form.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/list_my_events.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `event/my_calendar.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `explore/explore.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `home.dart` | AppLoader de ubicación; BoostsSection, DiscountsSection, NearbySection y CategoryList |
| `home/role_home_dashboard.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `login.dart` | AuthPrimaryButton y AuthGoogleButton en auth_design.dart |
| `marketplace/admin_pending_warehouses_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `marketplace/marketplace_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `marketplace/marketplace_sales_orders_page.dart` | sales_orders_workspace.dart; inicial, acciones y paginación |
| `marketplace/my_marketplace_orders_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `marketplace/my_marketplace_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `marketplace/publication_editor_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `marketplace/warehouses_page.dart` | warehouse_workspace.dart y formularios compartidos; carga y envíos |
| `register.dart` | AuthPrimaryButton y AuthGoogleButton en auth_design.dart |
| `registrars/account_management_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `registrars/business_registrations_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `registrars/registrar_team_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `reviews/manage_reviews_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `reviews/review_moderation_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `shared/public_link_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `splash_screen.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `support/about_us.dart` | Contenido estático; sin espera de red propia |
| `support/guide_examples.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `support/guides_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `support/help.dart` | Contenido estático y acceso al centro de guías; sin espera propia |
| `touristPlaces/tourist_place_detail.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `touristPlaces/tourist_place_form_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `touristPlaces/tourist_places_list.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `transport/public_transport_routes_page.dart` | Componentes compartidos del módulo; sin animación propia |
| `user/become_partner_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/change_password.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/edit_profile.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/favourite.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/menu.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/notification.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `user/reminder_preferences_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/admin_cashout_requests_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/balance.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/buy_coins_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/cashout_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/charging_point.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/subscriptions_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
| `wallet/transactions_page.dart` | AppLoader directo; botones/componentes compartidos cuando corresponde |
