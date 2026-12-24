"use client";

import { FormEvent, ReactNode, useId, useState } from "react";
import Modal from "@/components/ui/Modal";
import NumberInput from "@/components/ui/NumberInput";
import { useFeedback } from "@/components/ui/Feedback";
import {
  armarEntrega,
  armarPagoCompra,
  DatosCliente,
  DATOS_CLIENTE_INICIAL,
  InputProveedor,
  Opciones,
  PagoCompra,
  PAGO_COMPRA_INICIAL,
  SelectFondo,
  SelectMedio,
  SelectorRubro,
} from "@/components/cuentas/campos";
import {
  crearCompra,
  crearCuentaCliente,
  DatosMovimiento,
  registrarMovimiento,
  registrarPago,
  TipoCuenta,
} from "@/actions/cuentas";
import { saldoDe } from "@/lib/cuentas";
import { formatCurrency, hoyISO, round2 } from "@/lib/format";
import { CompraProveedor, CuentaCliente, ETIQUETAS_RUBRO, Fondo, MedioPago, Rubro } from "@/types/cuentas";

interface BaseProps {
  onClose: () => void;
  onDone: () => void;
}

/** Modal con formulario: maneja guardado, aviso y cierre. "guardar" devuelve un error o nada. */
function ModalForm({
  title,
  subtitle,
  boton,
  aviso,
  guardar,
  children,
  onClose,
  onDone,
}: BaseProps & {
  title: string;
  subtitle?: ReactNode;
  boton: string;
  aviso: string;
  guardar: () => Promise<{ success: true } | { success: false; error: string }>;
  children: ReactNode;
}) {
  const id = useId();
  const { toast } = useFeedback();
  const [guardando, setGuardando] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    const r = await guardar();
    setGuardando(false);
    if (!r.success) {
      toast(r.error, "error");
      return;
    }
    toast(aviso);
    onDone();
    onClose();
  };

  return (
    <Modal
      title={title}
      subtitle={subtitle}
      onClose={() => !guardando && onClose()}
      closeOnBackdrop={false}
      footer={
        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={guardando} className="btn btn-secondary flex-1 sm:flex-none">
            Cancelar
          </button>
          <button type="submit" form={id} disabled={guardando} className="btn btn-primary flex-1 sm:ml-auto sm:flex-none">
            {guardando ? "Guardando..." : boton}
          </button>
        </div>
      }
    >
      <form id={id} onSubmit={submit} className="space-y-4">
        {children}
      </form>
    </Modal>
  );
}

function CampoFecha({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>Fecha</label>
      <input id={id} type="date" required className="input" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function CuentaClienteModal(props: BaseProps) {
  const [fecha, setFecha] = useState(hoyISO());
  const [concepto, setConcepto] = useState("");
  const [total, setTotal] = useState<number | undefined>();
  const [cliente, setCliente] = useState(DATOS_CLIENTE_INICIAL);
  return (
    <ModalForm
      {...props}
      title="Cliente que debe"
      subtitle="No suma ventas. Si el trabajo es nuevo, cargalo desde Anotaciones con “El cliente queda debiendo”."
      boton="Guardar cuenta"
      aviso="Cuenta guardada"
      guardar={() =>
        crearCuentaCliente({
          cliente: cliente.cliente,
          telefono: cliente.telefono,
          vehiculo: cliente.vehiculo,
          vence: cliente.vence,
          entrega: armarEntrega(cliente, fecha),
          concepto,
          fecha,
          total: total || 0,
        })
      }
    >
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <CampoFecha value={fecha} onChange={setFecha} />
        <div>
          <label className="label" htmlFor="cc-concepto">Trabajo</label>
          <input
            id="cc-concepto"
            required
            className="input"
            value={concepto}
            onChange={(e) => setConcepto(e.target.value)}
            placeholder="Ej: Service de caja"
          />
        </div>
        <div>
          <label className="label" htmlFor="cc-total">Total del trabajo</label>
          <NumberInput id="cc-total" money required value={total} onValueChange={setTotal} />
        </div>
      </div>
      <DatosCliente value={cliente} onChange={setCliente} total={total || 0} />
    </ModalForm>
  );
}

export function CompraModal({
  proveedor: inicial = "",
  proveedores,
  ...props
}: BaseProps & { proveedor?: string; proveedores: string[] }) {
  const [proveedor, setProveedor] = useState(inicial);
  const [fecha, setFecha] = useState(hoyISO());
  const [remito, setRemito] = useState("");
  const [detalle, setDetalle] = useState("");
  const [montos, setMontos] = useState<Partial<Record<Rubro, number>>>({});
  const [pago, setPago] = useState(PAGO_COMPRA_INICIAL);
  return (
    <ModalForm
      {...props}
      title="Compra a proveedor"
      subtitle="No suma stock. Para sumarlo, cargala desde Lubricentro → Ingreso."
      boton="Guardar compra"
      aviso="Compra guardada"
      guardar={() => crearCompra({ proveedor, fecha, remito, detalle, montos, ...armarPagoCompra(pago) })}
    >
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <div>
          <label className="label" htmlFor="cp-prov">Proveedor</label>
          <InputProveedor id="cp-prov" value={proveedor} onChange={setProveedor} otros={proveedores} />
        </div>
        <CampoFecha value={fecha} onChange={setFecha} />
        <div>
          <label className="label" htmlFor="cp-rem">Remito / factura</label>
          <input id="cp-rem" className="input" value={remito} onChange={(e) => setRemito(e.target.value)} placeholder="Opcional" />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="cp-det">Qué se compró</label>
        <input
          id="cp-det"
          className="input"
          value={detalle}
          onChange={(e) => setDetalle(e.target.value)}
          placeholder="Ej: ATF Dexron VI x 20 lts y 5W30 x 12"
        />
      </div>
      <fieldset>
        <legend className="label">Cuánto es de cada rubro</legend>
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {(["LUBRICENTRO", "CAJAS"] as const).map((r) => (
            <div key={r}>
              <label className="mb-1 block text-xs text-neutral-400" htmlFor={`cp-${r}`}>{ETIQUETAS_RUBRO[r]}</label>
              <NumberInput id={`cp-${r}`} money value={montos[r]} onValueChange={(v) => setMontos((m) => ({ ...m, [r]: v }))} placeholder="0" />
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-neutral-400">
          Total de la factura{" "}
          <strong className="text-white tabular">
            {formatCurrency(round2((montos.LUBRICENTRO || 0) + (montos.CAJAS || 0)))}
          </strong>
        </p>
      </fieldset>
      <PagoCompra value={pago} onChange={setPago} />
    </ModalForm>
  );
}

export function PagoModal({
  tipo,
  cuenta,
  ...props
}: BaseProps & ({ tipo: "cliente"; cuenta: CuentaCliente } | { tipo: "compra"; cuenta: CompraProveedor })) {
  const saldo = saldoDe(cuenta);
  const rubro = tipo === "compra" ? (cuenta as CompraProveedor).rubro : undefined;
  const nombre = tipo === "compra" ? (cuenta as CompraProveedor).proveedor : (cuenta as CuentaCliente).cliente;
  const [monto, setMonto] = useState<number | undefined>(saldo);
  const [fecha, setFecha] = useState(hoyISO());
  const [medio, setMedio] = useState<MedioPago>("Efectivo");
  const [fondo, setFondo] = useState<Fondo | "">(rubro || "");
  const queda = round2(saldo - (monto || 0));
  return (
    <ModalForm
      {...props}
      title={tipo === "compra" ? `Pagar a ${nombre}` : `Pago de ${nombre}`}
      subtitle={`Falta pagar ${formatCurrency(saldo)}${rubro ? ` · ${ETIQUETAS_RUBRO[rubro]}` : ""}`}
      boton="Registrar pago"
      aviso={queda <= 0 ? "Pago registrado: cuenta saldada" : `Pago registrado: faltan ${formatCurrency(queda)}`}
      guardar={() =>
        registrarPago(tipo as TipoCuenta, cuenta.id, { monto: monto || 0, fecha, medio, fondo: fondo || undefined })
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <div>
          <label className="label" htmlFor="pg-monto">Importe</label>
          <NumberInput id="pg-monto" money required value={monto} onValueChange={setMonto} />
        </div>
        <CampoFecha value={fecha} onChange={setFecha} />
        <SelectMedio value={medio} onChange={setMedio} />
        <SelectFondo label={tipo === "compra" ? "Sale de" : "Entra a"} value={fondo} onChange={setFondo} />
      </div>
      {rubro && fondo && fondo !== rubro && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
          Es una compra de {ETIQUETAS_RUBRO[rubro]} pagada con el fondo {ETIQUETAS_RUBRO[fondo]}. Queda anotado que{" "}
          {ETIQUETAS_RUBRO[rubro]} le debe esa plata.
        </p>
      )}
    </ModalForm>
  );
}

export function MovimientoModal({
  inicial,
  ...props
}: BaseProps & { inicial?: Partial<Pick<DatosMovimiento, "tipo" | "fondo" | "monto">> }) {
  const [tipo, setTipo] = useState<DatosMovimiento["tipo"]>(inicial?.tipo || "ENTRA");
  const [fondo, setFondo] = useState<Fondo>(inicial?.fondo || "LUBRICENTRO");
  const [monto, setMonto] = useState<number | undefined>(inicial?.monto);
  const [fecha, setFecha] = useState(hoyISO());
  const [concepto, setConcepto] = useState("");
  const destino: Fondo = fondo === "CAJAS" ? "LUBRICENTRO" : "CAJAS";
  return (
    <ModalForm
      {...props}
      title="Movimiento de fondos"
      boton="Registrar"
      aviso="Movimiento registrado"
      guardar={() => registrarMovimiento({ tipo, fondo, monto: monto || 0, fecha, concepto })}
    >
      <Opciones
        label="Qué pasó"
        value={tipo}
        onChange={setTipo}
        opciones={[
          { value: "ENTRA", label: "Entra plata" },
          { value: "SALE", label: "Sale plata" },
          { value: "PASE", label: "Pase" },
        ]}
      />
      <SelectorRubro label={tipo === "PASE" ? "Desde el fondo" : "Fondo"} value={fondo} onChange={setFondo} />
      {tipo === "PASE" && (
        <p className="text-sm text-neutral-400">
          La plata pasa al fondo <strong className="text-white">{ETIQUETAS_RUBRO[destino]}</strong>.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <div>
          <label className="label" htmlFor="mv-monto">Importe</label>
          <NumberInput id="mv-monto" money required value={monto} onValueChange={setMonto} />
        </div>
        <CampoFecha value={fecha} onChange={setFecha} />
      </div>
      <div>
        <label className="label" htmlFor="mv-con">Detalle</label>
        <input
          id="mv-con"
          className="input"
          value={concepto}
          onChange={(e) => setConcepto(e.target.value)}
          placeholder="Ej: Efectivo que ya había en la caja"
        />
      </div>
    </ModalForm>
  );
}
