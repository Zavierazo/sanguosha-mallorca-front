import React, { useEffect } from "react";
import {
  CATEGORIAS_MAZO,
  PALOS,
  todosLosGrupos,
  totalCarta,
  totalGrupos,
  totalesPorPalo,
  type CuentaPalos,
} from "./mazo";

interface Props {
  onCerrar: () => void;
}

function CabeceraPalos() {
  return (
    <>
      {PALOS.map((p) => (
        <th key={p.id} scope="col" className="mesa-mazo-num" style={{ color: p.color }}>
          <span aria-hidden="true">{p.simbolo}</span>
          <span className="mesa-mazo-solo-lectores">{p.nombre}</span>
        </th>
      ))}
      <th scope="col" className="mesa-mazo-num">
        Total
      </th>
    </>
  );
}

function Celdas({ cuenta, total }: { cuenta: CuentaPalos; total: number }) {
  return (
    <>
      {cuenta.map((n, i) => (
        <td key={PALOS[i].id} className="mesa-mazo-num">
          {n > 0 ? n : <span className="mesa-mazo-cero" aria-label="0">·</span>}
        </td>
      ))}
      <td className="mesa-mazo-num mesa-mazo-total">{total}</td>
    </>
  );
}

/** Recuento de cartas del mazo por palo, agrupado por categoría. */
export default function MazoModal({ onCerrar }: Props) {
  // En la fase de captura y sin propagar: el Deck está encima de todo, y su
  // Escape no debe cerrar también el menú de perspectiva de MesaPage, que
  // escucha el mismo evento en `window`.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onCerrar();
    };
    window.addEventListener("keydown", alTeclear, true);
    return () => window.removeEventListener("keydown", alTeclear, true);
  }, [onCerrar]);

  const todos = todosLosGrupos();

  return (
    <div className="mesa-hoja-fondo" onClick={onCerrar}>
      <section
        className="mesa-hoja mesa-mazo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mesa-mazo-titulo"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="mesa-hoja-cabecera">
          <h2 id="mesa-mazo-titulo">🃏 Deck</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" autoFocus>
            ✕
          </button>
        </header>
        <p className="mesa-hoja-nivel">{totalGrupos(todos)} cartas en el mazo</p>

        {CATEGORIAS_MAZO.map((cat) => (
          <table key={cat.id} className="mesa-mazo-tabla">
            <caption>
              {cat.titulo} <span>({totalGrupos(cat.grupos)})</span>
            </caption>
            <thead>
              <tr>
                <th scope="col">Carta</th>
                <CabeceraPalos />
              </tr>
            </thead>
            {cat.grupos.map((g) => (
              <tbody key={g.titulo ?? cat.id}>
                {g.titulo && (
                  <tr className="mesa-mazo-subgrupo">
                    <th scope="colgroup" colSpan={6}>
                      {g.titulo} ({totalGrupos([g])})
                    </th>
                  </tr>
                )}
                {g.cartas.map((carta) => (
                  <tr key={carta.nombre}>
                    <th scope="row">{carta.nombre}</th>
                    <Celdas cuenta={carta.cuenta} total={totalCarta(carta)} />
                  </tr>
                ))}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <th scope="row">Subtotal</th>
                <Celdas cuenta={totalesPorPalo(cat.grupos)} total={totalGrupos(cat.grupos)} />
              </tr>
            </tfoot>
          </table>
        ))}

        <table className="mesa-mazo-tabla mesa-mazo-general">
          <caption className="mesa-mazo-solo-lectores">Total del mazo</caption>
          <tfoot>
            <tr>
              <th scope="row">Total del mazo</th>
              <Celdas cuenta={totalesPorPalo(todos)} total={totalGrupos(todos)} />
            </tr>
          </tfoot>
        </table>
      </section>
    </div>
  );
}
