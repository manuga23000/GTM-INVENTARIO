"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ChevronDown, HandCoins, MessageCircle, Plus, Trash2, Truck, Wallet } from "lucide-react";
import { EmptyState, FilterChips, ListSkeleton, PageHeader, SearchInput, StatCard } from "@/components/ui";
import { useFeedback } from "@/components/ui/Feedback";
import { CompraModal, CuentaClienteModal, MovimientoModal, PagoModal } from "@/components/cuentas/formularios";
import {
  DatosMovimiento,
  eliminarCuenta,
  eliminarMovimiento,
  eliminarPago,
  obtenerCompras,
  obtenerCuentasClientes,
  obtenerMovimientos,
  TipoCuenta,
} from "@/actions/cuentas";
import {
  agruparProveedores,
  calcularFondos,
  estadoCuenta,
  linkWhatsApp,
  ordenarCuentas,
  pagadoDe,
  saldoDe,
} from "@/lib/cuentas";
import { coincideBusqueda, formatCurrency, formatFecha, hoyISO, round2 } from "@/lib/format";
import {
  CompraProveedor,
  CuentaCliente,
  ETIQUETAS_RUBRO,
  Fondo,
  MovimientoFondo,
  Pago,
  Rubro,
  RUBROS,
} from "@/types/cuentas";
import { cn } from "@/lib/utils";

export type Vista = "clientes" | "proveedores" | "fondos";

type ModalAbierto =
  | { tipo: "cuenta" }
  | { tipo: "compra"; proveedor?: string }
  | { tipo: "movimiento"; inicial?: Partial<Pick<DatosMovimiento, "tipo" | "fondo" | "monto">> }
  | { tipo: "pagoCliente"; cuenta: CuentaCliente }
  | { tipo: "pagoCompra"; cuenta: CompraProveedor };

const MOVIMIENTOS_VISIBLES = 30;

function RubroBadge({ rubro }: { rubro: Rubro }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1",
        rubro === "CAJAS"
          ? "bg-violet-500/15 text-violet-300 ring-violet-500/30"
          : "bg-sky-500/15 text-sky-300 ring-sky-500/30"
      )}
    >
      {ETIQUETAS_RUBRO[rubro]}
    </span>
  );
}

/** Fila desplegable: sirve para la cuenta de un cliente y para una compra. */
function FilaCuenta({
  cuenta,
  titulo,
  detalle,
  badge,
  extra,
  textoPagar,
  onPagar,
  onBorrar,
  onBorrarPago,
}: {
  cuenta: { fecha: string; vence: string; total: number; pagos: Pago[] };
  titulo: string;
  detalle: string;
  badge?: ReactNode;
  extra?: ReactNode;
  textoPagar: string;
  onPagar: () => void;
  onBorrar: () => void;
  onBorrarPago: (p: Pago) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const saldo = saldoDe(cuenta);
  const estado = estadoCuenta(cuenta, hoyISO());
  return (
    <li>
      <button
        type="button"
        onClick={() => setAbierta((a) => !a)}
        aria-expanded={abierta}
        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-neutral-800/40"
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-white">{titulo}</span>
            {badge}
          </span>
          {detalle && <span className="block truncate text-sm text-neutral-400">{detalle}</span>}
          {estado !== "pagada" && cuenta.vence && (
            <span className={cn("block text-xs", estado === "vencida" ? "text-red-400" : "text-neutral-500")}>
              {estado === "vencida" ? "Venció" : "Vence"} el {formatFecha(cuenta.vence)}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-right">
            <span className={cn("block font-bold tabular", estado === "pagada" ? "text-emerald-400" : "text-white")}>
              {estado === "pagada" ? "Pagada" : formatCurrency(saldo)}
            </span>
            {saldo !== cuenta.total && (
              <span className="block text-xs text-neutral-500 tabular">de {formatCurrency(cuenta.total)}</span>
            )}
          </span>
          <ChevronDown className={cn("h-4 w-4 text-neutral-500 transition-transform", abierta && "rotate-180")} />
        </span>
      </button>
      {abierta && (
        <div className="space-y-3 border-t border-neutral-800 bg-neutral-950/50 px-4 py-3 text-sm animate-fade-in">
          {detalle && <p className="text-neutral-300">{detalle}</p>}
          <p className="text-neutral-400 tabular">
            Del {formatFecha(cuenta.fecha)} · Total {formatCurrency(cuenta.total)} · Pagado{" "}
            {formatCurrency(pagadoDe(cuenta))}
          </p>
          {cuenta.pagos.length > 0 && (
            <ul className="space-y-1">
              {cuenta.pagos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-neutral-300">
                    {formatFecha(p.fecha)} · {p.medio}
                    {p.fondo && <span className="text-neutral-500"> · Fondo {ETIQUETAS_RUBRO[p.fondo]}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <span className="font-medium text-white tabular">{formatCurrency(p.monto)}</span>
                    <button
                      type="button"
                      onClick={() => onBorrarPago(p)}
                      className="icon-btn text-red-400"
                      aria-label={`Borrar pago de ${formatCurrency(p.monto)}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {saldo > 0 && (
              <button type="button" onClick={onPagar} className="btn btn-primary">
                {textoPagar}
              </button>
            )}
            {extra}
            <button type="button" onClick={onBorrar} className="btn btn-ghost text-red-400">
              <Trash2 className="h-4 w-4" /> Borrar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

export default function CuentasView({ inicial }: { inicial: Vista }) {
  const { toast, confirm } = useFeedback();
  const [vista, setVista] = useState<Vista>(inicial);
  const [clientes, setClientes] = useState<CuentaCliente[]>([]);
  const [compras, setCompras] = useState<CompraProveedor[]>([]);
  const [movimientos, setMovimientos] = useState<MovimientoFondo[]>([]);
  const [estadoCarga, setEstadoCarga] = useState<"cargando" | "ok" | "error">("cargando");
  const [version, setVersion] = useState(0);
  const [busqueda, setBusqueda] = useState("");
  const [verPagadas, setVerPagadas] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [modal, setModal] = useState<ModalAbierto | null>(null);

  useEffect(() => {
    let activo = true;
    Promise.all([obtenerCuentasClientes(), obtenerCompras(), obtenerMovimientos()]).then(([c, p, m]) => {
      if (!activo) return;
      if (c.success && p.success && m.success) {
        setClientes(c.data);
        setCompras(p.data);
        setMovimientos(m.data);
        setEstadoCarga("ok");
      } else {
        const falla = [c, p, m].find((r) => !r.success);
        if (falla && !falla.success) toast(falla.error, "error");
        setEstadoCarga("error");
      }
    });
    return () => {
      activo = false;
    };
  }, [version, toast]);

  const recargar = () => setVersion((v) => v + 1);
  const hoy = hoyISO();

  const cuentasVisibles = useMemo(
    () =>
      ordenarCuentas(clientes, hoy).filter(
        (c) =>
          (verPagadas || saldoDe(c) > 0) &&
          coincideBusqueda(busqueda, c.cliente, c.vehiculo, c.vehiculo.replace(/\s/g, ""), c.concepto, c.telefono)
      ),
    [clientes, hoy, verPagadas, busqueda]
  );
  const proveedores = useMemo(() => agruparProveedores(compras), [compras]);
  const fondos = useMemo(() => calcularFondos(movimientos), [movimientos]);

  const abiertas = clientes.filter((c) => saldoDe(c) > 0);
  const nosDeben = round2(abiertas.reduce((s, c) => s + saldoDe(c), 0));
  const debemos = (r: Rubro) => round2(proveedores.reduce((s, p) => s + p.debe[r], 0));

  const borrar = async (titulo: string, mensaje: string, accion: () => ReturnType<typeof eliminarCuenta>) => {
    if (!(await confirm({ title: titulo, message: mensaje, confirmLabel: "Borrar", tone: "danger" }))) return;
    const r = await accion();
    if (r.success) {
      toast("Borrado");
      recargar();
    } else {
      toast(r.error, "error");
    }
  };

  const borrarCuenta = (tipo: TipoCuenta, id: string, nombre: string) =>
    borrar(
      tipo === "cliente" ? "Borrar cuenta" : "Borrar compra",
      `Se borra lo de ${nombre} con todos sus pagos, y los fondos vuelven a como estaban. El stock y las ventas no cambian.`,
      () => eliminarCuenta(tipo, id)
    );

  const borrarPago = (tipo: TipoCuenta, id: string, p: Pago) =>
    borrar("Borrar pago", `El pago de ${formatCurrency(p.monto)} vuelve a figurar como pendiente.`, () =>
      eliminarPago(tipo, id, p.id)
    );

  const cruce = fondos.cajasDebeALubricentro;
  const deudorFondo: Fondo = cruce > 0 ? "CAJAS" : "LUBRICENTRO";
  const acreedorFondo: Fondo = cruce > 0 ? "LUBRICENTRO" : "CAJAS";

  const accion = {
    clientes: { label: "Cliente que debe", abrir: () => setModal({ tipo: "cuenta" }) },
    proveedores: { label: "Nueva compra", abrir: () => setModal({ tipo: "compra" }) },
    fondos: { label: "Movimiento", abrir: () => setModal({ tipo: "movimiento" }) },
  }[vista];

  const cambiarVista = (v: string) => {
    setVista(v as Vista);
    window.history.replaceState(null, "", v === "clientes" ? "/cuentas" : `/cuentas?ver=${v}`);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <PageHeader
        icon={HandCoins}
        title="Cuentas"
        description="Quién nos debe, a quién le debemos y con qué plata"
        actions={
          <button onClick={accion.abrir} className="btn btn-primary w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            {accion.label}
          </button>
        }
      />

      <div className="mb-5">
        <FilterChips
          value={vista}
          onChange={cambiarVista}
          options={[
            { value: "clientes", label: "Nos deben", count: abiertas.length },
            { value: "proveedores", label: "Proveedores", count: compras.filter((c) => saldoDe(c) > 0).length },
            { value: "fondos", label: "Fondos" },
          ]}
        />
      </div>

      {estadoCarga === "cargando" ? (
        <ListSkeleton />
      ) : estadoCarga === "error" ? (
        <EmptyState
          icon={HandCoins}
          title="No se pudieron cargar las cuentas"
          action={
            <button className="btn btn-secondary" onClick={recargar}>
              Reintentar
            </button>
          }
        />
      ) : vista === "clientes" ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <StatCard icon={HandCoins} label="Nos deben" value={formatCurrency(nosDeben)} />
            <StatCard
              icon={Wallet}
              tone={abiertas.some((c) => estadoCuenta(c, hoy) === "vencida") ? "danger" : "default"}
              label="Vencidas"
              value={abiertas.filter((c) => estadoCuenta(c, hoy) === "vencida").length}
            />
          </div>
          <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <SearchInput value={busqueda} onChange={setBusqueda} placeholder="Buscar por cliente, patente o trabajo..." />
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm text-neutral-300">
              <input
                type="checkbox"
                checked={verPagadas}
                onChange={(e) => setVerPagadas(e.target.checked)}
                className="h-5 w-5 accent-brand-600"
              />
              Ver también las pagadas
            </label>
          </div>
          {cuentasVisibles.length === 0 ? (
            <EmptyState icon={HandCoins} title={busqueda ? "No hay cuentas con esa búsqueda" : "Ningún cliente debe plata"} />
          ) : (
            <ul className="card divide-y divide-neutral-800 overflow-hidden">
              {cuentasVisibles.map((c) => {
                const wa = linkWhatsApp(
                  c.telefono,
                  `Hola ${c.cliente}, te escribimos de Grandoli Taller Mecánico. Te recordamos que queda un saldo de ${formatCurrency(saldoDe(c))} por ${c.concepto}. ¡Gracias!`
                );
                return (
                  <FilaCuenta
                    key={c.id}
                    cuenta={c}
                    titulo={c.cliente}
                    detalle={[c.vehiculo, c.concepto].filter(Boolean).join(" · ")}
                    textoPagar="Registrar pago"
                    onPagar={() => setModal({ tipo: "pagoCliente", cuenta: c })}
                    onBorrar={() => borrarCuenta("cliente", c.id, c.cliente)}
                    onBorrarPago={(p) => borrarPago("cliente", c.id, p)}
                    extra={
                      wa &&
                      saldoDe(c) > 0 && (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">
                          <MessageCircle className="h-4 w-4" /> Recordar por WhatsApp
                        </a>
                      )
                    }
                  />
                );
              })}
            </ul>
          )}
        </>
      ) : vista === "proveedores" ? (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3">
            {RUBROS.map((r) => (
              <StatCard key={r} icon={Truck} label={`Debemos · ${ETIQUETAS_RUBRO[r]}`} value={formatCurrency(debemos(r))} />
            ))}
          </div>
          <label className="mb-4 flex w-fit cursor-pointer items-center gap-2 text-sm text-neutral-300">
            <input
              type="checkbox"
              checked={verPagadas}
              onChange={(e) => setVerPagadas(e.target.checked)}
              className="h-5 w-5 accent-brand-600"
            />
            Ver también las compras pagadas
          </label>
          <div className="space-y-4">
            {proveedores.map((p) => {
              const visibles = ordenarCuentas(p.compras, hoy).filter((c) => verPagadas || saldoDe(c) > 0);
              return (
                <section key={p.nombre} className="card overflow-hidden">
                  <div className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-white">{p.nombre}</h2>
                      {p.provee && <p className="text-xs text-neutral-500">{p.provee}</p>}
                      <p className="mt-1 text-sm text-neutral-300 tabular">
                        {p.totalDebe > 0 ? `Le debemos ${formatCurrency(p.totalDebe)}` : "No le debemos nada"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModal({ tipo: "compra", proveedor: p.nombre })}
                      className="btn btn-secondary shrink-0"
                      aria-label={`Cargar compra a ${p.nombre}`}
                    >
                      <Plus className="h-4 w-4" /> Compra
                    </button>
                  </div>
                  {visibles.length > 0 && (
                    <ul className="divide-y divide-neutral-800 border-t border-neutral-800">
                      {visibles.map((c) => (
                        <FilaCuenta
                          key={c.id}
                          cuenta={c}
                          titulo={formatFecha(c.fecha)}
                          badge={<RubroBadge rubro={c.rubro} />}
                          detalle={[c.detalle, c.remito && `Remito ${c.remito}`].filter(Boolean).join(" · ")}
                          textoPagar="Pagar"
                          onPagar={() => setModal({ tipo: "pagoCompra", cuenta: c })}
                          onBorrar={() => borrarCuenta("compra", c.id, c.proveedor)}
                          onBorrarPago={(pago) => borrarPago("compra", c.id, pago)}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3">
            {RUBROS.map((r) => (
              <StatCard
                key={r}
                icon={Wallet}
                tone={fondos.saldo[r] < 0 ? "danger" : "success"}
                label={`Fondo ${ETIQUETAS_RUBRO[r]}`}
                value={formatCurrency(fondos.saldo[r])}
                hint={fondos.saldo[r] < 0 ? "Falta cargar plata que entró" : undefined}
              />
            ))}
          </div>
          {cruce !== 0 && (
            <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-amber-100">
                El fondo <strong>{ETIQUETAS_RUBRO[deudorFondo]}</strong> le debe{" "}
                <strong className="tabular">{formatCurrency(Math.abs(cruce))}</strong> al fondo{" "}
                <strong>{ETIQUETAS_RUBRO[acreedorFondo]}</strong>.
              </p>
              <button
                type="button"
                className="btn btn-secondary shrink-0"
                onClick={() =>
                  setModal({ tipo: "movimiento", inicial: { tipo: "PASE", fondo: deudorFondo, monto: Math.abs(cruce) } })
                }
              >
                <ArrowLeftRight className="h-4 w-4" /> Devolver
              </button>
            </div>
          )}
          {movimientos.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Para empezar, cargá con “Movimiento” la plata que hay hoy para cada rubro"
            />
          ) : (
            <ul className="card divide-y divide-neutral-800 overflow-hidden">
              {(verTodos ? movimientos : movimientos.slice(0, MOVIMIENTOS_VISIBLES)).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm text-white">{m.concepto}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      {formatFecha(m.fecha)}
                      <RubroBadge rubro={m.fondo} />
                      {m.rubro && m.rubro !== m.fondo && (
                        <span className="text-amber-300">compra de {ETIQUETAS_RUBRO[m.rubro]}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className={cn("font-semibold tabular", m.monto < 0 ? "text-amber-300" : "text-emerald-400")}>
                      {m.monto < 0 ? "−" : "+"}
                      {formatCurrency(Math.abs(m.monto))}
                    </span>
                    {(m.origen === "MANUAL" || m.origen === "PASE") && (
                      <button
                        type="button"
                        className="icon-btn text-red-400"
                        aria-label={`Borrar movimiento ${m.concepto}`}
                        onClick={() =>
                          borrar(
                            "Borrar movimiento",
                            m.paseId ? "Se borra el pase completo, en los dos fondos." : `Se borra "${m.concepto}".`,
                            () => eliminarMovimiento(m)
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!verTodos && movimientos.length > MOVIMIENTOS_VISIBLES && (
            <button className="btn btn-secondary mt-4 w-full" onClick={() => setVerTodos(true)}>
              Ver los {movimientos.length} movimientos
            </button>
          )}
        </>
      )}

      {modal?.tipo === "cuenta" && <CuentaClienteModal onClose={() => setModal(null)} onDone={recargar} />}
      {modal?.tipo === "compra" && (
        <CompraModal
          proveedor={modal.proveedor}
          proveedores={proveedores.map((p) => p.nombre)}
          onClose={() => setModal(null)}
          onDone={recargar}
        />
      )}
      {modal?.tipo === "pagoCliente" && (
        <PagoModal tipo="cliente" cuenta={modal.cuenta} onClose={() => setModal(null)} onDone={recargar} />
      )}
      {modal?.tipo === "pagoCompra" && (
        <PagoModal tipo="compra" cuenta={modal.cuenta} onClose={() => setModal(null)} onDone={recargar} />
      )}
      {modal?.tipo === "movimiento" && (
        <MovimientoModal inicial={modal.inicial} onClose={() => setModal(null)} onDone={recargar} />
      )}
    </div>
  );
}
