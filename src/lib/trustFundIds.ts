/**
 * Node ids of the trust-fund files whose source group is
 * `separate_entities` (UNEP, UN-Habitat, UNODC and ITC accounts):
 * "xb-source", "xb-source:…", "xb-entity:…" and "xb:…". Only profiles with
 * the `additionalTrustFunds` feature show them (trustFundReportingData).
 */
export function isSeparateEntityTrustFundId(id: string): boolean {
  return /^xb(-entity|-source)?(:|$)/.test(id);
}
