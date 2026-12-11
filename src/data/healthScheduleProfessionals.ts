import type { ClinicProfessionalRow, HealthPartnerSession } from '../api/health';

function uniqueTrimmed(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

export function professionalsForUnit(
  rows: ClinicProfessionalRow[],
  unitId: string,
): ClinicProfessionalRow[] {
  return rows.filter((r) => r.unitId === unitId && r.status === 'active');
}

export function professionalsForSpecialty(
  pros: ClinicProfessionalRow[],
  specialty: string,
): ClinicProfessionalRow[] {
  const norm = specialty.trim().toLowerCase();
  if (!norm) return pros;
  return pros.filter((p) =>
    p.specialties.some((s) => s.trim().toLowerCase() === norm),
  );
}

export function pickProfessionalForSpecialty(
  pros: ClinicProfessionalRow[],
  specialty: string,
  currentName: string,
): string {
  const names = displayNamesForSpecialty(pros, specialty);
  const cur = currentName.trim();
  if (cur && names.includes(cur)) return cur;
  if (names.length === 1) return names[0]!;
  return '';
}

export function displayNamesForSpecialty(pros: ClinicProfessionalRow[], specialty: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of professionalsForSpecialty(pros, specialty)) {
    const name = p.displayName.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out.sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Lista para a grade: une especialidades do perfil, da unidade e do login atual. */
export function professionalsForScheduleContext(
  apiRows: ClinicProfessionalRow[],
  unit: { id: string; modalities: string[] },
  session: HealthPartnerSession | null | undefined,
  profileSpecialties?: string[],
): ClinicProfessionalRow[] {
  const unitModalities = unit.modalities ?? [];
  let unitPros = professionalsForUnit(apiRows, unit.id).map((p) => ({
    ...p,
    specialties: uniqueTrimmed([...p.specialties, ...unitModalities]),
  }));

  const me = session?.professional;
  if (!me?.id || !session?.unitIds.includes(unit.id)) {
    return unitPros;
  }

  const selfSpecs = uniqueTrimmed([...(profileSpecialties ?? []), ...unitModalities]);
  const idx = unitPros.findIndex((p) => p.professionalId === me.id);
  if (idx >= 0) {
    const row = unitPros[idx]!;
    unitPros[idx] = {
      ...row,
      displayName: row.displayName.trim() || me.displayName.trim(),
      specialties: uniqueTrimmed([...row.specialties, ...selfSpecs]),
    };
    return unitPros;
  }

  const name = me.displayName.trim();
  if (!name) return unitPros;

  return [
    ...unitPros,
    {
      linkId: 'self',
      professionalId: me.id,
      displayName: name,
      status: 'active',
      visibleInApp: true,
      dailyPassPrice: 0,
      unitId: unit.id,
      hasLogin: true,
      specialties: selfSpecs,
    },
  ];
}