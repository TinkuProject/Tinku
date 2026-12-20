# Turismo: descubrimiento por intereses

Las etiquetas se almacenan en `tags` y se vinculan mediante `tourist_place_tags`.
Además de describir un lugar, permiten buscar y descubrir destinos relacionados.
No se reemplazan las categorías: una categoría organiza el tipo de lugar y las
etiquetas describen intereses como naturaleza, historia o miradores.

## App

En Explorar → Lugares se muestran hasta 24 intereses con destinos disponibles,
ordenados por cantidad de lugares, nombre e identificador. Los conteos consideran
la búsqueda y categoría actuales, antes de seleccionar una etiqueta. No son
estadísticas de popularidad ni visitas. La selección de un interés se puede combinar
con categoría y texto; admite un interés seleccionado y permite quitarlo.

La búsqueda encuentra nombre, descripción o etiquetas. `mirador` encuentra texto
parcial; `#mirador` exige esa etiqueta completa. Mayúsculas, tildes y el prefijo
`#` almacenado en una etiqueta no cambian la coincidencia. No se aplica búsqueda
difusa ni se interpretan varias etiquetas en una sola cadena.

Las tarjetas muestran hasta tres etiquetas activas. Tocarlas limpia búsqueda y
categoría y abre los destinos de ese interés en la misma vista. Desde el detalle,
tocar una etiqueta abre Explorar con el interés seleccionado, disponible también
para visitantes. Resultados, total, paginación y marcadores comparten la consulta
del servidor; no se filtra únicamente la página descargada.

## Web

El panel administrativo de turismo combina estado, texto y una etiqueta. Sus
etiquetas de tarjeta/detalle filtran la lista y limpian el texto. A diferencia de la
exploración pública, el panel conserva la consulta administrativa de lugares
activos e inactivos; no se crea una nueva página pública en la landing. La búsqueda
local del panel también incluye dirección y categoría.

## API y base de datos

`GET /explore/feed` conserva la respuesta existente y agrega:

- `tag_id`: identificador positivo de etiqueta; limita el feed a turismo.
- `tourist_tags`: `{id, name, place_count}[]`, hasta 24 intereses disponibles.
- `tourist_place_tags`: mapa de identificador de lugar a `{id, name}[]`.

Ejemplos: `/explore/feed?type=tourist_place&q=historia`,
`/explore/feed?type=tourist_place&q=%23mirador` y
`/explore/feed?type=tourist_place&tag_id=12&category_id=3`.
El símbolo `#` debe codificarse como `%23` al construir una URL; los clientes usan
parámetros codificados, no fragmentos de URL.

Solo los lugares activos y las etiquetas activas participan del descubrimiento
público. Las consultas usan parámetros SQL, comparten condiciones entre listado
y conteo y evitan duplicados con `EXISTS`. El orden es fecha de creación e ID
descendentes para mantener la paginación estable ante fechas iguales.

La migración `0041_tourist_tag_discovery.sql` agrega el índice inverso
`(tag_id, tourist_place_id)`; no cambia nombres ni fusiona etiquetas existentes.
Los nombres históricos equivalentes por mayúsculas/tildes siguen teniendo IDs
distintos: la búsqueda por texto los encuentra, mientras un filtro por ID selecciona
la etiqueta concreta. La administración debe reutilizar etiquetas existentes al
clasificar contenido. Las imágenes continúan utilizando Firebase.
