import CuentasView, { Vista } from "@/components/cuentas/CuentasView";

const VISTAS: Vista[] = ["clientes", "proveedores", "fondos"];

export default async function CuentasPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  return <CuentasView inicial={VISTAS.find((v) => v === ver) || "clientes"} />;
}
