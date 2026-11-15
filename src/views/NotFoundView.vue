<template>
  <section class="card not-found-box">
    <span class="badge badge-neutral">404 · SPA</span>
    <h1>Ruta no encontrada</h1>
    <p>La vista solicitada no existe dentro de ReservaFlow.</p>
    <div class="actions-row center-actions">
      <RouterLink to="/" class="btn btn-primary">Ir al panel</RouterLink>
      <RouterLink to="/reservas" class="btn btn-secondary">Ver reservas</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.not-found-box {
  text-align: center;
  padding: 3rem 1.5rem;
}

.not-found-box h1 {
  margin: 0.75rem 0 0.4rem;
}

.not-found-box p {
  margin: 0 0 1.25rem;
  color: var(--ink-muted);
}

.center-actions {
  justify-content: center;
}
</style>
