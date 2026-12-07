
<script setup lang="ts">
import { ref } from 'vue'

import {
  DatabaseBackup,
  Download,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2
} from 'lucide-vue-next'

// ==========================================
// ESTADOS
// ==========================================

const procesando = ref(false)
const error = ref('')
const resultado = ref('')

// ==========================================
// CREAR RESPALDO
// ==========================================

async function crearRespaldo(): Promise<void> {
  if (procesando.value) return

  procesando.value = true
  error.value = ''
  resultado.value = ''

  try {
    const respuesta =
      await window.posAPI.crearRespaldo()

    if (respuesta.cancelado) {
      return
    }

    resultado.value =
      `Respaldo guardado correctamente en: ${respuesta.archivo}`
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible crear el respaldo.'
  } finally {
    procesando.value = false
  }
}
</script>

<template>
  <section class="respaldos-panel">
    <header class="encabezado">
      <div class="icono">
        <DatabaseBackup :size="23" />
      </div>

      <div>
        <p class="eyebrow">PROTECCIÓN DE DATOS</p>
        <h2>Respaldos de seguridad</h2>
        <p>
          Protege la información de tu papelería.
        </p>
      </div>
    </header>

    <div class="contenido">
      <div class="informacion">
        <ShieldCheck :size="19" />

        <p>
          El respaldo incluye productos, inventario,
          ventas, usuarios, compras, movimientos de caja
          y registros de auditoría.
        </p>
      </div>

      <button
        type="button"
        class="boton-respaldo"
        :disabled="procesando"
        @click="crearRespaldo"
      >
        <Download :size="17" />

        {{
          procesando
            ? 'Creando respaldo...'
            : 'Crear respaldo SQLite'
        }}
      </button>

      <div
        v-if="resultado"
        class="mensaje exito"
        role="status"
      >
        <CheckCircle2 :size="18" />
        <span>{{ resultado }}</span>
      </div>

      <div
        v-if="error"
        class="mensaje error"
        role="alert"
      >
        <AlertTriangle :size="18" />
        <span>{{ error }}</span>
      </div>
    </div>

    <footer class="nota">
      <AlertTriangle :size="17" />

      <span>
        Conserva una copia adicional en una memoria
        USB o disco externo. Para restaurar una base
        es necesario cerrar la aplicación.
      </span>
    </footer>
  </section>
</template>

<style scoped lang="scss">
.respaldos-panel {
  display: grid;
  gap: 22px;
  padding: 23px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 14px;
  background: var(--pos-surface, #fff);
  color: var(--pos-text, #273f59);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }
}

.encabezado {
  display: flex;
  align-items: center;
  gap: 15px;

  .icono {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 48px;
    height: 48px;
    border-radius: 12px;
    background: var(
      --pos-primary-soft,
      #eaf3fd
    );
    color: var(--pos-primary, #2869aa);
  }

  h2 {
    margin: 3px 0 5px;
    font-size: 18px;
  }

  p:last-child {
    margin: 0;
    color: var(
      --pos-text-muted,
      #8193a6
    );
    font-size: 12px;
  }
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary, #2869aa);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}

.contenido {
  display: grid;
  justify-items: start;
  gap: 17px;
}

.informacion {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 16px;
  border-radius: 10px;
  background: var(
    --pos-background,
    #f4f8fc
  );

  svg {
    flex-shrink: 0;
    color: var(--pos-primary, #2869aa);
  }

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.7;
  }
}

.boton-respaldo {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  border-radius: 9px;
  background: var(--pos-primary, #2869aa);
  color: white;
  font: inherit;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &:disabled {
    opacity: .55;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid
      var(--pos-primary, #2869aa);
    outline-offset: 3px;
  }
}

.mensaje {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  padding: 13px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;

  svg {
    flex-shrink: 0;
  }

  &.exito {
    background: #eaf8ef;
    color: #28794d;
  }

  &.error {
    background: #fff0f0;
    color: #ad4141;
  }
}

.nota {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-top: 16px;
  border-top: 1px solid
    var(--pos-border, #dfe8f2);
  color: var(--pos-text-muted, #8193a6);

  svg {
    flex-shrink: 0;
  }

  span {
    font-size: 11px;
    line-height: 1.7;
  }
}
</style>
