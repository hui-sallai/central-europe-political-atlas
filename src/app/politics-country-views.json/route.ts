import { politicalComparisonCountries, politicalSerbianComparisonCountries } from "@/lib/politicalData";

// Complete election views of the six election-explorer countries (Germany, Czechia, Poland, Slovakia, Hungary, Serbia),
// built by the same functions the election pages used to inline. Shared by all six pages and loaded on demand for the
// cross-country comparison and the economic-context research workflows; each page drops its own country.
export const dynamic = "force-static";
export function GET() {
  const [germany] = politicalSerbianComparisonCountries();
  return Response.json({ countries: [germany, ...politicalComparisonCountries()] });
}
