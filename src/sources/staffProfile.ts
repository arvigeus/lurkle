interface StaffDate {
  year: number | null;
  month: number | null;
  day: number | null;
}
export interface StaffProfile {
  name: { native?: string | null; alternative?: string[] };
  languageV2?: string | null;
  primaryOccupations?: string[];
  gender?: string | null;
  dateOfBirth?: StaffDate | null;
  dateOfDeath?: StaffDate | null;
  age?: number | null;
  yearsActive?: number[];
  homeTown?: string | null;
  bloodType?: string | null;
  description?: string | null;
}

function staffDate(date?: StaffDate | null) {
  if (!date) return;
  const { year, month, day } = date;
  if (!month) return year?.toString();
  return new Intl.DateTimeFormat("en-US", {
    year: year ? "numeric" : undefined,
    month: "long",
    day: day ? "numeric" : undefined,
  }).format(new Date(year ?? 2000, month - 1, day ?? 1));
}

export function staffFacts(profile: StaffProfile) {
  const death = staffDate(profile.dateOfDeath);
  const [start, end] = profile.yearsActive ?? [];
  const facts = [
    ["Also known as", profile.name.alternative?.join(", ")],
    ["Birth", staffDate(profile.dateOfBirth)],
    ["Death", death],
    [death ? "Age at death" : "Age", profile.age],
    ["Gender", profile.gender],
    ["Years active", start && (end || !death ? start + "–" + (end || "Present") : String(start))],
    ["Hometown", profile.homeTown],
    ["Blood type", profile.bloodType],
    ["Language", profile.languageV2],
    ["Occupation", profile.primaryOccupations?.join(", ")],
  ] as const;
  return facts.flatMap(([label, value]) =>
    value == null || value === "" ? [] : [{ label, value }],
  );
}
