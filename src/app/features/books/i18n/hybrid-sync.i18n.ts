export interface HybridSyncI18n {
  prompt: string;
  apply: string;
  dismiss: string;
  toast: string;
}

export const ES_HYBRID_SYNC: HybridSyncI18n = {
  prompt: 'Tu audiolibro está al {percent}% (~pág. {page} de {total}). No sumará páginas leídas.',
  apply: 'Vincular (~pág. {page})',
  dismiss: 'Mantener actual',
  toast: 'Posición vinculada sin sumar páginas leídas.',
};
