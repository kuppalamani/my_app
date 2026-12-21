import { getPortfolio } from "@/lib/portfolio";
import { PortfolioView } from "@/components/portfolio/PortfolioView";

export const revalidate = 300;

export default async function Home() {
  return <PortfolioView data={await getPortfolio()} />;
}
