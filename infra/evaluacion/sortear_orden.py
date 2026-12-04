"""Sortea el orden de las diez repeticiones de la evaluación (cinco de E1 y cinco de E2).

Uso:  python infra/evaluacion/sortear_orden.py
El sorteo usa una semilla fija para que el orden sea reproducible y quede en el informe.
"""
import random

SEMILLA = 20261228
repeticiones = [f'{e}-rep{i}' for e in ('E1', 'E2') for i in range(1, 6)]
random.Random(SEMILLA).shuffle(repeticiones)
for n, r in enumerate(repeticiones, 1):
    print(f'{n:2d}. {r}')
