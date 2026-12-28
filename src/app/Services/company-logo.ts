export function companyLogoUrl(company: { id?: number | string; name?: string; imageUrl?: string } | null | undefined): string {
  const name = String(company?.name || '').trim().toUpperCase();
  if (Number(company?.id) === 13 || name === 'FORTO') {
    return 'assets/forto-logo.jpg';
  }
  return company?.imageUrl || '';
}

export function withCompanyLogo<T extends { id?: number | string; name?: string; imageUrl?: string }>(company: T): T {
  return { ...company, imageUrl: companyLogoUrl(company) };
}
