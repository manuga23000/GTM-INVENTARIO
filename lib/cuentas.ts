import { normalizar, round2 } from "@/lib/format";
import {
  CompraProveedor,
  CuentaCliente,
  Fondo,
  MovimientoFondo,
  Pago,
  PROVEEDORES_HABITUALES,
  Rubro,
} from "@/types/cuentas";

type ConPagos = { total: number; pagos: Pago[] };

export function pagadoDe(c: ConPagos): number {
  return round2(c.pagos.reduce((s, p) => s + p.monto, 0));
}

export function saldoDe(c: ConPagos): number {
  return round2(c.total - pagadoDe(c));
}

export type EstadoCuenta = "pagada" | "vencida" | "pendiente";

export function estadoCuenta(c: ConPagos & { vence: string }, hoy: string): EstadoCuenta {
  if (saldoDe(c) <= 0) return "pagada";
  return c.vence && c.vence < hoy ? "vencida" : "pendiente";
}

/** Vencidas primero, después por fecha de vencimiento y por antigüedad; las pagadas al final. */
export function ordenarCuentas<T extends ConPagos & { vence: string; fecha: string }>(cuentas: T[], hoy: string): T[] {
  const peso = { vencida: 0, pendiente: 1, pagada: 2 };
  return [...cuentas].sort((a, b) => {
    const ea = estadoCuenta(a, hoy);
    const eb = estadoCuenta(b, hoy);
    if (ea !== eb) return peso[ea] - peso[eb];
    if (ea === "pagada") return b.fecha.localeCompare(a.fecha);
    return (a.vence || "9999").localeCompare(b.vence || "9999") || a.fecha.localeCompare(b.fecha);
  });
}

const compacto = (s: string) => normalizar(s).replace(/[^a-z0-9]/g, "");

/** Usa el nombre ya conocido si sólo cambian mayúsculas, acentos o espacios ("bluecar" => "Blue Car"). */
export function nombreProveedor(texto: string, conocidos: string[] = []): string {
  const limpio = texto.trim().replace(/\s+/g, " ");
  const clave = compacto(limpio);
  return [...PROVEEDORES_HABITUALES.map((p) => p.nombre), ...conocidos].find((n) => compacto(n) === clave) || limpio;
}

export interface ResumenProveedor {
  nombre: string;
  provee?: string;
  compras: CompraProveedor[];
  debe: Record<Rubro, number>;
  totalDebe: number;
}

/** Agrupa las compras por proveedor, con lo que se debe separado por rubro. */
export function agruparProveedores(compras: CompraProveedor[]): ResumenProveedor[] {
  const map = new Map<string, ResumenProveedor>();
  const nuevo = (nombre: string, provee?: string): ResumenProveedor => ({
    nombre,
    provee,
    compras: [],
    debe: { LUBRICENTRO: 0, CAJAS: 0 },
    totalDebe: 0,
  });
  PROVEEDORES_HABITUALES.forEach((p) => map.set(compacto(p.nombre), nuevo(p.nombre, p.provee)));
  for (const c of compras) {
    const clave = compacto(c.proveedor);
    const r = map.get(clave) || nuevo(c.proveedor);
    r.compras.push(c);
    r.debe[c.rubro] = round2(r.debe[c.rubro] + saldoDe(c));
    r.totalDebe = round2(r.totalDebe + saldoDe(c));
    map.set(clave, r);
  }
  return [...map.values()].sort((a, b) => b.totalDebe - a.totalDebe);
}

export interface ResumenFondos {
  saldo: Record<Fondo, number>;
  /** Positivo: Cajas le debe a Lubricentro. Negativo: Lubricentro le debe a Cajas. */
  cajasDebeALubricentro: number;
}

/**
 * Saldo de cada fondo y cuánto se prestaron entre sí. Un fondo le presta al otro
 * cuando paga una compra del otro rubro o cuando le pasa plata.
 */
export function calcularFondos(movimientos: MovimientoFondo[]): ResumenFondos {
  const saldo: Record<Fondo, number> = { LUBRICENTRO: 0, CAJAS: 0 };
  const presto: Record<Fondo, number> = { LUBRICENTRO: 0, CAJAS: 0 };
  for (const m of movimientos) {
    saldo[m.fondo] = round2(saldo[m.fondo] + m.monto);
    const cruzado = m.origen === "PASE" || (m.origen === "COMPRA" && m.rubro && m.rubro !== m.fondo);
    if (cruzado && m.monto < 0) presto[m.fondo] = round2(presto[m.fondo] - m.monto);
  }
  return { saldo, cajasDebeALubricentro: round2(presto.LUBRICENTRO - presto.CAJAS) };
}

/** Patentes argentinas (AB123CD o ABC123), con o sin espacios o guiones en el medio. */
const PATENTE = /\b(?:[a-z]{2}[\s.-]*\d{3}[\s.-]*[a-z]{2}|[a-z]{3}[\s.-]*\d{3})\b/;

/** Cuentas sin saldar cuyo cliente o patente aparece en el texto (para avisar cuando vuelve). */
export function deudasEnTexto(texto: string, cuentas: CuentaCliente[]): CuentaCliente[] {
  const palabras = normalizar(texto).split(/[^a-z0-9]+/).filter(Boolean);
  const pegado = palabras.join("");
  return cuentas.filter((c) => {
    if (saldoDe(c) <= 0) return false;
    const nombre = normalizar(c.cliente).split(/[^a-z0-9]+/).filter(Boolean);
    if (nombre.length > 0 && nombre.join("").length >= 3 && nombre.every((n) => palabras.includes(n))) return true;
    const patente = normalizar(c.vehiculo).match(PATENTE)?.[0];
    return Boolean(patente && pegado.includes(compacto(patente)));
  });
}

/** Link de WhatsApp para un número argentino, o undefined si no parece un teléfono. */
export function linkWhatsApp(telefono: string, mensaje: string): string | undefined {
  let n = telefono.replace(/\D/g, "").replace(/^0+/, "");
  if (n.length < 8) return undefined;
  if (!n.startsWith("54")) n = `549${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje)}`;
}
