import { db } from "@/lib/firebase";
import {
  collection,
  doc,
  DocumentData,
  DocumentReference,
  getDocs,
  runTransaction,
  Timestamp,
  Transaction,
  writeBatch,
} from "firebase/firestore";
import { CompraProveedor, CuentaCliente, Fondo, MedioPago, MovimientoFondo, Pago, Rubro } from "@/types/cuentas";
import { round2 } from "@/lib/format";
import { nombreProveedor, saldoDe } from "@/lib/cuentas";

// Las fechas se guardan como "YYYY-MM-DD". Cada pago que toca un fondo crea un
// movimiento con el MISMO id del pago, en la misma escritura: así el pago y el
// fondo nunca quedan desfasados y al borrar uno se borra el otro.

const COL_CLIENTES = "cuentas_clientes";
const COL_COMPRAS = "compras_proveedores";
const COL_MOVIMIENTOS = "movimientos_fondos";

export type TipoCuenta = "cliente" | "compra";
const COLECCION: Record<TipoCuenta, string> = { cliente: COL_CLIENTES, compra: COL_COMPRAS };

type Resultado = { success: true } | { success: false; error: string };

/** Lo mínimo que comparten Transaction y WriteBatch para escribir. */
type Escritor = { set: (ref: DocumentReference, data: DocumentData) => unknown };

function fallo(error: unknown, contexto: string): { success: false; error: string } {
  console.error(`${contexto}:`, error);
  const codigo = (error as { code?: string })?.code;
  if (codigo === "permission-denied") {
    return { success: false, error: "Firebase no permite guardar cuentas: falta habilitarlo en las reglas" };
  }
  return { success: false, error: !codigo && error instanceof Error ? error.message : contexto };
}

const nuevoId = () => doc(collection(db, COL_MOVIMIENTOS)).id;
const movimientoRef = (id: string) => doc(db, COL_MOVIMIENTOS, id);

// ---------------------------------------------------------------------------
// Lecturas
// ---------------------------------------------------------------------------

export async function obtenerCuentasClientes() {
  try {
    const snap = await getDocs(collection(db, COL_CLIENTES));
    const data = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        cliente: x.cliente || "",
        telefono: x.telefono || "",
        vehiculo: x.vehiculo || "",
        concepto: x.concepto || "",
        fecha: x.fecha || "",
        vence: x.vence || "",
        total: x.total || 0,
        pagos: Array.isArray(x.pagos) ? x.pagos : [],
        anotacionId: x.anotacionId,
      } as CuentaCliente;
    });
    return { success: true as const, data };
  } catch (error) {
    return fallo(error, "No se pudieron cargar las cuentas de clientes");
  }
}

export async function obtenerCompras() {
  try {
    const snap = await getDocs(collection(db, COL_COMPRAS));
    const data = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        proveedor: x.proveedor || "",
        rubro: x.rubro === "CAJAS" ? "CAJAS" : "LUBRICENTRO",
        detalle: x.detalle || "",
        remito: x.remito || "",
        fecha: x.fecha || "",
        vence: x.vence || "",
        total: x.total || 0,
        pagos: Array.isArray(x.pagos) ? x.pagos : [],
        ingresoId: x.ingresoId,
      } as CompraProveedor;
    });
    return { success: true as const, data };
  } catch (error) {
    return fallo(error, "No se pudieron cargar las compras a proveedores");
  }
}

export async function obtenerMovimientos() {
  try {
    const snap = await getDocs(collection(db, COL_MOVIMIENTOS));
    const data = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        fondo: x.fondo,
        monto: x.monto || 0,
        fecha: x.fecha || "",
        concepto: x.concepto || "",
        origen: x.origen,
        rubro: x.rubro,
        paseId: x.paseId,
        creado: x.createdAt instanceof Timestamp ? x.createdAt.toMillis() : 0,
      } as MovimientoFondo;
    });
    data.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado);
    return { success: true as const, data };
  } catch (error) {
    return fallo(error, "No se pudieron cargar los fondos");
  }
}

// ---------------------------------------------------------------------------
// Escrituras compartidas con anotaciones e ingresos (dentro de su transacción)
// ---------------------------------------------------------------------------

export interface DatosPago {
  fecha: string;
  monto: number;
  medio: MedioPago;
  fondo?: Fondo;
}

function armarPago(p: DatosPago): Pago {
  const pago: Pago = { id: nuevoId(), fecha: p.fecha, monto: round2(p.monto), medio: p.medio };
  if (p.fondo) pago.fondo = p.fondo;
  return pago;
}

function escribirMovimientoDePago(
  w: Escritor,
  pago: Pago,
  datos: { tipo: TipoCuenta; concepto: string; rubro?: Rubro }
) {
  if (!pago.fondo) return;
  w.set(movimientoRef(pago.id), {
    fondo: pago.fondo,
    monto: datos.tipo === "compra" ? -pago.monto : pago.monto,
    fecha: pago.fecha,
    concepto: datos.concepto,
    origen: datos.tipo === "compra" ? "COMPRA" : "CLIENTE",
    ...(datos.rubro ? { rubro: datos.rubro } : {}),
    createdAt: Timestamp.now(),
  });
}

export interface DatosCuentaCliente {
  cliente: string;
  telefono?: string;
  vehiculo?: string;
  concepto: string;
  fecha: string;
  vence?: string;
  total: number;
  /** Lo que ya pagó al momento de financiar. */
  entrega?: DatosPago;
  anotacionId?: string;
}

/** Valida y escribe la cuenta. Devuelve su id. */
export function escribirCuentaCliente(w: Escritor, d: DatosCuentaCliente): string {
  const cliente = d.cliente.trim();
  if (!cliente) throw new Error("Falta el nombre del cliente que queda debiendo");
  if (!(d.total > 0)) throw new Error("El total de la cuenta tiene que ser mayor a 0");
  if (d.entrega && d.entrega.monto >= d.total) {
    throw new Error("La entrega cubre todo el total: no queda nada por financiar");
  }
  const entrega = d.entrega && d.entrega.monto > 0 ? armarPago(d.entrega) : undefined;
  const ref = doc(collection(db, COL_CLIENTES));
  w.set(ref, {
    cliente,
    telefono: (d.telefono || "").trim(),
    vehiculo: (d.vehiculo || "").trim(),
    concepto: d.concepto.trim(),
    fecha: d.fecha,
    vence: d.vence || "",
    total: round2(d.total),
    pagos: entrega ? [entrega] : [],
    ...(d.anotacionId ? { anotacionId: d.anotacionId } : {}),
    createdAt: Timestamp.now(),
  });
  if (entrega) escribirMovimientoDePago(w, entrega, { tipo: "cliente", concepto: `Entrega de ${cliente}` });
  return ref.id;
}

export interface DatosCompra {
  proveedor: string;
  /** Un texto para toda la compra, o uno por rubro. */
  detalle?: string | Partial<Record<Rubro, string>>;
  remito?: string;
  fecha: string;
  vence?: string;
  /** Una misma factura puede traer cosas de los dos rubros: se guarda una compra por cada uno. */
  montos: Partial<Record<Rubro, number>>;
  /**
   * Cómo se pagó. Sin esto queda a cuenta. "SEPARADO": cada rubro con su propio fondo;
   * "OTRO": pagada sin tocar los fondos.
   */
  pago?: { con: Fondo | "SEPARADO" | "OTRO"; medio: MedioPago };
  ingresoId?: string;
}

export function escribirCompra(w: Escritor, d: DatosCompra) {
  const proveedor = nombreProveedor(d.proveedor);
  if (!proveedor) throw new Error("Falta el proveedor");
  const partes = (Object.entries(d.montos) as [Rubro, number | undefined][]).filter(([, m]) => (m || 0) > 0);
  if (partes.length === 0) throw new Error("Cargá el importe de la compra");

  for (const [rubro, monto] of partes) {
    const total = round2(monto!);
    const fondo = d.pago?.con === "SEPARADO" ? rubro : d.pago?.con === "OTRO" ? undefined : d.pago?.con;
    const pago = d.pago ? armarPago({ fecha: d.fecha, monto: total, medio: d.pago.medio, fondo }) : undefined;
    w.set(doc(collection(db, COL_COMPRAS)), {
      proveedor,
      rubro,
      detalle: ((typeof d.detalle === "string" ? d.detalle : d.detalle?.[rubro]) || "").trim(),
      remito: (d.remito || "").trim(),
      fecha: d.fecha,
      vence: pago ? "" : d.vence || "",
      total,
      pagos: pago ? [pago] : [],
      ...(d.ingresoId ? { ingresoId: d.ingresoId } : {}),
      createdAt: Timestamp.now(),
    });
    if (pago) escribirMovimientoDePago(w, pago, { tipo: "compra", concepto: `Pago a ${proveedor}`, rubro });
  }
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------

export async function crearCuentaCliente(d: DatosCuentaCliente): Promise<Resultado> {
  try {
    const batch = writeBatch(db);
    escribirCuentaCliente(batch, d);
    await batch.commit();
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo guardar la cuenta");
  }
}

export async function crearCompra(d: DatosCompra): Promise<Resultado> {
  try {
    const batch = writeBatch(db);
    escribirCompra(batch, d);
    await batch.commit();
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo guardar la compra");
  }
}

async function leerCuenta(tx: Transaction, tipo: TipoCuenta, id: string) {
  const ref = doc(db, COLECCION[tipo], id);
  const snap = await tx.get(ref);
  if (!snap.exists()) throw new Error("Esa cuenta ya no existe");
  const x = snap.data();
  return { ref, datos: x, total: (x.total as number) || 0, pagos: (x.pagos as Pago[]) || [] };
}

export async function registrarPago(tipo: TipoCuenta, id: string, d: DatosPago): Promise<Resultado> {
  try {
    if (!(d.monto > 0)) throw new Error("El importe tiene que ser mayor a 0");
    await runTransaction(db, async (tx) => {
      const c = await leerCuenta(tx, tipo, id);
      const saldo = saldoDe(c);
      if (round2(d.monto) > saldo) throw new Error(`El importe es mayor a lo que falta pagar ($ ${saldo})`);
      const pago = armarPago(d);
      tx.update(c.ref, { pagos: [...c.pagos, pago] });
      escribirMovimientoDePago({ set: (ref, data) => tx.set(ref, data) }, pago, {
        tipo,
        concepto: tipo === "compra" ? `Pago a ${c.datos.proveedor}` : `Pago de ${c.datos.cliente}`,
        rubro: tipo === "compra" ? c.datos.rubro : undefined,
      });
    });
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo registrar el pago");
  }
}

export async function eliminarPago(tipo: TipoCuenta, id: string, pagoId: string): Promise<Resultado> {
  try {
    await runTransaction(db, async (tx) => {
      const c = await leerCuenta(tx, tipo, id);
      tx.update(c.ref, { pagos: c.pagos.filter((p) => p.id !== pagoId) });
      tx.delete(movimientoRef(pagoId));
    });
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo borrar el pago");
  }
}

/** Borra la cuenta o compra, y los movimientos de fondos de sus pagos. */
export async function eliminarCuenta(tipo: TipoCuenta, id: string): Promise<Resultado> {
  try {
    await runTransaction(db, async (tx) => {
      const c = await leerCuenta(tx, tipo, id);
      c.pagos.forEach((p) => tx.delete(movimientoRef(p.id)));
      tx.delete(c.ref);
    });
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo borrar");
  }
}

export interface DatosMovimiento {
  tipo: "ENTRA" | "SALE" | "PASE";
  /** Fondo del movimiento; en un pase, el que entrega la plata. */
  fondo: Fondo;
  monto: number;
  fecha: string;
  concepto: string;
}

export async function registrarMovimiento(d: DatosMovimiento): Promise<Resultado> {
  try {
    if (!(d.monto > 0)) throw new Error("El importe tiene que ser mayor a 0");
    const monto = round2(d.monto);
    const base = { fecha: d.fecha, concepto: d.concepto.trim(), createdAt: Timestamp.now() };
    const batch = writeBatch(db);
    if (d.tipo === "PASE") {
      const paseId = nuevoId();
      const destino: Fondo = d.fondo === "CAJAS" ? "LUBRICENTRO" : "CAJAS";
      const pase = { ...base, concepto: base.concepto || "Pase entre fondos", origen: "PASE", paseId };
      batch.set(movimientoRef(`${paseId}-sale`), { ...pase, fondo: d.fondo, monto: -monto });
      batch.set(movimientoRef(`${paseId}-entra`), { ...pase, fondo: destino, monto });
    } else {
      batch.set(movimientoRef(nuevoId()), {
        ...base,
        concepto: base.concepto || (d.tipo === "ENTRA" ? "Ingreso de plata" : "Retiro de plata"),
        origen: "MANUAL",
        fondo: d.fondo,
        monto: d.tipo === "ENTRA" ? monto : -monto,
      });
    }
    await batch.commit();
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo registrar el movimiento");
  }
}

/** Sólo para movimientos manuales y pases. Los de pagos se borran desde la cuenta o la compra. */
export async function eliminarMovimiento(m: MovimientoFondo): Promise<Resultado> {
  try {
    if (m.origen === "COMPRA" || m.origen === "CLIENTE") {
      throw new Error("Este movimiento viene de un pago: borralo desde la cuenta");
    }
    const batch = writeBatch(db);
    if (m.paseId) {
      batch.delete(movimientoRef(`${m.paseId}-sale`));
      batch.delete(movimientoRef(`${m.paseId}-entra`));
    } else {
      batch.delete(movimientoRef(m.id));
    }
    await batch.commit();
    return { success: true };
  } catch (error) {
    return fallo(error, "No se pudo borrar el movimiento");
  }
}
