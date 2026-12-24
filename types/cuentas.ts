// types/cuentas.ts — clientes que deben, compras a proveedores y fondos.

/** Rubro del negocio. Separa lo de lubricentro de autos de lo de cajas automáticas. */
export const RUBROS = ["LUBRICENTRO", "CAJAS"] as const;
export type Rubro = (typeof RUBROS)[number];

export const ETIQUETAS_RUBRO: Record<Rubro, string> = {
  LUBRICENTRO: "Lubricentro autos",
  CAJAS: "Cajas automáticas",
};

/** Hay un fondo de plata por rubro. */
export type Fondo = Rubro;

export const MEDIOS_PAGO = ["Efectivo", "Transferencia", "Tarjeta"] as const;
export type MedioPago = (typeof MEDIOS_PAGO)[number];

export interface Pago {
  id: string;
  fecha: string; // YYYY-MM-DD
  monto: number;
  medio: MedioPago;
  /** Fondo del que salió (proveedor) o al que entró (cliente). Vacío: no toca los fondos. */
  fondo?: Fondo;
}

/** Trabajo financiado por el taller: lo que un cliente quedó debiendo. */
export interface CuentaCliente {
  id: string;
  cliente: string;
  telefono: string;
  vehiculo: string;
  concepto: string;
  fecha: string;
  /** Fecha en la que prometió pagar (opcional). */
  vence: string;
  total: number;
  pagos: Pago[];
  anotacionId?: string;
}

export interface CompraProveedor {
  id: string;
  proveedor: string;
  rubro: Rubro;
  detalle: string;
  remito: string;
  fecha: string;
  vence: string;
  total: number;
  pagos: Pago[];
  ingresoId?: string;
}

export type OrigenMovimiento = "MANUAL" | "PASE" | "COMPRA" | "CLIENTE";

export interface MovimientoFondo {
  id: string;
  fondo: Fondo;
  /** Positivo: entra plata. Negativo: sale. */
  monto: number;
  fecha: string;
  concepto: string;
  origen: OrigenMovimiento;
  /** Rubro de la compra pagada (para saber si un fondo pagó algo del otro). */
  rubro?: Rubro;
  /** Los dos movimientos de un pase entre fondos comparten este id. */
  paseId?: string;
  creado: number;
}

/** Proveedores de siempre y qué se les compra. Se pueden escribir otros. */
export const PROVEEDORES_HABITUALES: { nombre: string; provee: string }[] = [
  { nombre: "La Casa del Filtro", provee: "Filtros de service, filtros de caja y aceite de caja" },
  { nombre: "Blue Car", provee: "Aceite de caja y aceite de motor" },
  { nombre: "Mansilla", provee: "Aceite de motor" },
];
