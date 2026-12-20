import { authClient } from "@/lib/auth-client";
import { check } from "./feedback";

function fields(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try { value = JSON.parse(value); } catch { return {}; }
  }
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

// The shared browser client only infers the built-in organization fields.
export function companyDetails(value: unknown) {
  const org = fields(value);
  const metadata = fields(org.metadata);
  const city = org.city ?? metadata.city;
  const taxNumber = org.taxNumber ?? metadata.taxNumber;
  return {
    city: typeof city === "string" ? city : "",
    taxNumber: typeof taxNumber === "string" ? taxNumber : "",
    cityInMetadata: !("city" in org) && "city" in metadata,
    metadata,
  };
}

export async function getCompany(organizationId: string) {
  const result = await authClient.organization.getFullOrganization({ query: { organizationId } });
  check(result);
  if (result.data?.id !== organizationId) throw new Error("Missing organization");
  return companyDetails(result.data);
}

export type CompanyDetails = ReturnType<typeof companyDetails>;

export function companyUpdate(details: CompanyDetails, name: string, city: string, logo: string | null) {
  return {
    name: name.trim(), logo,
    ...(details.cityInMetadata ? { metadata: { ...details.metadata, city: city.trim() } } : { city: city.trim() }),
  };
}
