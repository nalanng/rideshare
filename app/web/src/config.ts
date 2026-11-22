// Build-time configuration. None of these values are secrets: they are public
// identifiers that end up in the browser bundle anyway. CI injects them from Terraform outputs.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing build-time setting ${name}`);
  return value;
}

export const config = {
  tenantId: required('VITE_TENANT_ID', import.meta.env.VITE_TENANT_ID),
  spaClientId: required('VITE_SPA_CLIENT_ID', import.meta.env.VITE_SPA_CLIENT_ID),
  apiScope: required('VITE_API_SCOPE', import.meta.env.VITE_API_SCOPE),
  apiBaseUrl: required('VITE_API_BASE_URL', import.meta.env.VITE_API_BASE_URL).replace(/\/$/, ''),
  gaMeasurementId: import.meta.env.VITE_GA_MEASUREMENT_ID ?? '',
};
