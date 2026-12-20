# Visibilidad de negocios

## Dónde se aplica

La API ordena por reputación los negocios y servicios públicos de `GET /explore/feed`, `GET /businesses` y `GET /businesses/category/:categoryId`. Solo participan negocios activos y validados. Las consultas administrativas que incluyen contenido no público conservan su orden de gestión.

La búsqueda por nombre, el tipo y la categoría se aplican antes de paginar. El orden se calcula en PostgreSQL sobre el conjunto filtrado completo. App conserva ese orden y la pantalla por categoría consulta todas sus páginas. Las consultas por IDs conservan su finalidad de recuperar entidades, sin prometer un orden de descubrimiento.

Los resultados de cercanía siguen ordenados por distancia; eventos, lugares turísticos y productos no adoptan la puntuación de negocios. El panel Web consume la API sin mantener una fórmula propia.

## Cómo se calcula

Se utilizan las reseñas visibles del negocio, con una sola reseña por usuario y entidad (índice único `uniq_user_review`). Las reseñas ocultas/eliminadas y las del titular actual no participan del promedio público ni del orden. La API rechaza crear o editar una reseña sobre el negocio propio con HTTP 403. El historial de esas reseñas se conserva para gestión.

La puntuación interna es:

```text
visibilidad = (suma de estrellas + 5 × 3) / (cantidad de reseñas + 5)
```

Se parte de cinco observaciones neutrales de tres estrellas para moderar muestras pequeñas. Un negocio sin reseñas comienza en 3; su interfaz muestra que no tiene reseñas, nunca tres estrellas ficticias. El valor mostrado al público sigue siendo el promedio real, redondeado a un decimal. La puntuación interna no se expone como una calificación.

| Reseñas reales | Promedio mostrado | Puntuación interna aproximada |
| --- | --- | --- |
| Ninguna | Sin reseñas | 3,00 |
| Una de 5 estrellas | 5,0 | 3,33 |
| Veinte con promedio 4,5 | 4,5 | 4,20 |
| Veinte de 1 estrella | 1,0 | 1,40 |

Se ordena por puntuación descendente; en empate, por creación más reciente y luego ID descendente. Una peor valoración reduce la posición, sin retirar el negocio del catálogo. No se garantiza una posición fija ni una cantidad de vistas. Cambiar, eliminar o moderar una reseña, o cambiar el titular, actualiza el cálculo en la siguiente consulta; no hay un proceso periódico ni una puntuación enviada por el cliente.

## Relación con Impulsar

Impulsar mantiene el cargo por día en Tinkus y la vigencia existentes. Da exposición adicional en el área de destacados mientras el impulso está activo. No modifica estrellas, reseñas ni la puntuación de Explorar, y no garantiza ventas o vistas. App explica esta diferencia tanto al crear un impulso como en destacados.

## Implementación y operación

- `Api/database/migrations/0037_business_visibility.sql`: índice de reseñas visibles y vistas `public_business_reviews` y `public_business_discovery`. Se aplica tanto a instalaciones nuevas como a actualizaciones, despu?s del esquema base.
- `ReviewsDAO`: obtiene las reseñas públicas de negocios desde la misma fuente que utiliza el cálculo.
- `BusinessesDAO`: aplica los filtros, el orden y la paginación de descubrimiento en la base de datos. Los modelos y las respuestas de negocios mantienen sus campos anteriores.
- `ReviewsService`: bloquea las autorreseñas de negocios en creación y edición.
- App: respeta el orden del servidor, explica el criterio y elimina valoraciones almacenadas en memoria al recargar Explorar.

En desarrollo, ejecutar `npm run db:migrate` desde `Api/` antes de usar esta versión. El despliegue de API aplica la migración mediante el flujo habitual de Actions. No se requieren tareas programadas ni variables de entorno nuevas.

Los factores neutrales se mantienen en SQL: cualquier ajuste futuro debe hacerse mediante una nueva migración, actualizar `01-db.sql` y esta guía. La reputación actual no certifica compras o visitas reales: prevenir cuentas coordinadas o incorporar reseñas verificadas requiere un mecanismo adicional.
