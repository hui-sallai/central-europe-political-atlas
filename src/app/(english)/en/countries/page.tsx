import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { getCountryObservations, researchCountries } from "@/lib/researchData";
import { CountryObservationValue } from "@/components/CountryObservationValue";
import { indicatorNames } from "@/i18n/presentation";
export const metadata = pageMetadata({ locale: "en", path: "/en/countries/", title: "Countries", description: "Explore official observations and research profiles for ten Central European countries." });
const indicators = ["real_gdp_growth", "hicp_inflation", "unemployment_rate", "gdp_per_capita_eur"];
export default function EnglishCountries() {
  return <main className="page-shell"><header className="max-w-4xl pb-6"><h1 className="text-3xl sm:text-4xl font-semibold">Ten country profiles</h1><p className="mt-5 leading-8 text-[var(--muted)]">Latest official economic indicators for each country.</p></header>
    <section className="mt-6 grid gap-x-12 md:grid-cols-2">{researchCountries.map(country => <article key={country.slug} className="border-t border-[var(--line)] py-8"><p className="text-xs text-[var(--muted)]">{country.iso2}</p><h2 className="mt-2 text-3xl font-semibold">{country.name}</h2><Link href={`/en/countries/${country.slug}/`} className="mt-3 inline-flex text-[var(--accent)]">Open profile</Link><dl className="mt-6 grid grid-cols-2 gap-5">{indicators.map(id => <div key={id}><dt className="text-xs text-[var(--muted)]">{indicatorNames[id]}</dt><dd><CountryObservationValue country={country.slug} indicator={id} series={getCountryObservations(country.slug, id)} locale="en" brief /></dd></div>)}</dl></article>)}</section>
  </main>;
}
