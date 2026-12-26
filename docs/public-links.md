# Enlaces públicos y QR

## Uso actual

Las fichas públicas de negocios/servicios, eventos, lugares turísticos y
publicaciones del marketplace tienen un enlace permanente por tipo e ID:

| Tipo | Ruta pública | Identificador |
| --- | --- | --- |
| Negocio o servicio | `/p/business/123` | Negocio |
| Evento | `/p/event/123` | Evento |
| Lugar turístico | `/p/place/123` | Lugar turístico |
| Producto | `/p/product/123` | **Publicación**, no producto de catálogo |

En App, el botón **Compartir enlace o QR** de la ficha permite compartir el enlace
con las aplicaciones del teléfono, copiarlo o compartir el QR como PNG. El PNG
incluye margen blanco para facilitar su lectura e impresión. Las fichas de
captación aprobadas ofrecen el mismo acceso con el ID del negocio publicado.

En Web, las tarjetas públicas elegibles y las captaciones aprobadas llevan a la
ficha pública, donde se puede compartir el enlace o descargar el QR. Esta página
es accesible sin sesión, muestra información e imágenes públicas, metadatos para
previsualización en redes, un botón para abrir la app y la descarga de Android.
No confirma compras ni modifica registros. Las acciones comerciales continúan
en la App con su autenticación y reglas existentes.

El QR contiene el mismo enlace HTTPS. No contiene credenciales ni permisos. Los
QR de entradas/asistencia y de retiro del marketplace conservan sus flujos,
caducidades y validaciones; no son enlaces de difusión pública.

## Contrato y componentes

`config/domains.json` sigue siendo la fuente de dominios. La fuente de tipos,
ruta, esquema nativo, paquete y certificados públicos de firma es
`contracts/public-links/policy.json`. Ejecutar desde la raíz:

```bash
node contracts/generate.cjs
node contracts/generate.cjs --check
```

Se generan constantes de API/Web/App y
`Web/public/.well-known/assetlinks.json`. Android lee el mismo origen y política
en Gradle para completar los filtros del manifest. No se guarda una tabla de QR
ni se requiere una migración de base de datos.

La API expone `GET /public-links/:type/:id`, sin sesión. Devuelve `type`, `id`,
`data` (proyección permitida para la vista), `images`, `title`, `description`,
`address` y `url`. Reutiliza las consultas públicas existentes de negocios,
eventos y turismo; la publicación utiliza los filtros del catálogo público
(incluida la elegibilidad de entrega). La respuesta no varía por token o rol:
un administrador tampoco obtiene un borrador mediante esta ruta.

Se excluyen NIT, documentos de captación/reclamos, comprobantes, datos de pedidos
y claves de retiro. Las imágenes proceden de multimedia de la entidad, de tipo
imagen y con URL HTTPS. Las fichas retiradas, pausadas o no públicas devuelven
404; los errores temporales permiten reintentar. Las respuestas de ficha y su
HTML usan `no-store` para volver a comprobar disponibilidad en cada consulta.

`PublicLinksService` recibe el enlace inicial y los enlaces con la App abierta
mediante `app_links`. Valida origen, tipo e ID; espera a que termine la
restauración de sesión y esté lista la navegación (incluidas las pantallas de
acceso si la App ya estaba abierta). `PublicLinkPage`
resuelve primero la proyección pública y reutiliza las pantallas de detalle
existentes. `PublicEntityShareButton` concentra la interfaz de compartir/QR,
reutilizando `qr_flutter` y el panel nativo de `share_plus`.

## Publicación y plataformas

Para utilizarlo en producción se publican **API y Web**, y se instala el nuevo
APK. No basta con actualizar solamente el servidor: los APK anteriores no
contienen los filtros ni el receptor de enlaces.

En Android, el dominio HTTPS debe servir `/.well-known/assetlinks.json` sin
autenticación y el certificado debe coincidir con el APK instalado. La huella
incluida corresponde al certificado verificado del APK release disponible en
este repositorio local; nunca se usa el certificado debug como firma productiva.
Si cambia la firma, se actualiza la política y se regenera antes de publicar.
El empaquetado de Android también comprueba que la firma esté incluida en la política.
Si Google Play firma con otro certificado, también hay que incluir su huella.
La decisión final de abrir enlaces depende de la verificación y las preferencias
de Android. El botón **Abrir en la app** ofrece además el esquema
`tinku://p/business/123`.

iOS tiene registrado ese esquema nativo y conserva el respaldo Web. Los enlaces
HTTPS universales de iOS requieren configurar el equipo de firma, Associated
Domains y `apple-app-site-association`; el proyecto no tiene un equipo de firma
configurado, por lo que esta asociación iOS no se presenta como habilitada.

Los enlaces compartidos por una compilación local siguen apuntando al dominio
público. Un ID existente únicamente en la base local no tendrá ficha en la Web
productiva. La App local consulta su `API_BASE_URL`; para revisar una ficha local
se puede abrir el esquema nativo con ese ID en la compilación local.

Referencias: [Flutter y enlaces profundos](https://docs.flutter.dev/ui/navigation/deep-linking),
[app_links](https://pub.dev/packages/app_links/versions/6.4.1) y
[share_plus](https://pub.dev/packages/share_plus/versions/11.1.0).
