import { useState, useEffect } from "react";
import {
  collection,
  addDoc,
  serverTimestamp,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";
import { calculateBalance } from "../utils/calculateBalance";
import "./Movements.css";
import {
  mostrarAdvertencia,
  mostrarError,
  mostrarExito,
  mostrarCarga,
  cerrarCarga,
} from "../utils/alerts"; 
import Swal from "sweetalert2";


function Movements({
  groupId,
  user,
  responsables,
  responsableVinculado,
  hijos,
  expenses,
  payments,
  acuerdoVigente,
  initialAction,
  onBack,
}) {
  // Formularios
  const [mostrarFormularioGasto, setMostrarFormularioGasto] = useState(false);
  const [mostrarFormularioPago, setMostrarFormularioPago] = useState(false);
  
  

  // Datos del gasto
  const [descripcion, setDescripcion] = useState("");
  const [importe, setImporte] = useState("");
  const [tipoGasto, setTipoGasto] = useState("compartido");
  const [hijosSeleccionados, setHijosSeleccionados] = useState([]);
  const [todosSeleccionados, setTodosSeleccionados] = useState(false);

  // Datos del pago
  const [importePago, setImportePago] = useState("");
  const [metodoPago, setMetodoPago] = useState("transfer");
  const [deudaSeleccionada, setDeudaSeleccionada] = useState(null);

  // Cálculos
  const resultado = calculateBalance(responsables, expenses, payments);

  const deudaPropia = resultado.deudas.find(
    (deuda) => deuda.fromResponsibleId === responsableVinculado?.id
  );

  useEffect(() => {
  if (initialAction === "expense") {
    setMostrarFormularioGasto(true);
    setMostrarFormularioPago(false);
  } else if (initialAction === "payment") {
    setMostrarFormularioPago(true);
    setMostrarFormularioGasto(false);
    setDeudaSeleccionada(deudaPropia || null);

    if (deudaPropia) {
      setImportePago(String(deudaPropia.amount));
      setMetodoPago("transfer");
    }
  }
}, [initialAction]);


  const movimientosOrdenados = [
  ...expenses.map((gasto) => ({
    ...gasto,
    tipoMovimiento: "gasto",
    fechaOrden: gasto.createdAt?.toDate
      ? gasto.createdAt.toDate()
      : new Date(gasto.createdAt || 0),
  })),

  ...payments.map((pago) => ({
    ...pago,
    tipoMovimiento: "pago",
    fechaOrden: pago.createdAt?.toDate
      ? pago.createdAt.toDate()
      : new Date(pago.createdAt || 0),
  })),
].sort((a, b) => b.fechaOrden - a.fechaOrden);

  // const gastosOrdenados = [...expenses].sort((a, b) => {
  //   const fechaA = a.createdAt?.toDate
  //     ? a.createdAt.toDate()
  //     : new Date(a.createdAt || 0);

  //   const fechaB = b.createdAt?.toDate
  //     ? b.createdAt.toDate()
  //     : new Date(b.createdAt || 0);

  //   return fechaB - fechaA;
  // });

  // const pagosOrdenados = [...payments].sort((a, b) => {
  //   const fechaA = a.createdAt?.toDate
  //     ? a.createdAt.toDate()
  //     : new Date(a.createdAt || 0);

  //   const fechaB = b.createdAt?.toDate
  //     ? b.createdAt.toDate()
  //     : new Date(b.createdAt || 0);

  //   return fechaB - fechaA;
  // });




const guardarPago = async () => {
  const importeNumerico = Number(importePago);

  if (!deudaSeleccionada) {
    await mostrarAdvertencia("No se encontró una deuda para registrar.");
    return;
  }

  if (!importeNumerico || importeNumerico <= 0) {
    await mostrarAdvertencia("Ingresá un importe válido.");
    return;
  }

  if (importeNumerico > deudaSeleccionada.amount) {
    await mostrarAdvertencia("El importe no puede superar la deuda pendiente.");
    return;
  }

  if (!user?.uid || !responsableVinculado?.id) {
    await mostrarAdvertencia("No se pudo identificar al responsable.");
    return;
  }

  try {
    mostrarCarga("Registrando pago...");

    const pago = {
      fromResponsibleId: deudaSeleccionada.fromResponsibleId,
      fromName: deudaSeleccionada.from,
      toResponsibleId: deudaSeleccionada.toResponsibleId,
      toName: deudaSeleccionada.to,
      amount: importeNumerico,
      method: metodoPago,
      status: "pending",
      createdByUid: user.uid,
      createdAt: serverTimestamp(),
      confirmedByUid: null,
      confirmedAt: null,
      rejectedByUid: null,
      rejectedAt: null,
    };

    const pagoRef = await addDoc(
      collection(db, "groups", groupId, "payments"),
      pago
    );

    const responsableReceptor = responsables.find(
      (responsable) =>
        responsable.id === deudaSeleccionada.toResponsibleId
    );

    if (responsableReceptor?.linkedUid) {
      await addDoc(
        collection(db, "groups", groupId, "notifications"),
        {
          type: "payment_created",
          actorUid: user.uid,
          actorName: responsableVinculado.nombre,
          recipientUid: responsableReceptor.linkedUid,
          message: `registró un pago de $${importeNumerico.toLocaleString("es-AR")} que está pendiente de confirmación.`,
          paymentId: pagoRef.id,
          readBy: [],
          deletedBy: [],
          createdAt: serverTimestamp(),
        }
      );
    }

    cerrarCarga();

    setMostrarFormularioPago(false);
    setDeudaSeleccionada(null);
    setImportePago("");
    setMetodoPago("transfer");

    await mostrarExito(
      "Pago registrado. Queda pendiente de confirmación."
    );

  } catch (error) {
    console.error("Error al registrar el pago:", error);

    cerrarCarga();

    await mostrarError("No se pudo registrar el pago.");
  }
};





const guardarGasto = async () => {
  if (!descripcion.trim()) {
    await mostrarAdvertencia("Ingresá una descripción para el gasto.");
    return;
  }

  const importeNumerico = Number(importe);

  if (!importe || !Number.isFinite(importeNumerico) || importeNumerico <= 0) {
    await mostrarAdvertencia("Ingresá un importe válido.");
    return;
  }

  if (!responsableVinculado || !user) {
    await mostrarAdvertencia("No se pudo identificar al responsable.");
    return;
  }

  if (tipoGasto === "compartido" && !acuerdoVigente) {
    await mostrarAdvertencia(
      "Primero deben tener un acuerdo de distribución aprobado."
    );
    return;
  }

  try {
    mostrarCarga("Registrando gasto...");

    const gasto = {
      descripcion: descripcion.trim(),
      importe: importeNumerico,
      tipo: tipoGasto,
      responsableId: responsableVinculado.id,
      responsableNombre: responsableVinculado.nombre,
      creadoPorUid: user.uid,
      hijos: hijosSeleccionados,
      createdAt: serverTimestamp(),
    };

    if (tipoGasto === "compartido") {
      gasto.distribucion = {
        responsibleA: {
          id: acuerdoVigente.responsibleA.id,
          percentage: acuerdoVigente.responsibleA.percentage,
        },
        responsibleB: {
          id: acuerdoVigente.responsibleB.id,
          percentage: acuerdoVigente.responsibleB.percentage,
        },
      };

      gasto.acuerdoId = acuerdoVigente.id;
    }

    const gastoRef = await addDoc(
      collection(db, "groups", groupId, "expenses"),
      gasto
    );

    const otroResponsable = responsables.find(
      (responsable) => responsable.id !== responsableVinculado.id
    );

    if (otroResponsable?.linkedUid) {
      await addDoc(
        collection(db, "groups", groupId, "notifications"),
        {
          type: "expense_created",
          actorUid: user.uid,
          actorName: responsableVinculado.nombre,
          recipientUid: otroResponsable.linkedUid,
          message: `registró un nuevo gasto: ${descripcion.trim()}.`,
          expenseId: gastoRef.id,
          readBy: [],
          deletedBy: [],
          createdAt: serverTimestamp(),
        }
      );
    }

    setDescripcion("");
    setImporte("");
    setTipoGasto("compartido");
    setHijosSeleccionados([]);
    setTodosSeleccionados(false);
    setMostrarFormularioGasto(false);

    cerrarCarga();

    await mostrarExito("Gasto registrado.");

  } catch (error) {
    console.error("Error al guardar el gasto:", error);

    cerrarCarga();

    await mostrarError("No se pudo guardar el gasto.");
  }
};




const resolverPago = async (pago, decision) => {
  if (!user?.uid || !responsableVinculado?.id) {
    await mostrarAdvertencia("No se pudo identificar al responsable.");
    return;
  }

  if (pago.toResponsibleId !== responsableVinculado.id) {
    await mostrarAdvertencia("No tenés autorización para resolver este pago.");
    return;
  }

  if (pago.status !== "pending") {
    await mostrarAdvertencia("Este pago ya fue resuelto.");
    return;
  }

  const confirmar = await Swal.fire({
    icon: "warning",
    title: decision === "confirmed"
      ? "¿Confirmar recepción?"
      : "¿Rechazar pago?",
    text: decision === "confirmed"
      ? "¿Confirmás que recibiste este pago?"
      : "¿Estás seguro de que querés rechazar este pago?",
    showCancelButton: true,
    confirmButtonText: decision === "confirmed"
      ? "Sí, confirmar"
      : "Sí, rechazar",
    cancelButtonText: "Cancelar",
    confirmButtonColor: "#2c4192",
    cancelButtonColor: "#777777",
  });

  if (!confirmar.isConfirmed) return;

  try {
    mostrarCarga(
      decision === "confirmed"
        ? "Confirmando pago..."
        : "Rechazando pago..."
    );

    const paymentRef = doc(
      db,
      "groups",
      groupId,
      "payments",
      pago.id
    );

    if (decision === "confirmed") {
      await updateDoc(paymentRef, {
        status: "confirmed",
        confirmedByUid: user.uid,
        confirmedAt: serverTimestamp(),
        rejectedByUid: null,
        rejectedAt: null,
      });
    } else {
      await updateDoc(paymentRef, {
        status: "rejected",
        rejectedByUid: user.uid,
        rejectedAt: serverTimestamp(),
        confirmedByUid: null,
        confirmedAt: null,
      });
    }

    if (pago.createdByUid) {
      await addDoc(
        collection(db, "groups", groupId, "notifications"),
        {
          type: "payment_resolved",
          actorUid: user.uid,
          actorName: responsableVinculado.nombre,
          recipientUid: pago.createdByUid,
          message:
            decision === "confirmed"
              ? "confirmó el pago que registraste."
              : "rechazó el pago que registraste.",
          paymentId: pago.id,
          readBy: [],
          deletedBy: [],
          createdAt: serverTimestamp(),
        }
      );
    }

    cerrarCarga();

    await mostrarExito(
      decision === "confirmed"
        ? "Pago confirmado correctamente."
        : "Pago rechazado."
    );

  } catch (error) {
    console.error("Error al resolver el pago:", error);

    cerrarCarga();

    await mostrarError("No se pudo actualizar el pago.");
  }
};

  
return (
  <div className="movements-page">
   <div className="convivencia-back-container">
  <button
    type="button"
    className="convivencia-back-button"
    onClick={onBack}
  >
    <span className="convivencia-back-icon"><i class="fa-solid fa-circle-left"></i></span>
    <span>Volver</span>
  </button>
</div>

<h2>Movimientos</h2>

<section className="movements-summary">
  <h3>Saldo acumulado</h3>

  <p>
    Total de gastos compartidos:{" "}
    <strong>
      ${resultado.totalGastosCompartidos.toLocaleString("es-AR")}
    </strong>
  </p>

  {resultado.deudas.length === 0 ? (
    <p>Están al día. No hay deudas pendientes.</p>
  ) : (
    resultado.deudas.map((deuda, index) => (
      <article className="movements-debt-card" key={index}>
        <strong>{deuda.from}</strong>
        <span>debe</span>
        <strong>
          ${deuda.amount.toLocaleString("es-AR")}
        </strong>
        <span>a</span>
        <strong>{deuda.to}</strong>
      </article>
    ))
  )}
</section>

<section className="movements-actions">
      <button
        type="button"
        onClick={() => setMostrarFormularioGasto(true)}
      >
        + Cargar gasto
      </button>

      <button
        type="button"
        disabled={!deudaPropia}
        onClick={() => {
          setDeudaSeleccionada(deudaPropia);
          setImportePago(String(deudaPropia.amount));
          setMetodoPago("transfer");
          setMostrarFormularioPago(true);
        }}
      >
        Registrar pago
      </button>
    </section>

    {mostrarFormularioGasto && (
      <div
        className="expense-modal-overlay"
        onClick={() => setMostrarFormularioGasto(false)}
      >
        <div
          className="expense-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="expense-modal-header">
            <h3>Nuevo gasto</h3>

            <button
              type="button"
              className="expense-modal-close"
              onClick={() => setMostrarFormularioGasto(false)}
            >
              ×
            </button>
          </div>

          <div className="expense-form">
            <label>Descripción</label>
            <input
              type="text"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Ej. Cuota escolar"
            />

            <label>Importe</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={importe}
              onChange={(e) => setImporte(e.target.value)}
              placeholder="Ingresá el importe"
            />

            <label>Tipo de gasto</label>
            <label className="expense-checkbox">
              <input
                type="checkbox"
                checked={tipoGasto === "exclusivo"}
                onChange={(e) =>
                  setTipoGasto(
                    e.target.checked ? "exclusivo" : "compartido"
                  )
                }
              />
              Gasto exclusivo (lo asume quien lo carga)
            </label>

            <p className="expense-children-title">Hijos relacionados</p>

            <label className="expense-checkbox">
              <input
                type="checkbox"
                checked={todosSeleccionados}
                onChange={(e) => {
                  const seleccionado = e.target.checked;
                  setTodosSeleccionados(seleccionado);

                  setHijosSeleccionados(
                    seleccionado ? hijos.map((hijo) => hijo.id) : []
                  );
                }}
              />
              Todos
            </label>

            {hijos.length === 0 ? (
              <p>No hay hijos registrados.</p>
            ) : (
              hijos.map((hijo) => (
                <label className="expense-checkbox" key={hijo.id}>
                  <input
                    type="checkbox"
                    checked={hijosSeleccionados.includes(hijo.id)}
                    onChange={(e) => {
                      const seleccionados = e.target.checked
                        ? [...hijosSeleccionados, hijo.id]
                        : hijosSeleccionados.filter(
                            (id) => id !== hijo.id
                          );

                      setHijosSeleccionados(seleccionados);
                      setTodosSeleccionados(
                        hijos.length > 0 &&
                        seleccionados.length === hijos.length
                      );
                    }}
                  />
                  {hijo.nombre}
                </label>
              ))
            )}

            <div className="expense-modal-actions">
              <button
                type="button"
                className="btn-cancel-expense"
                onClick={() => setMostrarFormularioGasto(false)}
              >
                Cancelar
              </button>

              <button
                type="button"
                className="btn-save-expense"
                onClick={guardarGasto}
              >
                Guardar gasto
              </button>
            </div>
          </div>
        </div>
      </div>
    )}

    
{mostrarFormularioPago && deudaSeleccionada && (
  <div
    className="expense-modal-overlay"
    onClick={() => {
      setMostrarFormularioPago(false);
      setDeudaSeleccionada(null);
      setImportePago("");
    }}
  >
    <div
      className="expense-modal"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="expense-modal-header">
        <h3>Registrar pago</h3>

        <button
          type="button"
          className="expense-modal-close"
          onClick={() => {
            setMostrarFormularioPago(false);
            setDeudaSeleccionada(null);
            setImportePago("");
          }}
        >
          ×
        </button>
      </div>

      <div className="expense-form">
        <p>
          <strong>{deudaSeleccionada.from}</strong> paga a{" "}
          <strong>{deudaSeleccionada.to}</strong>
        </p>

        <p className="payment-debt-info">
  Deuda pendiente:{" "}
  <strong>
    ${(Number(deudaSeleccionada.amount) || 0).toLocaleString("es-AR")}
  </strong>
</p>

        <label>Importe del pago</label>
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={importePago}
          onChange={(e) => setImportePago(e.target.value)}
          placeholder="Ingresar importe"
        />

        <label>Medio de pago</label>
        <select
          value={metodoPago}
          onChange={(e) => setMetodoPago(e.target.value)}
        >
          <option value="transfer">Transferencia</option>
          <option value="cash">Efectivo</option>
        </select>

        <div className="expense-modal-actions">
          <button
            type="button"
            className="btn-cancel-expense"
            onClick={() => {
              setMostrarFormularioPago(false);
              setDeudaSeleccionada(null);
              setImportePago("");
            }}
          >
            Cancelar
          </button>

          <button
            type="button"
            className="btn-save-expense"
            onClick={guardarPago}
          >
            Guardar pago
          </button>
        </div>
      </div>
    </div>
  </div>
)}


    <section className="movements-list">
  <h3>Historial de movimientos</h3>

  {movimientosOrdenados.length === 0 ? (
    <p>Todavía no hay movimientos registrados.</p>
  ) : (


movimientosOrdenados.map((movimiento) => (
  <article
    className={
      movimiento.tipoMovimiento === "gasto"
        ? "expense-item"
        : "payment-item"
    }
    key={`${movimiento.tipoMovimiento}-${movimiento.id}`}
  >
    <div className="movement-main">      
      <div className="movement-header">
  <p className="movement-date">
    {movimiento.createdAt?.toDate
      ? movimiento.createdAt.toDate().toLocaleDateString("es-AR")
      : "Fecha pendiente"}
  </p>
  <span className={`movement-type ${
    movimiento.tipoMovimiento === "gasto" ? "type-expense" : "type-payment"
  }`}>
    {movimiento.tipoMovimiento === "gasto" ? "Gasto" : "Pago"}
  </span>
</div>
      {/* <p className="movement-date">
        {movimiento.createdAt?.toDate
          ? movimiento.createdAt.toDate().toLocaleDateString("es-AR")
          : "Fecha pendiente"}
      </p> */}

      <strong className="movement-title">
        {movimiento.tipoMovimiento === "gasto"
          ? movimiento.descripcion || "Gasto sin descripción"
          : `${movimiento.fromName || "Responsable"} → ${movimiento.toName || "Responsable"}`}
      </strong>

      {movimiento.tipoMovimiento === "gasto" ? (
        <p className="movement-detail">
          Pagó {movimiento.responsableNombre || "Responsable"}
          {" · "}
          {movimiento.tipo === "exclusivo" ? "Exclusivo" : "Compartido"}
        </p>
      ) : (
        <p className="movement-detail">
  {movimiento.method === "transfer" ? "Transferencia" : "Efectivo"}
  {" · "}
  <strong
    className={`payment-status status-${movimiento.status}`}
  >
    {movimiento.status === "confirmed"
      ? "Confirmado"
      : movimiento.status === "pending"
        ? "Pendiente"
        : movimiento.status === "rejected"
          ? "Rechazado"
          : "Sin estado"}
  </strong>
</p>
        // <p className="movement-detail">
        //   {movimiento.method === "transfer" ? "Transferencia" : "Efectivo"}
        //   {" · "}
        //   {movimiento.status === "confirmed"
        //     ? "Confirmado"
        //     : movimiento.status === "pending"
        //       ? "Pendiente"
        //       : movimiento.status === "rejected"
        //         ? "Rechazado"
        //         : "Sin estado"}
        // </p>
      )}
    </div>

    <strong className="movement-amount">
      ${(Number(
        movimiento.tipoMovimiento === "gasto"
          ? movimiento.importe
          : movimiento.amount
      ) || 0).toLocaleString("es-AR")}
    </strong>

    {movimiento.tipoMovimiento === "pago" &&
      movimiento.status === "pending" &&
      movimiento.toResponsibleId === responsableVinculado?.id && (
        <div className="payment-actions">
          <button
            type="button"
            className="button-aceptar"
            onClick={() => resolverPago(movimiento, "confirmed")}
          >
            Confirmar pago
          </button>

          <button
            type="button"
            className="button-rechazar"
            onClick={() => resolverPago(movimiento, "rejected")}
          >
            Rechazar pago
          </button>
        </div>
      )}
  </article>
))

    // movimientosOrdenados.map((movimiento) => (
    //   <article
    //     className={
    //       movimiento.tipoMovimiento === "gasto"
    //         ? "expense-item"
    //         : "payment-item"
    //     }
    //     key={`${movimiento.tipoMovimiento}-${movimiento.id}`}
    //   >
    //     {movimiento.tipoMovimiento === "gasto" ? (
    //       <>

    //       <p className="movement-date">
    //       {" "}
    //       {movimiento.createdAt?.toDate
    //         ? movimiento.createdAt.toDate().toLocaleDateString("es-AR")
    //         : "Fecha pendiente"}
    //     </p>


    //         <div>
    //           <strong>
    //             {movimiento.descripcion || "Gasto sin descripción"}
    //           </strong>

    //           <p>
    //             Pagó: {movimiento.responsableNombre || "Responsable"}
    //           </p>

    //           <p>
    //             {movimiento.tipo === "exclusivo"
    //               ? "Exclusivo"
    //               : "Compartido"}
    //           </p>
    //         </div>

    //         <strong>
    //           ${(Number(movimiento.importe) || 0).toLocaleString("es-AR")}
    //         </strong>
    //       </>
    //     ) : (
    //       <>
    //       <p className="movement-date">
    //   {movimiento.createdAt?.toDate
    //     ? movimiento.createdAt.toDate().toLocaleDateString("es-AR")
    //     : "Fecha pendiente"}
    // </p> 
    // <strong>
    //             {movimiento.fromName || "Responsable"} →{" "}
    //             {movimiento.toName || "Responsable"}
    //           </strong>
    //           <span>
                        

    //           <p>
    //             {movimiento.method === "transfer"
    //               ? "Transferencia"
    //               : "Efectivo"}
    //             {"·"}
    //             {movimiento.status === "confirmed"
    //               ? "Confirmado"
    //               : movimiento.status === "pending"
    //                 ? "Pendiente"
    //                 : movimiento.status === "rejected"
    //                   ? "Rechazado"
    //                   : "Sin estado"}
    //           </p>
    //         </span>

    //         <strong>
    //           ${(Number(movimiento.amount) || 0).toLocaleString("es-AR")}
    //         </strong>

    //         {movimiento.status === "pending" &&
    //           movimiento.toResponsibleId === responsableVinculado?.id && (
    //             <div className="payment-actions">
    //               <button
    //                 type="button"
    //                 className="button-aceptar"
    //                 onClick={() => resolverPago(movimiento, "confirmed")}
    //               >
    //                 Confirmar pago
    //               </button>

    //               <button
    //                 type="button"
    //                 className="button-rechazar"
    //                 onClick={() => resolverPago(movimiento, "rejected")}
    //               >
    //                 Rechazar pago
    //               </button>
    //             </div>
    //           )}
    //       </>
    //     )}

        
    //   </article>
    // ))
  )}
</section>   

  </div>
);

}

export default Movements;
