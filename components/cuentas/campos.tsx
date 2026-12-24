"use client";

import { useId } from "react";
import NumberInput from "@/components/ui/NumberInput";
import { formatCurrency, round2 } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DatosCompra, DatosPago } from "@/actions/cuentas";
import {
  ETIQUETAS_RUBRO,
  Fondo,
  MedioPago,
  MEDIOS_PAGO,
  PROVEEDORES_HABITUALES,
  Rubro,
  RUBROS,
} from "@/types/cuentas";

// Campos compartidos entre Cuentas, el ingreso de mercadería y las anotaciones.

export function Opciones<T extends string>({
  label,
  opciones,
  value,
  onChange,
}: {
  label: string;
  opciones: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opciones.length}, minmax(0, 1fr))` }}>
        {opciones.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "rounded-lg border px-2 py-2.5 text-sm font-medium transition-colors",
              value === o.value
                ? "border-brand-600 bg-brand-600/15 text-white"
                : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

const OPCIONES_RUBRO = RUBROS.map((r) => ({ value: r, label: ETIQUETAS_RUBRO[r] }));

export function SelectorRubro(props: { label: string; value: Rubro; onChange: (r: Rubro) => void }) {
  return <Opciones {...props} opciones={OPCIONES_RUBRO} />;
}

export function SelectMedio({ value, onChange }: { value: MedioPago; onChange: (m: MedioPago) => void }) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>Medio de pago</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as MedioPago)}>
        {MEDIOS_PAGO.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
    </div>
  );
}

export function SelectFondo({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Fondo | "";
  onChange: (f: Fondo | "") => void;
}) {
  const id = useId();
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as Fondo | "")}>
        {RUBROS.map((r) => (
          <option key={r} value={r}>
            Fondo {ETIQUETAS_RUBRO[r]}
          </option>
        ))}
        <option value="">Ninguno de los fondos</option>
      </select>
    </div>
  );
}

export function InputProveedor({
  id,
  value,
  onChange,
  otros = [],
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  otros?: string[];
}) {
  const habituales = PROVEEDORES_HABITUALES.map((p) => p.nombre);
  return (
    <>
      <input
        id={id}
        list={`${id}-lista`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input"
        placeholder="Ej: Blue Car"
        autoComplete="off"
      />
      <datalist id={`${id}-lista`}>
        {[...new Set([...habituales, ...otros])].map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  );
}

// ---------------------------------------------------------------------------
// Cómo se paga una compra
// ---------------------------------------------------------------------------
export interface PagoCompraState {
  con: "CUENTA" | NonNullable<DatosCompra["pago"]>["con"];
  medio: MedioPago;
  vence: string;
}

export const PAGO_COMPRA_INICIAL: PagoCompraState = { con: "CUENTA", medio: "Efectivo", vence: "" };

export function armarPagoCompra(p: PagoCompraState): Pick<DatosCompra, "pago" | "vence"> {
  return p.con === "CUENTA" ? { vence: p.vence } : { pago: { con: p.con, medio: p.medio } };
}

export function PagoCompra({ value, onChange }: { value: PagoCompraState; onChange: (p: PagoCompraState) => void }) {
  const id = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      <div>
        <label className="label" htmlFor={`${id}-con`}>¿Se pagó?</label>
        <select
          id={`${id}-con`}
          className="input"
          value={value.con}
          onChange={(e) => onChange({ ...value, con: e.target.value as PagoCompraState["con"] })}
        >
          <option value="CUENTA">No, queda a pagar</option>
          <option value="SEPARADO">Sí, cada rubro con su fondo</option>
          {RUBROS.map((r) => (
            <option key={r} value={r}>
              Sí, todo con el fondo {ETIQUETAS_RUBRO[r]}
            </option>
          ))}
          <option value="OTRO">Sí, sin usar los fondos</option>
        </select>
      </div>
      {value.con === "CUENTA" ? (
        <div>
          <label className="label" htmlFor={`${id}-vence`}>Pagar antes del (opcional)</label>
          <input
            id={`${id}-vence`}
            type="date"
            className="input"
            value={value.vence}
            onChange={(e) => onChange({ ...value, vence: e.target.value })}
          />
        </div>
      ) : (
        <SelectMedio value={value.medio} onChange={(medio) => onChange({ ...value, medio })} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cliente que queda debiendo
// ---------------------------------------------------------------------------
export interface DatosClienteState {
  cliente: string;
  telefono: string;
  vehiculo: string;
  vence: string;
  entrega: number | undefined;
  medio: MedioPago;
  fondo: Fondo | "";
}

export const DATOS_CLIENTE_INICIAL: DatosClienteState = {
  cliente: "",
  telefono: "",
  vehiculo: "",
  vence: "",
  entrega: undefined,
  medio: "Efectivo",
  fondo: "",
};

export function armarEntrega(d: DatosClienteState, fecha: string): DatosPago | undefined {
  return d.entrega && d.entrega > 0
    ? { fecha, monto: d.entrega, medio: d.medio, fondo: d.fondo || undefined }
    : undefined;
}

export function DatosCliente({
  value,
  onChange,
  total,
}: {
  value: DatosClienteState;
  onChange: (d: DatosClienteState) => void;
  total: number;
}) {
  const id = useId();
  const set = (cambios: Partial<DatosClienteState>) => onChange({ ...value, ...cambios });
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <div>
          <label className="label" htmlFor={`${id}-cli`}>Cliente</label>
          <input id={`${id}-cli`} className="input" value={value.cliente} onChange={(e) => set({ cliente: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-veh`}>Auto y patente</label>
          <input
            id={`${id}-veh`}
            className="input"
            value={value.vehiculo}
            onChange={(e) => set({ vehiculo: e.target.value })}
            placeholder="Ej: Gol AB123CD"
          />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-tel`}>Teléfono</label>
          <input
            id={`${id}-tel`}
            type="tel"
            className="input"
            value={value.telefono}
            onChange={(e) => set({ telefono: e.target.value })}
            placeholder="Con característica, sin 0 ni 15"
          />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        <div>
          <label className="label" htmlFor={`${id}-ent`}>Entregó ahora</label>
          <NumberInput id={`${id}-ent`} money value={value.entrega} onValueChange={(entrega) => set({ entrega })} placeholder="0" />
        </div>
        <div>
          <label className="label" htmlFor={`${id}-ven`}>Paga el resto antes del (opcional)</label>
          <input id={`${id}-ven`} type="date" className="input" value={value.vence} onChange={(e) => set({ vence: e.target.value })} />
        </div>
        {(value.entrega || 0) > 0 && (
          <>
            <SelectMedio value={value.medio} onChange={(medio) => set({ medio })} />
            <SelectFondo label="La entrega va a" value={value.fondo} onChange={(fondo) => set({ fondo })} />
          </>
        )}
      </div>
      <p className="text-sm text-neutral-400">
        Queda debiendo{" "}
        <strong className="text-white tabular">{formatCurrency(Math.max(0, round2(total - (value.entrega || 0))))}</strong>
      </p>
    </div>
  );
}
