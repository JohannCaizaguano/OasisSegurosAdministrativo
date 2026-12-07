# Diseño de interfaz · Claroscuro v2

Diseño final aprobado el 05/11/2026 ([ADR-030](../adr/ADR-030-colores-alineados-con-la-landing.md) y
[ADR-031](../adr/ADR-031-diseno-final-claroscuro-v2.md)). Parte de Claroscuro
([ADR-019](../adr/ADR-019-diseno-interfaz-claroscuro.md)) y suma la paleta de la landing, el botón
principal en tinta y los patrones de lista y de detalle, las ventanas, la cuenta y el sistema. El
02/12/2026 el autor fijó la página propia para cliente, póliza, pago y recibo
([ADR-034](../adr/ADR-034-paginas-de-detalle-y-ventanas.md)): la ventana queda para las acciones
cortas, los formularios y las vistas rápidas.

> **Estado: implementado.** La SPA pasó a Claroscuro v2 en el S6, cerrado el 27/11/2026. El cierre
> de las páginas de detalle está en el [ADR-034](../adr/ADR-034-paginas-de-detalle-y-ventanas.md) y
> el del sprint, en su [informe](../sprints/sprint-s6.md); `apps/web/src/index.css` lleva los tokens
> de abajo y `apps/web/e2e/diseno.spec.ts` recorre las pantallas.

| Pieza                                                                        | Para qué                                                                                                                                                     |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`apps/web/DESIGN.md`](../../apps/web/DESIGN.md)                             | Fuente normativa del diseño final: tokens, tipografía, forma, componentes y reglas.                                                                          |
| [`apps/web/.impeccable/design.json`](../../apps/web/.impeccable/design.json) | Sidecar de impeccable: rampas, sombras, movimiento y componentes de referencia, con los valores finales.                                                     |
| [`apps/web/PRODUCT.md`](../../apps/web/PRODUCT.md)                           | Contexto del producto que lee impeccable.                                                                                                                    |
| [`prototipo/index.html`](prototipo/index.html)                               | Prototipo navegable del diseño final (personal, administración y asegurado, con datos compartidos). Se abre directo en el navegador.                         |
| [`SRPP-diseno-final-claroscuro.pdf`](SRPP-diseno-final-claroscuro.pdf)       | Documento A4 horizontal: reglas, color con contraste calculado, componentes y cada pantalla con su justificación y, al final, la implementación y el estado. |
| [`pdf/`](pdf/)                                                               | Fuente del PDF: `index.html`, `capturas/`, `capturar-spa.mjs` (capturas de la SPA) e `imprimir.mjs`.                                                         |

Si `DESIGN.md` y el prototipo discrepan, gana `DESIGN.md`. El prototipo no es código de producción:
sirve de referencia visual y de comportamiento.

## Probar el prototipo

Abra `prototipo/index.html`. El rol lo decide el inicio de sesión:

| Rol           | Correo                            | Contraseña        | Segundo factor                |
| ------------- | --------------------------------- | ----------------- | ----------------------------- |
| Administrador | `diego.andrade@oasisseguros.ec`   | `Admin.Oasis1`    | cualquier código de 6 dígitos |
| Operador      | `andrea.villacis@oasisseguros.ec` | `Operador.Oasis1` | no aplica                     |
| Asegurado     | `mf.guaman@correo.ec`             | `Cliente.Oasis1`  | no aplica                     |

«Cuentas de ejemplo», en el ingreso, rellena el formulario. «Qué cambia en el diseño final», en el
menú de usuario, resume por pantalla lo que se suma, lo que se queda y lo que se descarta. Los datos
son de ejemplo y se comparten entre sesiones; «Reiniciar datos de ejemplo» (en esa misma ventana) los
restablece.

## Tokens de `apps/web/src/index.css`

Correspondencia de los roles de `DESIGN.md` con las variables de shadcn/ui, tal como las aplica hoy
`apps/web/src/index.css`.

```css
:root {
  --background: #f0efed; /* lienzo hueso, el de la landing */
  --foreground: #1e1e1e; /* tinta */
  --card: #ffffff; /* papel */
  --card-foreground: #1e1e1e;
  --popover: #ffffff;
  --popover-foreground: #1e1e1e;
  --primary: #1e1e1e; /* botón principal sobre claro: tinta */
  --primary-foreground: #ffffff;
  --primary-hover: #3a3631;
  --secondary: #e6e4e0;
  --secondary-foreground: #1e1e1e;
  --muted: #e6e4e0;
  --muted-foreground: #57514a; /* tinta suave */
  --accent: #e6e4e0;
  --accent-foreground: #1e1e1e;
  --destructive: #a1452c; /* ladrillo de la landing */
  --destructive-foreground: #ffffff;
  --border: #dedcd8; /* hilo */
  --input: #8a857d; /* borde de campo */
  --ring: #1e1e1e;
  --link: #8a6630; /* tinta dorada de la landing */
  --sidebar: #1e1e1e; /* noche = negro de tarjeta */
  --sidebar-foreground: #f0efed;
  --sidebar-muted: #a39b90;
  --sidebar-primary: #e2bf7d; /* dorado de tarjeta */
  --sidebar-primary-foreground: #1a140c;
  --sidebar-accent: #2c2a27;
  --gold-gradient: linear-gradient(
    90deg,
    #c39a55 0%,
    #efd395 50%,
    #c39a55 100%
  ); /* METAL: botón dorado sobre noche */
  --night-glow: radial-gradient(120% 130% at 0% 0%, rgb(226 191 125 / 0.2), transparent 60%);
  --estado-error: #a1452c;
  --estado-neutro: #57514a;
  --estado-neutro-fondo: #e6e4e0;
  /* éxito, proceso y aviso no cambian */
}
```

Además: `--shadow-sm: 0 0 0 1px #e0deda, 0 4px 16px rgb(30 30 30 / 0.05)`; las sombras flotante y de
noche pasan de `rgb(20 17 13 / …)` a `rgb(30 30 30 / …)`; el filo de noche es `rgb(226 191 125 / 0.26)`
y el anillo de campo `rgb(138 102 48 / 0.32)`.

## Regenerar las capturas y el PDF

Desde la raíz del repositorio:

```bash
pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/capturar-spa.mjs <carpeta>      # PNG de la SPA
pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs --spa <carpeta>     # las importa e imprime
pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs --prototipo         # recaptura el prototipo e imprime
pnpm --filter @oasis/web exec node ../../docs/diseno/pdf/imprimir.mjs                     # solo imprime
```

`capturar-spa.mjs` necesita el API y la SPA corriendo con el seed (`pnpm dev`); entra por la interfaz
con las cuentas del seed, cambia `X-Forwarded-For` en cada navegación para no chocar con el límite de
ingresos y simula solo lo que el entorno local no puede dar (los resultados «Auténtico» y «No
coincide» de la verificación y la política pendiente del primer ingreso). `--solo a,b` repite solo
esas capturas. `--spa <carpeta>` convierte cada `<nombre>.png` en `capturas/spa-<nombre>.jpg`.

Opciones de `imprimir.mjs`: `--solo-capturas` no imprime el PDF. Si
Playwright pide una versión de Chromium que no está instalada, instálela con
`pnpm --filter @oasis/web exec playwright install chromium` o apunte a otro con
`CHROMIUM_PATH=<ejecutable>`.
