import type { Metadata } from "next";
import { StockCritico } from "@/components/bodega/StockCritico";

export const metadata: Metadata = { title: "Stock crítico" };
export default function Page() {
  return <div className="page" data-r="/stock-critico"><StockCritico /></div>;
}
