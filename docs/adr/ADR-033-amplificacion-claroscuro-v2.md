# ADR-033 · Amplificación de Claroscuro v2

- **Estado**: aceptado (implementación en curso en el S6)
- **Fecha**: 2026-11
- **Sprint**: S6

## Contexto

El 30/11/2026 el autor pidió mejorar el diseño de toda la SPA, en escritorio y en teléfono, con
animación, navegación e inicio «muy simples». El diseño del ADR-031 está en implementación y el
inicio sigue siendo una lista de tareas sin cifras de cartera; la barra superior desplazable del
personal en el teléfono esconde destinos.

## Decisión

Se amplifica Claroscuro v2 dentro del mismo mundo visual (`apps/web/DESIGN.md`):

- **Sin modo oscuro:** la paleta de ADR-030 no cambia.
- **Inicio con indicadores reales:** gráficos propios en SVG y CSS, sin librería de gráficos. Los
  datos salen de `GET /indicadores` (personal) y `GET /mis-indicadores` (cliente), HU-30.
- **Teléfono del personal:** barra inferior con Inicio, Pagos, Pólizas, Cartera y «Más» (hoja
  inferior), en lugar de la barra superior desplazable; la cabecera es fija en todo ancho.
- **Movimiento fluido y rápido:** View Transitions nativas entre rutas, menos de 400 ms y
  desactivadas con `prefers-reduced-motion`.

El ADR-031 sigue vigente en lo que no contradice a este.

## Alternativas descartadas

- **Modo oscuro:** duplica la paleta y las pruebas de contraste sin que el trabajo lo pida.
- **recharts:** unos 100 KB más en el paquete y es difícil dejarlo en la marca.
- **Solo tareas, sin gráficos:** el inicio no respondería cuánto se cobró ni cuánto falta.
- **Barra superior desplazable:** oculta destinos y obliga a deslizar para llegar a ellos.
- **Movimiento sobrio (sin transiciones entre rutas):** la navegación se sentiría cortada.

## Consecuencias

- «The Task First Rule» admite gráficos que respondan una pregunta de trabajo y lleven a su lista.
- Dependencias nuevas: ninguna; los enlaces llevan `viewTransition`.
- Los e2e cambiaron de textos: saludo por la hora en lugar de «Hola,» para el personal, «Validar
  pagos» y el historial del portal condensado.
- El inicio depende de `GET /indicadores` y `GET /mis-indicadores`, trabajo del API en curso.
