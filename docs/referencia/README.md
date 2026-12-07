# Documentos de referencia

Esta carpeta contiene las **fuentes de verdad** del proyecto. Si algo en otro
documento, en el prompt de un sprint o en el código contradice lo que hay aquí,
gana lo que hay aquí (y la contradicción se reporta):

- `PRODUCT_BACKLOG.md` — historias de usuario y técnicas, criterios de
  aceptación, definición de listo y de terminado, y sprint backlog por semana.
- `ARQUITECTURA.md` — documento de arquitectura (arc42 + C4): principios,
  restricciones, patrones, estructura del repositorio, CI/CD, modelo de datos,
  aspectos transversales y registro de decisiones (tabla §11).
- `REGLAS_NEGOCIO.md` — reglas de negocio (RN-xx) vigentes y equivalencias de
  los identificadores RF-xx y RNF-xx de la ERS, que se retiró el 24/11/2026: con
  Scrum, el Product Backlog es el documento de requisitos.

Estos documentos **no se editan** en este repositorio: se copian desde la
entrega del autor del proyecto y se tratan como entrada inmutable. Por eso están
excluidos de Prettier (`.prettierignore`).

## Diagramas originales

La carpeta `arquitectura_img/` contiene los diagramas citados por
`ARQUITECTURA.md`, extraídos del documento .docx. `ARQUITECTURA.md` y el .docx de Oasis se
sincronizan en la versión 1.12 (06/12/2026); el Product Backlog pasa a la versión 2.0 (06/12/2026).

## Documentos complementarios

Los diagramas de arquitectura en formato texto (Mermaid) y las fichas C4 viven
en `docs/arquitectura/`, y el registro de decisiones en `docs/adr/`.
